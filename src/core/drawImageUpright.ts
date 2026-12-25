import { degrees, type PDFImage, type PDFPage } from 'pdf-lib';
import {
  PdfGeometryMapper,
  type NormalizedPdfRectangle,
} from '../domain/value-objects/PdfGeometryMapper';
import { visibleGeometry } from './pageGeometry';

/**
 * Draws an image that looks upright on a page of any rotation. `angle` turns
 * it counterclockwise around its centre.
 */
export function drawImageUpright(
  page: PDFPage,
  image: PDFImage,
  rect: NormalizedPdfRectangle,
  { opacity = 1, angle = 0 }: { opacity?: number; angle?: number } = {}
): void {
  const geometry = visibleGeometry(page);
  const area = PdfGeometryMapper.toPdfRectangle(rect, geometry);
  const sideways = geometry.rotation % 180 !== 0;
  const width = sideways ? area.height : area.width;
  const height = sideways ? area.width : area.height;

  const turn = geometry.rotation + angle;
  const radians = (turn * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  page.drawImage(image, {
    x: area.x + area.width / 2 - (cos * width - sin * height) / 2,
    y: area.y + area.height / 2 - (sin * width + cos * height) / 2,
    width,
    height,
    rotate: degrees(turn),
    opacity,
  });
}
