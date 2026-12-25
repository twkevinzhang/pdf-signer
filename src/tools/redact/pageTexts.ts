import { PDFDocument } from 'pdf-lib';
import { openPdfjs, type PDFDocumentProxy } from '../../core/pdfjs';
import type {
  NormalizedPdfRectangle,
  PdfRectangle,
} from '../../domain/value-objects/PdfGeometryMapper';
import { flattenChecked } from '../../engine/flatten';
import type { TextMatch } from './detect';
import { getPageChars, type PageChar } from './pageText';
import { needsFlattening } from './redactPdf';

export interface PageText {
  chars: PageChar[];
  toView(rect: PdfRectangle): NormalizedPdfRectangle;
}

/** Reads every page, including what forms and comments show. */
export async function readPageTexts(
  bytes: Uint8Array,
  onProgress: (done: number, total: number) => void,
  signal: AbortSignal
): Promise<PageText[]> {
  const loaded = await PDFDocument.load(bytes, { updateMetadata: false });
  const source = needsFlattening(loaded)
    ? (await flattenChecked(bytes)).bytes
    : bytes;
  const doc = await openPdfjs(source);
  try {
    const pages: PageText[] = [];
    for (let number = 1; number <= doc.numPages; number += 1) {
      signal.throwIfAborted();
      const page = await doc.getPage(number);
      const view = page.getViewport({ scale: 1 });
      pages.push({
        chars: await getPageChars(page),
        toView: ({ x, y, width, height }) => {
          const [ax, ay] = view.convertToViewportPoint(x, y);
          const [bx, by] = view.convertToViewportPoint(x + width, y + height);
          return {
            x: Math.min(ax, bx) / view.width,
            y: Math.min(ay, by) / view.height,
            width: Math.abs(ax - bx) / view.width,
            height: Math.abs(ay - by) / view.height,
          };
        },
      });
      onProgress(number, doc.numPages);
    }
    return pages;
  } finally {
    void doc.loadingTask.destroy();
  }
}

export const matchKey = (page: number, { text, rects }: TextMatch) =>
  [
    page,
    text,
    ...rects.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`),
  ].join('|');

/** Whether a page shows text, typed form values included. */
export async function hasText(
  doc: PDFDocumentProxy,
  number: number
): Promise<boolean> {
  const page = await doc.getPage(number);
  const { items } = await page.getTextContent();
  if (items.some((item) => 'str' in item && item.str.trim())) return true;
  const annotations = await page.getAnnotations();
  return annotations.some(({ fieldValue }) => Boolean(fieldValue));
}
