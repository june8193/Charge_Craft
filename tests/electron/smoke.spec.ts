import { expect, test, type Locator } from '@playwright/test';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { launchIsolatedElectron } from './electronHarness';

const PACKAGE_JSON = JSON.parse(
  readFileSync(resolve(__dirname, '../../package.json'), 'utf8'),
) as { version: string };

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function snapshotDirMtime(dirPath: string): number | null {
  if (!existsSync(dirPath)) {
    return null;
  }
  return statSync(dirPath).mtimeMs;
}

async function expectNonZeroRect(locator: Locator): Promise<void> {
  await expect(locator).toBeVisible();
  const rect = await locator.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { width: r.width, height: r.height };
  });
  expect(rect.width).toBeGreaterThan(0);
  expect(rect.height).toBeGreaterThan(0);
}

test.describe('Electron boot & Stage 0-1 smoke', () => {
  test('boots isolated Electron app, exposes preload version, renders Stage 0-1 spotlight rects, and captures PNG', async () => {
    const session = await launchIsolatedElectron();

    try {
      const { electronApp, page, userDataDir, storageRoot } = session;

      const hostDefaultUserDataDirs = await electronApp.evaluate(({ app }) => {
        const appData = app.getPath('appData');
        return [`${appData}/Charge Craft`, `${appData}/charge-craft`];
      });
      const beforeDefaultMtimes = hostDefaultUserDataDirs.map(snapshotDirMtime);

      const resolvedUserData = await electronApp.evaluate(({ app }) => app.getPath('userData'));
      expect(resolvedUserData).toBe(userDataDir);

      // Verify Preload bridge and HomeScreen version display
      const preloadVersion = await page.evaluate(async () => {
        const api = (window as unknown as { chargeCraftApi?: { getAppVersion?: () => Promise<string> } })
          .chargeCraftApi;
        return api?.getAppVersion ? await api.getAppVersion() : null;
      });
      expect(preloadVersion).toBe(PACKAGE_JSON.version);

      await expect(page.getByTestId('home-screen')).toBeVisible();
      await expect(page.locator('.cc-titlebar')).toContainText(`Charge Craft v${PACKAGE_JSON.version}`);

      // Start new game -> TechTree -> Stage 0-1
      await page.getByTestId('home-new-game-btn').click();
      await expect(page.getByTestId('tech-tree-overlay')).toBeVisible();

      await page.getByTestId('tech-node-0-1').click();
      await page.getByTestId('tech-inspector-go-btn').click();

      // Verify SpotlightOverlay welcome card has non-zero bounding rect
      await expectNonZeroRect(page.getByTestId('spotlight-welcome-card'));

      // Start walkthrough -> verify cutout has non-zero bounding rect
      await page.getByTestId('spotlight-start-btn').click();
      await expectNonZeroRect(page.getByTestId('spotlight-cutout'));

      // Verify background PNG screenshot capture works
      const pngBuffer = await page.screenshot({ type: 'png' });
      expect(pngBuffer.byteLength).toBeGreaterThan(1024);
      expect(pngBuffer.subarray(0, 8).equals(PNG_MAGIC)).toBe(true);

      // Verify isolated workspace storage was written and host default userData was untouched
      expect(existsSync(join(storageRoot, 'saves'))).toBe(true);
      const afterDefaultMtimes = hostDefaultUserDataDirs.map(snapshotDirMtime);
      expect(afterDefaultMtimes).toEqual(beforeDefaultMtimes);
    } finally {
      await session.close();
    }
  });
});
