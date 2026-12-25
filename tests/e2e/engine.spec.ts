import { PDFDocument, PDFName, PDFString } from 'pdf-lib';
import * as fixtures from '../fixtures/build';
import { expect, test } from './helpers';

const ENGINE = '/pdf-signer/src/engine/pdfium.ts';

async function formWithoutAppearance() {
  const doc = await PDFDocument.load(await fixtures.form('Lost value'));
  const [widget] = doc.getForm().getTextField('tenant.name').acroField.getWidgets();
  widget.dict.delete(PDFName.of('AP'));
  doc.catalog.getAcroForm()!.dict.set(PDFName.of('NeedAppearances'), doc.context.obj(true));
  widget.dict.set(PDFName.of('DA'), PDFString.of('/Helv 12 Tf 0 g'));
  return doc.save({ updateFieldAppearances: false });
}

test('flattening keeps the form visible but no longer editable', async ({
  page,
  serve,
}) => {
  await serve({ 'form.pdf': await fixtures.form() });
  const result = await page.evaluate(async (path) => {
    const { getEngine } = await import(path);
    const { openPdfjs } = await import('/pdf-signer/src/core/pdfjs.ts');
    const { inspectPdf } = await import('/pdf-signer/src/core/openPdf.ts');
    const { flattenChecked } = await import('/pdf-signer/src/engine/flatten.ts');
    const response = await fetch('/pdf-signer/__fixture/form.pdf');
    const bytes = new Uint8Array(await response.arrayBuffer());
    const out = await (await getEngine()).flatten(bytes);
    const doc = await openPdfjs(out);
    const text = await (await doc.getPage(1)).getTextContent();
    const checked = await flattenChecked(bytes);
    return {
      text: text.items.map((item) => ('str' in item ? item.str : '')).join(''),
      hasForm: (await inspectPdf(out)).hasForm,
      badPages: checked.badPages,
    };
  }, ENGINE);
  expect(result).toEqual({ text: 'Form value', hasForm: false, badPages: [] });
});

test('flattening reports pages whose content went missing', async ({
  page,
  serve,
}) => {
  await serve({ 'form.pdf': await formWithoutAppearance() });
  const badPages = await page.evaluate(async () => {
    const { flattenChecked } = await import('/pdf-signer/src/engine/flatten.ts');
    const response = await fetch('/pdf-signer/__fixture/form.pdf');
    return (await flattenChecked(new Uint8Array(await response.arrayBuffer())))
      .badPages;
  });
  expect(badPages).toEqual([1]);
});

test('compares pages by content, not by edge smoothing', async ({ page }) => {
  await page.goto('./');
  const result = await page.evaluate(async () => {
    const { differs } = await import('/pdf-signer/src/core/compareCanvas.ts');
    const draw = (text: string, dx = 0) => {
      const canvas = document.createElement('canvas');
      canvas.width = 827;
      canvas.height = 1169;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, 827, 1169);
      ctx.fillStyle = '#000';
      ctx.font = '20px sans-serif';
      ctx.fillText(text, 100 + dx, 300);
      return canvas;
    };
    const base = draw('承租人 王小明');
    return {
      same: differs(base, draw('承租人 王小明')),
      nudged: differs(base, draw('承租人 王小明', 0.3)),
      missing: differs(base, draw('承租人 王小')),
      ignored: differs(base, draw('承租人 王小'), [
        { x: 0.1, y: 0.2, width: 0.4, height: 0.1 },
      ]),
    };
  });
  expect(result).toEqual({
    same: false,
    nudged: false,
    missing: true,
    ignored: false,
  });
});

test('redacting removes the marked text only, on every page rotation', async ({
  page,
  serve,
}) => {
  await serve({ 'rotated.pdf': await fixtures.rotated() });
  const result = await page.evaluate(async (path) => {
    const { getEngine } = await import(path);
    const engine = await getEngine();
    const response = await fetch('/pdf-signer/__fixture/rotated.pdf');
    const bytes = new Uint8Array(await response.arrayBuffer());
    const read = async (data: Uint8Array, n: number) => {
      const chars = await engine.readChars(data, n);
      return chars.map((item: { char: string }) => item.char).join('');
    };
    const first = (await engine.readChars(bytes, 2)).slice(0, 6);
    const left = Math.min(...first.map((c: { rect: { x: number } }) => c.rect.x));
    const mark = { x: 199.5, y: 394, width: 86, height: 26 };
    const { bytes: out, failedPages } = await engine.redact(bytes, {
      1: [mark],
      2: [mark],
      3: [mark],
      4: [mark],
    });
    return {
      left,
      before: await read(bytes, 1),
      after: await Promise.all([1, 2, 3, 4].map((n) => read(out, n))),
      failedPages,
    };
  }, ENGINE);
  expect(result.left).toBeGreaterThan(198);
  expect(result.left).toBeLessThan(203);
  expect(result.before).toBe('SECRET keep');
  expect(result.after.map((text) => text.trim())).toEqual(Array(4).fill('keep'));
  expect(result.failedPages).toEqual([]);
});

test('a failed engine download can be retried', async ({ page }) => {
  await page.route(/embedpdf\.wasm$/, (route) => route.abort(), { times: 1 });
  await page.goto('./');
  const result = await page.evaluate(async (path) => {
    const { getEngine, EngineLoadError } = await import(path);
    const first = await getEngine().then(
      () => 'loaded',
      (error: unknown) => error instanceof EngineLoadError
    );
    const second = await getEngine().then(
      () => 'loaded',
      (error: unknown) => String(error)
    );
    return [first, second];
  }, ENGINE);
  expect(result).toEqual([true, 'loaded']);
});

test('the page stays responsive while redacting', async ({ page, serve }) => {
  await serve({ 'long.pdf': await fixtures.plain(60) });
  const longest = await page.evaluate(async (path) => {
    const { getEngine } = await import(path);
    const engine = await getEngine();
    const response = await fetch('/pdf-signer/__fixture/long.pdf');
    const bytes = new Uint8Array(await response.arrayBuffer());
    const regions = Object.fromEntries(
      Array.from({ length: 60 }, (_, i) => [
        i + 1,
        [{ x: 60, y: 755, width: 40, height: 26 }],
      ])
    );
    let last = performance.now();
    let worst = 0;
    const timer = setInterval(() => {
      const now = performance.now();
      worst = Math.max(worst, now - last);
      last = now;
    }, 10);
    await engine.redact(bytes, regions);
    clearInterval(timer);
    return worst;
  }, ENGINE);
  expect(longest).toBeLessThan(200);
});

test('rasterizing keeps the visible size and drops all text', async ({
  page,
  serve,
}) => {
  await serve({ 'rotated.pdf': await fixtures.rotated() });
  const result = await page.evaluate(async () => {
    const { PDFDocument } = await import('/pdf-signer/tests/e2e/pdfLib.ts');
    const { rasterizePage } = await import('/pdf-signer/src/engine/flatten.ts');
    const { openPdfjs } = await import('/pdf-signer/src/core/pdfjs.ts');
    const response = await fetch('/pdf-signer/__fixture/rotated.pdf');
    const source = await openPdfjs(new Uint8Array(await response.arrayBuffer()));
    const target = await PDFDocument.create();
    for (const n of [1, 2]) await rasterizePage(source, n, target);
    const out = await openPdfjs(await target.save());
    return Promise.all(
      [1, 2].map(async (n) => {
        const view = await out.getPage(n);
        const { width, height } = view.getViewport({ scale: 1 });
        return [width, height, (await view.getTextContent()).items.length];
      })
    );
  });
  expect(result).toEqual([
    [500, 700, 0],
    [700, 500, 0],
  ]);
});
