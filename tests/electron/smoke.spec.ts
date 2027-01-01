import { expect, test, type Locator, type Page } from '@playwright/test';
import { existsSync, mkdtempSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { seedStageEntrySave } from '../fixtures/stageSeedBuilder';
import {
  cleanupUserDataDir,
  launchIsolatedElectron,
  type IsolatedElectronSession,
} from './electronHarness';

const PACKAGE_JSON = JSON.parse(
  readFileSync(resolve(__dirname, '../../package.json'), 'utf8'),
) as { version: string };

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const STAGE_0_1_SOLUTION_C = [
  '#include <stdbool.h>',
  '#include <stdint.h>',
  '#define GPIO_DIR (*(volatile uint32_t *)0x40001000u)',
  '#define GPIO_OUT (*(volatile uint32_t *)0x40001004u)',
  'void tutorial_turn_on_status_led(void) {',
  '  GPIO_DIR |= (1u << 1);',
  '  GPIO_OUT |= (1u << 1);',
  '}',
  'int main(void) {',
  '  tutorial_turn_on_status_led();',
  '  while (1) {}',
  '  return 0;',
  '}',
].join('\n');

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

async function withSeededUserDataDir(
  stageId: string,
  run: (userDataDir: string) => Promise<void>,
): Promise<void> {
  const userDataDir = mkdtempSync(join(tmpdir(), 'charge-craft-electron-smoke-'));
  try {
    await seedStageEntrySave({ userDataDir, stageId });
    await run(userDataDir);
  } finally {
    cleanupUserDataDir(userDataDir);
  }
}

async function enterStageFromTechTree(page: Page, stageId: string): Promise<void> {
  await expect(page.getByTestId('tech-tree-overlay')).toBeVisible();
  await page.getByTestId(`tech-node-${stageId}`).click();
  await page.getByTestId('tech-inspector-go-btn').click();

  if (stageId !== '0-1') {
    const goalCta = page.getByTestId('stage-goal-dialog-cta-btn');
    await expect(goalCta).toBeVisible();
    await goalCta.click();
  }
  await expect(page.getByTestId('docked-workbench-shell')).toBeVisible();
}

async function continueIntoSeededWorkbench(page: Page, stageId: string): Promise<void> {
  await expect(page.getByTestId('home-continue-btn')).toBeEnabled();
  await page.getByTestId('home-continue-btn').click();
  await enterStageFromTechTree(page, stageId);
}

async function switchWorkbenchStage(page: Page, stageId: string): Promise<void> {
  await page.getByRole('button', { name: /Tech Tree/i }).click();
  await enterStageFromTechTree(page, stageId);
}

async function replaceActiveEditorContent(page: Page, content: string): Promise<void> {
  const cmContent = page.locator('.cm-content').first();
  await expect(cmContent).toBeVisible();
  await cmContent.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(content);
}

test.describe('Electron boot & persistence smoke (isolated sessions)', () => {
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

  test('persists edited source code to LocalFsStorage across full Electron restart', async () => {
    const marker = '// ELECTRON_PERSISTENCE_SMOKE_MARKER';

    await withSeededUserDataDir('1-1', async (userDataDir) => {
      const session1 = await launchIsolatedElectron({ userDataDir });
      try {
        await continueIntoSeededWorkbench(session1.page, '1-1');
        await replaceActiveEditorContent(
          session1.page,
          `${marker}\n#include <stdint.h>\nint main(void) { return 0; }\n`,
        );
        await expect(session1.page.getByTestId('dirty-tab-primary-0')).toHaveCount(0, {
          timeout: 10_000,
        });
      } finally {
        await session1.close();
      }

      const session2 = await launchIsolatedElectron({ userDataDir });
      try {
        await continueIntoSeededWorkbench(session2.page, '1-1');
        await expect(session2.page.locator('.cm-content').first()).toContainText(marker);
      } finally {
        await session2.close();
      }
    });
  });
});

test.describe.serial('Electron workbench smoke (shared seeded session)', () => {
  let userDataDir: string;
  let session: IsolatedElectronSession | null = null;

  test.beforeAll(async () => {
    userDataDir = mkdtempSync(join(tmpdir(), 'charge-craft-electron-smoke-'));
    await seedStageEntrySave({ userDataDir, stageId: '1-3' });
    session = await launchIsolatedElectron({ userDataDir });
    await continueIntoSeededWorkbench(session.page, '1-3');
  });

  test.afterAll(async () => {
    try {
      await session?.close();
    } finally {
      if (userDataDir) {
        cleanupUserDataDir(userDataDir);
      }
    }
  });

  test('pops out Oscilloscope into auxiliary BrowserWindow via query routing and restores dock on close', async () => {
    const { electronApp, page } = session!;

    const bottomPanel = page.getByTestId('bottom-panel');
    if (!(await bottomPanel.isVisible())) {
      await page.getByTestId('hud-toggle-bottom').click();
      await expect(bottomPanel).toBeVisible();
    }

    await page.getByTestId('drawer-tab-scope').click();
    const popoutBtn = page.getByTestId('popout-scope-btn');
    await expect(popoutBtn).toBeVisible();

    const auxWindowPromise = electronApp.waitForEvent('window');
    await popoutBtn.click();
    const auxPage = await auxWindowPromise;
    await auxPage.waitForLoadState('load');

    expect(auxPage.url()).toContain('auxTarget=');
    await expect(auxPage.getByTestId('auxiliary-window-view')).toBeVisible();
    await expect(auxPage.getByTestId('aux-editor-title')).toContainText('Oscilloscope');

    await expect(page.getByTestId('scope-popped-out-placeholder')).toBeVisible();

    await auxPage.close();
    await expect(page.getByTestId('scope-popped-out-placeholder')).toHaveCount(0);
    await expect(page.getByTestId('popout-scope-btn')).toBeVisible();
  });

  test('resizes docked left sidebar when dragging ResizeSash with real pointer coordinates', async () => {
    const { page } = session!;

    const leftSidebar = page.getByTestId('left-sidebar');
    const leftSash = page.getByTestId('left-sidebar-sash');
    await expect(leftSidebar).toBeVisible();
    await expect(leftSash).toBeVisible();

    const beforeSidebarBox = await leftSidebar.boundingBox();
    const sashBox = await leftSash.boundingBox();
    expect(beforeSidebarBox).not.toBeNull();
    expect(sashBox).not.toBeNull();

    const startX = sashBox!.x + sashBox!.width / 2;
    const startY = sashBox!.y + sashBox!.height / 2;

    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX + 80, startY, { steps: 6 });
    await page.mouse.up();

    const afterSidebarBox = await leftSidebar.boundingBox();
    expect(afterSidebarBox).not.toBeNull();
    expect(afterSidebarBox!.width).toBeGreaterThan(beforeSidebarBox!.width + 40);
  });

  test('edits firmware in CodeMirror, runs Simulation Worker in Sandbox Run, and passes VerifyClearModal', async () => {
    const { page } = session!;

    await switchWorkbenchStage(page, '0-1');

    const mainTab = page.locator('.cc-editor-tab-label', { hasText: 'main.c' }).first();
    if (await mainTab.isVisible()) {
      await mainTab.click();
    }

    await replaceActiveEditorContent(page, STAGE_0_1_SOLUTION_C);

    await page.getByTestId('sandbox-run-btn').click();
    await expect(page.getByTestId('testbed-led-status')).toHaveAttribute('data-on', 'true', {
      timeout: 15_000,
    });
    await expect(page.getByTestId('testbed-clock')).not.toHaveText(/\(0 cyc\)/);

    await page.getByTestId('verify-btn').click();
    const clearModal = page.getByTestId('verify-clear-modal');
    await expect(clearModal).toBeVisible({ timeout: 20_000 });
    await expect(clearModal).toContainText('PASS');
  });
});
