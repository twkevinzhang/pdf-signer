import type { PDFPage } from 'pdf-lib';
import {
  PdfGeometryMapper,
  type PdfPageGeometry,
} from '../domain/value-objects/PdfGeometryMapper';

/** The part of a page viewers show: its CropBox clipped to its MediaBox. */
export function visibleGeometry(page: PDFPage): PdfPageGeometry {
  const media = page.getMediaBox();
  const crop = page.getCropBox();
  const x = Math.max(media.x, crop.x);
  const y = Math.max(media.y, crop.y);
  const width = Math.min(media.x + media.width, crop.x + crop.width) - x;
  const height = Math.min(media.y + media.height, crop.y + crop.height) - y;
  const box = width > 0 && height > 0 ? { x, y, width, height } : media;
  return {
    ...box,
    rotation: PdfGeometryMapper.normalizeRotation(page.getRotation().angle),
  };
}
