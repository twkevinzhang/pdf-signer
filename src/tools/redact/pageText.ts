import type { PDFPageProxy } from '../../core/pdfjs';
import type { PdfRectangle } from '../../domain/value-objects/PdfGeometryMapper';

export interface PageChar {
  char: string;
  /** Box around the character in PDF coordinates. */
  rect: PdfRectangle;
  /** Characters on the same visual line share a number. */
  line: number;
  /** Unit vector in which the text runs. Left to right when absent. */
  direction?: { x: number; y: number };
}

const ASCENT = 0.88;
const DESCENT = -0.12;

/** pdf.js makes a page's fonts available only once the page was drawn. */
async function loadFonts(page: PDFPageProxy): Promise<void> {
  const viewport = page.getViewport({ scale: 0.2 });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(viewport.width));
  canvas.height = Math.max(1, Math.ceil(viewport.height));
  const canvasContext = canvas.getContext('2d')!;
  await page.render({ canvas, canvasContext, viewport }).promise;
}

export async function getPageChars(page: PDFPageProxy): Promise<PageChar[]> {
  await loadFonts(page);
  const { items, styles } = await page.getTextContent({
    disableNormalization: true,
  });
  const measure = document.createElement('canvas').getContext('2d')!;
  const chars: PageChar[] = [];
  let line = 0;
  let previous: { x: number; y: number } | null = null;

  for (const item of items) {
    if (!('str' in item)) continue;
    const [a, b, c, d, e, f] = item.transform as number[];
    const size = Math.hypot(a, b) || Math.hypot(c, d) || 1;
    const along = { x: a / size, y: b / size };
    const style = styles[item.fontName];

    if (item.str) {
      if (previous) {
        const dx = e - previous.x;
        const dy = f - previous.y;
        const offset = style.vertical
          ? dx * along.x + dy * along.y
          : dy * along.x - dx * along.y;
        if (Math.abs(offset) > size * 0.6) line += 1;
      }
      previous = { x: e, y: f };
    }

    const glyphs = [...item.str];
    // Boxes in the text's own frame: [from, to] along x and y, in text units
    // where 1 is the font size for y and one point for x.
    const boxes: [number, number, number, number][] = [];
    if (style.vertical) {
      // Characters hang below the origin and are centred on it.
      const step = item.height / glyphs.length;
      const half = size / 2;
      glyphs.forEach((_, i) =>
        boxes.push([-half, half, (-step * (i + 1)) / size, (-step * i) / size])
      );
    } else {
      measure.font = `100px "${item.fontName}", ${style.fontFamily}`;
      const widths = glyphs.map((glyph) => measure.measureText(glyph).width);
      const total = widths.reduce((sum, width) => sum + width, 0) || 1;
      // Broken fonts report no height at all.
      const ascent =
        style.ascent > 0.4 && style.ascent < 1.6 ? style.ascent : ASCENT;
      const descent =
        style.descent < 0 && style.descent > -0.8 ? style.descent : DESCENT;
      let x = 0;
      for (const width of widths) {
        const next = x + (width / total) * item.width;
        boxes.push([x, next, descent, ascent]);
        x = next;
      }
    }

    glyphs.forEach((char, i) => {
      const [x1, x2, y1, y2] = boxes[i];
      const xs: number[] = [];
      const ys: number[] = [];
      for (const x of [x1, x2])
        for (const y of [y1, y2]) {
          xs.push(e + along.x * x + c * y);
          ys.push(f + along.y * x + d * y);
        }
      const left = Math.min(...xs);
      const bottom = Math.min(...ys);
      chars.push({
        char,
        line,
        direction: style.vertical ? { x: along.y, y: -along.x } : along,
        rect: {
          x: left,
          y: bottom,
          width: Math.max(...xs) - left,
          height: Math.max(...ys) - bottom,
        },
      });
    });
    if (item.hasEOL) {
      line += 1;
      previous = null;
    }
  }
  return chars;
}
