import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { build } from 'vite';
import { afterAll, describe, expect, it } from 'vitest';

const REPO_ROOT = resolve(__dirname, '../..');

function collectFilesRecursive(dir: string): string[] {
  const entries = readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectFilesRecursive(fullPath));
    } else {
      files.push(fullPath);
    }
  }
  return files;
}

function extractLocalAssetRefs(html: string): string[] {
  const refs: string[] = [];
  const attrPattern = /\b(?:src|href)=["']([^"']+)["']/g;
  for (const match of html.matchAll(attrPattern)) {
    const value = match[1];
    if (
      value.startsWith('http://') ||
      value.startsWith('https://') ||
      value.startsWith('//') ||
      value.startsWith('mailto:') ||
      value.startsWith('data:') ||
      value.startsWith('#')
    ) {
      continue;
    }
    refs.push(value);
  }
  return refs;
}

function assertRelativeAssetRefs(htmlPath: string, expectedPrefix: './' | '../'): void {
  const html = readFileSync(htmlPath, 'utf-8');
  const refs = extractLocalAssetRefs(html);
  expect(refs.length).toBeGreaterThanOrEqual(2);

  for (const ref of refs) {
    expect(ref.startsWith('/')).toBe(false);
    expect(ref.startsWith(expectedPrefix)).toBe(true);
    expect(existsSync(resolve(dirname(htmlPath), ref))).toBe(true);
  }
}

describe('Promo multipage production build & bundle isolation', () => {
  const tempDirs: string[] = [];

  function createTempOutDir(prefix: string): string {
    const dir = mkdtempSync(join(tmpdir(), prefix));
    tempDirs.push(dir);
    return dir;
  }

  afterAll(() => {
    for (const dir of tempDirs) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('builds root home and /changelog/ HTML entries with valid relative asset paths', async () => {
    const promoOutDir = createTempOutDir('charge-craft-promo-build-');

    await build({
      configFile: resolve(REPO_ROOT, 'vite.promo.config.ts'),
      logLevel: 'silent',
      build: {
        outDir: promoOutDir,
        emptyOutDir: true,
      },
    });

    const homeHtmlPath = join(promoOutDir, 'index.html');
    const changelogHtmlPath = join(promoOutDir, 'changelog', 'index.html');

    expect(existsSync(homeHtmlPath)).toBe(true);
    expect(existsSync(changelogHtmlPath)).toBe(true);

    assertRelativeAssetRefs(homeHtmlPath, './');
    assertRelativeAssetRefs(changelogHtmlPath, '../');
  }, 30_000);

  it('keeps Electron renderer production build isolated from promo-only entries and assets', async () => {
    const rendererOutDir = createTempOutDir('charge-craft-renderer-build-');

    await build({
      configFile: resolve(REPO_ROOT, 'vite.config.ts'),
      logLevel: 'silent',
      build: {
        outDir: rendererOutDir,
        emptyOutDir: true,
      },
    });

    expect(existsSync(join(rendererOutDir, 'index.html'))).toBe(true);
    expect(existsSync(join(rendererOutDir, 'changelog'))).toBe(false);

    const outputFiles = collectFilesRecursive(rendererOutDir).map((filePath) =>
      filePath.replace(/\\/g, '/'),
    );
    const forbiddenPromoTokens = [
      'promoLayout',
      'PromoHomePage',
      'PromoChangelogPage',
      'changelogMain',
      'changelogParser',
      'installerResolver',
      'showcaseData',
    ];

    for (const filePath of outputFiles) {
      for (const token of forbiddenPromoTokens) {
        expect(filePath).not.toContain(token);
      }
    }

    const pkg = JSON.parse(
      readFileSync(resolve(REPO_ROOT, 'package.json'), 'utf-8'),
    ) as { build?: { files?: string[] } };
    const electronPackagedFiles = pkg.build?.files ?? [];
    expect(electronPackagedFiles.some((pattern) => pattern.includes('promo'))).toBe(false);
  }, 120_000);
});
