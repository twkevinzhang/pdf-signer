import type {
  LocalEngine,
  PageLayout,
  PageTextSnapshot,
} from '@embedpdf/engine';
import wasmUrl from '@embedpdf/engine-runtime-wasm32/embedpdf.wasm?url';
import workerUrl from '@embedpdf/engine/workers/embedpdf-worker.js?url';
import { PDFDict, PDFDocument, PDFName } from 'pdf-lib';
import type { PdfRectangle } from '../domain/value-objects/PdfGeometryMapper';

/** Areas to erase by page number, in PDF coordinates. */
export type Regions = Record<number, PdfRectangle[]>;

export interface PdfiumEngine {
  flatten(bytes: Uint8Array): Promise<Uint8Array>;
  redact(
    bytes: Uint8Array,
    regions: Regions
  ): Promise<{ bytes: Uint8Array; failedPages: number[] }>;
  readChars(bytes: Uint8Array, page: number): Promise<EngineChar[]>;
  /** Reads several pages while opening the file only once. */
  readPages(
    bytes: Uint8Array,
    pages: number[]
  ): Promise<Map<number, EngineChar[]>>;
}

export interface EngineChar {
  char: string;
  rect: PdfRectangle;
}

export class EngineLoadError extends Error {
  constructor(options?: ErrorOptions) {
    super('The PDF engine could not be loaded.', options);
    this.name = 'EngineLoadError';
  }
}

type Library = typeof import('@embedpdf/engine');
type OpenDocument = Awaited<ReturnType<LocalEngine['open']>>;

const BLANK_PDF = `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 9 9]>>endobj
trailer<</Root 1 0 R>>`;

async function withDocument<T>(
  engine: LocalEngine,
  bytes: Uint8Array,
  work: (doc: OpenDocument, pages: PageLayout[]) => Promise<T>
): Promise<T> {
  // The worker takes ownership of the buffer it is given.
  const doc = await engine.open({ kind: 'bytes', bytes: bytes.slice() });
  try {
    return await work(doc, [...(await doc.pages.list()).pages]);
  } finally {
    await doc.close();
  }
}

/**
 * Where a character starts in the page's text. The two numberings part at the
 * anchors, because a character can stand for zero or two UTF-16 units.
 */
function textOffset(
  { charMap = [] }: PageTextSnapshot,
  character: number
): number {
  let shift = 0;
  for (const [at, offset] of charMap) {
    if (at > character) break;
    shift = offset - at;
  }
  return character + shift;
}

/**
 * Drops comments and attachments without a picture of their own. The engine
 * would draw an icon for them that the page never showed.
 */
async function withoutIcons(bytes: Uint8Array): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const icons = [PDFName.of('Text'), PDFName.of('FileAttachment')];
  let changed = false;
  for (const page of doc.getPages()) {
    const annots = page.node.Annots();
    for (let i = (annots?.size() ?? 0) - 1; i >= 0; i -= 1) {
      const annot = annots!.lookupMaybe(i, PDFDict);
      if (
        !icons.includes(annot?.get(PDFName.of('Subtype')) as PDFName) ||
        annot!.has(PDFName.of('AP'))
      )
        continue;
      annots!.remove(i);
      changed = true;
    }
  }
  return changed ? doc.save({ updateFieldAppearances: false }) : bytes;
}

/** Drops the emptied form so that no viewer offers it for editing. */
async function removeForm(bytes: Uint8Array): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  doc.catalog.delete(PDFName.of('AcroForm'));
  for (const page of doc.getPages()) {
    const annots = page.node.Annots();
    for (let i = (annots?.size() ?? 0) - 1; i >= 0; i -= 1) {
      const subtype = annots!
        .lookupMaybe(i, PDFDict)
        ?.lookup(PDFName.of('Subtype'));
      if (subtype === PDFName.of('Widget')) annots!.remove(i);
    }
  }
  return doc.save({ updateFieldAppearances: false });
}

async function readPage(
  doc: OpenDocument,
  page: PageLayout,
  library: Library
): Promise<EngineChar[]> {
  const { text } = doc.page(page.ref);
  const [snapshot, layout] = await Promise.all([text.get(), text.layout()]);
  const chars: EngineChar[] = [];
  for (let index = 0; index < snapshot.charCount; index += 1) {
    const char = snapshot.text.slice(
      textOffset(snapshot, index),
      textOffset(snapshot, index + 1)
    );
    const quad = layout.charQuad(index);
    if (!char || !quad) continue;
    const corners = Object.values(library.pdfQuadOf(quad, page.pdfCropBox));
    const xs = corners.map((point) => point.x);
    const ys = corners.map((point) => point.y);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    chars.push({
      char,
      rect: {
        x,
        y,
        width: Math.max(...xs) - x,
        height: Math.max(...ys) - y,
      },
    });
  }
  return chars;
}

function createApi(engine: LocalEngine, library: Library): PdfiumEngine {
  const readPages: PdfiumEngine['readPages'] = (bytes, wanted) =>
    withDocument(engine, bytes, async (doc, pages) => {
      const result = new Map<number, EngineChar[]>();
      for (const number of wanted)
        result.set(number, await readPage(doc, pages[number - 1], library));
      return result;
    });

  return {
    flatten: async (bytes) =>
      withDocument(engine, await withoutIcons(bytes), async (doc, pages) => {
        await doc.pages.flatten(pages.map((page) => page.ref));
        return removeForm(await doc.download({ mode: 'rewrite' }));
      }),

    redact: (bytes, regions) =>
      withDocument(engine, bytes, async (doc, pages) => {
        const failedPages: number[] = [];
        for (const [key, rects] of Object.entries(regions)) {
          if (!rects.length) continue;
          const page = pages[Number(key) - 1];
          // Applying is all or nothing, so go page by page.
          try {
            for (const { x, y, width, height } of rects)
              await doc.page(page.ref).annotations.create({
                subtype: 'redact',
                rect: library.pageBoxOf(
                  { left: x, bottom: y, right: x + width, top: y + height },
                  page.pdfCropBox
                ),
              });
            const { results } = await doc.redaction.apply({
              pages: [page.ref],
            });
            if (results[0]?.status !== 'applied') failedPages.push(Number(key));
          } catch {
            failedPages.push(Number(key));
          }
        }
        return { bytes: await doc.download({ mode: 'rewrite' }), failedPages };
      }),

    readPages,
    readChars: async (bytes, page) =>
      (await readPages(bytes, [page])).get(page) ?? [],
  };
}

async function load(): Promise<PdfiumEngine> {
  let engine: LocalEngine | undefined;
  try {
    const library = await import('@embedpdf/engine');
    engine = library.localEngine({
      worker: workerUrl,
      wasmUrl,
      encoderWorker: false,
      defaultFallbackFonts: false,
      // Signed files are only changed after the user agreed to it.
      signedDocumentPolicy: 'permit',
    });
    // The engine reports a failed download on first use only.
    const probe = new TextEncoder().encode(BLANK_PDF);
    await withDocument(engine, probe, async () => undefined);
    return createApi(engine, library);
  } catch (cause) {
    void Promise.resolve(engine?.destroy()).catch(() => undefined);
    throw new EngineLoadError({ cause });
  }
}

let loading: Promise<PdfiumEngine> | null = null;

/** Loads the engine on first use. After a failure, call again to retry. */
export function getEngine(): Promise<PdfiumEngine> {
  loading ??= load().catch((error) => {
    loading = null;
    throw error;
  });
  return loading;
}
