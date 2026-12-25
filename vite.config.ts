import { createReadStream, existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

const PDFJS_DIRS = ['cmaps', 'standard_fonts', 'wasm', 'iccs'];

/** Serves the pdf.js data files from this site instead of a CDN. */
function pdfjsAssets(): Plugin {
  const root = 'node_modules/pdfjs-dist';
  return {
    name: 'pdfjs-assets',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const match = /\/pdfjs\/(\w+)\/([\w.-]+)$/.exec(request.url ?? '');
        const file = match && join(root, match[1], match[2]);
        if (!file || !PDFJS_DIRS.includes(match[1]) || !existsSync(file)) {
          next();
          return;
        }
        if (file.endsWith('.wasm'))
          response.setHeader('content-type', 'application/wasm');
        createReadStream(file).pipe(response);
      });
    },
    generateBundle() {
      for (const dir of PDFJS_DIRS)
        for (const name of readdirSync(join(root, dir)))
          this.emitFile({
            type: 'asset',
            fileName: `pdfjs/${dir}/${name}`,
            source: readFileSync(join(root, dir, name)),
          });
    },
  };
}

export default defineConfig({
  plugins: [react(), pdfjsAssets()],
  base: '/pdf-signer/',
  server: { port: 3000 },
  optimizeDeps: { exclude: ['@embedpdf/engine'] },
  test: { include: ['src/**/*.test.ts'] },
});
