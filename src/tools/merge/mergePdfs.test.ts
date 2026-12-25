import {
  decodePDFRawStream,
  degrees,
  PDFDocument,
  PDFRawStream,
  PDFString,
} from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { sharedPictures } from '../../../tests/fixtures/build';
import { splitPdf } from '../split/splitPdf';
import { mergePdfs } from './mergePdfs';

async function make(...sizes: [number, number, number?][]) {
  const doc = await PDFDocument.create();
  for (const [i, [width, height, angle = 0]] of sizes.entries()) {
    const page = doc.addPage([width, height]);
    page.setRotation(degrees(angle));
    page.drawText(`Page ${i + 1}`, { x: 20, y: 20 });
  }
  return doc.save();
}

/** Every "Page n" left anywhere in the file, seen or not. */
async function pagesIn(bytes: Uint8Array): Promise<string[]> {
  const doc = await PDFDocument.load(bytes);
  const found = new Set<string>();
  for (const [, object] of doc.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream)) continue;
    const text = Buffer.from(decodePDFRawStream(object).decode()).toString();
    for (const [, hex] of text.matchAll(/<([0-9A-F]+)> Tj/g))
      found.add(Buffer.from(hex, 'hex').toString());
  }
  return [...found].sort();
}

describe('mergePdfs', () => {
  it('keeps every page, its size and its direction', async () => {
    const merged = await PDFDocument.load(
      await mergePdfs([
        await make([595, 842], [420, 595, 90]),
        await make([595, 420]),
      ])
    );
    expect(
      merged
        .getPages()
        .map((p) => [p.getWidth(), p.getHeight(), p.getRotation().angle])
    ).toEqual([
      [595, 842, 0],
      [420, 595, 90],
      [595, 420, 0],
    ]);
  });
});

describe('splitPdf', () => {
  it('makes one file per group, in the given order', async () => {
    const source = await make([100, 100], [200, 200], [300, 300]);
    const parts = await splitPdf(source, [[1, 2], [2, 3], [3]]);
    const widths = await Promise.all(
      parts.map(async (part) =>
        (await PDFDocument.load(part)).getPages().map((p) => p.getWidth())
      )
    );
    expect(widths).toEqual([[100, 200], [200, 300], [300]]);
  });

  it('does not smuggle other pages along through links', async () => {
    const doc = await PDFDocument.load(
      await make([100, 100], [200, 200], [300, 300])
    );
    const [first, second, third] = doc.getPages();
    const link = (extra: object) =>
      doc.context.register(
        doc.context.obj({
          Type: 'Annot',
          Subtype: 'Link',
          Rect: [0, 0, 9, 9],
          P: first.ref,
          ...extra,
        })
      );
    first.node.addAnnot(link({ Dest: [second.ref, 'Fit'] }));
    first.node.addAnnot(link({ A: { S: 'GoTo', D: [third.ref, 'Fit'] } }));
    first.node.addAnnot(
      link({ A: { S: 'URI', URI: PDFString.of('https://example.com') } })
    );
    const [part] = await splitPdf(await doc.save(), [[1]]);
    expect(await pagesIn(part)).toEqual(['Page 1']);
    const annots = (await PDFDocument.load(part)).getPage(0).node.Annots()!;
    expect(annots.size()).toBe(1);
    expect(annots.lookup(0)!.toString()).toContain('URI');
  });
});

it('leaves out pictures that only other pages show', async () => {
  const pictures = async (bytes: Uint8Array) =>
    (await PDFDocument.load(bytes)).context
      .enumerateIndirectObjects()
      .filter(
        ([, object]) =>
          object instanceof PDFRawStream &&
          object.dict.toString().includes('/Image')
      ).length;
  const source = await sharedPictures();
  const parts = await splitPdf(source, [[1], [2], [1, 2]]);
  expect(await Promise.all(parts.map(pictures))).toEqual([1, 1, 2]);
  expect(await pictures(await mergePdfs([source]))).toBe(2);
});
