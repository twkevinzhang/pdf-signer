import { expect, it } from 'vitest';
import { outputName } from './fileName';

it.each([
  ['合約.pdf', 'sign', undefined, '合約-已簽名.pdf'],
  ['合約.PDF', 'split', '1-3', '合約-1-3.pdf'],
  ['合約.pdf', 'watermark', undefined, '合約-浮水印.pdf'],
  ['合約.pdf', 'merge', undefined, '合約-已合併.pdf'],
  ['合約', 'redact', undefined, '合約-馬賽克.pdf'],
] as const)('names %s after %s', (source, tool, detail, expected) => {
  expect(outputName(source, tool, detail)).toBe(expected);
});
