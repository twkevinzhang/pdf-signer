import type { PngImage } from '../../core/image';
import type { NormalizedPdfRectangle } from '../../domain/value-objects/PdfGeometryMapper';

/** Top, middle or bottom, then left, centre or right. */
export type Anchor =
  | 'tl'
  | 'tc'
  | 'tr'
  | 'ml'
  | 'mc'
  | 'mr'
  | 'bl'
  | 'bc'
  | 'br';

export interface WatermarkOptions {
  image: PngImage;
  widthPt: number;
  anchor: Anchor;
  tile: boolean;
  opacity: number;
  /** Degrees, counterclockwise. */
  angle: number;
  from: number;
  to: number;
  layer: 'over' | 'under';
}

const MARGIN_PT = 24;
const GAP_PT = 48;
const MAX_TILES = 600;

/**
 * Where the mark goes on a page, before it is turned around its centre. The
 * preview and the exported file both use this.
 */
export function placements(
  page: { width: number; height: number },
  { image, widthPt, anchor, tile, angle }: WatermarkOptions
): NormalizedPdfRectangle[] {
  const radians = (angle * Math.PI) / 180;
  const [cos, sin] = [Math.abs(Math.cos(radians)), Math.abs(Math.sin(radians))];
  const heightPt = (widthPt * image.height) / image.width;
  // The upright box around the turned mark is what has to fit.
  const boxWidth = widthPt * cos + heightPt * sin;
  const boxHeight = widthPt * sin + heightPt * cos;
  const fit = Math.min(
    1,
    Math.max(1, page.width - MARGIN_PT * 2) / boxWidth,
    Math.max(1, page.height - MARGIN_PT * 2) / boxHeight
  );
  const half = { x: (boxWidth * fit) / 2, y: (boxHeight * fit) / 2 };
  const at = (x: number, y: number): NormalizedPdfRectangle => ({
    x: (x - (widthPt * fit) / 2) / page.width,
    y: (y - (heightPt * fit) / 2) / page.height,
    width: (widthPt * fit) / page.width,
    height: (heightPt * fit) / page.height,
  });
  const centre = { x: page.width / 2, y: page.height / 2 };

  if (!tile) {
    const [row, column] = anchor;
    const x = { l: MARGIN_PT + half.x, r: page.width - MARGIN_PT - half.x };
    const y = { t: MARGIN_PT + half.y, b: page.height - MARGIN_PT - half.y };
    return [
      at(
        x[column as keyof typeof x] ?? centre.x,
        y[row as keyof typeof y] ?? centre.y
      ),
    ];
  }

  let gap = GAP_PT;
  for (;;) {
    const step = { x: half.x * 2 + gap, y: half.y * 2 + gap };
    // Marks cut off by an edge count, those entirely outside do not.
    const columns = Math.floor((centre.x + half.x) / step.x);
    const rows = Math.floor((centre.y + half.y) / step.y);
    if ((columns * 2 + 1) * (rows * 2 + 1) <= MAX_TILES) {
      const rects: NormalizedPdfRectangle[] = [];
      for (let row = -rows; row <= rows; row += 1)
        for (let column = -columns; column <= columns; column += 1)
          rects.push(at(centre.x + column * step.x, centre.y + row * step.y));
      return rects;
    }
    gap *= 1.5;
  }
}
