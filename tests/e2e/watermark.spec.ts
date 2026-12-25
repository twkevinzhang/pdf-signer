import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import * as fixtures from '../fixtures/build';
import { expect, openInTool, pdfFile, test } from './helpers';

async function download(page: Page): Promise<Uint8Array> {
  await page.getByRole('button', { name: '完成' }).click();
  const waiting = page.waitForEvent('download');
  await page.getByRole('button', { name: '下載' }).click();
  return new Uint8Array(await readFile(await (await waiting).path()));
}

/** Applies a solid red mark and samples pages at 72 dpi. */
async function apply(
  page: Page,
  file: string,
  options: Record<string, unknown>
) {
  return page.evaluate(
    async ([name, extra]) => {
      const { openPdfjs, renderPage } = await import(
        '/pdf-signer/src/core/pdfjs.ts'
      );
      const { applyWatermark } = await import(
        '/pdf-signer/src/tools/watermark/applyWatermark.ts'
      );
      const { normalizeImage } = await import('/pdf-signer/src/core/image.ts');
      const canvas = new OffscreenCanvas(400, 200);
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#f00';
      ctx.fillRect(0, 0, 400, 200);
      const image = await normalizeImage(await canvas.convertToBlob());
      const response = await fetch(`/pdf-signer/__fixture/${name}`);
      const out = await applyWatermark(
        new Uint8Array(await response.arrayBuffer()),
        {
          image,
          widthPt: 200,
          anchor: 'mc',
          tile: false,
          opacity: 1,
          angle: 0,
          from: 1,
          to: 1,
          layer: 'over',
          ...(extra as object),
        } as never
      );
      const doc = await openPdfjs(out);
      const pages = [];
      for (let n = 1; n <= doc.numPages; n += 1) {
        const view = await renderPage(doc, n, { dpi: 72 });
        const { data } = view
          .getContext('2d')!
          .getImageData(0, 0, view.width, view.height);
        let [red, dark] = [0, 0];
        for (let i = 0; i < data.length; i += 4) {
          if (data[i] > 200 && data[i + 1] < 60) red += 1;
          if (data[i] < 90 && data[i + 1] < 90) dark += 1;
        }
        pages.push({ red, dark });
      }
      return { pages, bytes: [...out] };
    },
    [file, options] as const
  );
}

test('@source touches only the chosen pages and keeps form fields', async ({
  page,
  serve,
}) => {
  await serve({
    'plain.pdf': await fixtures.plain(4),
    'form.pdf': await fixtures.form(),
  });
  const { pages } = await apply(page, 'plain.pdf', { from: 2, to: 3 });
  expect(pages.map(({ red }) => red > 1000)).toEqual([
    false,
    true,
    true,
    false,
  ]);
  const { bytes } = await apply(page, 'form.pdf', {});
  const doc = await PDFDocument.load(new Uint8Array(bytes));
  expect(doc.getForm().getTextField('tenant.name').getText()).toBe(
    'Form value'
  );
});

test('@source goes over or under what is on the page', async ({ page, serve }) => {
  // The mark covers "SECRET keep" on every page.
  await serve({ 'rotated.pdf': await fixtures.rotated() });
  const all = { from: 1, to: 4, widthPt: 440 };
  const none = await apply(page, 'rotated.pdf', { ...all, opacity: 0 });
  const under = await apply(page, 'rotated.pdf', { ...all, layer: 'under' });
  const over = await apply(page, 'rotated.pdf', { ...all, layer: 'over' });
  none.pages.forEach(({ dark }, i) => {
    expect(dark).toBeGreaterThan(50);
    expect(Math.abs(under.pages[i].dark - dark)).toBeLessThan(dark * 0.35);
    expect(under.pages[i].red).toBeGreaterThan(20_000);
    expect(over.pages[i].dark).toBe(0);
  });
});

test('@source previews the same picture it exports', async ({ page, serve }) => {
  await openInTool(
    page,
    'watermark',
    pdfFile('rotated.pdf', await fixtures.rotated())
  );
  await expect(page.getByRole('button', { name: '完成' })).toBeDisabled();
  await page.getByLabel('文字內容').fill('機密 DRAFT');
  await page.getByLabel('顏色').fill('#ff0000');
  await page.getByRole('radio', { name: '右下' }).click();
  await expect(page.getByTestId('watermark')).toHaveCount(4);
  await page.waitForFunction(() =>
    [...document.querySelectorAll('[data-testid=watermark] img')].every(
      (img) => (img as HTMLImageElement).complete
    )
  );

  /** Edges of the red ink in a picture, as fractions. */
  const ink = (url: string) =>
    page.evaluate(async (source) => {
      const bitmap = await createImageBitmap(
        await (await fetch(source)).blob()
      );
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(bitmap, 0, 0);
      const { data, width, height } = ctx.getImageData(
        0,
        0,
        bitmap.width,
        bitmap.height
      );
      let [l, t, r, b] = [1, 1, 0, 0];
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] - data[i + 1] < 60) continue;
        const x = ((i / 4) % width) / width;
        const y = Math.floor(i / 4 / width) / height;
        [l, t, r, b] = [
          Math.min(l, x),
          Math.min(t, y),
          Math.max(r, x),
          Math.max(b, y),
        ];
      }
      return [l, t, r, b];
    }, url);

  const previews: number[][] = [];
  for (let i = 0; i < 4; i += 1) {
    const sheet = page.getByTestId('page').nth(i);
    // The whole page has to be on screen to photograph it.
    await sheet.evaluate((node) => (node.style.width = '460px'));
    await sheet.scrollIntoViewIfNeeded();
    await expect(sheet.locator('canvas')).toBeVisible();
    const shot = await sheet.screenshot();
    previews.push(
      await ink(`data:image/png;base64,${shot.toString('base64')}`)
    );
  }

  await serve({ 'out.pdf': await download(page) });
  for (let i = 0; i < 4; i += 1) {
    const url = await page.evaluate(async (n) => {
      const { openPdfjs, renderPage } = await import(
        '/pdf-signer/src/core/pdfjs.ts'
      );
      const response = await fetch('/pdf-signer/__fixture/out.pdf');
      const doc = await openPdfjs(new Uint8Array(await response.arrayBuffer()));
      return (await renderPage(doc, n, { dpi: 100 })).toDataURL();
    }, i + 1);
    (await ink(url)).forEach((edge, k) =>
      expect(Math.abs(edge - previews[i][k]), `page ${i + 1}`).toBeLessThan(
        0.012
      )
    );
  }
});

test('sets every option for text and pictures', async ({ page }) => {
  await openInTool(
    page,
    'watermark',
    pdfFile('a.pdf', await fixtures.plain(3))
  );
  const previews = page.getByTestId('watermark');
  await page.getByLabel('文字內容').fill('草稿');
  await expect(previews).toHaveCount(3);
  await expect(page.getByLabel('透明度')).toHaveValue('50');
  await expect(page.getByLabel('角度')).toHaveValue('45');

  const picture = () =>
    previews.first().locator('img').first().getAttribute('src');
  for (const change of [
    () => page.getByRole('button', { name: '粗體' }).click(),
    () => page.getByRole('button', { name: '斜體' }).click(),
    () => page.getByRole('button', { name: '底線' }).click(),
    () => page.getByLabel('字型').selectOption({ label: '明體' }),
    () => page.getByLabel('顏色').fill('#00aa00'),
  ]) {
    const before = await picture();
    await change();
    await expect.poll(picture).not.toBe(before);
  }
  const small = (await previews.first().locator('img').boundingBox())!;
  await page.getByLabel('大小').fill('96');
  await expect
    .poll(
      async () => (await previews.first().locator('img').boundingBox())!.width
    )
    .toBeGreaterThan(small.width * 1.5);

  await page.getByRole('radio', { name: '滿版' }).click();
  expect(await previews.first().locator('img').count()).toBeGreaterThan(4);
  await page.getByLabel('起始頁').fill('2');
  await expect(previews).toHaveCount(2);
  await page.getByLabel('結束頁').fill('1');
  await expect(page.getByRole('button', { name: '完成' })).toBeDisabled();
  await page.getByLabel('結束頁').fill('2');
  await expect(previews).toHaveCount(1);

  await page.getByRole('radio', { name: '圖片' }).click();
  await expect(previews).toHaveCount(0);
  await expect(page.getByRole('button', { name: '完成' })).toBeDisabled();
  await page.getByTestId('watermark-image').setInputFiles({
    name: 'logo.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64'
    ),
  });
  await expect(previews).toHaveCount(1);
  await page.getByRole('radio', { name: '下方' }).click();
  const output = await PDFDocument.load(await download(page));
  expect(output.getPageCount()).toBe(3);
});
