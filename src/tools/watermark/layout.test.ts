import { describe, expect, it } from 'vitest';
import { placements, type Anchor, type WatermarkOptions } from './layout';

const page = { width: 600, height: 800 };
const base: WatermarkOptions = {
  image: { bytes: new Uint8Array(), width: 300, height: 100 },
  widthPt: 150,
  anchor: 'mc',
  tile: false,
  opacity: 0.5,
  angle: 0,
  from: 1,
  to: 1,
  layer: 'over',
};
/** The upright box around a rectangle turned by `angle`, in points. */
function bounds(
  rect: { x: number; y: number; width: number; height: number },
  angle: number
) {
  const [w, h] = [rect.width * page.width, rect.height * page.height];
  const [cx, cy] = [rect.x * page.width + w / 2, rect.y * page.height + h / 2];
  const [cos, sin] = [Math.cos, Math.sin].map((f) =>
    Math.abs(f((angle * Math.PI) / 180))
  );
  const [bw, bh] = [w * cos + h * sin, w * sin + h * cos];
  return {
    left: cx - bw / 2,
    top: cy - bh / 2,
    right: page.width - cx - bw / 2,
    bottom: page.height - cy - bh / 2,
  };
}

describe('placements', () => {
  it.each([0, 45, -30, 90])(
    'keeps 24 pt from the edges at %i degrees',
    (angle) => {
      for (const anchor of 'tl tc tr ml mc mr bl bc br'.split(
        ' '
      ) as Anchor[]) {
        const [rect, ...more] = placements(page, { ...base, anchor, angle });
        expect(more).toEqual([]);
        expect(rect.width * page.width).toBeCloseTo(150);
        expect(rect.height * page.height).toBeCloseTo(50);
        const { left, top, right, bottom } = bounds(rect, angle);
        const [row, column] = anchor;
        if (row === 't') expect(top).toBeCloseTo(24);
        if (row === 'm') expect(top).toBeCloseTo(bottom);
        if (row === 'b') expect(bottom).toBeCloseTo(24);
        if (column === 'l') expect(left).toBeCloseTo(24);
        if (column === 'c') expect(left).toBeCloseTo(right);
        if (column === 'r') expect(right).toBeCloseTo(24);
      }
    }
  );

  it('shrinks a mark that is larger than the page', () => {
    const [rect] = placements(page, { ...base, widthPt: 5000, angle: 45 });
    const { left, top } = bounds(rect, 45);
    expect(left).toBeGreaterThanOrEqual(23.99);
    expect(top).toBeGreaterThanOrEqual(23.99);
    expect((rect.width * page.width) / (rect.height * page.height)).toBeCloseTo(
      3
    );
  });

  it.each([0, 45])(
    'covers all four corners when tiled at %i degrees',
    (angle) => {
      const rects = placements(page, { ...base, tile: true, angle });
      expect(rects.length).toBeGreaterThan(8);
      expect(rects.length).toBeLessThan(400);
      const all = rects.map((rect) => bounds(rect, angle));
      // Something reaches into the 100 pt square of every corner.
      for (const [x, y] of [
        ['left', 'top'],
        ['right', 'top'],
        ['left', 'bottom'],
        ['right', 'bottom'],
      ] as const)
        expect(all.some((b) => b[x] < 100 && b[y] < 100)).toBe(true);
    }
  );

  it('keeps the number of tiles within reason for a tiny mark', () => {
    const count = placements(page, { ...base, tile: true, widthPt: 3 }).length;
    expect(count).toBeLessThanOrEqual(2000);
  });
});
