import { createHash } from 'node:crypto';
import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFRawStream,
  PDFString,
  type PDFObject,
} from 'pdf-lib';
import { normalizeText } from '../../src/tools/redact/detect';

const compact = (text: string) => normalizeText(text).replace(/\s/g, '');

function utf16(bytes: number[]): string {
  let text = '';
  for (let i = 0; i + 1 < bytes.length; i += 2)
    text += String.fromCharCode(bytes[i] * 256 + bytes[i + 1]);
  return text.replace(/^\ufeff/, '');
}

/** Every string of a content stream, as bytes, in order. */
function strings(content: string): number[][] {
  const out: number[][] = [];
  const token =
    /<<|>>|<([0-9A-Fa-f\s]*)>|\(((?:[^\\()]|\\[\s\S]|\((?:[^\\()]|\\[\s\S])*\))*)\)/g;
  for (const match of content.matchAll(token)) {
    if (match[1] !== undefined) {
      const hex = match[1].replace(/\s/g, '');
      out.push(
        (hex.match(/.{1,2}/g) ?? []).map((pair) =>
          parseInt(pair.padEnd(2, '0'), 16)
        )
      );
    } else if (match[2] !== undefined) {
      out.push([...PDFString.of(match[2]).asBytes()]);
    }
  }
  return out;
}

type CMap = { width: number; map: Map<number, string> };

function readCMap(text: string): CMap {
  const map = new Map<number, string>();
  const parse = (hex: string) => parseInt(hex, 16);
  const toText = (hex: string) =>
    utf16((hex.match(/../g) ?? []).map((pair) => parseInt(pair, 16)));
  let width = 2;
  for (const [, body] of text.matchAll(/beginbfchar([\s\S]*?)endbfchar/g))
    for (const [, from, to] of body.matchAll(
      /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g
    )) {
      width = from.length / 2;
      map.set(parse(from), toText(to));
    }
  for (const [, body] of text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g))
    for (const [, from, to, single, list] of body.matchAll(
      /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(?:<([0-9A-Fa-f]+)>|\[([^\]]*)\])/g
    )) {
      width = from.length / 2;
      const items = list?.match(/[0-9A-Fa-f]+/g);
      for (let code = parse(from); code <= parse(to); code += 1) {
        const step = code - parse(from);
        if (items) map.set(code, toText(items[step] ?? ''));
        else {
          const base = toText(single);
          map.set(
            code,
            base.slice(0, -1) +
              String.fromCharCode(base.charCodeAt(base.length - 1) + step)
          );
        }
      }
    }
  return { width, map };
}

async function scan(bytes: Uint8Array) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const contents: string[] = [];
  const cmaps: CMap[] = [];
  const texts: string[] = [];
  const images = new Set<string>();

  const visit = (object: PDFObject) => {
    if (object instanceof PDFString || object instanceof PDFHexString) {
      texts.push(object.decodeText());
    } else if (object instanceof PDFArray) {
      object.asArray().forEach(visit);
    } else if (object instanceof PDFDict) {
      object.values().forEach(visit);
    } else if (object instanceof PDFRawStream) {
      visit(object.dict);
      if (object.dict.get(PDFName.of('Subtype')) === PDFName.of('Image'))
        images.add(createHash('sha256').update(object.contents).digest('hex'));
      let data: Uint8Array;
      try {
        data = decodePDFRawStream(object).decode();
      } catch {
        data = object.contents;
      }
      const content = Buffer.from(data).toString('latin1');
      if (/beginbf(char|range)/.test(content)) cmaps.push(readCMap(content));
      contents.push(content);
      texts.push(Buffer.from(data).toString('utf8'));
    }
  };
  // Unreferenced objects are included on purpose: they are still in the file.
  for (const [, object] of doc.context.enumerateIndirectObjects())
    visit(object);
  return { contents, cmaps, texts, images };
}

type Scan = Awaited<ReturnType<typeof scan>>;

function readable({ contents, texts }: Scan, cmaps: CMap[]): string[] {
  const out = texts.map(compact);
  for (const content of contents) {
    const parts = strings(content);
    if (!parts.length) continue;
    // The glyph numbering is unknown here, so try every table there is.
    out.push(compact(parts.map(utf16).join('')));
    out.push(
      compact(parts.map((part) => String.fromCharCode(...part)).join(''))
    );
    for (const { width, map } of cmaps)
      out.push(
        compact(
          parts
            .map((part) => {
              let text = '';
              for (let i = 0; i + width <= part.length; i += width) {
                let code = 0;
                for (let k = 0; k < width; k += 1)
                  code = code * 256 + part[i + k];
                text += map.get(code) ?? '\u0000';
              }
              return text;
            })
            .join('')
        )
      );
  }
  return out;
}

/**
 * Lists the secrets that can still be recovered from `output`. Throws when a
 * secret cannot be found in `original`, since the check would prove nothing.
 */
export async function findLeaks(
  original: Uint8Array,
  output: Uint8Array,
  secrets: string[],
  { images = false } = {}
): Promise<string[]> {
  const [before, after] = [await scan(original), await scan(output)];
  const tables = [...before.cmaps, ...after.cmaps];
  const source = readable(before, tables);
  const result = readable(after, tables);
  const leaks: string[] = [];
  for (const secret of secrets) {
    const wanted = compact(secret);
    if (!source.some((text) => text.includes(wanted)))
      throw new Error(`The leak check cannot see "${secret}" in the original.`);
    if (result.some((text) => text.includes(wanted))) leaks.push(secret);
  }
  if (images) {
    if (!before.images.size) throw new Error('The original has no image.');
    for (const hash of before.images)
      if (after.images.has(hash)) leaks.push('original image');
  }
  return leaks;
}
