import type { Page } from '@playwright/test';
import * as fixtures from '../fixtures/build';
import { expect, openInTool, pdfFile, test } from './helpers';

test('draws upright at the chosen place on rotated, cropped pages', async ({
  page,
  serve,
}) => {
  await serve({ 'rotated.pdf': await fixtures.rotated() });
  const boxes = await page.evaluate(async () => {
    const { openPdfjs, renderPage } = await import(
      '/pdf-signer/src/core/pdfjs.ts'
    );
    const { applyStamps } = await import(
      '/pdf-signer/src/tools/sign/applyStamps.ts'
    );
    const { normalizeImage } = await import('/pdf-signer/src/core/image.ts');
    const canvas = new OffscreenCanvas(200, 100);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#f00';
    ctx.fillRect(0, 0, 100, 100);
    ctx.fillStyle = '#00f';
    ctx.fillRect(100, 0, 100, 100);
    const image = await normalizeImage(await canvas.convertToBlob());
    const response = await fetch('/pdf-signer/__fixture/rotated.pdf');
    const rect = { x: 0.2, y: 0.3, width: 0.4, height: 0.1 };
    const out = await applyStamps(
      new Uint8Array(await response.arrayBuffer()),
      [1, 2, 3, 4].map((n) => ({ id: `${n}`, page: n, rect, image }))
    );
    const doc = await openPdfjs(out);
    const result = [];
    for (let n = 1; n <= 4; n += 1) {
      const view = await renderPage(doc, n, { dpi: 72 });
      const { data, width } = view
        .getContext('2d')!
        .getImageData(0, 0, view.width, view.height);
      const find = (channel: number) => {
        let [l, t, r, b] = [1e9, 1e9, -1, -1];
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + channel] > 200 && data[i + 1] < 60 && data[i + 2 - channel] < 60) {
            const x = (i / 4) % width;
            const y = Math.floor(i / 4 / width);
            l = Math.min(l, x);
            t = Math.min(t, y);
            r = Math.max(r, x + 1);
            b = Math.max(b, y + 1);
          }
        }
        return [l, t, r, b];
      };
      const [w, h] = [view.width, view.height];
      const mid = 0.4 * w;
      const expected = {
        red: [0.2 * w, 0.3 * h, mid, 0.4 * h],
        blue: [mid, 0.3 * h, 0.6 * w, 0.4 * h],
      };
      const worst = (a: number[], b: number[]) =>
        Math.max(...a.map((v, i) => Math.abs(v - b[i])));
      result.push(
        Math.max(worst(find(0), expected.red), worst(find(2), expected.blue))
      );
    }
    return result;
  });
  for (const error of boxes) expect(error).toBeLessThanOrEqual(1.01);
});

test('turns a sideways phone photo upright and shrinks it', async ({ page }) => {
  await page.goto('./');
  const size = await page.evaluate(async () => {
    const { normalizeImage } = await import('/pdf-signer/src/core/image.ts');
    const canvas = new OffscreenCanvas(4000, 3000);
    canvas.getContext('2d')!.fillRect(0, 0, 4000, 3000);
    const jpg = new Uint8Array(
      await (
        await canvas.convertToBlob({ type: 'image/jpeg' })
      ).arrayBuffer()
    );
    // APP1 segment holding a single EXIF tag: Orientation = 6.
    const exif = [
      0xff, 0xe1, 0, 34, 69, 120, 105, 102, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8,
      0, 1, 1, 18, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0,
    ];
    const photo = new Blob([
      jpg.slice(0, 2),
      new Uint8Array(exif),
      jpg.slice(2),
    ]);
    const { width, height } = await normalizeImage(photo);
    return [width, height];
  });
  expect(size).toEqual([1500, 2000]);
});

async function drawSignature(page: Page) {
  await page.getByRole('button', { name: '新增簽名' }).click();
  const pad = page.getByTestId('signature-pad');
  const box = (await pad.boundingBox())!;
  await page.mouse.move(box.x + 40, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(box.x + 160, box.y + 110, { steps: 8 });
  await page.mouse.up();
  await page.getByRole('button', { name: '使用' }).click();
}

test('places, moves, resizes, copies and removes a drawn signature', async ({
  page,
}) => {
  await openInTool(page, 'sign', pdfFile('合約.pdf', await fixtures.plain(3)));
  await expect(page.getByRole('button', { name: '完成' })).toBeDisabled();
  await drawSignature(page);
  const stamps = page.getByTestId('stamp');
  await expect(stamps).toHaveCount(1);

  const before = (await stamps.first().boundingBox())!;
  await page.mouse.move(before.x + before.width / 2, before.y + 10);
  await page.mouse.down();
  await page.mouse.move(before.x + before.width / 2 + 60, before.y + 50, {
    steps: 4,
  });
  await page.mouse.up();
  const moved = (await stamps.first().boundingBox())!;
  expect(moved.x - before.x).toBeCloseTo(60, 0);
  expect(moved.y - before.y).toBeCloseTo(40, 0);

  const handle = (await page.getByTestId('resize').boundingBox())!;
  await page.mouse.move(handle.x + 5, handle.y + 5);
  await page.mouse.down();
  await page.mouse.move(handle.x + 65, handle.y + 25, { steps: 4 });
  await page.mouse.up();
  const resized = (await stamps.first().boundingBox())!;
  expect(resized.width).toBeGreaterThan(moved.width + 30);
  expect(resized.width / resized.height).toBeCloseTo(
    moved.width / moved.height,
    1
  );

  await page.getByLabel('複製到').selectOption('all');
  await expect(stamps).toHaveCount(3);
  await page.getByRole('button', { name: '復原' }).click();
  await expect(stamps).toHaveCount(1);
  await page.getByRole('button', { name: '重做' }).click();
  await expect(stamps).toHaveCount(3);
  await stamps.first().click();
  await page.getByRole('button', { name: '刪除' }).click();
  await expect(stamps).toHaveCount(2);
});

test('types a signature, uploads one, and adds a name and date', async ({
  page,
}) => {
  await openInTool(page, 'sign', pdfFile('a.pdf', await fixtures.plain(1)));
  const stamps = page.getByTestId('stamp');
  await page.getByRole('button', { name: '新增簽名' }).click();
  await page.getByRole('tab', { name: '打字' }).click();
  await page.getByLabel('簽名文字').fill('Kevin 王');
  await expect(page.getByRole('radio')).toHaveCount(3);
  await page.getByRole('button', { name: '使用' }).click();
  await expect(stamps).toHaveCount(1);

  await page.getByRole('button', { name: '新增簽名' }).click();
  await page.getByRole('tab', { name: '上傳' }).click();
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64'
  );
  await page
    .getByTestId('signature-file')
    .setInputFiles({ name: 's.png', mimeType: 'image/png', buffer: png });
  await page.getByRole('button', { name: '使用' }).click();
  await expect(stamps).toHaveCount(2);

  await page.getByLabel('姓名', { exact: true }).fill('王小明');
  await page.getByRole('button', { name: '放入姓名' }).click();
  await page.getByLabel('日期', { exact: true }).fill('2026-12-25');
  await page.getByRole('button', { name: '放入日期' }).click();
  await expect(stamps).toHaveCount(4);
});

test('exports the signature where the preview shows it', async ({ page }) => {
  await openInTool(page, 'sign', pdfFile('a.pdf', await fixtures.plain(1)));
  await drawSignature(page);
  await page.getByTestId('stamp').waitFor();
  const share = await page.evaluate(() => {
    const box = document
      .querySelector('[data-testid="stamp"]')!
      .getBoundingClientRect();
    const sheet = document
      .querySelector('[data-testid="page"]')!
      .getBoundingClientRect();
    return [
      (box.left - sheet.left) / sheet.width,
      (box.top - sheet.top) / sheet.height,
      (box.right - sheet.left) / sheet.width,
      (box.bottom - sheet.top) / sheet.height,
    ];
  });
  await page.getByRole('button', { name: '完成' }).click();
  await expect(page.getByLabel('檔名')).toHaveValue('a-已簽名.pdf');
  await page
    .getByTestId('continue')
    .getByRole('button', { name: '浮水印' })
    .click();
  await page.getByTestId('page').locator('canvas').waitFor();
  const ink = await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-testid="page"] canvas'
    )!;
    const { width, height } = canvas;
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, width, height);
    let [l, t, r, b] = [1, 1, 0, 0];
    for (let i = 0; i < data.length; i += 4) {
      const y = Math.floor(i / 4 / width) / height;
      if (data[i] > 120 || y < 0.15) continue; // skip the page's own heading
      const x = ((i / 4) % width) / width;
      l = Math.min(l, x);
      t = Math.min(t, y);
      r = Math.max(r, x);
      b = Math.max(b, y);
    }
    return [l, t, r, b];
  });
  ink.forEach((value, i) => expect(Math.abs(value - share[i])).toBeLessThan(0.01));
});

test('accepts a finger drawn signature', async ({ browser }) => {
  const context = await browser.newContext({
    baseURL: 'http://localhost:4173/pdf-signer/',
    hasTouch: true,
    isMobile: true,
    viewport: { width: 375, height: 720 },
  });
  const page = await context.newPage();
  await openInTool(page, 'sign', pdfFile('a.pdf', await fixtures.plain(1)));
  await page.getByRole('button', { name: '新增簽名' }).tap();
  const box = (await page.getByTestId('signature-pad').boundingBox())!;
  const client = await context.newCDPSession(page);
  const touch = (type: string, x?: number, y?: number) =>
    client.send('Input.dispatchTouchEvent', {
      type: type as 'touchStart',
      touchPoints: x === undefined ? [] : [{ x, y: y! }],
    });
  await touch('touchStart', box.x + 30, box.y + 40);
  for (let i = 1; i <= 6; i += 1)
    await touch('touchMove', box.x + 30 + i * 20, box.y + 40 + i * 8);
  await touch('touchEnd');
  await page.getByRole('button', { name: '使用' }).tap();
  await expect(page.getByTestId('stamp')).toHaveCount(1);
  await context.close();
});
