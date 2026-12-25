/** Runs inside the test page: marks text, redacts, and reports the result. */
import { differs } from '../../src/core/compareCanvas';
import { visibleGeometry } from '../../src/core/pageGeometry';
import { openPdfjs, renderPage } from '../../src/core/pdfjs';
import {
  PdfGeometryMapper,
  type NormalizedPdfRectangle,
} from '../../src/domain/value-objects/PdfGeometryMapper';
import { strokeToRects } from '../../src/tools/redact/brush';
import { findText } from '../../src/tools/redact/detect';
import { getPageChars } from '../../src/tools/redact/pageText';
import { redactPdf, type Mark } from '../../src/tools/redact/redactPdf';
import { PDFDocument } from 'pdf-lib';

export interface Job {
  file: string;
  terms?: string[];
  boxes?: { page: number; rect: NormalizedPdfRectangle }[];
  stroke?: { page: number; points: { x: number; y: number }[]; size: number };
  wholePages?: number[];
  confirm?: boolean;
  abortAt?: number;
}

export async function run(job: Job) {
  const response = await fetch(`/pdf-signer/__fixture/${job.file}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const source = await openPdfjs(bytes);
  const geometry = (await PDFDocument.load(bytes))
    .getPages()
    .map(visibleGeometry);
  const marks: Mark[] = [];
  const add = (
    page: number,
    kind: Mark['kind'],
    rects: NormalizedPdfRectangle[]
  ) => marks.push({ id: `${marks.length}`, page, kind, rects });

  for (let n = 1; n <= source.numPages; n += 1) {
    const chars = await getPageChars(await source.getPage(n));
    for (const term of job.terms ?? [])
      for (const { rects } of findText(chars, term))
        add(
          n,
          'match',
          rects.map((rect) =>
            PdfGeometryMapper.fromPdfRectangle(rect, geometry[n - 1])
          )
        );
  }
  for (const { page, rect } of job.boxes ?? []) add(page, 'box', [rect]);
  for (const page of job.wholePages ?? [])
    add(page, 'page', [{ x: 0, y: 0, width: 1, height: 1 }]);
  if (job.stroke) {
    const { page, points, size } = job.stroke;
    const view = (await source.getPage(page)).getViewport({ scale: 1 });
    add(page, 'brush', strokeToRects(points, size, view));
  }

  const asked: number[][] = [];
  const progress: [number, number][] = [];
  const controller = new AbortController();
  const result = await redactPdf(bytes, marks, {
    signal: controller.signal,
    onProgress: (done, total) => {
      progress.push([done, total]);
      if (job.abortAt !== undefined && done >= job.abortAt) controller.abort();
    },
    confirmRaster: async (pages) => {
      asked.push(pages);
      return job.confirm ?? true;
    },
  });
  if (!result) return { result: null, asked, marks: marks.length };

  const output = await openPdfjs(result.bytes);
  const texts: string[] = [];
  const changedOutside: number[] = [];
  for (let n = 1; n <= output.numPages; n += 1) {
    const chars = await getPageChars(await output.getPage(n));
    texts.push(
      chars
        .map(({ char }) => char)
        .join('')
        .normalize('NFKC')
    );
    // Neighbouring characters may go with a mark, so allow some room.
    const view = (await source.getPage(n)).getViewport({ scale: 1 });
    const [padX, padY] = [9 / view.width, 6 / view.height];
    const ignore = marks
      .filter((mark) => mark.page === n)
      .flatMap((mark) => mark.rects)
      .map((r) => ({
        x: r.x - padX,
        y: r.y - padY,
        width: r.width + padX * 2,
        height: r.height + padY * 2,
      }));
    const [a, b] = [
      await renderPage(source, n, { dpi: 100 }),
      await renderPage(output, n, { dpi: 100 }),
    ];
    if (differs(a, b, ignore)) changedOutside.push(n);
  }
  return {
    result: {
      rasterPages: result.rasterPages,
      bytes: [...result.bytes],
    },
    asked,
    marks: marks.length,
    texts,
    changedOutside,
    progress,
  };
}
