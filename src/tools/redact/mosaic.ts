import { PDFOperator, PDFOperatorNames, type PDFPage } from 'pdf-lib';
import type { PdfRectangle } from '../../domain/value-objects/PdfGeometryMapper';
import { BLOCK_PT } from './brush';

interface Block {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Random, never derived from what was underneath. */
  gray: number;
}

function* blocks(rect: PdfRectangle, size: number): Generator<Block> {
  // Ignore slivers left by rounding.
  const columns = Math.max(1, Math.ceil(rect.width / size - 0.01));
  const rows = Math.max(1, Math.ceil(rect.height / size - 0.01));
  for (let row = 0; row < rows; row += 1)
    for (let column = 0; column < columns; column += 1)
      yield {
        x: rect.x + (column * rect.width) / columns,
        y: rect.y + (row * rect.height) / rows,
        width: rect.width / columns,
        height: rect.height / rows,
        gray: 0.35 + Math.random() * 0.5,
      };
}

const number = (value: number) => String(Number(value.toFixed(3)));

export function drawMosaic(page: PDFPage, rect: PdfRectangle): void {
  page.pushOperators(PDFOperator.of(PDFOperatorNames.PushGraphicsState));
  // One block at a time: a full page has too many for a single call.
  for (const { x, y, width, height, gray } of blocks(rect, BLOCK_PT))
    page.pushOperators(
      PDFOperator.of(PDFOperatorNames.NonStrokingColorGray, [number(gray)]),
      PDFOperator.of(
        PDFOperatorNames.AppendRectangle,
        [x, y, width, height].map(number)
      ),
      PDFOperator.of(PDFOperatorNames.FillNonZero)
    );
  page.pushOperators(PDFOperator.of(PDFOperatorNames.PopGraphicsState));
}

/** The same mosaic on a canvas, for previews and pages kept as pictures. */
export function paintMosaic(
  ctx: CanvasRenderingContext2D,
  rect: PdfRectangle,
  blockSize: number
): void {
  for (const { x, y, width, height, gray } of blocks(rect, blockSize)) {
    ctx.fillStyle = `rgb(${Array(3)
      .fill(Math.round(gray * 255))
      .join(' ')})`;
    // Whole pixels, so that nothing shows through between two blocks.
    const left = Math.floor(x);
    const top = Math.floor(y);
    ctx.fillRect(
      left,
      top,
      Math.ceil(x + width) - left,
      Math.ceil(y + height) - top
    );
  }
}
