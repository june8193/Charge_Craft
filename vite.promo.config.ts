import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const pkg = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf-8'),
) as { version?: string };

export default defineConfig({
  root: resolve(__dirname, 'promo'),
  publicDir: resolve(__dirname, 'promo/public'),
  plugins: [react()],
  base: './',
  define: {
    __PROMO_APP_VERSION__: JSON.stringify(pkg.version ?? '2.5.0'),
  },
  server: {
    fs: {
      allow: [resolve(__dirname)],
    },
  },
  build: {
    outDir: resolve(__dirname, 'dist-promo'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'promo/index.html'),
        changelog: resolve(__dirname, 'promo/changelog/index.html'),
      },
    },
  },
});
