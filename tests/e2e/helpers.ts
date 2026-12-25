import { test as base, expect, type Page } from '@playwright/test';

/**
 * Fails any test whose page contacts another origin, and serves in-memory
 * fixtures to the page under `__fixture/`.
 */
export const test = base.extend<{
  serve: (files: Record<string, Uint8Array>) => Promise<void>;
}>({
  page: async ({ page }, use) => {
    const foreign: string[] = [];
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (/^(https?|wss?):$/.test(url.protocol) && url.hostname !== 'localhost')
        foreign.push(request.url());
    });
    await use(page);
    expect(foreign, 'requests to other origins').toEqual([]);
  },
  serve: async ({ page }, use) => {
    await use(async (files) => {
      await page.route('**/__fixture/*', (route) => {
        const name = decodeURIComponent(
          new URL(route.request().url()).pathname.split('/').pop() ?? ''
        );
        const body = files[name];
        return body
          ? route.fulfill({ body: Buffer.from(body) })
          : route.fulfill({ status: 404 });
      });
      if (page.url() === 'about:blank') await page.goto('./');
    });
  },
});

export { expect };

export const pdfFile = (name: string, bytes: Uint8Array) => ({
  name,
  mimeType: 'application/pdf',
  buffer: Buffer.from(bytes),
});

export async function openInTool(
  page: Page,
  tool: string,
  files: ReturnType<typeof pdfFile> | ReturnType<typeof pdfFile>[]
): Promise<void> {
  await page.goto(`./#/${tool}`);
  await page.getByTestId('file-input').first().setInputFiles(files);
}
