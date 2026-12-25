import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { unzipSync } from 'fflate';
import { PDFDocument } from 'pdf-lib';
import * as fixtures from '../fixtures/build';
import { expect, openInTool, pdfFile, test } from './helpers';

/** A file whose pages can be told apart by their width. */
async function sized(...widths: number[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (const width of widths)
    doc.addPage([width, 500]).drawText(`${width}`, { x: 20, y: 300 });
  return doc.save();
}
const widthsOf = async (bytes: Uint8Array) =>
  (await PDFDocument.load(bytes)).getPages().map((p) => p.getWidth());

const finish = (page: Page) => page.getByRole('button', { name: '完成' });
async function download(page: Page) {
  const waiting = page.waitForEvent('download');
  await page.getByRole('button', { name: '下載' }).click();
  const file = await waiting;
  return {
    name: file.suggestedFilename(),
    bytes: new Uint8Array(await readFile(await file.path())),
  };
}

function watchEngine(page: Page): string[] {
  const requests: string[] = [];
  page.on('request', (request) => {
    if (/pdfium.*wasm|embedpdf\.wasm/.test(request.url()))
      requests.push(request.url());
  });
  return requests;
}

test('orders files by dragging and by keyboard, then merges them', async ({
  page,
}) => {
  const engine = watchEngine(page);
  const [a, b, c] = await Promise.all([
    sized(301),
    sized(302, 303),
    sized(304),
  ]);
  await openInTool(page, 'merge', pdfFile('a.pdf', a));
  await expect(page.getByTestId('file-card')).toHaveCount(1);
  await expect(finish(page)).toBeDisabled();
  await page
    .getByTestId('add-files')
    .setInputFiles([pdfFile('b.pdf', b), pdfFile('c.pdf', c)]);
  const cards = page.getByTestId('file-card');
  await expect(cards).toHaveCount(3);
  await expect(cards.nth(1)).toContainText('b.pdf');
  await expect(cards.nth(1)).toContainText('2 頁');
  await expect(cards.locator('canvas')).toHaveCount(3);

  // c goes first by mouse
  const [from, to] = [
    (await cards.nth(2).boundingBox())!,
    (await cards.nth(0).boundingBox())!,
  ];
  await page.mouse.move(from.x + 60, from.y + 60);
  await page.mouse.down();
  await page.mouse.move(to.x + 60, to.y + 60, { steps: 10 });
  await page.mouse.up();
  await expect(cards.nth(0)).toContainText('c.pdf');

  // a goes last by keyboard
  await cards.nth(1).focus();
  await page.keyboard.press('ArrowRight');
  await expect(cards.nth(2)).toContainText('a.pdf');
  await expect(cards.nth(2)).toBeFocused();

  // the same file may be used twice, and removed again
  await page.getByTestId('add-files').setInputFiles(pdfFile('a.pdf', a));
  await expect(cards).toHaveCount(4);
  await page.getByTestId('add-files').setInputFiles(pdfFile('a.pdf', a));
  await expect(cards).toHaveCount(5);
  await cards.nth(4).getByRole('button', { name: /移除/ }).click();
  await expect(cards).toHaveCount(4);

  await finish(page).click();
  const { name, bytes } = await download(page);
  expect(name).toBe('c-已合併.pdf');
  expect(await widthsOf(bytes)).toEqual([304, 302, 303, 301, 301]);
  expect(engine).toEqual([]);
});

test('keeps the files when one more cannot be opened', async ({ page }) => {
  await openInTool(page, 'merge', pdfFile('a.pdf', await sized(301)));
  await page
    .getByTestId('add-files')
    .setInputFiles(pdfFile('x.pdf', new Uint8Array([1, 2])));
  await expect(page.getByRole('alert')).toHaveText('無法讀取此 PDF');
  await expect(page.getByTestId('file-card')).toHaveCount(1);
});

test('@source shows both values of forms that use the same field name', async ({
  page,
  serve,
}) => {
  await openInTool(page, 'merge', [
    pdfFile('a.pdf', await fixtures.form('Alice')),
    pdfFile('b.pdf', await fixtures.form('Bob')),
  ]);
  await finish(page).click();
  const { bytes } = await download(page);
  await serve({ 'out.pdf': bytes });
  const texts = await page.evaluate(async () => {
    const { openPdfjs } = await import('/pdf-signer/src/core/pdfjs.ts');
    const response = await fetch('/pdf-signer/__fixture/out.pdf');
    const doc = await openPdfjs(new Uint8Array(await response.arrayBuffer()));
    const out = [];
    for (let n = 1; n <= doc.numPages; n += 1) {
      const { items } = await (await doc.getPage(n)).getTextContent();
      out.push(items.map((item) => ('str' in item ? item.str : '')).join(''));
    }
    return out;
  });
  expect(texts).toEqual(['Alice', 'Bob']);
});

test('turns pages with hidden layers into pictures when asked', async ({
  page,
}) => {
  await openInTool(page, 'merge', [
    pdfFile('圖.pdf', await fixtures.drawing('layer')),
    pdfFile('b.pdf', await sized(301)),
  ]);
  await finish(page).click();
  const dialog = page.getByRole('dialog', {
    name: '圖.pdf 第 1 頁將轉為圖片',
  });
  await dialog.getByRole('button', { name: '取消' }).click();
  await expect(page.getByTestId('file-card')).toHaveCount(2);
  await finish(page).click();
  await dialog.getByRole('button', { name: '繼續' }).click();
  await expect(page.getByRole('button', { name: '下載' })).toBeVisible();
});

test('splits by ranges into a ZIP', async ({ page }) => {
  const engine = watchEngine(page);
  const source = await sized(301, 302, 303, 304);
  await openInTool(page, 'split', pdfFile('合約.pdf', source));
  await page.getByLabel('範圍 1').fill('1-2');
  await page.getByRole('button', { name: '新增範圍' }).click();
  await page.getByLabel('範圍 2').fill('9');
  await expect(finish(page)).toBeDisabled();
  await page.getByLabel('範圍 2').fill('3-4');
  await page.getByRole('button', { name: '新增範圍' }).click();
  await page.getByLabel('範圍 3').fill('1-2');
  await finish(page).click();
  await expect(page.getByTestId('continue')).toHaveCount(0);
  const { name, bytes } = await download(page);
  expect(name).toBe('合約-分割.zip');
  const files = unzipSync(bytes);
  expect(Object.keys(files)).toEqual([
    '合約-1-2.pdf',
    '合約-3-4.pdf',
    '合約-1-2-2.pdf',
  ]);
  expect(await widthsOf(files['合約-3-4.pdf'])).toEqual([303, 304]);
  expect(engine).toEqual([]);
});

test('splits every N pages, and picks pages into one file', async ({
  page,
}) => {
  const source = await sized(301, 302, 303, 304, 305);
  await openInTool(page, 'split', pdfFile('合約.pdf', source));
  await page.getByRole('radio', { name: '每 N 頁' }).click();
  await page.getByLabel('頁數').fill('2');
  await finish(page).click();
  const zip = unzipSync((await download(page)).bytes);
  expect(Object.keys(zip)).toEqual([
    '合約-1-2.pdf',
    '合約-3-4.pdf',
    '合約-5.pdf',
  ]);

  await page.reload();
  await page
    .getByTestId('file-input')
    .setInputFiles(pdfFile('合約.pdf', source));
  await page.getByRole('radio', { name: '挑選' }).click();
  await expect(finish(page)).toBeDisabled();
  const thumbs = page.getByTestId('thumbnails').getByRole('button');
  await thumbs.nth(3).click();
  await thumbs.nth(1).click();
  await thumbs.nth(2).click();
  await thumbs.nth(2).click();
  await finish(page).click();
  const picked = await download(page);
  expect(picked.name).toBe('合約-分割.pdf');
  expect(await widthsOf(picked.bytes)).toEqual([302, 304]);
});
