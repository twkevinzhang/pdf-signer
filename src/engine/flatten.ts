import type { PDFDocument } from 'pdf-lib';
import { abortable } from '../core/abortable';
import { differs } from '../core/compareCanvas';
import { openPdfjs, renderPage, type PDFDocumentProxy } from '../core/pdfjs';
import { getEngine } from './pdfium';

const CHECK_DPI = 100;
const RASTER_DPI = 200;

/**
 * Turns form fields and annotations into page content. `badPages` lists pages
 * that no longer look the same and must be taken from the original instead.
 */
export async function flattenChecked(
  bytes: Uint8Array,
  signal?: AbortSignal
): Promise<{ bytes: Uint8Array; badPages: number[] }> {
  const engine = await abortable(getEngine(), signal);
  const before = await openPdfjs(bytes);
  try {
    let flat: Uint8Array;
    try {
      flat = await abortable(engine.flatten(bytes), signal);
    } catch {
      signal?.throwIfAborted();
      const all = Array.from({ length: before.numPages }, (_, i) => i + 1);
      return { bytes, badPages: all };
    }
    const after = await openPdfjs(flat);
    try {
      const badPages: number[] = [];
      for (let page = 1; page <= before.numPages; page += 1) {
        const [a, b] = [
          await renderPage(before, page, { dpi: CHECK_DPI }, signal),
          await renderPage(after, page, { dpi: CHECK_DPI }, signal),
        ];
        if (differs(a, b)) badPages.push(page);
      }
      return { bytes: flat, badPages };
    } finally {
      void after.loadingTask.destroy();
    }
  } finally {
    void before.loadingTask.destroy();
  }
}

/** Adds a page to `target` as a picture, upright and at its visible size. */
export async function rasterizePage(
  source: PDFDocumentProxy,
  page: number,
  target: PDFDocument,
  paint?: (ctx: CanvasRenderingContext2D, width: number, height: number) => void
): Promise<void> {
  const canvas = await renderPage(source, page, { dpi: RASTER_DPI });
  paint?.(canvas.getContext('2d')!, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.92)
  );
  if (!blob) throw new Error('The page is too large to convert.');
  const image = await target.embedJpg(await blob.arrayBuffer());
  const { width, height } = (await source.getPage(page)).getViewport({
    scale: 1,
  });
  target
    .addPage([width, height])
    .drawImage(image, { x: 0, y: 0, width, height });
}
