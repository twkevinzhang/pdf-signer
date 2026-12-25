import { readFileSync } from 'node:fs';
import {
  decodePDFRawStream,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRawStream,
  type PDFPage,
} from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { pruneCff } from './cff';
import { collectFontUse } from './contentUsage';
import { pruneFonts } from './pruneFonts';
import { pruneTrueType, readGlyphLengths } from './trueType';

const load = (name: string) =>
  PDFDocument.load(readFileSync(`tests/fixtures/${name}`));

const streamOf = (doc: PDFDocument, value: unknown) =>
  decodePDFRawStream(
    doc.context.lookup(value as never) as PDFRawStream
  ).decode();
const latin = (bytes: Uint8Array) => Buffer.from(bytes).toString('latin1');

/** The font LibreOffice wrote the names with, and its page. */
async function libre() {
  const doc = await load('libre.pdf');
  const page = doc.getPage(0);
  const fonts = page.node.Resources()!.lookup(PDFName.of('Font'), PDFDict);
  for (const [key] of fonts.entries()) {
    const font = fonts.lookup(key, PDFDict);
    if (!String(font.get(PDFName.of('BaseFont'))).includes('ArialUnicode'))
      continue;
    const descriptor = font.lookup(PDFName.of('FontDescriptor'), PDFDict);
    return { doc, page, font, descriptor };
  }
  throw new Error('font not found');
}

function setContent(doc: PDFDocument, page: PDFPage, body: string) {
  page.node.set(
    PDFName.of('Contents'),
    doc.context.register(doc.context.flateStream(body))
  );
}

describe('collectFontUse', () => {
  it('follows saved states, nested strings and forms', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage();
    const { context } = doc;
    const font = (name: string) =>
      context.register(
        context.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: name })
      );
    const [a, b] = [font('A'), font('B')];
    const form = context.register(
      context.flateStream('BT /F1 9 Tf (z) Tj ET', {
        Type: 'XObject',
        Subtype: 'Form',
        BBox: [0, 0, 9, 9],
        Resources: { Font: { F1: b } },
      })
    );
    page.node.set(
      PDFName.of('Resources'),
      context.obj({ Font: { F1: a, F2: b }, XObject: { X1: form } })
    );
    setContent(
      doc,
      page,
      `BT /F1 12 Tf q /F2 9 Tf [(x) -20 <79>] TJ Q (a\\)(b)\\101) Tj ET
       BI /W 1 /H 1 /BPC 8 /CS /G ID (q EI /X1 Do % (no) Tj`
    );
    const use = collectFontUse([page]);
    const text = (ref: typeof a) =>
      [...use.get(context.lookup(ref, PDFDict))!]
        .map((code) => String.fromCharCode(code))
        .sort()
        .join('');
    expect(text(a)).toBe('()Aab');
    expect(text(b)).toBe('xyz');
  });
});

describe('pruneTrueType', () => {
  it('empties every other glyph and keeps the wanted ones intact', async () => {
    const { doc, descriptor } = await libre();
    const file = streamOf(doc, descriptor.get(PDFName.of('FontFile2')));
    const before = readGlyphLengths(file);
    const pruned = pruneTrueType(file, {
      codes: new Set([1, 2]),
      unicode: () => undefined,
      symbolic: true,
    })!;
    const after = readGlyphLengths(pruned);
    expect(after).toHaveLength(before.length);
    const kept = after.flatMap((length, gid) => (length ? [gid] : []));
    // The two wanted glyphs and the "missing character" box.
    expect(kept.filter((gid) => gid > 0)).toEqual([1, 2]);
    for (const gid of [1, 2]) expect(after[gid]).toBe(before[gid]);
    expect(pruned.length).toBeLessThan(file.length / 2);
  });
  it('declines what it cannot read', () =>
    expect(
      pruneTrueType(new Uint8Array(40), {
        gids: new Set([1]),
      })
    ).toBeNull());
});

/** A tiny CFF font with `glyphs` outlines and one CID per glyph. */
function cff(glyphs: number[][], cids: number[]): Uint8Array {
  const indexOf = (items: number[][]) => {
    if (!items.length) return [0, 0];
    const offsets = [1];
    items.forEach((item) => offsets.push(offsets.at(-1)! + item.length));
    return [
      items.length >> 8,
      items.length & 255,
      2,
      ...offsets.flatMap((o) => [o >> 8, o & 255]),
      ...items.flat(),
    ];
  };
  const text = (value: string) => [...value].map((c) => c.charCodeAt(0));
  const int = (value: number) => [
    29,
    (value >> 24) & 255,
    (value >> 16) & 255,
    (value >> 8) & 255,
    value & 255,
  ];
  const head = [1, 0, 4, 2, ...indexOf([text('Tiny')])];
  const top = (charset: number, chars: number) => [
    ...int(391),
    ...int(392),
    ...int(0),
    12,
    30, // ROS
    ...int(charset),
    15,
    ...int(chars),
    17,
  ];
  const rest = [...indexOf([text('Adobe'), text('Identity')]), 0, 0];
  const topAt = head.length;
  const charset = topAt + indexOf([top(0, 0)]).length + rest.length;
  const set = [0, ...cids.slice(1).flatMap((cid) => [cid >> 8, cid & 255])];
  return Uint8Array.from([
    ...head,
    ...indexOf([top(charset, charset + set.length)]),
    ...rest,
    ...set,
    ...indexOf(glyphs),
  ]);
}

describe('pruneCff', () => {
  const glyphs = [
    [14],
    [140, 141, 21, 201, 14],
    [140, 142, 21, 202, 14],
    [140, 143, 21, 203, 14],
  ];
  it('removes outlines and character numbers of unused glyphs', () => {
    const font = cff(glyphs, [0, 3101, 3202, 3303]);
    const pruned = Buffer.from(pruneCff(font, { cids: new Set([3202]) })!);
    expect(pruned.includes(Buffer.from([142, 21, 202, 14]))).toBe(true);
    expect(pruned.includes(Buffer.from([141, 21, 201]))).toBe(false);
    expect(pruned.includes(Buffer.from([143, 21, 203]))).toBe(false);
    const has = (cid: number) =>
      pruned.includes(Buffer.from([cid >> 8, cid & 255]));
    expect([3101, 3202, 3303].map(has)).toEqual([false, true, false]);
  });
  it('declines what it cannot read', () =>
    expect(pruneCff(new Uint8Array(30), { cids: new Set([1]) })).toBeNull());
});

describe('pruneFonts', () => {
  it('leaves no trace of characters that are no longer shown', async () => {
    const { doc, page, font, descriptor } = await libre();
    setContent(
      doc,
      page,
      `BT /${[
        ...page.node.Resources()!.lookup(PDFName.of('Font'), PDFDict).entries(),
      ]
        .find(
          ([key]) =>
            page.node
              .Resources()!
              .lookup(PDFName.of('Font'), PDFDict)
              .lookup(key) === font
        )![0]
        .toString()
        .slice(1)} 12 Tf <0102> Tj ET`
    );
    expect(pruneFonts([page], new Set(['王']))).toEqual([]);
    const table = latin(streamOf(doc, font.get(PDFName.of('ToUnicode'))));
    expect(table).toMatch(/<01>\s*<627F>/i); // 承
    expect(table).toMatch(/<02>\s*<79DF>/i); // 租
    expect(table).not.toMatch(/738B|5C0F|660E/i); // 王小明
    const widths = font.lookup(PDFName.of('Widths'))!.toString();
    expect(widths.match(/[1-9]\d*/g)).toHaveLength(2);
    const file = streamOf(doc, descriptor.get(PDFName.of('FontFile2')));
    expect(readGlyphLengths(file).filter(Boolean).length).toBeLessThan(5);
  });

  /** A Type 1 font, which cannot be cut down, holding A to D. */
  async function sealed() {
    const doc = await PDFDocument.create();
    const [first, second] = [doc.addPage(), doc.addPage()];
    const { context } = doc;
    const font = context.register(
      context.obj({
        Type: 'Font',
        Subtype: 'Type1',
        BaseFont: 'ABCDEF+Odd',
        FontDescriptor: {
          Type: 'FontDescriptor',
          FontFile: context.register(context.flateStream('%!PS')),
        },
        ToUnicode: context.register(
          context.flateStream('1 beginbfrange <41> <44> <0041> endbfrange')
        ),
      })
    );
    first.node.set(
      PDFName.of('Resources'),
      context.obj({ Font: { F1: font } })
    );
    setContent(doc, first, 'BT /F1 9 Tf (AB) Tj ET');
    setContent(doc, second, '');
    return [first, second];
  }
  it('reports pages whose sealed font still holds erased characters', async () => {
    const pages = await sealed();
    expect(pruneFonts(pages, new Set(['c']))).toEqual([pages[0]]);
  });
  it('accepts a sealed font that holds none of them', async () =>
    expect(pruneFonts(await sealed(), new Set(['x']))).toEqual([]));
});
