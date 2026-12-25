import type { NormalizedPdfRectangle } from '../domain/value-objects/PdfGeometryMapper';

const THRESHOLD = 48;
const REACH = 2;
const CELL = 16;
const CELL_LIMIT = 6;

/**
 * Whether two renderings of a page show different content. A pixel counts only
 * when nothing similar lies within two pixels of it on the other side, so
 * different edge smoothing is ignored while a single lost character is not.
 */
export function differs(
  a: HTMLCanvasElement,
  b: HTMLCanvasElement,
  ignore: NormalizedPdfRectangle[] = []
): boolean {
  const { width, height } = a;
  if (b.width !== width || b.height !== height) return true;
  const read = (canvas: HTMLCanvasElement) =>
    canvas
      .getContext('2d', { willReadFrequently: true })!
      .getImageData(0, 0, width, height).data;
  const first = read(a);
  const second = read(b);

  const skipped = new Uint8Array(width * height);
  for (const rect of ignore) {
    const left = Math.max(0, Math.floor(rect.x * width));
    const right = Math.min(width, Math.ceil((rect.x + rect.width) * width));
    const bottom = Math.min(height, Math.ceil((rect.y + rect.height) * height));
    for (let y = Math.max(0, Math.floor(rect.y * height)); y < bottom; y += 1)
      if (right > left) skipped.fill(1, y * width + left, y * width + right);
  }

  const unmatched = (
    from: Uint8ClampedArray,
    to: Uint8ClampedArray,
    x: number,
    y: number,
    channel: number
  ) => {
    const value = from[(y * width + x) * 4 + channel];
    let low = 255;
    let high = 0;
    const yEnd = Math.min(height - 1, y + REACH);
    const xEnd = Math.min(width - 1, x + REACH);
    for (let v = Math.max(0, y - REACH); v <= yEnd; v += 1)
      for (let u = Math.max(0, x - REACH); u <= xEnd; u += 1) {
        const near = to[(v * width + u) * 4 + channel];
        if (near < low) low = near;
        if (near > high) high = near;
      }
    return value < low - THRESHOLD || value > high + THRESHOLD;
  };

  const columns = Math.ceil(width / CELL);
  const cells = new Uint16Array(columns * Math.ceil(height / CELL));
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) {
      const pixel = y * width + x;
      if (skipped[pixel]) continue;
      for (let channel = 0; channel < 3; channel += 1) {
        const at = pixel * 4 + channel;
        if (Math.abs(first[at] - second[at]) <= THRESHOLD) continue;
        if (
          unmatched(first, second, x, y, channel) ||
          unmatched(second, first, x, y, channel)
        ) {
          const cell =
            Math.floor(y / CELL) * columns + Math.floor(x / CELL);
          cells[cell] += 1;
          if (cells[cell] >= CELL_LIMIT) return true;
          break;
        }
      }
    }
  return false;
}
