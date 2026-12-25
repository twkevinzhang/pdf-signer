import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const assets = `${import.meta.env.BASE_URL}pdfjs/`;

export type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';

export function openPdfjs(bytes: Uint8Array): Promise<pdfjs.PDFDocumentProxy> {
  return pdfjs.getDocument({
    // pdf.js transfers the buffer to its worker, which would empty the caller's.
    data: bytes.slice(),
    cMapUrl: `${assets}cmaps/`,
    standardFontDataUrl: `${assets}standard_fonts/`,
    wasmUrl: `${assets}wasm/`,
    iccUrl: `${assets}iccs/`,
    useSystemFonts: true,
  }).promise;
}

export async function renderPage(
  doc: pdfjs.PDFDocumentProxy,
  pageNumber: number,
  opts: { dpi: number } | { width: number },
  signal?: AbortSignal
): Promise<HTMLCanvasElement> {
  signal?.throwIfAborted();
  const page = await doc.getPage(pageNumber);
  signal?.throwIfAborted();
  const base = page.getViewport({ scale: 1 });
  const scale = 'dpi' in opts ? opts.dpi / 72 : opts.width / base.width;
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const canvasContext = canvas.getContext('2d', { willReadFrequently: true });
  if (!canvasContext) throw new Error('Canvas is unavailable.');

  const task = page.render({ canvas, canvasContext, viewport });
  const cancel = () => task.cancel();
  signal?.addEventListener('abort', cancel, { once: true });
  try {
    await task.promise;
  } catch (error) {
    signal?.throwIfAborted();
    throw error;
  } finally {
    signal?.removeEventListener('abort', cancel);
  }
  return canvas;
}
