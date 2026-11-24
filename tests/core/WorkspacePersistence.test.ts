import { describe, expect, it } from 'vitest';
import {
  WorkspacePersistence,
  InMemoryStorage,
  clampWorkbenchLayout,
  createDefaultWorkbenchLayout,
  toggleOscilloscopeSnapBottom,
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
    expect(legacyLoaded.layout.activeStageId).toBe('1-1');

    // Persists activeStageId when switched to 1-2
    const nextLayout = createDefaultWorkbenchLayout({ width: 1440, height: 900 });
    nextLayout.activeStageId = '1-2';
    nextLayout.windows.oscilloscope.isOpen = true;
    nextLayout.windows.oscilloscope.isMinimized = false;
    const snapped = toggleOscilloscopeSnapBottom(nextLayout, { width: 1440, height: 900 });
    expect(snapped.windows.oscilloscope.isSnappedBottom).toBe(true);
    expect(snapped.windows.oscilloscope.y + snapped.windows.oscilloscope.height).toBeGreaterThanOrEqual(800);

    await persistence.save({ vfs, layout: snapped, stageProgress: { '1-1': { status: 'cleared' } } });
    const stage12Loaded = await persistence.load({ viewport: { width: 1440, height: 900 } });
    expect(stage12Loaded.layout.activeStageId).toBe('1-2');
    expect(stage12Loaded.layout.windows.oscilloscope.isOpen).toBe(true);
    expect(stage12Loaded.layout.windows.oscilloscope.isSnappedBottom).toBe(true);
    expect(legacyLoaded.layout.windows.oscilloscope.isOpen).toBe(false);
  });

  it('persists secondaryEditor tear-off window, secondaryFilePath, and BuildConfiguration', async () => {
    const storage = new InMemoryStorage();
    const persistence = new WorkspacePersistence(storage);
    const vfs = new WorkspaceVfs();
    vfs.write('src/main.c', 'int main(void) { return 0; }\n');
    vfs.write('include/hal.h', '#pragma once\n');

    const layout = createDefaultWorkbenchLayout({ width: 1440, height: 900 });
    layout.windows.secondaryEditor.isOpen = true;
    layout.windows.secondaryEditor.x = 1300;
    layout.windows.secondaryEditor.y = 780;
    layout.secondaryFilePath = 'include/hal.h';

    const buildConfig = {
      compileSources: ['src/main.c', 'src/hal.c'],
      linkObjects: ['build/src/main.o', 'build/src/hal.o'],
      includeDirs: ['include'],
      defines: ['USE_HAL=1'],
      wall: true,
      optLevel: '-O2' as const,
    };

    await persistence.save({
      vfs,
      layout,
      stageProgress: {},
      buildConfig,
    });

    const restored = await persistence.load({ viewport: { width: 1000, height: 600 } });
    expect(restored.layout.windows.secondaryEditor.isOpen).toBe(true);
    expect(restored.layout.windows.secondaryEditor.x + restored.layout.windows.secondaryEditor.width).toBeLessThanOrEqual(1000);
    expect(restored.layout.windows.secondaryEditor.y + restored.layout.windows.secondaryEditor.height).toBeLessThanOrEqual(600);
    expect(restored.layout.secondaryFilePath).toBe('include/hal.h');
    expect(restored.buildConfig).toEqual(buildConfig);
  });
});
