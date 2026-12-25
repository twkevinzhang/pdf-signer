import { PDFDocument } from 'pdf-lib';
import { detachPages } from '../../core/copyablePages';

/** Makes one file per group of page numbers. */
export async function splitPdf(
  bytes: Uint8Array,
  groups: number[][]
): Promise<Uint8Array[]> {
  const source = await PDFDocument.load(bytes, { updateMetadata: false });
  detachPages(source);
  const parts: Uint8Array[] = [];
  for (const group of groups) {
    const part = await PDFDocument.create();
    const pages = await part.copyPages(
      source,
      group.map((page) => page - 1)
    );
    pages.forEach((page) => part.addPage(page));
    parts.push(await part.save());
  }
  return parts;
}
