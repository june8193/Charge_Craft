import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { formatWindowTitle } from './src/main/windowChrome';

const pkg = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf-8'),
) as { version?: string };

const appTitle = formatWindowTitle(pkg.version);

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'inject-app-title',
      transformIndexHtml(html) {
        return html.replace(/<title>.*?<\/title>/, `<title>${appTitle}</title>`);
      },
    },
  ],
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
