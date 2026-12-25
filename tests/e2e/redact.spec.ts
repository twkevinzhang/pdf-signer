import { readFile } from 'node:fs/promises';
import { crc32, deflateSync } from 'node:zlib';
import type { Locator, Page } from '@playwright/test';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import * as fixtures from '../fixtures/build';
import { expect, openInTool, pdfFile, test } from './helpers';
import { findLeaks } from './leakCheck';

/** A smooth blue photo at a usual print resolution. */
function photo(): Buffer {
  const [width, height] = [480, 320];
  const rows = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1)
      rows.set([30, 60 + (y >> 2), 200], y * (width * 3 + 1) + 1 + x * 3);
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const [size, check] = [Buffer.alloc(4), Buffer.alloc(4)];
    size.writeUInt32BE(data.length);
    check.writeUInt32BE(crc32(body));
    return Buffer.concat([size, body, check]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Page 1 has text and a picture, page 2 only a picture, page 3 more text. */
async function contract(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const picture = await doc.embedPng(photo());
  const [first, second, third] = [0, 1, 2].map(() => doc.addPage([600, 800]));
  const text = { x: 60, size: 20, font };
  first.drawText('Tenant ID A123456789', { ...text, y: 720 });
  first.drawText('Phone 0912-345-678 end', { ...text, y: 680 });
  first.drawImage(picture, { x: 60, y: 400, width: 240, height: 160 });
  second.drawImage(picture, { x: 60, y: 400, width: 240, height: 160 });
  third.drawText('Mail test@example.com end', { ...text, y: 720 });
  return doc.save();
}

const open = async (page: Page, bytes: Uint8Array, name = '合約.pdf') => {
  await openInTool(page, 'redact', pdfFile(name, bytes));
  await expect(page.getByTestId('mark-layer').first()).toBeVisible();
};
const marks = (page: Page) => page.getByTestId('mark');
const mode = (page: Page, name: string) =>
  page.getByRole('radio', { name, exact: true }).click();
const finish = (page: Page) =>
  page.getByRole('button', { name: '完成', exact: true });

/** Drags across a page; points are fractions of that page. */
async function drag(layer: Locator, points: [number, number][]) {
  await layer.scrollIntoViewIfNeeded();
  const box = (await layer.boundingBox())!;
  const { mouse } = layer.page();
  const at = ([x, y]: [number, number]) =>
    [box.x + x * box.width, box.y + y * box.height] as const;
  await mouse.move(...at(points[0]));
  await mouse.down();
  for (const point of points.slice(1))
    await mouse.move(...at(point), { steps: 6 });
  await mouse.up();
}

async function download(page: Page): Promise<Uint8Array> {
  const waiting = page.waitForEvent('download');
  await page.getByRole('button', { name: '下載' }).click();
  return new Uint8Array(await readFile(await (await waiting).path()));
}

test('paints over text, pictures and blank areas', async ({ page, serve }) => {
  const original = await contract();
  await open(page, original);
  await expect(finish(page)).toBeDisabled();
  const layer = page.getByTestId('mark-layer').first();

  await drag(layer, [
    [0.27, 0.095],
    [0.5, 0.095],
  ]); // the ID number
  await drag(layer, [
    [0.2, 0.36],
    [0.4, 0.44],
  ]); // the picture
  await drag(layer, [
    [0.7, 0.2],
    [0.8, 0.3],
  ]); // nothing there
  await expect(marks(page)).toHaveCount(3);

  // What the screen covers, as fractions of the page.
  const shown = await marks(page).evaluateAll((nodes) =>
    nodes.flatMap((node) =>
      [...node.querySelectorAll('[data-block]')].map((block) => {
        const page = node.closest('[data-testid="page"]')!;
        const [a, b] = [block, page].map((n) => n.getBoundingClientRect());
        return [
          (a.x - b.x) / b.width,
          (a.y - b.y) / b.height,
          a.width / b.width,
          a.height / b.height,
        ];
      })
    )
  );
  await finish(page).click();
  const output = await download(page);
  expect(await findLeaks(original, output, ['A123456789'])).toEqual([]);

  await serve({ 'in.pdf': original, 'out.pdf': output });
  const report = await page.evaluate(async (rects) => {
    const { openPdfjs, renderPage } = await import(
      '/pdf-signer/src/core/pdfjs.ts'
    );
    const pixels = [];
    for (const name of ['in.pdf', 'out.pdf']) {
      const response = await fetch(`/pdf-signer/__fixture/${name}`);
      const doc = await openPdfjs(new Uint8Array(await response.arrayBuffer()));
      const canvas = await renderPage(doc, 1, { dpi: 72 });
      pixels.push(
        canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
      );
    }
    const [before, after] = pixels;
    let kept = 0;
    let stray = 0;
    for (let y = 0; y < after.height; y += 1)
      for (let x = 0; x < after.width; x += 1) {
        const i = (y * after.width + x) * 4;
        // Distance to the marks: negative inside, in points.
        const distance = Math.min(
          ...rects.map(([rx, ry, rw, rh]) =>
            Math.max(
              rx * after.width - x - 0.5,
              x + 0.5 - (rx + rw) * after.width,
              ry * after.height - y - 0.5,
              y + 0.5 - (ry + rh) * after.height
            )
          )
        );
        const [r, g, b] = after.data.slice(i, i + 3);
        const gray = r === g && g === b && r > 80 && r < 225;
        if (distance < -1.5 && !gray) kept += 1;
        const change = Math.max(
          ...[0, 1, 2].map((k) =>
            Math.abs(before.data[i + k] - after.data[i + k])
          )
        );
        // Characters touched by a mark are covered whole.
        if (distance > 16 && change > 40) stray += 1;
      }
    return { kept, stray };
  }, shown);
  expect(report).toEqual({ kept: 0, stray: 0 });
});

test('offers three brush sizes', async ({ page }) => {
  await open(page, await contract());
  const layer = page.getByTestId('mark-layer').first();
  const heights: number[] = [];
  for (const [i, size] of ['小', '中', '大'].entries()) {
    await mode(page, size);
    await drag(layer, [
      [0.7, 0.25 + i * 0.1],
      [0.9, 0.25 + i * 0.1],
    ]);
    const box = (await marks(page).nth(i).boundingBox())!;
    const pageBox = (await layer.boundingBox())!;
    heights.push((box.height / pageBox.height) * 800);
  }
  const wanted = [12, 24, 48];
  heights.forEach((height, i) => {
    expect(height).toBeGreaterThanOrEqual(wanted[i] - 0.5);
    expect(height).toBeLessThanOrEqual(wanted[i] + 12.5);
  });
});

test('deletes, undoes and redoes single strokes', async ({ page }) => {
  await open(page, await contract());
  const layer = page.getByTestId('mark-layer').first();
  await drag(layer, [
    [0.7, 0.2],
    [0.9, 0.2],
  ]);
  await drag(layer, [
    [0.7, 0.3],
    [0.9, 0.3],
  ]);
  await page.getByRole('button', { name: '復原' }).click();
  await expect(marks(page)).toHaveCount(1);
  await page.getByRole('button', { name: '重做' }).click();
  await expect(marks(page)).toHaveCount(2);
  const second = (await marks(page).nth(1).boundingBox())!;

  await mode(page, '選取');
  await drag(layer, [[0.8, 0.2]]);
  await page.getByRole('button', { name: '刪除' }).click();
  await expect(marks(page)).toHaveCount(1);
  expect((await marks(page).first().boundingBox())!.y).toBeCloseTo(second.y, 0);
  await drag(layer, [[0.8, 0.3]]);
  await page.keyboard.press('Delete');
  await expect(marks(page)).toHaveCount(0);
  await expect(finish(page)).toBeDisabled();
});

test('draws, moves, resizes and deletes a box', async ({ page }) => {
  await open(page, await contract());
  const layer = page.getByTestId('mark-layer').first();
  await mode(page, '框選');
  await drag(layer, [
    [0.2, 0.2],
    [0.4, 0.3],
  ]);
  await drag(layer, [
    [0.6, 0.6],
    [0.601, 0.601],
  ]); // a slip of the hand
  await expect(marks(page)).toHaveCount(1);
  const pageBox = (await layer.boundingBox())!;
  const first = (await marks(page).boundingBox())!;
  expect(first.width).toBeCloseTo(pageBox.width * 0.2, -1);

  await drag(layer, [
    [0.3, 0.25],
    [0.5, 0.35],
  ]);
  const moved = (await marks(page).boundingBox())!;
  expect(moved.x - first.x).toBeCloseTo(pageBox.width * 0.2, -1);
  expect(moved.width).toBeCloseTo(first.width, 0);

  const handle = (await page.getByTestId('resize').boundingBox())!;
  await page.mouse.move(handle.x + 8, handle.y + 8);
  await page.mouse.down();
  await page.mouse.move(handle.x + 58, handle.y + 28, { steps: 4 });
  await page.mouse.up();
  const resized = (await marks(page).boundingBox())!;
  expect(resized.width - moved.width).toBeCloseTo(50, -1);
  expect(resized.height - moved.height).toBeCloseTo(20, -1);

  await page.getByRole('button', { name: '復原' }).click();
  expect((await marks(page).boundingBox())!.width).toBeCloseTo(moved.width, 0);
  await page.getByRole('button', { name: '重做' }).click();
  await page.getByRole('button', { name: '刪除' }).click();
  await expect(marks(page)).toHaveCount(0);
});

test('finds text and sensitive data, and marks a whole page', async ({
  page,
}) => {
  const original = await contract();
  await open(page, original);
  await expect(
    page.getByTestId('thumbnails').getByRole('button').nth(1)
  ).toContainText('無文字');
  await expect(
    page.getByTestId('thumbnails').getByRole('button').first()
  ).not.toContainText('無文字');

  await page.getByRole('button', { name: '自動檢測' }).click();
  const list = page.getByTestId('matches');
  await expect(list.getByRole('checkbox')).toHaveCount(3);
  for (const box of await list.getByRole('checkbox').all())
    await expect(box).toBeChecked();
  await expect(marks(page)).toHaveCount(3);
  await list.getByRole('checkbox', { name: '0912-345-678' }).uncheck();
  await expect(marks(page)).toHaveCount(2);

  await list.getByRole('button', { name: 'test@example.com' }).click();
  await expect(marks(page).last()).toBeInViewport();
  await expect(
    page.getByTestId('thumbnails').locator('[aria-current="true"]')
  ).toHaveAccessibleName('第 3 頁');

  await page.getByRole('button', { name: '整頁' }).click();
  await expect(marks(page)).toHaveCount(3);
  await page.getByRole('button', { name: '整頁' }).click();
  await expect(marks(page)).toHaveCount(2);

  await page.getByLabel('搜尋', { exact: true }).fill('ｔｅｎａｎｔ');
  await page.getByLabel('搜尋', { exact: true }).press('Enter');
  await expect(list.getByRole('checkbox')).toHaveCount(4);
  // The same search again adds nothing.
  await page.getByLabel('搜尋', { exact: true }).press('Enter');
  await page.getByLabel('搜尋', { exact: true }).fill('nowhere');
  await page.getByRole('button', { name: '標記搜尋結果' }).click();
  await expect(page.getByText('找不到')).toBeVisible();
  await expect(list.getByRole('checkbox')).toHaveCount(4);

  await finish(page).click();
  const output = await download(page);
  const secrets = ['A123456789', 'test@example.com', 'Tenant'];
  expect(await findLeaks(original, output, secrets)).toEqual([]);
  expect(await findLeaks(original, output, ['0912-345-678'])).toHaveLength(1);
});

test('finds what was typed into a form', async ({ page }) => {
  const original = await fixtures.form('A123456789');
  await open(page, original, 'A123456789.pdf');
  await page.getByRole('button', { name: '自動檢測' }).click();
  await expect(page.getByTestId('matches').getByRole('checkbox')).toHaveCount(
    1
  );
  await finish(page).click();
  await expect(page.getByLabel('檔名')).toHaveValue('已馬賽克.pdf');
  expect(
    await findLeaks(original, await download(page), ['A123456789'])
  ).toEqual([]);
});

test('asks before pages become pictures', async ({ page }) => {
  await open(page, await fixtures.drawing('layer'));
  const layer = page.getByTestId('mark-layer').first();
  await drag(layer, [
    [0.3, 0.3],
    [0.5, 0.3],
  ]);
  await finish(page).click();
  const dialog = page.getByRole('dialog', { name: '第 1 頁將轉為圖片' });
  await dialog.getByRole('button', { name: '取消' }).click();
  await expect(marks(page)).toHaveCount(1);
  await finish(page).click();
  await dialog.getByRole('button', { name: '繼續' }).click();
  await expect(page.getByRole('button', { name: '下載' })).toBeVisible();
});

test('shows progress, can be cancelled, and runs once', async ({ page }) => {
  await open(page, await fixtures.plain(40));
  await page.getByLabel('搜尋', { exact: true }).fill('Page');
  await page.getByLabel('搜尋', { exact: true }).press('Enter');
  await expect(page.getByTestId('matches').getByRole('checkbox')).toHaveCount(
    40
  );
  await finish(page).click();
  await expect(page.getByTestId('finish')).toContainText(/處理中 [1-9]\d*%/);
  await page.getByRole('button', { name: '取消' }).click();
  await expect(finish(page)).toBeEnabled();
  await expect(marks(page)).toHaveCount(40);

  await page.evaluate(() => {
    const counter = window as unknown as { made: number };
    counter.made = 0;
    const real = URL.createObjectURL;
    URL.createObjectURL = (value) => {
      if (value instanceof Blob && value.type === 'application/pdf')
        counter.made += 1;
      return real.call(URL, value);
    };
  });
  await finish(page).dblclick();
  await expect(page.getByRole('button', { name: '下載' })).toHaveCount(1, {
    timeout: 20_000,
  });
  await download(page);
  expect(
    await page.evaluate(() => (window as unknown as { made: number }).made)
  ).toBe(1);
});

test('offers a retry when the engine does not load', async ({ page }) => {
  await page.route(/embedpdf\.wasm$/, (route) => route.abort(), { times: 1 });
  await open(page, await contract());
  const layer = page.getByTestId('mark-layer').first();
  await drag(layer, [
    [0.7, 0.2],
    [0.9, 0.2],
  ]);
  await finish(page).click();
  const retry = page.getByRole('button', { name: '重試' });
  await expect(retry).toBeVisible();
  await expect(page.getByRole('button', { name: '下載' })).toHaveCount(0);
  await expect(marks(page)).toHaveCount(1);
  // A mark added after the failure must not be forgotten.
  await drag(layer, [
    [0.27, 0.095],
    [0.5, 0.095],
  ]);
  await retry.click();
  const output = await download(page);
  expect(await findLeaks(await contract(), output, ['A123456789'])).toEqual([]);
});

test('one finger paints and two fingers scroll', async ({ browser }) => {
  const context = await browser.newContext({
    baseURL: 'http://localhost:4173/pdf-signer/',
    hasTouch: true,
    isMobile: true,
    viewport: { width: 375, height: 720 },
  });
  const page = await context.newPage();
  await open(page, await contract());
  const client = await context.newCDPSession(page);
  const touch = (type: string, ...points: [number, number][]) =>
    client.send('Input.dispatchTouchEvent', {
      type: type as 'touchStart',
      touchPoints: points.map(([x, y], id) => ({ x, y, id })),
    });
  const stage = page.getByRole('main');
  const scrolled = () => stage.evaluate((node) => node.scrollTop);
  const box = (await stage.boundingBox())!;
  const [x, y] = [box.x + 120, box.y + 160];

  await touch('touchStart', [x, y]);
  for (let i = 1; i <= 6; i += 1)
    await touch('touchMove', [x + i * 5, y - i * 15]);
  await touch('touchEnd');
  await expect(marks(page)).toHaveCount(1);
  expect(await scrolled()).toBe(0);

  await touch('touchStart', [x, y]);
  await touch('touchStart', [x, y], [x + 80, y]);
  for (let i = 1; i <= 6; i += 1)
    await touch('touchMove', [x, y - i * 15], [x + 80, y - i * 15]);
  await touch('touchEnd');
  expect(await scrolled()).toBeGreaterThan(60);
  await expect(marks(page)).toHaveCount(1);
  await context.close();
});

for (const [step, bytes] of [
  ['redact', () => fixtures.plain(1)],
  ['flatten', () => fixtures.form()],
] as const)
  test(`cancels at once while the engine is busy with ${step}`, async ({
    page,
  }) => {
    await page.route(/engine\/pdfium\.ts$/, (route) =>
      route.fulfill({
        contentType: 'text/javascript',
        body: `import * as real from '/pdf-signer/src/engine/pdfium.ts?real';
          export * from '/pdf-signer/src/engine/pdfium.ts?real';
          export const getEngine = async () => ({
            ...(await real.getEngine()),
            ${step}: () => { window.stuck = true; return new Promise(() => {}); },
          });`,
      })
    );
    await open(page, await bytes());
    const layer = page.getByTestId('mark-layer').first();
    await drag(layer, [
      [0.1, 0.09],
      [0.3, 0.09],
    ]);
    await finish(page).click();
    await page.waitForFunction(() => 'stuck' in window);
    await page.getByRole('button', { name: '取消' }).click();
    await expect(finish(page)).toBeEnabled();
    await expect(marks(page)).toHaveCount(1);
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
