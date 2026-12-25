import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import * as fixtures from '../fixtures/build';
import { expect, test } from './helpers';
import { findLeaks } from './leakCheck';
import type { Job } from './redactHarness';

const SECRETS = ['王小明', 'A123456789', '0912-345-678', 'test@example.com'];
const sample = (name: string) =>
  new Uint8Array(readFileSync(`tests/fixtures/${name}`));

async function redact(page: Page, job: Job) {
  const report = await page.evaluate(async (value) => {
    const { run } = await import('/pdf-signer/tests/e2e/redactHarness.ts');
    return run(value);
  }, job);
  return {
    ...report,
    bytes: new Uint8Array(report.result?.bytes ?? []),
    rasterPages: report.result?.rasterPages,
  };
}

for (const file of ['chrome.pdf', 'libre.pdf'])
  test(`removes four kinds of data from ${file}`, async ({ page, serve }) => {
    const original = sample(file);
    await serve({ [file]: original });
    const report = await redact(page, { file, terms: SECRETS });
    expect(report.marks).toBeGreaterThanOrEqual(12);
    expect(report.rasterPages).toEqual([]);
    expect(report.asked).toEqual([]);
    expect(await findLeaks(original, report.bytes, SECRETS)).toEqual([]);
    const text = report.texts!.join('\n').replace(/\s/g, '');
    for (const secret of SECRETS) expect(text).not.toContain(secret);
    expect(text).toContain('這一行沒有敏感資料,必須保留可選取。');
    expect(text).toContain('尾巴保留');
    expect(report.changedOutside).toEqual([]);
  });

test('removes text of a font that is not embedded', async ({ page, serve }) => {
  const original = await fixtures.unembeddedKai();
  await serve({ 'kai.pdf': original });
  const secrets = ['王小明', 'A123456789'];
  const report = await redact(page, { file: 'kai.pdf', terms: secrets });
  expect(report.rasterPages).toEqual([]);
  expect(await findLeaks(original, report.bytes, secrets)).toEqual([]);
  expect(report.texts![0].replace(/\s/g, '')).toContain('請保留這段');
  expect(report.changedOutside).toEqual([]);
});

test('works on every rotation and with a shifted crop box', async ({
  page,
  serve,
}) => {
  const original = await fixtures.rotated();
  await serve({ 'rotated.pdf': original });
  const report = await redact(page, { file: 'rotated.pdf', terms: ['SECRET'] });
  expect(report.marks).toBe(4);
  expect(report.rasterPages).toEqual([]);
  expect(await findLeaks(original, report.bytes, ['SECRET'])).toEqual([]);
  expect(report.texts!.map((text) => text.trim())).toEqual(
    Array(4).fill('keep')
  );
  expect(report.changedOutside).toEqual([]);
  const pages = (await PDFDocument.load(report.bytes)).getPages();
  expect(pages.map((p) => p.getRotation().angle)).toEqual([0, 90, 180, 270]);
});

test('carries nothing over from outside the page text', async ({
  page,
  serve,
}) => {
  const original = await fixtures.hiddenPlaces();
  await serve({ 'hidden.pdf': original });
  const field = { x: 0.09, y: 0.24, width: 0.45, height: 0.06 };
  const report = await redact(page, {
    file: 'hidden.pdf',
    terms: ['A123456789'],
    boxes: [{ page: 1, rect: field }],
  });
  const secrets = [
    'A123456789',
    'B187654321',
    'C199999999',
    'D112233445',
    'E155555555',
  ];
  expect(
    await findLeaks(original, report.bytes, secrets, { images: true })
  ).toEqual([]);
  expect(report.texts![0]).toContain('keep this');
  expect(report.texts![1]).toContain('Second page');
});

test('removes a picture listed in resources shared between pages', async ({
  page,
  serve,
}) => {
  const original = await fixtures.sharedPictures();
  await serve({ 'pictures.pdf': original });
  const everything = { x: 0.1, y: 0.1, width: 0.6, height: 0.4 };
  const report = await redact(page, {
    file: 'pictures.pdf',
    boxes: [{ page: 2, rect: everything }],
  });
  const pictures = async (bytes: Uint8Array) =>
    (await PDFDocument.load(bytes)).context
      .enumerateIndirectObjects()
      .map(([, object]) => object)
      .filter(
        (object): object is PDFRawStream =>
          object instanceof PDFRawStream &&
          object.dict.get(PDFName.of('Subtype')) === PDFName.of('Image')
      )
      .map(({ contents }) => Buffer.from(contents).toString('base64'));
  const [first, second] = await pictures(original);
  const left = await pictures(report.bytes);
  expect(left).toContain(first);
  expect(left).not.toContain(second);
  expect(report.changedOutside).toEqual([]);
});

test('erases drawn shapes and turns what it cannot erase into a picture', async ({
  page,
  serve,
}) => {
  const files = {
    'outline.pdf': await fixtures.drawing('outline'),
    'gradient.pdf': await fixtures.drawing('gradient'),
    'layer.pdf': await fixtures.drawing('layer'),
  };
  await serve(files);
  const box = { x: 0.12, y: 0.14, width: 0.24, height: 0.13 };
  const mark = [{ page: 1, rect: box }];
  const outline = await redact(page, { file: 'outline.pdf', boxes: mark });
  expect(
    await findLeaks(files['outline.pdf'], outline.bytes, ['141.913'])
  ).toEqual([]);
  // Only part of the gradient is marked, so the rest must stay in place.
  const half = { x: 0.2, y: 0.17, width: 0.08, height: 0.05 };
  const gradient = await redact(page, {
    file: 'gradient.pdf',
    boxes: [{ page: 1, rect: half }],
  });
  expect(gradient.changedOutside).toEqual([]);
  const layer = await redact(page, { file: 'layer.pdf', boxes: mark });
  expect(layer.rasterPages).toEqual([1]);
  expect(layer.asked).toEqual([[1]]);
  expect(await findLeaks(files['layer.pdf'], layer.bytes, ['141.913'])).toEqual(
    []
  );
  expect(layer.changedOutside).toEqual([]);
});

test('a curved stroke takes only what it touches', async ({ page, serve }) => {
  const original = await fixtures.rotated();
  await serve({ 'rotated.pdf': original });
  for (const [index, points] of [
    // Along the word SECRET only, in each page's own upright view.
    [
      [0.335, 0.5],
      [0.4, 0.505],
      [0.48, 0.497],
    ],
    [
      [0.5, 0.335],
      [0.505, 0.4],
      [0.497, 0.48],
    ],
    [
      [0.665, 0.5],
      [0.6, 0.495],
      [0.52, 0.503],
    ],
    [
      [0.5, 0.665],
      [0.495, 0.6],
      [0.503, 0.52],
    ],
  ].entries()) {
    const report = await redact(page, {
      file: 'rotated.pdf',
      stroke: {
        page: index + 1,
        points: points.map(([x, y]) => ({ x, y })),
        size: 12,
      },
    });
    const text = report.texts!.map((value) => value.trim());
    expect(text[index], `page ${index + 1}`).toBe('keep');
    expect(text.filter((value) => value === 'SECRET keep')).toHaveLength(3);
    expect(report.rasterPages).toEqual([]);
  }
});

test('a marked page keeps nothing but its size', async ({ page, serve }) => {
  const original = await fixtures.rotated();
  await serve({ 'rotated.pdf': original });
  const report = await redact(page, {
    file: 'rotated.pdf',
    wholePages: [1, 2, 3, 4],
  });
  expect(await findLeaks(original, report.bytes, ['SECRET', 'keep'])).toEqual(
    []
  );
  expect(report.rasterPages).toEqual([]);
  const sizes = (await PDFDocument.load(report.bytes))
    .getPages()
    .map((p) => [p.getWidth(), p.getHeight()]);
  expect(sizes).toEqual([
    [500, 700],
    [700, 500],
    [500, 700],
    [700, 500],
  ]);
});

test('uses a picture when the engine fails on a page', async ({
  page,
  serve,
}) => {
  const original = await fixtures.plain(2);
  await page.route(/engine\/pdfium\.ts$/, (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `import * as real from '/pdf-signer/src/engine/pdfium.ts?real';
        export * from '/pdf-signer/src/engine/pdfium.ts?real';
        export async function getEngine() {
          const engine = await real.getEngine();
          return { ...engine, redact: async (bytes, regions) => ({
            ...(await engine.redact(bytes, regions)), failedPages: [1] }) };
        }`,
    })
  );
  await serve({ 'plain.pdf': original });
  const report = await redact(page, { file: 'plain.pdf', terms: ['Page'] });
  expect(report.asked).toEqual([[1]]);
  expect(report.rasterPages).toEqual([1]);
  expect(report.texts![0]).toBe('');
  expect(report.texts![1].trim()).toBe('2');
  expect(await findLeaks(original, report.bytes, ['Page 1'])).toEqual([]);
});

test('hands out nothing when the last check fails', async ({ page, serve }) => {
  await page.route(/redact\/mosaic\.ts$/, (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `export function drawMosaic(page, rect) {
          page.drawText('leak', { x: rect.x + 1, y: rect.y + 2, size: 8 });
        }
        export function paintMosaic() {}`,
    })
  );
  await serve({ 'plain.pdf': await fixtures.plain(1) });
  await expect(
    redact(page, { file: 'plain.pdf', terms: ['Page'] })
  ).rejects.toThrow(/RedactVerifyError/);
});

test('can be declined or cancelled', async ({ page, serve }) => {
  await serve({
    'layer.pdf': await fixtures.drawing('layer'),
    'plain.pdf': await fixtures.plain(3),
  });
  const box = { x: 0.1, y: 0.1, width: 0.2, height: 0.1 };
  const declined = await redact(page, {
    file: 'layer.pdf',
    boxes: [{ page: 1, rect: box }],
    confirm: false,
  });
  expect(declined.result).toBeNull();
  await expect(
    redact(page, { file: 'plain.pdf', terms: ['Page'], abortAt: 2 })
  ).rejects.toThrow(/AbortError/);
  const complete = await redact(page, { file: 'plain.pdf', terms: ['Page'] });
  const [done, total] = complete.progress!.at(-1)!;
  expect(done).toBe(total);
});

for (const kind of [
  'formMask',
  'pathMask',
  'clip',
  'textClip',
  'tiling',
] as const)
  test(`leaves no shape behind when paint is shaped by ${kind}`, async ({
    page,
    serve,
  }) => {
    const original = await fixtures.shapedPaint(kind);
    await serve({ 'a.pdf': original });
    const report = await redact(page, {
      file: 'a.pdf',
      boxes: [
        { page: 1, rect: { x: 0.12, y: 0.14, width: 0.3, height: 0.13 } },
      ],
    });
    const secret =
      kind === 'pathMask' || kind === 'clip' ? '141.913' : 'SECRET99';
    expect(await findLeaks(original, report.bytes, [secret])).toEqual([]);
    expect(report.asked).toEqual([[1]]);
  });

for (const [name, size] of [
  ['A4', [595, 842]],
  ['A0', [2384, 3370]],
] as [string, [number, number]][])
  test(`covers a whole ${name} page and a frame as large`, async ({
    page,
    serve,
  }) => {
    const doc = await PDFDocument.create();
    doc.addPage(size).drawText('SECRET99', { x: 60, y: 60 });
    doc.addPage(size).drawText('SECRET99', { x: 60, y: 60 });
    const original = await doc.save();
    await serve({ 'a.pdf': original });
    const report = await redact(page, {
      file: 'a.pdf',
      wholePages: [1],
      boxes: [{ page: 2, rect: { x: 0, y: 0, width: 1, height: 1 } }],
    });
    expect(report.rasterPages).toEqual([]);
    expect(await findLeaks(original, report.bytes, ['SECRET99'])).toEqual([]);
  });
