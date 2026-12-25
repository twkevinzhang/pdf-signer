import { defineConfig } from '@playwright/test';

const port = 4173;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: 4,
  timeout: 30_000,
  reporter: 'line',
  outputDir: 'node_modules/.cache/playwright',
  use: {
    baseURL: `http://localhost:${port}/pdf-signer/`,
    channel: 'chrome',
    acceptDownloads: true,
    viewport: { width: 1280, height: 800 },
  },
  webServer: {
    command: `yarn -s vite --port ${port} --strictPort`,
    url: `http://localhost:${port}/pdf-signer/`,
  },
});
