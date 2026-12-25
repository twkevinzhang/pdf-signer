import type { NormalizedPdfRectangle } from '../../domain/value-objects/PdfGeometryMapper';

/** Edge of one mosaic block in points. */
export const BLOCK_PT = 6;
const STEP_PT = 1.5;

/**
 * Converts a round brush stroke into the blocks it touches, joining
 * neighbours in a row. Points and results are fractions of the visible page.
 */
export function strokeToRects(
  points: { x: number; y: number }[],
  brushPt: number,
  viewSizePt: { width: number; height: number }
): NormalizedPdfRectangle[] {
  const { width, height } = viewSizePt;
  const columns = Math.ceil(width / BLOCK_PT);
  const lines = Math.ceil(height / BLOCK_PT);
  const radius = brushPt / 2;
  const rows = new Map<number, Set<number>>();

  const stamp = (x: number, y: number) => {
    const firstRow = Math.max(0, Math.floor((y - radius) / BLOCK_PT));
    const lastRow = Math.min(lines - 1, Math.floor((y + radius) / BLOCK_PT));
    const firstColumn = Math.max(0, Math.floor((x - radius) / BLOCK_PT));
    const lastColumn = Math.min(
      columns - 1,
      Math.floor((x + radius) / BLOCK_PT)
    );
    for (let row = firstRow; row <= lastRow; row += 1)
      for (let column = firstColumn; column <= lastColumn; column += 1) {
        const nearX = Math.min(
          Math.max(x, column * BLOCK_PT),
          (column + 1) * BLOCK_PT
        );
        const nearY = Math.min(
          Math.max(y, row * BLOCK_PT),
          (row + 1) * BLOCK_PT
        );
        if (Math.hypot(nearX - x, nearY - y) >= radius) continue;
        const cells = rows.get(row) ?? new Set<number>();
        cells.add(column);
        rows.set(row, cells);
      }
  };

  points.forEach((point, i) => {
    const from = points[Math.max(0, i - 1)];
    const [x1, y1] = [from.x * width, from.y * height];
    const [x2, y2] = [point.x * width, point.y * height];
    // Pointer events can be far apart, so walk the line between them.
    const steps = Math.max(
      1,
      Math.ceil(Math.hypot(x2 - x1, y2 - y1) / STEP_PT)
    );
    for (let step = 1; step <= steps; step += 1)
      stamp(x1 + ((x2 - x1) * step) / steps, y1 + ((y2 - y1) * step) / steps);
  });

  const rects: NormalizedPdfRectangle[] = [];
  for (const [row, cells] of rows) {
    const sorted = [...cells].sort((a, b) => a - b);
    let start = sorted[0];
    sorted.forEach((column, i) => {
      if (sorted[i + 1] === column + 1) return;
      const left = (start * BLOCK_PT) / width;
      const top = (row * BLOCK_PT) / height;
      rects.push({
        x: left,
        y: top,
        width: Math.min(1, ((column + 1) * BLOCK_PT) / width) - left,
        height: Math.min(1, ((row + 1) * BLOCK_PT) / height) - top,
      });
      start = sorted[i + 1];
    });
  }
  return rects;
}
