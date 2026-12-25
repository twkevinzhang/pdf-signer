import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import * as fixtures from '../fixtures/build';
import { expect, openInTool, pdfFile, test } from './helpers';
import { findLeaks } from './leakCheck';

const click = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).click();

async function download(page: Page) {
  const waiting = page.waitForEvent('download');
  await click(page, '下載');
  const file = await waiting;
  return {
    name: file.suggestedFilename(),
    bytes: new Uint8Array(await readFile(await file.path())),
  };
}

async function expectNothingStored(page: Page) {
  expect(
    await page.evaluate(async () => ({
      local: localStorage.length,
      session: sessionStorage.length,
      databases: (await indexedDB.databases()).length,
      caches: (await caches.keys()).length,
      cookies: document.cookie,
    }))
  ).toEqual({ local: 0, session: 0, databases: 0, caches: 0, cookies: '' });
}

/** The least each tool needs before it can finish. */
const USE: Record<string, (page: Page) => Promise<void>> = {
  sign: async (page) => {
    await page.getByLabel('姓名', { exact: true }).fill('王小明');
    await click(page, '放入姓名');
    await page.getByTestId('stamp').waitFor();
  },
  watermark: (page) => page.getByLabel('文字內容').fill('草稿'),
  merge: async (page) =>
    page
      .getByTestId('add-files')
      .setInputFiles(pdfFile('b.pdf', await fixtures.plain(1))),
  split: (page) => page.getByLabel('範圍 1').fill('1'),
  redact: async (page) => {
    await page.getByLabel('搜尋', { exact: true }).fill('Page 1');
    await page.getByLabel('搜尋', { exact: true }).press('Enter');
    await page.getByTestId('mark').first().waitFor();
  },
};

for (const [tool, use] of Object.entries(USE))
  test(`${tool} works from opening to downloading`, async ({ page }) => {
    await openInTool(page, tool, pdfFile('合約.pdf', await fixtures.plain(2)));
    await use(page);
    await click(page, '完成');
    expect((await download(page)).name).toMatch(/^合約-.+\.pdf$/);
    await expectNothingStored(page);
  });

test('hands one file from merging to a watermark to redaction', async ({
  page,
}) => {
  const engine: string[] = [];
  page.on('request', (request) => {
    // The production build adds a hash to the name.
    if (/embedpdf[^/]*\.wasm$/.test(request.url())) engine.push(request.url());
  });
  const next = async (name: string) => {
    await page
      .getByTestId('continue')
      .getByRole('button', { name, exact: true })
      .click();
    await expect(page.getByTestId('page')).toHaveCount(3);
  };
  const original = await fixtures.plain(2);
  await openInTool(page, 'merge', pdfFile('合約.pdf', original));
  await USE.merge(page);
  await click(page, '完成');
  await next('浮水印');
  await USE.watermark(page);
  await click(page, '完成');
  await next('馬賽克');
  expect(engine).toEqual([]);

  await USE.redact(page);
  // "Page 1" of both merged files.
  await expect(page.getByTestId('mark')).toHaveCount(2);
  await click(page, '完成');
  const { bytes } = await download(page);
  expect(await findLeaks(original, bytes, ['Page 1'])).toEqual([]);
  expect(await findLeaks(original, bytes, ['Page 2'])).toEqual(['Page 2']);
  expect(engine.length).toBeGreaterThan(0);
  await expectNothingStored(page);
});
