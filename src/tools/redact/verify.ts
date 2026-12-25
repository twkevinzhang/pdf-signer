import type {
  NormalizedPdfRectangle,
  PdfRectangle,
} from '../../domain/value-objects/PdfGeometryMapper';
import { normalizeText } from '../../core/normalizeText';
import type { PageChar } from './pageText';

const isVisible = (char: string) => Boolean(char.trim());

/** Whether a visible character is centred in one of the areas. */
export function hasTextIn(
  chars: { char: string; rect: PdfRectangle }[],
  areas: PdfRectangle[]
): boolean {
  return chars.some(({ char, rect }) => {
    if (!isVisible(char)) return false;
    const x = rect.x + rect.width / 2;
    const y = rect.y + rect.height / 2;
    return areas.some(
      (area) =>
        x > area.x &&
        x < area.x + area.width &&
        y > area.y &&
        y < area.y + area.height
    );
  });
}

function count(chars: PageChar[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const { char } of chars) {
    if (!isVisible(char)) continue;
    const key = normalizeText(char);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/**
 * Compares the page's characters before and after by number, which holds even
 * where their positions were misread: everything marked must be gone, and
 * nothing else may be missing except characters touching a mark.
 */
export function textMatches(
  before: PageChar[],
  after: PageChar[],
  marked: Set<PageChar>,
  touching: Set<PageChar>
): boolean {
  const all = count(before);
  const removed = count([...marked]);
  const optional = count([...touching]);
  const left = count(after);
  for (const key of new Set([...all.keys(), ...left.keys()])) {
    const most = (all.get(key) ?? 0) - (removed.get(key) ?? 0);
    const least = most - (optional.get(key) ?? 0);
    const now = left.get(key) ?? 0;
    if (now > most || now < least) return false;
  }
  return true;
}

const TOLERANCE = 24;

/** Whether an erased area shows one flat colour, so nothing was left behind. */
export function isFlat(
  canvas: HTMLCanvasElement,
  area: NormalizedPdfRectangle
): boolean {
  // Leave out the edge, which blends with the surroundings.
  const x = Math.ceil(area.x * canvas.width) + 1;
  const y = Math.ceil(area.y * canvas.height) + 1;
  const width = Math.floor((area.x + area.width) * canvas.width) - 1 - x;
  const height = Math.floor((area.y + area.height) * canvas.height) - 1 - y;
  if (width < 1 || height < 1) return true;
  const { data } = canvas
    .getContext('2d', { willReadFrequently: true })!
    .getImageData(x, y, width, height);
  for (let i = 0; i < data.length; i += 1)
    if (Math.abs(data[i] - data[i % 4]) > TOLERANCE) return false;
  return true;
}
