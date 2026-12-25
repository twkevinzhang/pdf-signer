import { PDFDocument, type PDFImage } from 'pdf-lib';
import { drawImageUpright } from '../../core/drawImageUpright';
import type { PngImage } from '../../core/image';
import type { NormalizedPdfRectangle } from '../../domain/value-objects/PdfGeometryMapper';

export interface Stamp {
  id: string;
  page: number;
  rect: NormalizedPdfRectangle;
  image: PngImage;
}

export async function applyStamps(
  bytes: Uint8Array,
  stamps: Stamp[]
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const embedded = new Map<PngImage, PDFImage>();
  for (const { page, rect, image } of stamps) {
    let picture = embedded.get(image);
    if (!picture) {
      picture = await doc.embedPng(image.bytes);
      embedded.set(image, picture);
    }
    drawImageUpright(doc.getPage(page - 1), picture, rect);
  }
  return doc.save({ updateFieldAppearances: false });
}
