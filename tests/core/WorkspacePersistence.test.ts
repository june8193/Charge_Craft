import { describe, expect, it } from 'vitest';
import {
  WorkspacePersistence,
  InMemoryStorage,
  clampWorkbenchLayout,
  computeResizedBounds,
  createDefaultWorkbenchLayout,
  toggleWindowMaximize,
  withFocusedWindow,
  type SaveEnvelopeV1,
} from '../../src/core/persistence/WorkspacePersistence';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';

describe('WorkspacePersistence', () => {
  it('saves and restores SaveEnvelope v1 excluding binary artifacts', async () => {
    const storage = new InMemoryStorage();
    const persistence = new WorkspacePersistence(storage);
    const vfs = new WorkspaceVfs();
    vfs.write('src/main.c', 'int main(void) { return 42; }\n');
    vfs.write('build/main.o', 'ELF_BINARY_STUFF');
    vfs.write('build/main.i', 'PREPROCESSED');
    vfs.write('build/firmware.elf', 'ELF');

    const layout = createDefaultWorkbenchLayout({ width: 1440, height: 900 });
    layout.windows.mainEditor.x = 120;
    layout.windows.mainEditor.y = 80;

    await persistence.save({
      vfs,
      layout,
      stageProgress: { '1-1': { status: 'cleared' } },
    });

    const raw = await storage.readText('workspace.json');
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw!) as SaveEnvelopeV1;
    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.playerFiles.map((f) => f.path)).toEqual(['src/main.c']);

    const restored = await persistence.load({
      overlayFiles: { 'system/crt0.s': '.globl _start\n' },
      viewport: { width: 1440, height: 900 },
      starterFiles: { 'src/main.c': '// starter should NOT overwrite' },
    });

    expect(restored.vfs.read('src/main.c')?.content).toBe('int main(void) { return 42; }\n');
    expect(restored.layout.windows.mainEditor.x).toBe(120);
    expect(restored.stageProgress['1-1']?.status).toBe('cleared');
  });

  it('seeds starter files non-destructively only when workspace is fresh', async () => {
    const storage = new InMemoryStorage();
    const persistence = new WorkspacePersistence(storage);

    const fresh = await persistence.load({
      viewport: { width: 1280, height: 720 },
      starterFiles: { 'src/main.c': '// starter 1-1' },
    });

    expect(fresh.vfs.read('src/main.c')?.content).toBe('// starter 1-1');
  });

  it('clamps floating window coordinates inside viewport on load and resize', () => {
    const layout = createDefaultWorkbenchLayout({ width: 1920, height: 1080 });
    layout.windows.mainEditor.x = 1750;
    layout.windows.mainEditor.y = 980;
    layout.windows.mainEditor.width = 680;
    layout.windows.mainEditor.height = 520;

    const clamped = clampWorkbenchLayout(layout, { width: 1024, height: 640 });
    const win = clamped.windows.mainEditor;

    expect(win.width).toBeLessThanOrEqual(1024);
    expect(win.height).toBeLessThanOrEqual(640);
    expect(win.x).toBeGreaterThanOrEqual(0);
    expect(win.y).toBeGreaterThanOrEqual(0);
    expect(win.x + win.width).toBeLessThanOrEqual(1024);
    expect(win.y + win.height).toBeLessThanOrEqual(640);
  });

  it('persists and viewport-clamps floating datasheet window and defaults missing datasheet in legacy v1 saves', async () => {
    const storage = new InMemoryStorage();
    const persistence = new WorkspacePersistence(storage);
    const vfs = new WorkspaceVfs();
    vfs.write('src/main.c', 'int main(void) { return 0; }\n');

    const layout = createDefaultWorkbenchLayout({ width: 1440, height: 900 });
    layout.windows.datasheet.isOpen = true;
    layout.windows.datasheet.x = 1200;
    layout.windows.datasheet.y = 700;

    await persistence.save({ vfs, layout, stageProgress: {} });

    const restored = await persistence.load({ viewport: { width: 1000, height: 600 } });
    expect(restored.layout.windows.datasheet.isOpen).toBe(true);
    expect(restored.layout.windows.datasheet.x + restored.layout.windows.datasheet.width).toBeLessThanOrEqual(1000);
    expect(restored.layout.windows.datasheet.y + restored.layout.windows.datasheet.height).toBeLessThanOrEqual(600);

    // Legacy v1 save without windows.datasheet
    await storage.writeTextAtomic(
      'workspace.json',
      JSON.stringify({
        schemaVersion: 1,
        playerFiles: [{ path: 'src/main.c', content: '// legacy', mtimeSeq: 1 }],
        stageProgress: {},
        workbenchLayout: {
          windows: { mainEditor: layout.windows.mainEditor },
          peekActive: false,
          activeMode: 'lab',
          activeFilePath: 'src/main.c',
          folderTreeExpanded: true,
        },
      }),
    );

    const legacyLoaded = await persistence.load({ viewport: { width: 1440, height: 900 } });
    expect(legacyLoaded.layout.windows.datasheet.isOpen).toBe(false);
    expect(legacyLoaded.layout.windows.datasheet.width).toBeGreaterThanOrEqual(320);
    expect(legacyLoaded.layout.windows.testbed.isOpen).toBe(true);
    expect(legacyLoaded.layout.windows.testbed.isMinimized).toBe(false);
    expect(legacyLoaded.layout.windows.testbed.isMaximized).toBe(false);
    expect(legacyLoaded.layout.windows.mainEditor.isMaximized).toBe(false);
  });

  it('creates default testbed window within viewport and supports maximize/restore toggle', () => {
    const viewport = { width: 1440, height: 900 };
    const layout = createDefaultWorkbenchLayout(viewport);

    expect(layout.windows.testbed.isOpen).toBe(true);
    expect(layout.windows.testbed.isMinimized).toBe(false);
    expect(layout.windows.testbed.isMaximized).toBe(false);
    expect(layout.windows.testbed.x + layout.windows.testbed.width).toBeLessThanOrEqual(viewport.width);
    expect(layout.windows.testbed.y + layout.windows.testbed.height).toBeLessThanOrEqual(viewport.height);

    const prevBounds = {
      x: layout.windows.mainEditor.x,
      y: layout.windows.mainEditor.y,
      width: layout.windows.mainEditor.width,
      height: layout.windows.mainEditor.height,
    };

    const maximized = toggleWindowMaximize(layout, 'mainEditor', viewport);
    const maxWin = maximized.windows.mainEditor;
    expect(maxWin.isMaximized).toBe(true);
    expect(maxWin.isSnappedLeft).toBe(false);
    expect(maxWin.restoreBounds).toEqual(prevBounds);
    expect(maxWin.x).toBe(0);
    expect(maxWin.y).toBe(44);
    expect(maxWin.width).toBe(viewport.width);
    expect(maxWin.height).toBe(viewport.height - 96);

    const restored = toggleWindowMaximize(maximized, 'mainEditor', viewport);
    const restWin = restored.windows.mainEditor;
    expect(restWin.isMaximized).toBe(false);
    expect(restWin.restoreBounds).toBeUndefined();
    expect(restWin.x).toBe(prevBounds.x);
    expect(restWin.y).toBe(prevBounds.y);
    expect(restWin.width).toBe(prevBounds.width);
    expect(restWin.height).toBe(prevBounds.height);
  });

  it('normalizes zIndex across all three windows without exceeding HUD zIndex (40)', () => {
    const layout = createDefaultWorkbenchLayout({ width: 1440, height: 900 });
    const focusedTestbed = withFocusedWindow(layout.windows, 'testbed');

    expect(focusedTestbed.testbed.zIndex).toBe(25);
    expect(focusedTestbed.testbed.zIndex).toBeGreaterThan(focusedTestbed.mainEditor.zIndex);
    expect(focusedTestbed.testbed.zIndex).toBeGreaterThan(focusedTestbed.datasheet.zIndex);
    expect(focusedTestbed.testbed.zIndex).toBeLessThan(40);
  });

  it('computes 8-direction resized bounds respecting minimum size and anchored opposite edges', () => {
    const viewport = { width: 1440, height: 900 };
    const origin = { x: 200, y: 120, width: 500, height: 400 };

    // Southeast growth
    const se = computeResizedBounds(origin, 'se', 80, 60, viewport);
    expect(se).toEqual({ x: 200, y: 120, width: 580, height: 460 });

    // West shrink past minWidth (320): right edge (200 + 500 = 700) must stay anchored
    const wClamped = computeResizedBounds(origin, 'w', 300, 0, viewport);
    expect(wClamped.width).toBe(320);
    expect(wClamped.x).toBe(700 - 320);
    expect(wClamped.x + wClamped.width).toBe(700);

    // North shrink past minHeight (220): bottom edge (120 + 400 = 520) must stay anchored
    const nClamped = computeResizedBounds(origin, 'n', 0, 300, viewport);
    expect(nClamped.height).toBe(220);
    expect(nClamped.y).toBe(520 - 220);
    expect(nClamped.y + nClamped.height).toBe(520);

    // Northwest resize
    const nw = computeResizedBounds(origin, 'nw', -40, -30, viewport);
    expect(nw).toEqual({ x: 160, y: 90, width: 540, height: 430 });
  });
});
