import {
  PDFDict,
  PDFName,
  PDFStream,
  type PDFObject,
  type PDFPage,
} from 'pdf-lib';
import { pageContents, streamText } from '../../core/pageContent';

type Token =
  | { type: 'string'; value: number[] }
  | { type: 'name' | 'word'; value: string };

const SPACE = /[\s\0]/;
const DELIMITER = /[\s\0()<>[\]{}/%]/;
const ESCAPES: Record<string, number> = { n: 10, r: 13, t: 9, b: 8, f: 12 };

/** Splits a content stream into the parts that matter for reading text. */
export function* tokenize(content: string): Generator<Token> {
  let at = 0;
  while (at < content.length) {
    const char = content[at];
    if (SPACE.test(char) || '[]{}'.includes(char)) {
      at += 1;
    } else if (char === '%') {
      while (at < content.length && !'\r\n'.includes(content[at])) at += 1;
    } else if (char === '(') {
      const value: number[] = [];
      let depth = 1;
      at += 1;
      while (at < content.length) {
        const next = content[at];
        at += 1;
        if (next === '\\') {
          const octal = /^[0-7]{1,3}/.exec(content.slice(at, at + 3));
          if (octal) {
            value.push(parseInt(octal[0], 8) & 255);
            at += octal[0].length;
          } else if (content[at] === '\r' || content[at] === '\n') {
            at += content.startsWith('\r\n', at) ? 2 : 1;
          } else {
            value.push(ESCAPES[content[at]] ?? content.charCodeAt(at));
            at += 1;
          }
          continue;
        }
        if (next === '(') depth += 1;
        if (next === ')') depth -= 1;
        if (!depth) break;
        value.push(next.charCodeAt(0));
      }
      yield { type: 'string', value };
    } else if (content.startsWith('<<', at) || content.startsWith('>>', at)) {
      at += 2;
    } else if (char === '<') {
      const end = content.indexOf('>', at);
      const hex = content
        .slice(at + 1, end < 0 ? undefined : end)
        .replace(/[^0-9A-Fa-f]/g, '');
      yield {
        type: 'string',
        value: (hex.match(/..?/g) ?? []).map((pair) =>
          parseInt(pair.padEnd(2, '0'), 16)
        ),
      };
      at = end < 0 ? content.length : end + 1;
    } else if (char === '/') {
      let end = at + 1;
      while (end < content.length && !DELIMITER.test(content[end])) end += 1;
      yield { type: 'name', value: content.slice(at + 1, end) };
      at = end;
    } else if (char === '>' || char === ')') {
      at += 1;
    } else {
      let end = at;
      while (end < content.length && !DELIMITER.test(content[end])) end += 1;
      const value = content.slice(at, end);
      at = end;
      if (value === 'ID') {
        // The bytes of an inline picture can look like anything.
        const close = /[\s\0]EI(?=[\s\0]|$)/.exec(content.slice(at));
        at = close ? at + close.index + close[0].length : content.length;
      }
      yield { type: 'word', value };
    }
  }
}

export type FontUse = Map<PDFDict, Set<number>>;

export const isComposite = (font: PDFDict) =>
  font.get(PDFName.of('Subtype')) === PDFName.of('Type0');

/** Which character codes of which fonts the pages draw. */
export function collectFontUse(pages: PDFPage[]): FontUse {
  const use: FontUse = new Map();
  const visited = new Set<PDFObject>();

  const read = (
    content: string,
    resources: PDFDict | undefined,
    inherited: PDFDict | undefined
  ) => {
    const find = (kind: string, key: string) => {
      const entries = resources?.lookup(PDFName.of(kind));
      return entries instanceof PDFDict
        ? entries.lookup(PDFName.of(key))
        : undefined;
    };
    const nested = (object: PDFObject | undefined, font?: PDFDict) => {
      if (!(object instanceof PDFStream) || visited.has(object)) return;
      const isForm =
        object.dict.get(PDFName.of('Subtype')) === PDFName.of('Form');
      if (!isForm && !object.dict.has(PDFName.of('PatternType'))) return;
      visited.add(object);
      const own = object.dict.lookup(PDFName.of('Resources'));
      read(streamText(object), own instanceof PDFDict ? own : resources, font);
    };

    let font = inherited;
    let name = '';
    let strings: number[][] = [];
    const saved: (PDFDict | undefined)[] = [];
    for (const token of tokenize(content)) {
      if (token.type === 'name') {
        name = token.value;
        continue;
      }
      if (token.type === 'string') {
        strings.push(token.value);
        continue;
      }
      const word = token.value;
      if (/^[-+.\d]/.test(word)) continue;
      if (word === 'q') saved.push(font);
      else if (word === 'Q') font = saved.pop() ?? font;
      else if (word === 'Tf') {
        const next = find('Font', name);
        font = next instanceof PDFDict ? next : undefined;
        if (font && !use.has(font)) use.set(font, new Set());
      } else if (['Tj', 'TJ', "'", '"'].includes(word) && font) {
        const codes = use.get(font)!;
        const size = isComposite(font) ? 2 : 1;
        for (const bytes of strings)
          for (let i = 0; i + size <= bytes.length; i += size)
            codes.add(size === 2 ? bytes[i] * 256 + bytes[i + 1] : bytes[i]);
      } else if (word === 'Do') nested(find('XObject', name), font);
      else if (/^sc|^SC/.test(word) && name) nested(find('Pattern', name));
      else if (word === 'gs') {
        const state = find('ExtGState', name);
        const mask =
          state instanceof PDFDict && state.lookup(PDFName.of('SMask'));
        if (mask instanceof PDFDict) nested(mask.lookup(PDFName.of('G')));
      }
      name = '';
      strings = [];
    }
  };

  for (const page of pages)
    read(pageContents(page), page.node.Resources(), undefined);
  return use;
}
