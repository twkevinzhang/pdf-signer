import { readFileSync } from 'node:fs';
import { PDFDocument, PDFName } from 'pdf-lib';
import * as fixtures from '../fixtures/build';
import { expect, test } from './helpers';

const sample = (name: string) =>
  new Uint8Array(readFileSync(`tests/fixtures/${name}`));

/** Vertical Chinese text, as in official letters. */
async function vertical() {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  fixtures.useUnembeddedKai(doc, page);
  for (const [, object] of doc.context.enumerateIndirectObjects()) {
    const dict = object as { get?: (key: PDFName) => unknown; set?: (k: PDFName, v: PDFName) => void };
    if (dict.get?.(PDFName.of('Encoding')) === PDFName.of('UniCNS-UTF16-H'))
      dict.set!(PDFName.of('Encoding'), PDFName.of('UniCNS-UTF16-V'));
  }
  const hex = [...'承租人王小明'].map((c) => c.charCodeAt(0).toString(16)).join('');
  page.node.set(
    PDFName.of('Contents'),
    doc.context.register(
      doc.context.flateStream(`BT /F1 20 Tf 300 700 Td <${hex}> Tj ET`)
    )
  );
  return doc.save();
}

test('character boxes cover the drawn characters', async ({ page, serve }) => {
  await serve({
    'chrome.pdf': sample('chrome.pdf'),
    'libre.pdf': sample('libre.pdf'),
    'rotated.pdf': await fixtures.rotated(),
    'kai.pdf': await fixtures.unembeddedKai(),
    'vertical.pdf': await vertical(),
  });
  const results = await page.evaluate(async () => {
    const { openPdfjs, renderPage } = await import(
      '/pdf-signer/src/core/pdfjs.ts'
    );
    const { getPageChars } = await import(
      '/pdf-signer/src/tools/redact/pageText.ts'
    );
    const { findText } = await import('/pdf-signer/src/tools/redact/detect.ts');
    const cases = [
      ['chrome.pdf', '王小明'],
      ['chrome.pdf', 'A123456789'],
      ['libre.pdf', '王小明'],
      ['libre.pdf', 'test@example.com'],
      ['rotated.pdf', 'SECRET'],
      ['kai.pdf', '王小明'],
      ['vertical.pdf', '王小明'],
    ];
    const out: Record<string, number[]> = {};
    for (const [name, query] of cases) {
      const response = await fetch(`/pdf-signer/__fixture/${name}`);
      const doc = await openPdfjs(new Uint8Array(await response.arrayBuffer()));
      for (let n = 1; n <= doc.numPages; n += 1) {
        const view = await doc.getPage(n);
        const matches = findText(await getPageChars(view), query);
        if (!matches.length) continue;
        const canvas = await renderPage(doc, n, { dpi: 144 });
        const ctx = canvas.getContext('2d')!;
        const port = view.getViewport({ scale: 2 });
        for (const { rects } of matches)
          for (const { x, y, width, height } of rects) {
            const [x1, y1, x2, y2] = port.convertToViewportRectangle([
              x,
              y,
              x + width,
              y + height,
            ]);
            const l = Math.round(Math.min(x1, x2));
            const t = Math.round(Math.min(y1, y2));
            const w = Math.round(Math.abs(x2 - x1));
            const h = Math.round(Math.abs(y2 - y1));
            // Text may be pale or white on colour: count what is not background.
            const { data } = ctx.getImageData(l, t, w, h);
            const tones = new Map<number, number>();
            for (let i = 0; i < data.length; i += 4)
              tones.set(data[i], (tones.get(data[i]) ?? 0) + 1);
            const [[background]] = [...tones].sort((p, q) => q[1] - p[1]);
            let ink = 0;
            for (let i = 0; i < data.length; i += 4)
              if (Math.abs(data[i] - background) > 40) ink += 1;
            const key = `${name} ${query}`;
            (out[key] ??= []).push(ink / (w * h));
          }
      }
    }
    return out;
  });
  expect(Object.keys(results).sort()).toEqual(
    [
      'chrome.pdf A123456789',
      'chrome.pdf 王小明',
      'kai.pdf 王小明',
      'libre.pdf test@example.com',
      'libre.pdf 王小明',
      'rotated.pdf SECRET',
      'vertical.pdf 王小明',
    ].sort()
  );
  expect(results['rotated.pdf SECRET']).toHaveLength(4);
  for (const [name, shares] of Object.entries(results))
    for (const share of shares) expect(share, name).toBeGreaterThan(0.15);
});

test('erasing the boxes leaves nothing of vertical text', async ({
  page,
  serve,
}) => {
  await serve({ 'vertical.pdf': await vertical() });
  const ink = await page.evaluate(async () => {
    const { openPdfjs, renderPage } = await import(
      '/pdf-signer/src/core/pdfjs.ts'
    );
    const { getPageChars } = await import(
      '/pdf-signer/src/tools/redact/pageText.ts'
    );
    const response = await fetch('/pdf-signer/__fixture/vertical.pdf');
    const doc = await openPdfjs(new Uint8Array(await response.arrayBuffer()));
    const view = await doc.getPage(1);
    const canvas = await renderPage(doc, 1, { dpi: 144 });
    const ctx = canvas.getContext('2d')!;
    const count = () => {
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      let dark = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i] < 128) dark += 1;
      return dark;
    };
    const before = count();
    const port = view.getViewport({ scale: 2 });
    ctx.fillStyle = '#fff';
    for (const { rect } of await getPageChars(view)) {
      const [x1, y1, x2, y2] = port.convertToViewportRectangle([
        rect.x - 0.5,
        rect.y - 0.5,
        rect.x + rect.width + 0.5,
        rect.y + rect.height + 0.5,
      ]);
      ctx.fillRect(
        Math.min(x1, x2),
        Math.min(y1, y2),
        Math.abs(x2 - x1),
        Math.abs(y2 - y1)
      );
    }
    return { before, after: count() };
  });
  expect(ink.before).toBeGreaterThan(500);
  expect(ink.after).toBe(0);
});
