import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import * as fixtures from '../fixtures/build';
import { expect, openInTool, pdfFile, test } from './helpers';

const TOOLS = [
  ['sign', '簽名'],
  ['watermark', '浮水印'],
  ['merge', '合併'],
  ['split', '分割'],
  ['redact', '馬賽克'],
] as const;

/** Completes the watermark tool, the quickest path to a result. */
async function finish(page: Page) {
  await page.getByTestId('page').first().waitFor();
  const text = page.getByLabel('文字內容');
  if (await text.count()) await text.fill('DRAFT');
  await page.getByRole('button', { name: '完成' }).click();
}

test('home links to the five tools and each address survives a reload', async ({
  page,
}) => {
  await page.goto('./');
  await expect(page.getByRole('main').getByRole('link')).toHaveCount(5);
  for (const [id, name] of TOOLS) {
    await page.goto('./#/');
    await page
      .getByRole('main')
      .getByRole('link', { name, exact: true })
      .click();
    await expect(page).toHaveURL(new RegExp(`#/${id}$`));
    await page.reload();
    await expect(
      page.getByRole('heading', { name, exact: true })
    ).toBeVisible();
  }
});

test('opens a dropped file', async ({ page }) => {
  await page.goto('./#/watermark');
  const bytes = [...(await fixtures.plain(2))];
  const transfer = await page.evaluateHandle((data) => {
    const value = new DataTransfer();
    value.items.add(
      new File([new Uint8Array(data)], '合約.pdf', { type: 'application/pdf' })
    );
    return value;
  }, bytes);
  await page
    .getByTestId('drop-zone')
    .dispatchEvent('drop', { dataTransfer: transfer });
  await expect(page.getByTestId('page')).toHaveCount(2);
  await expect(page.getByText('合約.pdf')).toBeVisible();
});

test('explains files it cannot open and lets another be chosen', async ({
  page,
}) => {
  const encrypted = new Uint8Array(
    readFileSync('tests/fixtures/encrypted.pdf')
  );
  await openInTool(page, 'sign', pdfFile('a.pdf', encrypted));
  await expect(page.getByRole('alert')).toHaveText('此 PDF 已加密');
  await page
    .getByTestId('file-input')
    .setInputFiles(pdfFile('b.pdf', await fixtures.xfa()));
  await expect(page.getByRole('alert')).toHaveText('不支援 XFA 表單');
  await page
    .getByTestId('file-input')
    .setInputFiles(pdfFile('c.pdf', new Uint8Array([1, 2])));
  await expect(page.getByRole('alert')).toHaveText('無法讀取此 PDF');
  await page
    .getByTestId('file-input')
    .setInputFiles(pdfFile('d.pdf', await fixtures.plain(1)));
  await expect(page.getByTestId('page')).toHaveCount(1);
});

test('warns before breaking a digital signature', async ({ page }) => {
  await openInTool(
    page,
    'watermark',
    pdfFile('signed.pdf', await fixtures.signed())
  );
  await finish(page);
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('原有的數位簽章將失效');
  await dialog.getByRole('button', { name: '取消' }).click();
  await expect(page.getByTestId('page')).toHaveCount(1);
  await finish(page);
  await dialog.getByRole('button', { name: '繼續' }).click();
  await expect(page.getByRole('button', { name: '下載' })).toBeVisible();
});

test('renames, downloads and hands the result to another tool', async ({
  page,
}) => {
  await openInTool(
    page,
    'watermark',
    pdfFile('合約.pdf', await fixtures.plain(2))
  );
  await finish(page);
  await expect(page.getByLabel('檔名')).toHaveValue('合約-浮水印.pdf');
  await page.getByLabel('檔名').fill('定稿');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '下載' }).click();
  expect((await download).suggestedFilename()).toBe('定稿.pdf');
  const next = page.getByTestId('continue').getByRole('button');
  await expect(next).toHaveText(['簽名', '合併', '分割', '馬賽克']);
  await next.filter({ hasText: '簽名' }).click();
  await expect(page).toHaveURL(/#\/sign$/);
  await expect(page.getByTestId('page')).toHaveCount(2);
  await expect(page.getByText('定稿.pdf')).toBeVisible();
});

test('asks before losing a result that was not downloaded', async ({
  page,
}) => {
  await openInTool(
    page,
    'watermark',
    pdfFile('a.pdf', await fixtures.plain(1))
  );
  await finish(page);
  await page.getByRole('button', { name: '下載' }).waitFor();
  const dialogs: string[] = [];
  page.on('dialog', (dialog) => {
    dialogs.push(dialog.type());
    void dialog.dismiss();
  });
  await page.getByRole('link', { name: '首頁' }).click();
  await expect.poll(() => dialogs).toEqual(['confirm']);
  await expect(page).toHaveURL(/#\/watermark$/);
  await expect(page.getByRole('button', { name: '下載' })).toBeVisible();

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '下載' }).click();
  await download;
  await page.getByRole('link', { name: '首頁' }).click();
  await expect(page).toHaveURL(/#\/$/);
  expect(dialogs).toEqual(['confirm']);
});

test('asks before a reload loses unsaved work', async ({ page }) => {
  await openInTool(
    page,
    'watermark',
    pdfFile('a.pdf', await fixtures.plain(1))
  );
  await finish(page);
  await page.getByRole('button', { name: '下載' }).waitFor();
  const asked = page.waitForEvent('dialog');
  const reload = page.reload().catch(() => undefined);
  const dialog = await asked;
  expect(dialog.type()).toBe('beforeunload');
  await dialog.accept();
  await reload;
});

test('keeps few canvases alive for a 200 page document', async ({ page }) => {
  await openInTool(
    page,
    'watermark',
    pdfFile('a.pdf', await fixtures.plain(200))
  );
  await expect(page.getByTestId('page')).toHaveCount(200);
  await expect(page.locator('canvas').first()).toBeVisible();
  await page.getByRole('button', { name: '第 150 頁' }).click();
  await expect(
    page.getByTestId('page').nth(149).locator('canvas')
  ).toBeVisible();
  expect(await page.locator('canvas').count()).toBeLessThan(20);
});

test('fits a phone screen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 720 });
  await openInTool(
    page,
    'watermark',
    pdfFile('a.pdf', await fixtures.plain(6))
  );
  await page.getByTestId('page').first().waitFor();
  const layout = await page.evaluate(() => {
    const box = (id: string) =>
      document.querySelector(`[data-testid="${id}"]`)!.getBoundingClientRect();
    const [first, second] = [
      ...document.querySelectorAll('[data-testid="thumbnails"] button'),
    ].map((node) => node.getBoundingClientRect());
    return {
      sideways: document.documentElement.scrollWidth > window.innerWidth,
      thumbsInRow: first.top === second.top,
      optionsAtBottom: Math.round(box('options').bottom) === window.innerHeight,
      finishVisible: box('finish').bottom <= window.innerHeight,
    };
  });
  expect(layout).toEqual({
    sideways: false,
    thumbsInRow: true,
    optionsAtBottom: true,
    finishVisible: true,
  });
});

test('still asks after an undownloaded result went to another tool', async ({
  page,
}) => {
  await openInTool(
    page,
    'watermark',
    pdfFile('a.pdf', await fixtures.plain(1))
  );
  await finish(page);
  await page
    .getByTestId('continue')
    .getByRole('button', { name: '簽名' })
    .click();
  await page.getByTestId('page').first().waitFor();
  const dialogs: string[] = [];
  page.on('dialog', (dialog) => {
    dialogs.push(dialog.type());
    void dialog.dismiss();
  });
  await page.getByRole('link', { name: '首頁' }).click();
  await expect.poll(() => dialogs).toEqual(['confirm']);
  await expect(page).toHaveURL(/#\/sign$/);
});

test('@source a job left behind does not show up in another tool', async ({ page }) => {
  await page.route(/split\/splitPdf\.ts$/, (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `export const splitPdf = (bytes) =>
        new Promise((done) => { window.release = () => done([bytes]); });`,
    })
  );
  page.on('dialog', (dialog) => void dialog.accept());
  await openInTool(page, 'split', pdfFile('a.pdf', await fixtures.plain(2)));
  await page.getByLabel('範圍 1').fill('1');
  await page.getByRole('button', { name: '完成' }).click();
  await page.waitForFunction(() => 'release' in window);
  await page.getByRole('link', { name: '首頁' }).click();
  await page
    .getByRole('main')
    .getByRole('link', { name: '馬賽克', exact: true })
    .click();
  await page
    .getByTestId('file-input')
    .setInputFiles(pdfFile('b.pdf', await fixtures.plain(3)));
  await expect(page.getByTestId('page')).toHaveCount(3);
  await page.evaluate(() =>
    (window as unknown as { release(): void }).release()
  );
  await page.waitForTimeout(500);
  await expect(page.getByTestId('page')).toHaveCount(3);
  await expect(page.getByRole('button', { name: '下載' })).toHaveCount(0);
});
