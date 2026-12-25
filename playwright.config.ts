import { defineConfig } from '@playwright/test';

const port = 4173;
const buildPort = 4174;
const site = (at: number) => `http://localhost:${at}/pdf-signer/`;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: 4,
  timeout: 30_000,
  reporter: 'line',
  outputDir: 'node_modules/.cache/playwright',
  use: {
    channel: 'chrome',
    acceptDownloads: true,
    viewport: { width: 1280, height: 800 },
  },
  projects: [
    { name: 'dev', use: { baseURL: site(port) } },
    // StrictMode runs effects twice in dev only, which can hide a bug that
    // every visitor of the built site hits.
    {
      name: 'build',
      use: { baseURL: site(buildPort) },
      testMatch: /(journey|merge-split|redact|shell|sign|watermark)\.spec\.ts/,
      // These load or replace source files, which only the dev server has.
      grepInvert: /@source/,
    },
  ],
  webServer: [
    {
      command: `yarn -s vite --port ${port} --strictPort`,
      url: site(port),
    },
    {
      command: `yarn -s vite build --outDir node_modules/.cache/e2e-build --emptyOutDir && yarn -s vite preview --outDir node_modules/.cache/e2e-build --port ${buildPort} --strictPort`,
      url: site(buildPort),
    },
  ],
});
