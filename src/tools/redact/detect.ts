import { normalizeText } from '../../core/normalizeText';
import type { PdfRectangle } from '../../domain/value-objects/PdfGeometryMapper';
import type { PageChar } from './pageText';

export type MatchKind = 'search' | 'id' | 'phone' | 'email';

export interface TextMatch {
  kind: MatchKind;
  text: string;
  /** One box per line the match touches. */
  rects: PdfRectangle[];
}

/** Comparable text in which every position points back to a character. */
function index(
  chars: PageChar[],
  { spaces, breaks }: { spaces: boolean; breaks: boolean }
) {
  let text = '';
  const source: number[] = [];
  const add = (value: string, from: number) => {
    text += value;
    for (let i = 0; i < value.length; i += 1) source.push(from);
  };
  chars.forEach(({ char, line }, i) => {
    if (breaks && i && line !== chars[i - 1].line) add('\n', -1);
    const value = normalizeText(char);
    if (value.trim()) add(value.replace(/\s/g, ''), i);
    else if (spaces) add(' ', -1);
  });
  return { text, source };
}

function toMatch(
  kind: MatchKind,
  chars: PageChar[],
  positions: number[]
): TextMatch {
  const used = [...new Set(positions.filter((i) => i >= 0))];
  const lines = new Map<number, PdfRectangle>();
  for (const i of used) {
    const { rect, line } = chars[i];
    const box = lines.get(line);
    if (!box) {
      lines.set(line, { ...rect });
      continue;
    }
    const right = Math.max(box.x + box.width, rect.x + rect.width);
    const top = Math.max(box.y + box.height, rect.y + rect.height);
    box.x = Math.min(box.x, rect.x);
    box.y = Math.min(box.y, rect.y);
    box.width = right - box.x;
    box.height = top - box.y;
  }
  return {
    kind,
    text: used
      .map((i) => chars[i].char)
      .join('')
      .normalize('NFKC'),
    rects: [...lines.values()],
  };
}

export function findText(chars: PageChar[], query: string): TextMatch[] {
  const wanted = normalizeText(query).replace(/\s/g, '');
  if (!wanted) return [];
  const { text, source } = index(chars, { spaces: false, breaks: false });
  const matches: TextMatch[] = [];
  for (
    let at = text.indexOf(wanted);
    at >= 0;
    at = text.indexOf(wanted, at + wanted.length)
  )
    matches.push(
      toMatch('search', chars, source.slice(at, at + wanted.length))
    );
  return matches;
}

const DASH = '[-‐‑‒–—−.]';
// Digits may be spaced or grouped, as in "0912-345-678".
const GAP = `(?: ?${DASH}? ?)`;

const PATTERNS: [MatchKind, RegExp, ((text: string) => boolean)?][] = [
  ['email', /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+/g],
  ['id', /(?<![a-z0-9])[a-z] ?[1289a-d](?: ?\d){8}(?![a-z0-9])/g],
  [
    'phone',
    new RegExp(
      `(?<![a-z0-9])(?:\\+?886${GAP}\\(?0?|\\(?0)[2-9](?:${GAP}\\)?${GAP}\\d){7,8}(?![a-z0-9])`,
      'g'
    ),
    (text) => {
      const digits = text.replace(/\D/g, '').replace(/^8860?/, '0');
      return digits[1] === '9'
        ? digits.length === 10
        : digits.length === 9 || digits.length === 10;
    },
  ],
];

export function detectSensitive(chars: PageChar[]): TextMatch[] {
  const taken = new Set<number>();
  const found: { first: number; match: TextMatch }[] = [];

  const scan = (
    { text, source }: { text: string; source: number[] },
    accept: (positions: number[]) => boolean
  ) => {
    for (const [kind, pattern, valid] of PATTERNS)
      for (const hit of text.matchAll(pattern)) {
        if (valid && !valid(hit[0])) continue;
        const positions = source
          .slice(hit.index, hit.index + hit[0].length)
          .filter((i) => i >= 0);
        if (positions.some((i) => taken.has(i)) || !accept(positions)) continue;
        positions.forEach((i) => taken.add(i));
        found.push({
          first: positions[0],
          match: toMatch(kind, chars, positions),
        });
      }
  };

  scan(index(chars, { spaces: true, breaks: true }), () => true);
  // Second look without line breaks, for values that wrap.
  scan(
    index(chars, { spaces: true, breaks: false }),
    (positions) =>
      chars[positions[0]].line !== chars[positions[positions.length - 1]].line
  );
  return found.sort((a, b) => a.first - b.first).map(({ match }) => match);
}
