import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFStream,
  type PDFContext,
  type PDFObject,
  type PDFPage,
} from 'pdf-lib';
import { pruneCff } from './cff';
import { collectFontUse, isComposite, type FontUse } from './contentUsage';
import { normalizeText } from '../../core/normalizeText';
import { streamText } from '../../core/pageContent';
import { pruneTrueType } from './trueType';

const name = (key: string) => PDFName.of(key);

const utf16 = (hex: string) =>
  String.fromCharCode(
    ...(hex.match(/.{4}/g) ?? [hex]).map((unit) => parseInt(unit, 16))
  );

/** Reads which text each character code stands for. */
function readToUnicode(content: string): Map<number, string> {
  const table = new Map<number, string>();
  const parse = (hex: string) => parseInt(hex, 16);
  for (const [, body] of content.matchAll(/beginbfchar([\s\S]*?)endbfchar/g))
    for (const [, code, text] of body.matchAll(
      /<\s*([0-9A-Fa-f]+)\s*>\s*<\s*([0-9A-Fa-f]*)\s*>/g
    ))
      table.set(parse(code), utf16(text));
  for (const [, body] of content.matchAll(/beginbfrange([\s\S]*?)endbfrange/g))
    for (const [, from, to, start, list] of body.matchAll(
      /<\s*([0-9A-Fa-f]+)\s*>\s*<\s*([0-9A-Fa-f]+)\s*>\s*(?:<\s*([0-9A-Fa-f]+)\s*>|\[([^\]]*)\])/g
    )) {
      const items = list?.match(/[0-9A-Fa-f]+/g);
      const first = parse(from);
      for (let code = first; code <= Math.min(parse(to), 0xffff); code += 1) {
        if (items) {
          table.set(code, utf16(items[code - first] ?? ''));
          continue;
        }
        const text = utf16(start);
        const last = text.charCodeAt(text.length - 1) + code - first;
        table.set(code, text.slice(0, -1) + String.fromCharCode(last));
      }
    }
  return table;
}

function writeToUnicode(
  table: Map<number, string>,
  used: Set<number>,
  digits: 2 | 4
): string {
  const hex = (value: number, size: number) =>
    value.toString(16).toUpperCase().padStart(size, '0');
  const lines = [...table]
    .filter(([code]) => used.has(code))
    .sort(([a], [b]) => a - b)
    .map(
      ([code, text]) =>
        `<${hex(code, digits)}> <${[...Array(text.length).keys()]
          .map((i) => hex(text.charCodeAt(i), 4))
          .join('')}>`
    );
  const blocks: string[] = [];
  for (let i = 0; i < lines.length; i += 100) {
    const part = lines.slice(i, i + 100);
    blocks.push(`${part.length} beginbfchar\n${part.join('\n')}\nendbfchar`);
  }
  return `/CIDInit /ProcSet findresource begin
12 dict begin
begincmap
/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def
/CMapName /Adobe-Identity-UCS def
/CMapType 2 def
1 begincodespacerange
<${hex(0, digits)}> <${'F'.repeat(digits)}>
endcodespacerange
${blocks.join('\n')}
endcmap
CMapName currentdict /CMap defineresource pop
end
end`;
}

/** Glyph names by code, from an encoding's list of differences. */
function readDifferences(font: PDFDict): Map<number, PDFName> {
  const names = new Map<number, PDFName>();
  const encoding = font.lookup(name('Encoding'));
  const list =
    encoding instanceof PDFDict && encoding.lookup(name('Differences'));
  if (!(list instanceof PDFArray)) return names;
  let code = 0;
  for (const item of list.asArray()) {
    if (item instanceof PDFNumber) code = item.asNumber();
    else if (item instanceof PDFName) {
      names.set(code, item);
      code += 1;
    }
  }
  return names;
}

function pruneEncoding(
  font: PDFDict,
  names: Map<number, PDFName>,
  used: Set<number>,
  context: PDFContext
): void {
  const encoding = font.lookup(name('Encoding'));
  if (!(encoding instanceof PDFDict) || !names.size) return;
  // Encodings can be shared between fonts, so change a copy.
  const copy = context.obj({}) as PDFDict;
  for (const [key, value] of encoding.entries()) copy.set(key, value);
  const list = context.obj([]) as PDFArray;
  for (const [code, glyph] of [...names].sort(([a], [b]) => a - b)) {
    if (!used.has(code)) continue;
    list.push(PDFNumber.of(code));
    list.push(glyph);
  }
  copy.set(name('Differences'), list);
  font.set(name('Encoding'), copy);
}

/** Keeps the entries of a /W (arity 1) or /W2 (arity 3) list that are used. */
function pruneCidWidths(
  font: PDFDict,
  key: 'W' | 'W2',
  used: Set<number>,
  context: PDFContext
): void {
  const source = font.lookup(name(key));
  if (!(source instanceof PDFArray)) return;
  const arity = key === 'W' ? 1 : 3;
  const items = source.asArray().map((item) => context.lookup(item));
  const result = context.obj([]) as PDFArray;
  const add = (cid: number, values: (PDFObject | undefined)[]) => {
    if (!used.has(cid)) return;
    result.push(PDFNumber.of(cid));
    const list = context.obj([]) as PDFArray;
    values.forEach((value) => value && list.push(value));
    result.push(list);
  };
  for (let i = 0; i < items.length; ) {
    const first = (items[i] as PDFNumber).asNumber();
    const next = items[i + 1];
    if (next instanceof PDFArray) {
      const values = next.asArray();
      for (let k = 0; k * arity < values.length; k += 1)
        add(first + k, values.slice(k * arity, (k + 1) * arity));
      i += 2;
    } else {
      const last = (next as PDFNumber).asNumber();
      const values = items.slice(i + 2, i + 2 + arity);
      for (const cid of used) if (cid >= first && cid <= last) add(cid, values);
      i += 2 + arity;
    }
  }
  font.set(name(key), result);
}

// The part of the Windows Latin encoding that differs from Unicode.
const WINDOWS = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';

interface FontFileUse {
  key: 'FontFile' | 'FontFile2' | 'FontFile3';
  fonts: PDFDict[];
  /** Glyphs or CIDs drawn through composite fonts. */
  glyphs: Set<number>;
  /** Codes drawn through a simple font. */
  codes: Set<number>;
  unicode(code: number): number | undefined;
  symbolic: boolean;
  /** Text the fonts can show but no longer do. Null when unknown. */
  leftover: Set<string> | null;
  supported: boolean;
}

/**
 * Cuts every font down to the characters the pages still show. A subset font
 * lists the characters of the original, often in reading order, and would
 * otherwise give erased text away.
 *
 * Returns the pages that use a font which cannot be cut down and still holds
 * one of the `erased` characters.
 */
export function pruneFonts(pages: PDFPage[], erased: Set<string>): PDFPage[] {
  if (!pages.length) return [];
  const { context } = pages[0].doc;
  const perPage = pages.map((page) => collectFontUse([page]));
  const use: FontUse = new Map();
  for (const one of perPage)
    for (const [font, codes] of one) {
      const all = use.get(font) ?? new Set<number>();
      codes.forEach((code) => all.add(code));
      use.set(font, all);
    }

  const files = new Map<PDFObject, FontFileUse>();
  for (const [font, used] of use) {
    const composite = isComposite(font);
    const tableStream = font.lookup(name('ToUnicode'));
    const table =
      tableStream instanceof PDFStream
        ? readToUnicode(streamText(tableStream))
        : null;
    const names = readDifferences(font);

    if (table)
      font.set(
        name('ToUnicode'),
        context.register(
          context.flateStream(writeToUnicode(table, used, composite ? 4 : 2))
        )
      );
    pruneEncoding(font, names, used, context);

    const widths = font.lookup(name('Widths'));
    const firstChar = font.lookup(name('FirstChar'));
    const shown = new Set<number>();
    if (widths instanceof PDFArray && firstChar instanceof PDFNumber) {
      const copy = context.obj([]) as PDFArray;
      widths.asArray().forEach((width, i) => {
        const code = firstChar.asNumber() + i;
        const value = context.lookup(width);
        if (value instanceof PDFNumber && value.asNumber()) shown.add(code);
        copy.push(used.has(code) ? width : PDFNumber.of(0));
      });
      font.set(name('Widths'), copy);
    }

    if (font.get(name('Subtype')) === name('Type3')) {
      const procs = font.lookup(name('CharProcs'));
      if (procs instanceof PDFDict) {
        const copy = context.obj({}) as PDFDict;
        for (const code of used) {
          const glyph = names.get(code);
          const proc = glyph && procs.get(glyph);
          if (proc) copy.set(glyph, proc);
        }
        font.set(name('CharProcs'), copy);
      }
      continue;
    }

    const holders = composite
      ? font.lookup(name('DescendantFonts'))
      : undefined;
    const holder = holders instanceof PDFArray ? holders.lookup(0) : font;
    if (!(holder instanceof PDFDict)) continue;
    const descriptor = holder.lookup(name('FontDescriptor'));
    if (!(descriptor instanceof PDFDict)) continue;
    // Lists of the characters in the subset.
    descriptor.delete(name('CIDSet'));
    descriptor.delete(name('CharSet'));

    const encoding = font.get(name('Encoding'));
    const identity =
      encoding === name('Identity-H') || encoding === name('Identity-V');
    let glyphs = used;
    if (composite && identity) {
      const map = holder.lookup(name('CIDToGIDMap'));
      if (map instanceof PDFStream) {
        const data = (
          map instanceof PDFRawStream
            ? decodePDFRawStream(map).decode()
            : map.getContents()
        ).slice();
        glyphs = new Set();
        for (let cid = 0; cid * 2 + 1 < data.length; cid += 1) {
          if (used.has(cid))
            glyphs.add(data[cid * 2] * 256 + data[cid * 2 + 1]);
          else data.fill(0, cid * 2, cid * 2 + 2);
        }
        holder.set(
          name('CIDToGIDMap'),
          context.register(context.flateStream(data))
        );
      }
      pruneCidWidths(holder, 'W', used, context);
      pruneCidWidths(holder, 'W2', used, context);
    }

    const key = (['FontFile', 'FontFile2', 'FontFile3'] as const).find((k) =>
      descriptor.has(name(k))
    );
    if (!key) continue;
    const file = descriptor.lookup(name(key));
    if (!file) continue;

    const unicode = (code: number): number | undefined =>
      table?.get(code)?.codePointAt(0) ??
      (composite || names.has(code)
        ? undefined
        : code >= 128 && code < 160
        ? WINDOWS.charCodeAt(code - 128)
        : code);
    const known = table
      ? [...table.keys()]
      : !composite && !names.size && shown.size
      ? [...shown]
      : null;
    const leftover =
      known &&
      new Set(
        known
          .filter((code) => !used.has(code))
          .flatMap((code) => [
            ...normalizeText(
              table?.get(code) ?? String.fromCodePoint(unicode(code) ?? 0)
            ),
          ])
      );

    const flags = descriptor.lookup(name('Flags'));
    const entry = files.get(file) ?? {
      key,
      fonts: [],
      glyphs: new Set<number>(),
      codes: new Set<number>(),
      unicode,
      symbolic: flags instanceof PDFNumber && Boolean(flags.asNumber() & 4),
      leftover: new Set<string>(),
      supported: true,
    };
    // Two simple fonts on one file could number their characters differently.
    if (entry.fonts.length && !(composite && identity)) entry.supported = false;
    if (composite && !identity) entry.supported = false;
    if (composite) glyphs.forEach((glyph) => entry.glyphs.add(glyph));
    else used.forEach((code) => entry.codes.add(code));
    entry.leftover =
      entry.leftover && leftover
        ? new Set([...entry.leftover, ...leftover])
        : null;
    entry.fonts.push(font);
    files.set(file, entry);
  }

  const sealed = new Set<PDFDict>();
  for (const [file, entry] of files) {
    const composite = isComposite(entry.fonts[0]);
    const data =
      file instanceof PDFRawStream ? decodePDFRawStream(file).decode() : null;
    let pruned: Uint8Array | null = null;
    if (data && entry.supported && entry.key === 'FontFile2')
      pruned = pruneTrueType(
        data,
        composite
          ? { gids: entry.glyphs }
          : {
              codes: entry.codes,
              unicode: entry.unicode,
              symbolic: entry.symbolic,
            }
      );
    if (data && entry.supported && entry.key === 'FontFile3' && composite)
      pruned = pruneCff(data, { cids: entry.glyphs });

    if (pruned && file instanceof PDFRawStream) {
      const stream = context.flateStream(pruned, { Length1: pruned.length });
      const subtype = file.dict.get(name('Subtype'));
      if (subtype) stream.dict.set(name('Subtype'), subtype);
      const ref = context.register(stream);
      for (const font of entry.fonts) {
        const holder = isComposite(font)
          ? font.lookup(name('DescendantFonts'), PDFArray).lookup(0, PDFDict)
          : font;
        holder
          .lookup(name('FontDescriptor'), PDFDict)
          .set(name(entry.key), ref);
      }
    } else if (
      erased.size &&
      (!entry.leftover || [...entry.leftover].some((char) => erased.has(char)))
    ) {
      entry.fonts.forEach((font) => sealed.add(font));
    }
  }
  return pages.filter((_, i) =>
    [...perPage[i].keys()].some((font) => sealed.has(font))
  );
}
