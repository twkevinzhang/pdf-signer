import { expect, it } from 'vitest';
import { everyN, fileNames, parseRange } from './ranges';

it('reads a range or a single page', () => {
  expect(parseRange('2-4', 5)).toEqual({ from: 2, to: 4 });
  expect(parseRange('３', 5)).toEqual({ from: 3, to: 3 });
  expect(parseRange(' 1 – 5 ', 5)).toEqual({ from: 1, to: 5 });
});

it.each(['5-3', '0', '1-6', 'a', '', '1-', '1-2-3', '1,2'])(
  'rejects %j',
  (bad) => expect(parseRange(bad, 5)).toBeNull()
);

it('cuts every N pages and leaves the rest in the last part', () => {
  expect(everyN(5, 2)).toEqual([
    { from: 1, to: 2 },
    { from: 3, to: 4 },
    { from: 5, to: 5 },
  ]);
  expect(everyN(3, 9)).toEqual([{ from: 1, to: 3 }]);
});

it('names parts after their pages and numbers repeats', () => {
  expect(
    fileNames('合約.pdf', [
      { from: 1, to: 2 },
      { from: 3, to: 3 },
      { from: 1, to: 2 },
      { from: 1, to: 2 },
    ])
  ).toEqual(['合約-1-2.pdf', '合約-3.pdf', '合約-1-2-2.pdf', '合約-1-2-3.pdf']);
});

it('never gives two parts the same name', () => {
  const names = fileNames('a.pdf', [
    { from: 1, to: 1 },
    { from: 1, to: 1 },
    { from: 1, to: 2 },
  ]);
  expect(new Set(names).size).toBe(3);
});
