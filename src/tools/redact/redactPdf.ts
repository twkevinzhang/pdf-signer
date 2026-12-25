import { PDFDocument, PDFDict, PDFName, type PDFRef } from 'pdf-lib';
import { abortable } from '../../core/abortable';
import { differs } from '../../core/compareCanvas';
import { visibleGeometry } from '../../core/pageGeometry';
import { usesLayers } from '../../core/pageLayers';
import { openPdfjs, renderPage } from '../../core/pdfjs';
import {
  PdfGeometryMapper,
  type NormalizedPdfRectangle,
  type PdfPageGeometry,
  type PdfRectangle,
} from '../../domain/value-objects/PdfGeometryMapper';
import { flattenChecked, rasterizePage } from '../../engine/flatten';
import { getEngine, type Regions } from '../../engine/pdfium';
import { BLOCK_PT } from './brush';
import { normalizeText } from '../../core/normalizeText';
import { drawMosaic, paintMosaic } from './mosaic';
import { getPageChars, type PageChar } from './pageText';
import { pruneFonts } from './pruneFonts';
import { stripPage } from './rebuild';
import { usesShapedPaint } from './shapedPaint';
import { hasTextIn, isFlat, textMatches } from './verify';

export interface Mark {
  id: string;
  page: number;
  kind: 'box' | 'page' | 'brush' | 'match';
  /** Areas as fractions of the visible page, from its top left corner. */
  rects: NormalizedPdfRectangle[];
}

export interface RedactOptions {
  signal?: AbortSignal;
  onProgress?(done: number, total: number): void;
  /** Asked before pages become pictures. False returns to the marks. */
  confirmRaster(pages: number[]): Promise<boolean>;
}

export interface RedactResult {
  bytes: Uint8Array;
  rasterPages: number[];
  /** What the marks covered, one text per page with a break at every gap. */
  removedTexts: string[];
}

export class RedactVerifyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RedactVerifyError';
  }
}

/** A character belongs to a mark once it overlaps by more than this. */
const TOUCH_PT = 0.5;
/** Characters this close to a mark may disappear along with it. */
const NEAR_PT = 1.5;
const CHECK_DPI = 100;
const FLAT_DPI = 144;

interface PagePlan {
  page: number;
  geometry: PdfPageGeometry;
  /** Everything to erase and cover. */
  areas: PdfRectangle[];
  chars: PageChar[];
  marked: Set<PageChar>;
  touching: Set<PageChar>;
}

function overlaps(a: PdfRectangle, b: PdfRectangle, by: number): boolean {
  return (
    Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > by &&
    Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > by
  );
}

function contains(outer: PdfRectangle, inner: PdfRectangle): boolean {
  const slack = 0.01;
  return (
    inner.x >= outer.x - slack &&
    inner.y >= outer.y - slack &&
    inner.x + inner.width <= outer.x + outer.width + slack &&
    inner.y + inner.height <= outer.y + outer.height + slack
  );
}

/**
 * The area that erases exactly one character. It sits half a point back along
 * the line, because the engine also takes a character it merely touches.
 */
function charArea({ rect, direction }: PageChar): PdfRectangle {
  const { x: dx, y: dy } = direction ?? { x: 1, y: 0 };
  return {
    x: rect.x - 0.5 * dx - 0.5 * Math.abs(dy),
    y: rect.y - 0.5 * dy - 0.5 * Math.abs(dx),
    width: rect.width + Math.abs(dy),
    height: rect.height + Math.abs(dx),
  };
}

/** Joins the areas of characters that follow each other on a line. */
function joinRuns(chars: PageChar[]): PdfRectangle[] {
  const runs: PdfRectangle[] = [];
  let last: PageChar | null = null;
  for (const char of chars) {
    const area = charArea(char);
    const run = runs[runs.length - 1];
    const level =
      run &&
      last?.line === char.line &&
      Math.abs(run.y - area.y) < 0.05 &&
      Math.abs(run.height - area.height) < 0.05 &&
      Math.abs(run.x + run.width - area.x) < 0.5;
    if (level) run.width = area.x + area.width - run.x;
    else runs.push({ ...area });
    last = char;
  }
  return runs;
}

function planPage(
  page: number,
  geometry: PdfPageGeometry,
  marks: Mark[],
  chars: PageChar[]
): PagePlan {
  const boxes = marks.flatMap(({ kind, rects }) =>
    rects
      .map((rect) => PdfGeometryMapper.toPdfRectangle(rect, geometry))
      .map((rect) => {
        // Found text ends where the next character starts. Stay clear of it;
        // the areas of the characters themselves cover the difference.
        const inset =
          kind === 'match' && rect.width > 2 && rect.height > 2 ? TOUCH_PT : 0;
        return {
          x: rect.x + inset,
          y: rect.y + inset,
          width: rect.width - inset * 2,
          height: rect.height - inset * 2,
        };
      })
  );
  const marked = new Set(
    chars.filter(({ char, rect }) => {
      // Spaces show nothing, and their boxes can reach into a neighbour.
      if (!char.trim()) return false;
      const by = Math.min(TOUCH_PT, rect.width / 4, rect.height / 4);
      return boxes.some((box) => overlaps(box, rect, by));
    })
  );
  const areas = [
    ...boxes,
    ...joinRuns([...marked]).filter(
      (run) => !boxes.some((box) => contains(box, run))
    ),
  ];
  const touching = new Set(
    chars.filter(
      (char) =>
        !marked.has(char) &&
        areas.some((area) => overlaps(area, char.rect, -NEAR_PT))
    )
  );
  return { page, geometry, areas, chars, marked, touching };
}

function grow(
  rect: NormalizedPdfRectangle,
  geometry: PdfPageGeometry,
  by: number
): NormalizedPdfRectangle {
  const sideways = geometry.rotation % 180 !== 0;
  const x = by / (sideways ? geometry.height : geometry.width);
  const y = by / (sideways ? geometry.width : geometry.height);
  return {
    x: rect.x - x,
    y: rect.y - y,
    width: rect.width + x * 2,
    height: rect.height + y * 2,
  };
}

/** Forms and comments become page content first, or they would escape. */
export function needsFlattening(doc: PDFDocument): boolean {
  const ignored = ['Link', 'Popup'].map((key) => PDFName.of(key));
  return (
    Boolean(doc.catalog.getAcroForm()) ||
    doc.getPages().some((page) =>
      page.node
        .Annots()
        ?.asArray()
        .some((item) => {
          const annotation = doc.context.lookup(item);
          return (
            annotation instanceof PDFDict &&
            !ignored.includes(annotation.get(PDFName.of('Subtype')) as PDFName)
          );
        })
    )
  );
}

/**
 * Erases the marked content and returns a new file, or null when the user
 * declined to turn pages into pictures. Never returns unchecked bytes.
 */
export async function redactPdf(
  bytes: Uint8Array,
  marks: Mark[],
  { signal, onProgress, confirmRaster }: RedactOptions
): Promise<RedactResult | null> {
  const closers: (() => void)[] = [];
  const open = async (data: Uint8Array) => {
    const doc = await openPdfjs(data);
    closers.push(() => void doc.loadingTask.destroy());
    return doc;
  };

  try {
    const loaded = await PDFDocument.load(bytes, { updateMetadata: false });
    const geometry = loaded.getPages().map(visibleGeometry);
    const pageCount = geometry.length;
    const byPage = new Map<number, Mark[]>();
    for (const mark of marks)
      byPage.set(mark.page, [...(byPage.get(mark.page) ?? []), mark]);
    const isWhole = (page: number) =>
      byPage.get(page)?.some((mark) => mark.kind === 'page') ?? false;

    // Read, check and build, plus one step for each whole-file action.
    const markedCount = [...byPage.keys()].filter((p) => !isWhole(p)).length;
    const total = 3 + markedCount + pageCount * 2;
    let done = 0;
    const step = () => {
      done += 1;
      onProgress?.(done, total);
      signal?.throwIfAborted();
    };

    signal?.throwIfAborted();
    const engine = await abortable(getEngine(), signal);
    const original = await open(bytes);
    const flat = needsFlattening(loaded)
      ? await flattenChecked(bytes, signal)
      : { bytes, badPages: [] };
    step();

    const raster = new Set(flat.badPages.filter((page) => !isWhole(page)));
    const source = await open(flat.bytes);
    const flatDoc = await PDFDocument.load(flat.bytes, {
      updateMetadata: false,
    });
    const plans = new Map<number, PagePlan>();
    for (let page = 1; page <= pageCount; page += 1) {
      if (isWhole(page)) continue;
      const node = flatDoc.getPage(page - 1);
      const pageMarks = byPage.get(page);
      if (usesLayers(node) || (pageMarks && usesShapedPaint(node)))
        raster.add(page);
      if (!pageMarks) continue;
      const from = flat.badPages.includes(page) ? original : source;
      const chars = await getPageChars(await from.getPage(page));
      plans.set(page, planPage(page, geometry[page - 1], pageMarks, chars));
      step();
    }

    const regions: Regions = {};
    for (const { page, areas } of plans.values())
      if (!raster.has(page)) regions[page] = areas;
    const cut = Object.keys(regions).length
      ? await abortable(engine.redact(flat.bytes, regions), signal)
      : { bytes: flat.bytes, failedPages: [] };
    cut.failedPages.forEach((page) => raster.add(page));
    step();

    const clean = await PDFDocument.load(cut.bytes, {
      updateMetadata: false,
    });
    const copied = new Map<PDFRef, PDFRef>();
    clean.getPages().forEach((node, i) => {
      if (raster.has(i + 1) || isWhole(i + 1)) return;
      try {
        stripPage(node, copied);
      } catch {
        raster.add(i + 1);
      }
    });

    const erased = new Set<string>();
    const removedTexts: string[] = [];
    const erase = (chars: PageChar[], marked = new Set(chars)) => {
      removedTexts.push(
        chars.map((char) => (marked.has(char) ? char.char : '\n')).join('')
      );
      for (const { char } of marked)
        for (const one of normalizeText(char).trim()) erased.add(one);
    };
    for (const { chars, marked } of plans.values()) erase(chars, marked);
    for (let page = 1; page <= pageCount; page += 1)
      if (isWhole(page)) erase(await getPageChars(await source.getPage(page)));
    const copyable = clean
      .getPages()
      .filter((_, i) => !raster.has(i + 1) && !isWhole(i + 1));
    for (const node of pruneFonts(copyable, erased))
      raster.add(clean.getPages().indexOf(node) + 1);

    const checkedBytes = await clean.save({ updateFieldAppearances: false });
    const checked = await open(checkedBytes);
    const toCheck = [...plans.keys()].filter((page) => !raster.has(page));
    const engineChars = await abortable(
      engine.readPages(checkedBytes, toCheck),
      signal
    );
    for (let page = 1; page <= pageCount; page += 1) {
      signal?.throwIfAborted();
      if (!raster.has(page) && !isWhole(page)) {
        const plan = plans.get(page);
        const toView = (rect: PdfRectangle) =>
          PdfGeometryMapper.fromPdfRectangle(rect, geometry[page - 1]);
        const areas = plan?.areas.map(toView) ?? [];
        const near = [...(plan?.touching ?? [])].map(({ rect }) =>
          toView(rect)
        );
        const looksSame = async () =>
          !differs(
            await renderPage(source, page, { dpi: CHECK_DPI }, signal),
            await renderPage(checked, page, { dpi: CHECK_DPI }, signal),
            [...areas, ...near].map((rect) =>
              grow(rect, geometry[page - 1], NEAR_PT)
            )
          );
        const isClean = async () => {
          if (!plan) return true;
          const after = await getPageChars(await checked.getPage(page));
          if (hasTextIn(after, plan.areas)) return false;
          if (hasTextIn(engineChars.get(page) ?? [], plan.areas)) return false;
          if (!textMatches(plan.chars, after, plan.marked, plan.touching))
            return false;
          const canvas = await renderPage(
            checked,
            page,
            { dpi: FLAT_DPI },
            signal
          );
          return areas.every((area) => isFlat(canvas, area));
        };
        if (!(await isClean()) || !(await looksSame())) raster.add(page);
      }
      step();
    }

    const rasterPages = [...raster].sort((a, b) => a - b);
    if (rasterPages.length && !(await confirmRaster(rasterPages))) return null;
    signal?.throwIfAborted();

    // A new file, so that nothing unreferenced or document-wide comes along.
    const output = await PDFDocument.create({ updateMetadata: false });
    const kept = geometry
      .map((_, i) => i)
      .filter((i) => !raster.has(i + 1) && !isWhole(i + 1));
    const copies = new Map(
      (await output.copyPages(clean, kept)).map((copy, i) => [kept[i], copy])
    );
    for (let page = 1; page <= pageCount; page += 1) {
      const plan = plans.get(page);
      const pageGeometry = geometry[page - 1];
      if (isWhole(page)) {
        const sideways = pageGeometry.rotation % 180 !== 0;
        const { width, height } = pageGeometry;
        const size: [number, number] = sideways
          ? [height, width]
          : [width, height];
        drawMosaic(output.addPage(size), {
          x: 0,
          y: 0,
          width: size[0],
          height: size[1],
        });
      } else if (raster.has(page)) {
        await rasterizePage(original, page, output, (ctx, width, height) => {
          const { rotation } = pageGeometry;
          const viewWidth =
            rotation % 180 ? pageGeometry.height : pageGeometry.width;
          for (const area of plan?.areas ?? []) {
            const rect = PdfGeometryMapper.fromPdfRectangle(area, pageGeometry);
            paintMosaic(
              ctx,
              {
                x: rect.x * width,
                y: rect.y * height,
                width: rect.width * width,
                height: rect.height * height,
              },
              (BLOCK_PT * width) / viewWidth
            );
          }
        });
      } else {
        const copy = output.addPage(copies.get(page - 1));
        plan?.areas.forEach((area) => drawMosaic(copy, area));
      }
      step();
    }

    const finalBytes = await output.save({ updateFieldAppearances: false });
    await verifyResult(finalBytes, geometry, plans, signal);
    step();
    return { bytes: finalBytes, rasterPages, removedTexts };
  } finally {
    closers.forEach((close) => close());
  }
}

/** Opens the finished file again and looks for text under the marks. */
async function verifyResult(
  bytes: Uint8Array,
  geometry: PdfPageGeometry[],
  plans: Map<number, PagePlan>,
  signal?: AbortSignal
): Promise<void> {
  const pages = (await PDFDocument.load(bytes, { updateMetadata: false }))
    .getPages()
    .map(visibleGeometry);
  const viewSize = ({ width, height, rotation }: PdfPageGeometry) =>
    rotation % 180 ? [height, width] : [width, height];
  if (pages.length !== geometry.length)
    throw new RedactVerifyError('The number of pages changed.');
  pages.forEach((page, i) => {
    const expected = viewSize(geometry[i]);
    if (viewSize(page).some((side, k) => Math.abs(side - expected[k]) > 1))
      throw new RedactVerifyError(`Page ${i + 1} changed size.`);
  });

  const doc = await openPdfjs(bytes);
  try {
    const engine = await abortable(getEngine(), signal);
    const engineChars = await abortable(
      engine.readPages(bytes, [...plans.keys()]),
      signal
    );
    for (const [number, plan] of plans) {
      signal?.throwIfAborted();
      const areas = plan.areas.map((area) =>
        PdfGeometryMapper.toPdfRectangle(
          PdfGeometryMapper.fromPdfRectangle(area, plan.geometry),
          pages[number - 1]
        )
      );
      const chars = await getPageChars(await doc.getPage(number));
      if (
        hasTextIn(chars, areas) ||
        hasTextIn(engineChars.get(number) ?? [], areas)
      )
        throw new RedactVerifyError(`Page ${number} still has marked text.`);
    }
  } finally {
    void doc.loadingTask.destroy();
  }
}
