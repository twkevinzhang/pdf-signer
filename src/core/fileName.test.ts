import { expect, it } from 'vitest';
import { outputName, redactedName } from './fileName';

it.each([
  ['合約.pdf', 'sign', undefined, '合約-已簽名.pdf'],
  ['合約.PDF', 'split', '1-3', '合約-1-3.pdf'],
  ['合約.pdf', 'watermark', undefined, '合約-浮水印.pdf'],
  ['合約.pdf', 'merge', undefined, '合約-已合併.pdf'],
  ['合約', 'redact', undefined, '合約-馬賽克.pdf'],
] as const)('names %s after %s', (source, tool, detail, expected) => {
  expect(outputName(source, tool, detail)).toBe(expected);
});

it.each([
  ['合約.pdf', ['A123456789'], '合約-馬賽克.pdf'],
  ['王小明-合約.pdf', ['王小明'], '已馬賽克.pdf'],
  // Compatibility forms and a mark that covers more than the name itself.
  ['ＡBC-合約.pdf', ['abc'], '已馬賽克.pdf'],
  ['王小明合約.pdf', ['承租人王小明\n身分證'], '已馬賽克.pdf'],
  ['lease-A123456789.pdf', ['ID:A123456789'], '已馬賽克.pdf'],
  ['lease.pdf', ['phase'], 'lease-馬賽克.pdf'],
] as const)('names %s without %j', (source, removed, expected) => {
  expect(redactedName(source, [...removed])).toBe(expected);
});
