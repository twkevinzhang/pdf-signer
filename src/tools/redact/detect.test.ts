import { describe, expect, it } from 'vitest';
import { detectSensitive, findText } from './detect';
import type { PageChar } from './pageText';

/** One 10 pt wide box per character; a newline starts the next line. */
function chars(text: string): PageChar[] {
  let line = 0;
  let column = 0;
  const out: PageChar[] = [];
  for (const char of text) {
    if (char === '\n') {
      line += 1;
      column = 0;
      continue;
    }
    const rect = { x: column * 10, y: 700 - line * 20, width: 10, height: 12 };
    out.push({ char, rect, line });
    column += 1;
  }
  return out;
}

const found = (text: string) => detectSensitive(chars(text));
const kinds = (text: string) => found(text).map((match) => match.kind);

describe('findText', () => {
  it('treats look-alike radicals as the characters they stand for', () => {
    expect(findText(chars('承租⼈王⼩明'), '王小明')).toHaveLength(1);
    expect(findText(chars('⺠國⻑官'), '民國長官')).toHaveLength(1);
  });
  it('ignores spaces, width and case', () => {
    expect(findText(chars('王 小 明'), '王小明')).toHaveLength(1);
    expect(findText(chars('ＡＢＣ'), 'abc')).toHaveLength(1);
    expect(findText(chars('王小明'), '王 小明')).toHaveLength(1);
  });
  it('finds nothing for a blank query', () =>
    expect(findText(chars('任何文字'), '  ')).toEqual([]));
  it('finds every occurrence', () =>
    expect(findText(chars('王小明與王小明'), '王小明')).toHaveLength(2));
  it('returns one box per line for text that wraps', () => {
    const [match] = findText(chars('承租人王小\n明先生'), '王小明');
    expect(match.rects).toEqual([
      { x: 30, y: 700, width: 20, height: 12 },
      { x: 0, y: 680, width: 10, height: 12 },
    ]);
    expect(match.text).toBe('王小明');
  });
});

describe('detectSensitive', () => {
  it.each(['A123456789', 'A823456789', 'AB12345678', 'a123456789'])(
    'finds the ID number %s',
    (text) => expect(kinds(text)).toEqual(['id'])
  );
  it.each([
    '0912-345-678',
    '0912345678',
    '0912–345–678',
    '+886 912 345 678',
    '(02) 2345-6789',
    '02-23456789',
    '(04)7123456',
    '037-123456',
    '0836-12345',
  ])('finds the phone number %s', (text) =>
    expect(kinds(text)).toEqual(['phone'])
  );
  it('finds an email address', () =>
    expect(kinds('test@example.com')).toEqual(['email']));
  it('finds values typed in full width', () =>
    expect(kinds('Ａ１２３４５６７８９')).toEqual(['id']));
  it.each([
    'NT$16,800 2026/12/25',
    'XA123456789',
    'A1234567890',
    '統編 12345678',
    '120912345678',
  ])('leaves %s alone', (text) => expect(kinds(text)).toEqual([]));
  it('is not confused by a number ending the line above', () =>
    expect(found('合計 100\n0912345678').map((m) => m.text)).toEqual([
      '0912345678',
    ]));
  it('finds a value broken across two lines', () =>
    expect(found('證號 A12345\n6789 結尾').map((m) => m.text)).toEqual([
      'A123456789',
    ]));
  it('lists matches in reading order', () =>
    expect(kinds('0912-345-678 a@b.tw A123456789')).toEqual([
      'phone',
      'email',
      'id',
    ]));
});
