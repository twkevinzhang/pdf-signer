import { describe, expect, it } from 'vitest';
import type { NormalizedPdfRectangle } from '../../domain/value-objects/PdfGeometryMapper';
import { strokeToRects } from './brush';

const size = { width: 600, height: 600 };
const covers = (
  rects: NormalizedPdfRectangle[],
  point: { x: number; y: number }
) =>
  rects.some(
    (r) =>
      point.x >= r.x &&
      point.x <= r.x + r.width &&
      point.y >= r.y &&
      point.y <= r.y + r.height
  );

describe('strokeToRects', () => {
  it('counts a single tap as a stroke', () => {
    const dot = strokeToRects([{ x: 0.5, y: 0.5 }], 12, size);
    expect(covers(dot, { x: 0.5, y: 0.5 })).toBe(true);
    expect(covers(dot, { x: 0.53, y: 0.5 })).toBe(false);
  });
  it('stays connected when the pointer moves fast', () => {
    const line = strokeToRects(
      [
        { x: 0.1, y: 0.1 },
        { x: 0.9, y: 0.9 },
      ],
      12,
      size
    );
    for (let t = 0.1; t <= 0.9; t += 0.01)
      expect(covers(line, { x: t, y: t })).toBe(true);
    expect(covers(line, { x: 0.9, y: 0.1 })).toBe(false);
  });
  it('never leaves the page', () => {
    for (const at of [0, 1])
      for (const r of strokeToRects([{ x: at, y: at }], 48, size)) {
        expect(r.x).toBeGreaterThanOrEqual(0);
        expect(r.y).toBeGreaterThanOrEqual(0);
        expect(r.x + r.width).toBeLessThanOrEqual(1 + 1e-9);
        expect(r.y + r.height).toBeLessThanOrEqual(1 + 1e-9);
      }
  });
  it('covers a wider path with a bigger brush', () => {
    const at = [{ x: 0.5, y: 0.5 }];
    const edge = { x: 0.5 + 20 / 600, y: 0.5 };
    expect(covers(strokeToRects(at, 24, size), edge)).toBe(false);
    expect(covers(strokeToRects(at, 48, size), edge)).toBe(true);
  });
  it('uses one box per row for a straight stroke', () =>
    expect(
      strokeToRects(
        [
          { x: 0.2, y: 0.5 },
          { x: 0.8, y: 0.5 },
        ],
        12,
        size
      ).length
    ).toBeLessThanOrEqual(3));
});
