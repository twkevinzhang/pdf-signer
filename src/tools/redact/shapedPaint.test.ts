import { PDFDocument, PDFName } from 'pdf-lib';
import { expect, it } from 'vitest';
import { shapedPaint } from '../../../tests/fixtures/build';
import { usesShapedPaint } from './shapedPaint';

async function pageWith(content: string, resources: object = {}) {
  const doc = await PDFDocument.create();
  const page = doc.addPage();
  page.node.set(PDFName.of('Resources'), doc.context.obj(resources as never));
  page.node.set(
    PDFName.of('Contents'),
    doc.context.register(doc.context.flateStream(content))
  );
  return page;
}

it.each([
  ['one rectangle', '10 10 90 40 re W* n 0 g 0 0 200 200 re f'],
  ['a rectangle made of lines', '1 1 m 9 1 l 9 5 l 1 5 l h W n'],
  ['a closed rectangle made of lines', '1 1 m 1 5 l 9 5 l 9 1 l 1 1 l W n'],
  ['a drawn shape without a clip', '1 1 m 9 3 l 4 8 l f'],
  ['clip operators inside a text', 'BT (1 1 m 9 3 l 4 8 l W n) Tj ET'],
  ['a mask that is switched off', '/G0 gs 0 0 9 9 re f'],
])('accepts %s', async (_, content) => {
  const page = await pageWith(content, {
    ExtGState: { G0: { Type: 'ExtGState', SMask: 'None' } },
  });
  expect(usesShapedPaint(page)).toBe(false);
});

it.each([
  ['a clip of any other shape', '1 1 m 9 3 l 4 8 l h W n'],
  ['several rectangles, which can spell a letter', '1 1 2 9 re 1 1 9 2 re W n'],
])('reports %s', async (_, content) => {
  expect(usesShapedPaint(await pageWith(content))).toBe(true);
});

it.each(['formMask', 'pathMask', 'clip', 'textClip', 'tiling'] as const)(
  'reports paint shaped by %s',
  async (kind) => {
    const doc = await PDFDocument.load(await shapedPaint(kind));
    expect(usesShapedPaint(doc.getPage(0))).toBe(true);
  }
);
