import * as fixtures from '../fixtures/build';
import { expect, test } from './helpers';

test('renders rotated, cropped pages at their visible size', async ({
  page,
  serve,
}) => {
  await serve({ 'rotated.pdf': await fixtures.rotated() });
  const result = await page.evaluate(async () => {
    const { openPdfjs, renderPage } = await import(
      '/pdf-signer/src/core/pdfjs.ts'
    );
    const response = await fetch('/pdf-signer/__fixture/rotated.pdf');
    const bytes = new Uint8Array(await response.arrayBuffer());
    const size = bytes.length;
    const doc = await openPdfjs(bytes);
    const sizes = [];
    for (let n = 1; n <= 4; n += 1) {
      const canvas = await renderPage(doc, n, { dpi: 72 });
      sizes.push([canvas.width, canvas.height]);
    }
    const wide = await renderPage(doc, 1, { width: 250 });
    return { sizes, wide: [wide.width, wide.height], kept: bytes.length === size };
  });
  expect(result).toEqual({
    sizes: [
      [500, 700],
      [700, 500],
      [500, 700],
      [700, 500],
    ],
    wide: [250, 350],
    kept: true,
  });
});

test('draws Chinese text whose font is not embedded', async ({
  page,
  serve,
}) => {
  await serve({ 'kai.pdf': await fixtures.unembeddedKai() });
  const dark = await page.evaluate(async () => {
    const { openPdfjs, renderPage } = await import(
      '/pdf-signer/src/core/pdfjs.ts'
    );
    const response = await fetch('/pdf-signer/__fixture/kai.pdf');
    const doc = await openPdfjs(new Uint8Array(await response.arrayBuffer()));
    const canvas = await renderPage(doc, 1, { dpi: 72 });
    const { data } = canvas.getContext('2d').getImageData(50, 45, 180, 25);
    return data.filter((v: number, i: number) => i % 4 === 0 && v < 128).length;
  });
  expect(dark).toBeGreaterThan(200);
});

test('stops rendering when aborted', async ({ page, serve }) => {
  await serve({ 'plain.pdf': await fixtures.plain(1) });
  const name = await page.evaluate(async () => {
    const { openPdfjs, renderPage } = await import(
      '/pdf-signer/src/core/pdfjs.ts'
    );
    const response = await fetch('/pdf-signer/__fixture/plain.pdf');
    const doc = await openPdfjs(new Uint8Array(await response.arrayBuffer()));
    const controller = new AbortController();
    const pending = renderPage(doc, 1, { dpi: 72 }, controller.signal);
    controller.abort();
    return pending.then(
      () => 'finished',
      (error: Error) => error.name
    );
  });
  expect(name).toBe('AbortError');
});
