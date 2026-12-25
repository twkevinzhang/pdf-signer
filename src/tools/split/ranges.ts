import { outputName } from '../../core/fileName';

export interface PageRange {
  from: number;
  to: number;
}

/** Reads "3" or "2-4". Null when it is not a range of existing pages. */
export function parseRange(input: string, pageCount: number): PageRange | null {
  const match = /^(\d+)(?:[-‐‑‒–—−~](\d+))?$/.exec(
    input.normalize('NFKC').replace(/\s/g, '')
  );
  if (!match) return null;
  const from = Number(match[1]);
  const to = Number(match[2] ?? match[1]);
  return from >= 1 && from <= to && to <= pageCount ? { from, to } : null;
}

export function everyN(pageCount: number, n: number): PageRange[] {
  const ranges: PageRange[] = [];
  for (let from = 1; from <= pageCount; from += n)
    ranges.push({ from, to: Math.min(from + n - 1, pageCount) });
  return ranges;
}

export const pagesOf = ({ from, to }: PageRange): number[] =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

export function fileNames(source: string, ranges: PageRange[]): string[] {
  const names: string[] = [];
  // Plain names come first, so that no numbered repeat can take one of them.
  const label = ({ from, to }: PageRange) =>
    from === to ? `${from}` : `${from}-${to}`;
  const taken = new Set(ranges.map(label));
  const seen = new Set<string>();
  for (const range of ranges) {
    const plain = label(range);
    let name = plain;
    for (
      let i = 2;
      seen.has(name) || (name !== plain && taken.has(name));
      i += 1
    )
      name = `${plain}-${i}`;
    seen.add(name);
    names.push(outputName(source, 'split', name));
  }
  return names;
}
