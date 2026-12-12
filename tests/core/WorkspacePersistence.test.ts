import { describe, expect, it } from 'vitest';
import {
  WorkspacePersistence,
  InMemoryStorage,
  applyWindowSnap,
  clampWorkbenchLayout,
  computeResizedBounds,
  createDefaultDockedWorkbenchLayout,
  createDefaultWorkbenchLayout,
  detectSnapTarget,
  getSnapTargetBounds,
  getSplitDividerBounds,
  hasActiveSplitPair,
  openEditorTab,
  splitEditorPane,
  toggleActivityBarView,
  toggleBottomPanelSplitWatch,
  toggleLauncherWindowFocusFirst,
  toggleOscilloscopeSnapBottom,
  toggleWindowMaximize,
  unsnapWindowForDrag,
  updateSplitRatio,
  upcastSaveEnvelope,
  withFocusedWindow,
  type SaveEnvelopeV1,
  type SaveEnvelopeV2,
  type SaveEnvelopeV3,
} from '../../src/core/persistence/WorkspacePersistence';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { CurriculumRegistry } from '../../src/core/curriculum/CurriculumRegistry';
import {
  CERT_STAGE_IDS,
  createMilestoneSnapshot,
  diffSnapshotFiles,
  isCertStageId,
  restoreSnapshotFiles,
} from '../../src/core/persistence/MilestoneSnapshots';
import {
  exportWorkspaceZip,
  importDockedWorkspaceZip,
  importWorkspaceZip,
  parseZipArchive,
} from '../../src/core/persistence/ZipArchive';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';
import { IPC_CHANNELS } from '../../src/main/ipcContract';
import { registerWorkspaceIpcHandlers, type IpcMainLike } from '../../src/main/ipcHandlers';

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
    const parsed = JSON.parse(raw!) as SaveEnvelopeV3;
    expect(parsed.schemaVersion).toBe(3);
    expect(parsed.milestoneSnapshots).toEqual({});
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
    expect(legacyLoaded.layout.windows.briefing.isOpen).toBe(true);
    expect(legacyLoaded.layout.windows.briefing.isMinimized).toBe(false);
    expect(legacyLoaded.layout.windows.briefing.isMaximized).toBe(false);
    expect(legacyLoaded.layout.windows.briefing.width).toBeGreaterThanOrEqual(320);
    expect(legacyLoaded.layout.windows.mainEditor.isMaximized).toBe(false);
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

  it('creates default testbed window within viewport and supports maximize/restore toggle', () => {
    const viewport = { width: 1440, height: 900 };
    const layout = createDefaultWorkbenchLayout(viewport);

    expect(layout.windows.testbed.isOpen).toBe(true);
    expect(layout.windows.testbed.isMinimized).toBe(false);
    expect(layout.windows.testbed.isMaximized).toBe(false);
    expect(layout.windows.testbed.x + layout.windows.testbed.width).toBeLessThanOrEqual(viewport.width);
    expect(layout.windows.testbed.y + layout.windows.testbed.height).toBeLessThanOrEqual(viewport.height);

    expect(layout.windows.briefing.isOpen).toBe(true);
    expect(layout.windows.briefing.isMinimized).toBe(false);
    expect(layout.windows.briefing.isMaximized).toBe(false);
    expect(layout.windows.briefing.x + layout.windows.briefing.width).toBeLessThanOrEqual(viewport.width);
    expect(layout.windows.briefing.y + layout.windows.briefing.height).toBeLessThanOrEqual(viewport.height);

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

  it('normalizes zIndex across all windows without exceeding HUD zIndex (40)', () => {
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
      useHwFpu: false,
      wDoublePromotion: false,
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

  it('upcasts SaveEnvelope v1 to v2 losslessly via pure upcastSaveEnvelope chain', async () => {
    const storage = new InMemoryStorage();
    const persistence = new WorkspacePersistence(storage);
    const layout = createDefaultWorkbenchLayout({ width: 1280, height: 720 });
    const v1Payload: SaveEnvelopeV1 = {
      schemaVersion: 1,
      playerFiles: [
        { path: 'src/main.c', content: 'int main(void) { return 7; }\n', mtimeSeq: 3 },
      ],
      stageProgress: {
        '1-1': { status: 'cleared', clearedAt: '2026-11-20T00:00:00Z' },
      },
      workbenchLayout: layout,
      buildConfig: {
        compileSources: ['src/main.c'],
        linkObjects: ['build/src/main.o'],
        includeDirs: ['include'],
        defines: ['FOO=1'],
        wall: true,
        optLevel: '-O0',
      },
    };

    const upcasted = upcastSaveEnvelope(v1Payload, { width: 1280, height: 720 });
    expect(upcasted).not.toBeNull();
    expect(upcasted?.schemaVersion).toBe(3);
    expect(upcasted?.playerFiles).toEqual(v1Payload.playerFiles);
    expect(upcasted?.stageProgress).toEqual({
      '1-2': { status: 'cleared', clearedAt: '2026-11-20T00:00:00Z' },
    });
    expect(upcasted?.milestoneSnapshots).toEqual({});
    expect(upcasted?.buildConfig).toEqual(v1Payload.buildConfig);

    await storage.writeTextAtomic('workspace.json', JSON.stringify(v1Payload));
    const loaded = await persistence.load({ viewport: { width: 1280, height: 720 } });
    expect(loaded.vfs.read('src/main.c')?.content).toBe('int main(void) { return 7; }\n');
    expect(loaded.stageProgress['1-2']?.status).toBe('cleared');
    expect(loaded.stageProgress['1-1']).toBeUndefined();
    expect(loaded.milestoneSnapshots).toEqual({});
    expect(loaded.buildConfig?.defines).toEqual(['FOO=1']);
  });

  it('upcasts SaveEnvelope v2 to v3 shifting Ch 1 stageProgress, milestoneSnapshots, and activeStageId without re-shifting v3', async () => {
    const storage = new InMemoryStorage();
    const persistence = new WorkspacePersistence(storage);
    const layout = createDefaultWorkbenchLayout({ width: 1280, height: 720 });
    layout.activeStageId = '1-3';

    const v2Payload: SaveEnvelopeV2 = {
      schemaVersion: 2,
      playerFiles: [{ path: 'src/main.c', content: '// v2\n', mtimeSeq: 5 }],
      stageProgress: {
        '0-1': { status: 'cleared', clearedAt: '2026-11-01T00:00:00Z' },
        '1-1': { status: 'cleared', clearedAt: '2026-11-02T00:00:00Z' },
        '1-2': { status: 'cleared', clearedAt: '2026-11-03T00:00:00Z' },
        '1-3': { status: 'needs_reverify', clearedAt: '2026-11-04T00:00:00Z' },
        '1-4': { status: 'cleared', clearedAt: '2026-11-05T00:00:00Z' },
        '1-5': { status: 'cleared', clearedAt: '2026-11-06T00:00:00Z' },
        '2-1': { status: 'cleared', clearedAt: '2026-11-07T00:00:00Z' },
      },
      milestoneSnapshots: {
        '1-5': {
          certId: '1-5',
          capturedAt: '2026-11-06T00:00:00Z',
          files: [{ path: 'src/main.c', content: '// cert\n', mtimeSeq: 4 }],
        },
      },
      workbenchLayout: layout,
    };

    const upcasted = upcastSaveEnvelope(v2Payload, { width: 1280, height: 720 });
    expect(upcasted?.schemaVersion).toBe(3);
    expect(upcasted?.workbenchLayout.activeStageId).toBe('1-4');
    expect(upcasted?.stageProgress).toEqual({
      '0-1': { status: 'cleared', clearedAt: '2026-11-01T00:00:00Z' },
      '1-2': { status: 'cleared', clearedAt: '2026-11-02T00:00:00Z' },
      '1-3': { status: 'cleared', clearedAt: '2026-11-03T00:00:00Z' },
      '1-4': { status: 'needs_reverify', clearedAt: '2026-11-04T00:00:00Z' },
      '1-5': { status: 'cleared', clearedAt: '2026-11-05T00:00:00Z' },
      'ch1-cert': { status: 'cleared', clearedAt: '2026-11-06T00:00:00Z' },
      '2-1': { status: 'cleared', clearedAt: '2026-11-07T00:00:00Z' },
    });
    expect(upcasted?.milestoneSnapshots['ch1-cert']).toEqual({
      certId: 'ch1-cert',
      capturedAt: '2026-11-06T00:00:00Z',
      files: [{ path: 'src/main.c', content: '// cert\n', mtimeSeq: 4 }],
    });
    expect(upcasted?.milestoneSnapshots['1-5']).toBeUndefined();

    // v3 envelope must NOT be re-shifted when loaded again
    await storage.writeTextAtomic('workspace.json', JSON.stringify(upcasted));
    const reloaded = await persistence.load({ viewport: { width: 1280, height: 720 } });
    expect(reloaded.layout.activeStageId).toBe('1-4');
    expect(reloaded.stageProgress['1-2']?.status).toBe('cleared');
    expect(reloaded.stageProgress['1-5']?.status).toBe('cleared');
    expect(reloaded.stageProgress['ch1-cert']?.status).toBe('cleared');
    expect(reloaded.stageProgress['1-1']).toBeUndefined();
  });

  it('transitions cleared stages to needs_reverify non-blockingly when scenarioRev exceeds verifiedScenarioRev', async () => {
    const storage = new InMemoryStorage();
    const persistence = new WorkspacePersistence(storage);
    const vfs = new WorkspaceVfs();
    vfs.write('src/main.c', 'int main(void) { return 0; }\n');

    await persistence.save({
      vfs,
      layout: createDefaultWorkbenchLayout({ width: 1280, height: 720 }),
      stageProgress: {
        '1-2': { status: 'cleared', clearedAt: '2026-11-20T00:00:00Z', verifiedScenarioRev: 1 },
        '1-3': { status: 'cleared', clearedAt: '2026-11-21T00:00:00Z', verifiedScenarioRev: 1 },
        '1-4': { status: 'not_started' },
      },
    });

    const loaded = await persistence.load({
      viewport: { width: 1280, height: 720 },
      stageScenarioRevs: { '1-2': 2, '1-3': 1, '1-4': 2 },
    });

    expect(loaded.stageProgress['1-2']).toEqual({
      status: 'needs_reverify',
      clearedAt: '2026-11-20T00:00:00Z',
      verifiedScenarioRev: 1,
    });
    expect(loaded.stageProgress['1-3']?.status).toBe('cleared');
    expect(loaded.stageProgress['1-4']?.status).toBe('not_started');

    const registry = new CurriculumRegistry();
    const tree = registry.getTechTree(loaded.stageProgress);
    const ch1Nodes = tree.chapters[1]!.nodes;
    expect(ch1Nodes.find((n) => n.id === '1-2')?.status).toBe('needs_reverify');
    expect(ch1Nodes.find((n) => n.id === '1-3')?.status).toBe('cleared');
    expect(ch1Nodes.find((n) => n.id === '1-4')?.status).toBe('active');
  });

  it('captures read-only Chapter Certification milestone snapshots, computes line diffs, and selectively restores files', async () => {
    expect(CERT_STAGE_IDS).toEqual(['ch1-cert', 'ch2-cert', 'ch3-cert', 'ch4-cert', 'ch5-cert']);
    expect(isCertStageId('ch1-cert')).toBe(true);
    expect(isCertStageId('ch3-cert')).toBe(true);
    expect(isCertStageId('ch5-cert')).toBe(true);
    expect(isCertStageId('1-4')).toBe(false);
    expect(isCertStageId('b1')).toBe(false);
    expect(isCertStageId('ch9-cert')).toBe(false);

    const storage = new InMemoryStorage();
    const persistence = new WorkspacePersistence(storage);
    const vfs = new WorkspaceVfs();
    vfs.write('include/hal.h', '#pragma once\nvoid hal_init(void);\n');
    vfs.write('src/main.c', 'int main(void) {\n  return 0;\n}\n');
    vfs.write('build/main.o', 'OBJ');

    const snapshot = createMilestoneSnapshot(
      'ch1-cert',
      vfs.getPlayerFiles(),
      '2026-11-25T00:00:00Z',
    );
    expect(snapshot.files.map((f) => f.path)).toEqual(['include/hal.h', 'src/main.c']);

    // Mutate current workspace after certification
    vfs.write('src/main.c', 'int main(void) {\n  int x = 1;\n  return x;\n}\n');
    vfs.write('include/hal.h', '#pragma once\nvoid hal_init(int mode);\n');

    await persistence.save({
      vfs,
      layout: createDefaultWorkbenchLayout({ width: 1280, height: 720 }),
      stageProgress: {
        'ch1-cert': { status: 'cleared', clearedAt: '2026-11-25T00:00:00Z', verifiedScenarioRev: 1 },
      },
      milestoneSnapshots: { 'ch1-cert': snapshot },
    });

    const loaded = await persistence.load({ viewport: { width: 1280, height: 720 } });
    const loadedSnap = loaded.milestoneSnapshots['ch1-cert'];
    expect(loadedSnap).toBeDefined();

    const diffs = diffSnapshotFiles(loaded.vfs.getPlayerFiles(), loadedSnap!);
    const mainDiff = diffs.find((d) => d.path === 'src/main.c');
    expect(mainDiff?.status).toBe('modified');
    expect(mainDiff?.lines.some((l) => l.type === 'removed' && l.text.includes('int x = 1;'))).toBe(true);
    expect(mainDiff?.lines.some((l) => l.type === 'added' && l.text.includes('return 0;'))).toBe(true);

    // Selectively restore only src/main.c, leaving include/hal.h modified
    const restoredFiles = restoreSnapshotFiles(loaded.vfs.getPlayerFiles(), loadedSnap!, [
      'src/main.c',
    ]);
    expect(restoredFiles.find((f) => f.path === 'src/main.c')?.content).toBe(
      'int main(void) {\n  return 0;\n}\n',
    );
    expect(restoredFiles.find((f) => f.path === 'include/hal.h')?.content).toBe(
      '#pragma once\nvoid hal_init(int mode);\n',
    );
  });

  it('exports and imports standard .zip backup preserving include/, src/, Makefile, and .chargecraft/save.json', async () => {
    const vfs = new WorkspaceVfs();
    vfs.write('include/evse.h', '#pragma once\nvoid evse_step(void);\n');
    vfs.write('src/main.c', '#include "evse.h"\nint main(void) { evse_step(); return 0; }\n');
    vfs.write('Makefile', 'all: build/firmware.elf\n');
    vfs.write('build/firmware.elf', 'BINARY_SHOULD_BE_EXCLUDED');

    const layout = createDefaultWorkbenchLayout({ width: 1440, height: 900 });
    layout.activeStageId = 'ch2-cert';
    const snapshot = createMilestoneSnapshot(
      'ch1-cert',
      vfs.getPlayerFiles(),
      '2026-11-24T12:00:00Z',
    );

    const zipBytes = exportWorkspaceZip({
      playerFiles: vfs.getPlayerFiles(),
      layout,
      stageProgress: {
        '1-1': { status: 'cleared', clearedAt: '2026-11-20T00:00:00Z', verifiedScenarioRev: 1 },
        'ch1-cert': { status: 'cleared', clearedAt: '2026-11-24T12:00:00Z', verifiedScenarioRev: 1 },
      },
      milestoneSnapshots: { 'ch1-cert': snapshot },
    });

    // Verify standard PKZIP header & directory structure
    expect(zipBytes[0]).toBe(0x50); // 'P'
    expect(zipBytes[1]).toBe(0x4b); // 'K'
    const rawEntries = parseZipArchive(zipBytes);
    expect(Array.from(rawEntries.keys()).sort()).toEqual([
      '.chargecraft/save.json',
      'Makefile',
      'include/evse.h',
      'src/main.c',
    ]);

    const imported = await importWorkspaceZip(zipBytes, {
      viewport: { width: 1440, height: 900 },
      stageScenarioRevs: { '1-1': 2, 'ch1-cert': 1 },
    });

    expect(imported.vfs.read('include/evse.h')?.content).toBe(
      '#pragma once\nvoid evse_step(void);\n',
    );
    expect(imported.vfs.read('src/main.c')?.content).toBe(
      '#include "evse.h"\nint main(void) { evse_step(); return 0; }\n',
    );
    expect(imported.vfs.read('Makefile')?.content).toBe('all: build/firmware.elf\n');
    expect(imported.vfs.read('build/firmware.elf')).toBeNull();
    expect(imported.layout.activeStageId).toBe('ch2-cert');
    expect(imported.stageProgress['1-1']?.status).toBe('needs_reverify');
    expect(imported.stageProgress['ch1-cert']?.status).toBe('cleared');
    expect(imported.milestoneSnapshots['ch1-cert']?.capturedAt).toBe('2026-11-24T12:00:00Z');
  });

  it('imports DEFLATE-compressed (method 8) .zip archives cleanly', async () => {
    const deflateRaw = async (text: string): Promise<Uint8Array> => {
      const stream = new Blob([text])
        .stream()
        .pipeThrough(new CompressionStream('deflate-raw'));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    };

    const srcContent = 'int main(void) { return 55; }\n';
    const compData = await deflateRaw(srcContent);
    const nameBytes = new TextEncoder().encode('src/main.c');
    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, 8, true); // DEFLATE
    lv.setUint32(18, compData.length, true);
    lv.setUint32(22, srcContent.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, 8, true); // DEFLATE
    cv.setUint32(20, compData.length, true);
    cv.setUint32(24, srcContent.length, true);
    cv.setUint16(28, nameBytes.length, true);
    central.set(nameBytes, 46);

    const localOffset = local.length + compData.length;
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, 1, true);
    ev.setUint16(10, 1, true);
    ev.setUint32(12, central.length, true);
    ev.setUint32(16, localOffset, true);

    const zipBytes = new Uint8Array(localOffset + central.length + eocd.length);
    zipBytes.set(local, 0);
    zipBytes.set(compData, local.length);
    zipBytes.set(central, localOffset);
    zipBytes.set(eocd, localOffset + central.length);

    const imported = await importWorkspaceZip(zipBytes, { viewport: { width: 1280, height: 720 } });
    expect(imported.vfs.read('src/main.c')?.content).toBe(srcContent);
  });

  it('detects 3-way snap zones and applies left/right/maximized snap bounds preserving restoreBounds', () => {
    const viewport = { width: 1440, height: 900 };
    expect(detectSnapTarget(10, 300, viewport)).toBe('left');
    expect(detectSnapTarget(1430, 300, viewport)).toBe('right');
    expect(detectSnapTarget(700, 52, viewport)).toBe('maximized');
    expect(detectSnapTarget(700, 300, viewport)).toBeNull();

    expect(getSnapTargetBounds('left', viewport)).toEqual({
      x: 0,
      y: 44,
      width: 720,
      height: 804,
    });
    expect(getSnapTargetBounds('right', viewport)).toEqual({
      x: 720,
      y: 44,
      width: 720,
      height: 804,
    });
    expect(getSnapTargetBounds('maximized', viewport)).toEqual({
      x: 0,
      y: 44,
      width: 1440,
      height: 804,
    });

    const layout = createDefaultWorkbenchLayout(viewport);
    const originalBounds = {
      x: layout.windows.briefing.x,
      y: layout.windows.briefing.y,
      width: layout.windows.briefing.width,
      height: layout.windows.briefing.height,
    };

    const snappedRight = applyWindowSnap(layout, 'briefing', 'right', viewport);
    expect(snappedRight.windows.briefing.snapEdge).toBe('right');
    expect(snappedRight.windows.briefing.isSnappedLeft).toBe(false);
    expect(snappedRight.windows.briefing.isMaximized).toBe(false);
    expect(snappedRight.windows.briefing.restoreBounds).toEqual(originalBounds);
    expect(snappedRight.windows.briefing.x).toBe(720);
    expect(snappedRight.windows.briefing.y).toBe(44);
    expect(snappedRight.windows.briefing.width).toBe(720);
    expect(snappedRight.windows.briefing.height).toBe(804);

    // Re-snapping from right to left keeps original floating restoreBounds
    const snappedLeft = applyWindowSnap(snappedRight, 'briefing', 'left', viewport);
    expect(snappedLeft.windows.briefing.snapEdge).toBe('left');
    expect(snappedLeft.windows.briefing.isSnappedLeft).toBe(true);
    expect(snappedLeft.windows.briefing.restoreBounds).toEqual(originalBounds);
    expect(snappedLeft.windows.briefing.x).toBe(0);
    expect(snappedLeft.windows.briefing.width).toBe(720);
  });

  it('unsnaps window to restoreBounds under cursor, normalizes legacy isSnappedLeft, and recalculates snapped bounds on viewport resize', async () => {
    const viewport = { width: 1440, height: 900 };
    const layout = createDefaultWorkbenchLayout(viewport);
    const originalBounds = {
      x: layout.windows.mainEditor.x,
      y: layout.windows.mainEditor.y,
      width: layout.windows.mainEditor.width,
      height: layout.windows.mainEditor.height,
    };

    const maximized = applyWindowSnap(layout, 'mainEditor', 'maximized', viewport);
    const unsnapped = unsnapWindowForDrag(
      maximized.windows.mainEditor,
      720,
      120,
      0.5,
      16,
      viewport,
    );
    expect(unsnapped.isMaximized).toBe(false);
    expect(unsnapped.snapEdge).toBeNull();
    expect(unsnapped.isSnappedLeft).toBe(false);
    expect(unsnapped.restoreBounds).toBeUndefined();
    expect(unsnapped.width).toBe(originalBounds.width);
    expect(unsnapped.height).toBe(originalBounds.height);
    expect(unsnapped.x).toBe(720 - Math.round(originalBounds.width * 0.5));
    expect(unsnapped.y).toBe(120 - 16);

    // Viewport resize recalculates left/right snapped windows
    const withSnaps = applyWindowSnap(
      applyWindowSnap(layout, 'mainEditor', 'left', viewport),
      'briefing',
      'right',
      viewport,
    );
    const resized = clampWorkbenchLayout(withSnaps, { width: 1200, height: 800 });
    expect(resized.windows.mainEditor).toMatchObject({
      x: 0,
      y: 44,
      width: 600,
      height: 704,
      snapEdge: 'left',
      isSnappedLeft: true,
    });
    expect(resized.windows.briefing).toMatchObject({
      x: 600,
      y: 44,
      width: 600,
      height: 704,
      snapEdge: 'right',
      isSnappedLeft: false,
    });

    // Legacy save with isSnappedLeft: true and no snapEdge normalizes to snapEdge: 'left'
    const storage = new InMemoryStorage();
    const persistence = new WorkspacePersistence(storage);
    const legacyLayout = createDefaultWorkbenchLayout(viewport);
    legacyLayout.windows.mainEditor.isSnappedLeft = true;
    delete legacyLayout.windows.mainEditor.snapEdge;
    await persistence.save({ vfs: new WorkspaceVfs(), layout: legacyLayout, stageProgress: {} });

    const loaded = await persistence.load({ viewport: { width: 1000, height: 700 } });
    expect(loaded.layout.windows.mainEditor.snapEdge).toBe('left');
    expect(loaded.layout.windows.mainEditor.isSnappedLeft).toBe(true);
    expect(loaded.layout.windows.mainEditor.width).toBe(500);
    expect(loaded.layout.windows.mainEditor.height).toBe(604);
  });

  it('detects active split pair, clamps splitRatio to 0.3..0.7, syncs snapped windows, and persists across reload and viewport resize', async () => {
    const viewport = { width: 1440, height: 900 };
    const base = createDefaultWorkbenchLayout(viewport);
    expect(base.splitRatio).toBe(0.5);
    expect(hasActiveSplitPair(base)).toBe(false);
    expect(getSplitDividerBounds(base, viewport)).toBeNull();

    // Only left snapped -> no active split pair
    const leftOnly = applyWindowSnap(base, 'mainEditor', 'left', viewport);
    expect(hasActiveSplitPair(leftOnly)).toBe(false);
    expect(getSplitDividerBounds(leftOnly, viewport)).toBeNull();

    // Left + right snapped -> active split pair
    const bothSnapped = applyWindowSnap(leftOnly, 'briefing', 'right', viewport);
    expect(hasActiveSplitPair(bothSnapped)).toBe(true);
    expect(getSplitDividerBounds(bothSnapped, viewport)).toEqual({
      x: 720,
      y: 44,
      width: 8,
      height: 804,
    });

    // Minimizing or closing one side breaks the split pair
    const minimizedRight = {
      ...bothSnapped,
      windows: {
        ...bothSnapped.windows,
        briefing: { ...bothSnapped.windows.briefing, isMinimized: true },
      },
    };
    expect(hasActiveSplitPair(minimizedRight)).toBe(false);

    const closedLeft = {
      ...bothSnapped,
      windows: {
        ...bothSnapped.windows,
        mainEditor: { ...bothSnapped.windows.mainEditor, isOpen: false },
      },
    };
    expect(hasActiveSplitPair(closedLeft)).toBe(false);

    // Clamping splitRatio below 0.3 and above 0.7
    const clampedLow = updateSplitRatio(bothSnapped, 0.1, viewport);
    expect(clampedLow.splitRatio).toBe(0.3);
    expect(clampedLow.windows.mainEditor.width).toBe(432);
    expect(clampedLow.windows.briefing.x).toBe(432);
    expect(clampedLow.windows.briefing.width).toBe(1008);

    const clampedHigh = updateSplitRatio(bothSnapped, 0.9, viewport);
    expect(clampedHigh.splitRatio).toBe(0.7);
    expect(clampedHigh.windows.mainEditor.width).toBe(1008);
    expect(clampedHigh.windows.briefing.x).toBe(1008);
    expect(clampedHigh.windows.briefing.width).toBe(432);

    // Multiple windows snapped to same side also resize together
    const twoLeft = applyWindowSnap(clampedHigh, 'testbed', 'left', viewport);
    expect(twoLeft.windows.testbed.width).toBe(1008);
    const updatedBoth = updateSplitRatio(twoLeft, 0.4, viewport);
    expect(updatedBoth.windows.mainEditor.width).toBe(576);
    expect(updatedBoth.windows.testbed.width).toBe(576);
    expect(updatedBoth.windows.briefing.x).toBe(576);
    expect(updatedBoth.windows.briefing.width).toBe(864);

    // Persistence + viewport resize preserves splitRatio
    const storage = new InMemoryStorage();
    const persistence = new WorkspacePersistence(storage);
    await persistence.save({ vfs: new WorkspaceVfs(), layout: updatedBoth, stageProgress: {} });

    const reloaded = await persistence.load({ viewport: { width: 1000, height: 700 } });
    expect(reloaded.layout.splitRatio).toBe(0.4);
    expect(reloaded.layout.windows.mainEditor.width).toBe(400);
    expect(reloaded.layout.windows.testbed.width).toBe(400);
    expect(reloaded.layout.windows.briefing.x).toBe(400);
    expect(reloaded.layout.windows.briefing.width).toBe(600);
  });

  it('implements focus-first launcher switching: opens/restores with top zIndex, focuses buried windows, and minimizes only top-most visible window', () => {
    const viewport = { width: 1440, height: 900 };
    const layout = createDefaultWorkbenchLayout(viewport);
    const snapped = applyWindowSnap(layout, 'mainEditor', 'left', viewport);
    // Focus briefing so mainEditor is open & visible, but buried behind briefing
    const buriedEditor = withFocusedWindow(snapped.windows, 'briefing');
    const editorBoundsBefore = {
      x: buriedEditor.mainEditor.x,
      y: buriedEditor.mainEditor.y,
      width: buriedEditor.mainEditor.width,
      height: buriedEditor.mainEditor.height,
      snapEdge: buriedEditor.mainEditor.snapEdge,
    };

    // 1. Clicking buried open window focuses it without minimizing and preserves bounds/snap
    const focusedEditor = toggleLauncherWindowFocusFirst(buriedEditor, 'mainEditor');
    expect(focusedEditor.mainEditor.isOpen).toBe(true);
    expect(focusedEditor.mainEditor.isMinimized).toBe(false);
    expect(focusedEditor.mainEditor.zIndex).toBeGreaterThan(focusedEditor.briefing.zIndex);
    expect({
      x: focusedEditor.mainEditor.x,
      y: focusedEditor.mainEditor.y,
      width: focusedEditor.mainEditor.width,
      height: focusedEditor.mainEditor.height,
      snapEdge: focusedEditor.mainEditor.snapEdge,
    }).toEqual(editorBoundsBefore);

    // 2. Clicking top-most visible window minimizes it
    const minimizedEditor = toggleLauncherWindowFocusFirst(focusedEditor, 'mainEditor');
    expect(minimizedEditor.mainEditor.isOpen).toBe(true);
    expect(minimizedEditor.mainEditor.isMinimized).toBe(true);

    // 3. Even if minimized mainEditor still has high zIndex, briefing (now top-most visible) minimizes when clicked
    const minimizedBriefing = toggleLauncherWindowFocusFirst(
      {
        ...minimizedEditor,
        briefing: { ...minimizedEditor.briefing, zIndex: 20 },
      },
      'briefing',
    );
    expect(minimizedBriefing.briefing.isMinimized).toBe(true);

    // 4. Clicking closed or minimized window opens/restores it and gives it top-most zIndex
    const restoredEditor = toggleLauncherWindowFocusFirst(minimizedBriefing, 'mainEditor');
    expect(restoredEditor.mainEditor.isOpen).toBe(true);
    expect(restoredEditor.mainEditor.isMinimized).toBe(false);
    expect(restoredEditor.mainEditor.zIndex).toBe(25);

    const openedDatasheet = toggleLauncherWindowFocusFirst(restoredEditor, 'datasheet');
    expect(openedDatasheet.datasheet.isOpen).toBe(true);
    expect(openedDatasheet.datasheet.isMinimized).toBe(false);
    expect(openedDatasheet.datasheet.zIndex).toBeGreaterThan(openedDatasheet.mainEditor.zIndex);
  });

  it('migrates legacy floating SaveEnvelopeV1 and SaveEnvelopeV2 into DockedWorkbenchLayout without losing player data', async () => {
    const storage = new InMemoryStorage();
    const persistence = new WorkspacePersistence(storage);
    const viewport = { width: 1440, height: 900 };
    const floatingLayout = createDefaultWorkbenchLayout(viewport);
    floatingLayout.activeStageId = '1-3';
    floatingLayout.activeMode = 'build_pipeline';
    floatingLayout.activeFilePath = 'src/uart.c';

    // 1. Legacy SaveEnvelopeV1 with floating layout
    const v1Save: SaveEnvelopeV1 = {
      schemaVersion: 1,
      playerFiles: [
        { path: 'src/main.c', content: 'int main(void) { return 0; }\n', mtimeSeq: 1 },
        { path: 'src/uart.c', content: 'void uart_init(void) {}\n', mtimeSeq: 2 },
      ],
      stageProgress: { '1-1': { status: 'cleared' }, '1-2': { status: 'cleared' } },
      workbenchLayout: floatingLayout,
      buildConfig: {
        compileSources: ['src/main.c', 'src/uart.c'],
        linkObjects: ['build/src/main.o', 'build/src/uart.o'],
        includeDirs: ['include'],
        defines: ['USE_UART=1'],
        wall: true,
        optLevel: '-O2',
      },
    };
    await storage.writeTextAtomic('workspace.json', JSON.stringify(v1Save));

    const migratedV1 = await persistence.loadDocked({ viewport });
    expect(migratedV1.layout.schemaVersion).toBe(2);
    expect(migratedV1.layout.activeStageId).toBe('1-4');
    expect(migratedV1.layout.activeMode).toBe('build_pipeline');
    expect(migratedV1.layout.editor.primaryPane.tabs).toEqual([{ kind: 'file', path: 'src/uart.c' }]);
    expect(migratedV1.layout.leftSidebar.view).toBe('briefing');
    expect(migratedV1.layout.rightSidebar.isOpen).toBe(true);
    expect(migratedV1.vfs.read('src/uart.c')?.content).toBe('void uart_init(void) {}\n');
    expect(migratedV1.stageProgress['1-2']?.status).toBe('cleared');
    expect(migratedV1.stageProgress['1-3']?.status).toBe('cleared');
    expect(migratedV1.buildConfig.optLevel).toBe('-O2');

    // 2. Legacy SaveEnvelopeV2 with floating layout + milestoneSnapshots
    const v2Save: SaveEnvelopeV2 = {
      schemaVersion: 2,
      playerFiles: [{ path: 'src/main.c', content: '// v2 code\n', mtimeSeq: 5 }],
      stageProgress: { '1-4': { status: 'cleared' } },
      milestoneSnapshots: {
        'ch1-cert': {
          certId: 'ch1-cert',
          capturedAt: '2026-01-01T00:00:00Z',
          files: [{ path: 'src/main.c', content: '// cert\n', mtimeSeq: 4 }],
        },
      },
      workbenchLayout: floatingLayout,
    };
    await storage.writeTextAtomic('workspace.json', JSON.stringify(v2Save));

    const migratedV2 = await persistence.loadDocked({ viewport });
    expect(migratedV2.layout.schemaVersion).toBe(2);
    expect(migratedV2.layout.activeStageId).toBe('1-4');
    expect(migratedV2.vfs.read('src/main.c')?.content).toBe('// v2 code\n');
    expect(migratedV2.stageProgress['1-5']?.status).toBe('cleared');
    expect(migratedV2.milestoneSnapshots['ch1-cert']?.certId).toBe('ch1-cert');
  });

  it('saves and restores DockedWorkbenchLayout with viewport clamping on reload', async () => {
    const storage = new InMemoryStorage();
    const persistence = new WorkspacePersistence(storage);
    const vfs = new WorkspaceVfs();
    vfs.write('src/main.c', 'int main(void) { return 1; }\n');
    vfs.write('include/gpio.h', '#pragma once\n');

    const wideViewport = { width: 1440, height: 900 };
    let layout = createDefaultDockedWorkbenchLayout(wideViewport);
    layout = toggleActivityBarView(layout, 'docs', wideViewport);
    layout = { ...layout, leftSidebar: { ...layout.leftSidebar, width: 450 } };
    layout = openEditorTab(layout, { kind: 'file', path: 'include/gpio.h' }, wideViewport);
    layout = splitEditorPane(layout, wideViewport);
    layout = toggleBottomPanelSplitWatch(layout, wideViewport, { isScopeUnlocked: true });

    await persistence.saveDocked({
      vfs,
      layout,
      stageProgress: { '1-2': { status: 'cleared' } },
    });

    // Reload on smaller viewport: leftSidebar.width clamps to 1000 * 0.4 = 400
    const restored = await persistence.loadDocked({ viewport: { width: 1000, height: 600 } });
    expect(restored.layout.leftSidebar.view).toBe('docs');
    expect(restored.layout.leftSidebar.width).toBe(400);
    expect(restored.layout.bottomPanel.isSplitWatchOpen).toBe(true);
    expect(restored.layout.editor.secondaryPane).not.toBeNull();
    expect(restored.layout.editor.primaryPane.tabs).toHaveLength(2);
    expect(restored.vfs.read('include/gpio.h')?.content).toBe('#pragma once\n');
  });

  it('reports hasSavedWorkspace false before first save and true after save or bridge save', async () => {
    const storage = new InMemoryStorage();
    const persistence = new WorkspacePersistence(storage);
    const viewport = { width: 1280, height: 720 };

    const initial = await persistence.loadDocked({
      viewport,
      starterFiles: { 'src/main.c': 'int main(void) { return 0; }\n' },
    });
    expect(initial.hasSavedWorkspace).toBe(false);

    await persistence.saveDocked({
      vfs: initial.vfs,
      layout: initial.layout,
      stageProgress: initial.stageProgress,
      buildConfig: initial.buildConfig,
    });

    const afterSave = await persistence.loadDocked({ viewport });
    expect(afterSave.hasSavedWorkspace).toBe(true);

    // Bridge contract
    const bridge = createInMemoryWorkspaceBridge();
    const bridgeInitial = await bridge.loadWorkspace(viewport);
    expect(bridgeInitial.hasSavedWorkspace).toBe(false);

    const savedDto = await bridge.saveWorkspace({
      playerFiles: bridgeInitial.playerFiles,
      layout: bridgeInitial.layout,
      stageProgress: bridgeInitial.stageProgress,
      milestoneSnapshots: bridgeInitial.milestoneSnapshots,
      buildConfig: bridgeInitial.buildConfig,
    });
    expect(savedDto.hasSavedWorkspace).toBe(true);

    const bridgeReloaded = await bridge.loadWorkspace(viewport);
    expect(bridgeReloaded.hasSavedWorkspace).toBe(true);

    // .zip backup import into a fresh workspace also transitions hasSavedWorkspace to true
    const zipBytes = exportWorkspaceZip({
      playerFiles: bridgeReloaded.playerFiles,
      layout: bridgeReloaded.layout,
      stageProgress: bridgeReloaded.stageProgress,
      milestoneSnapshots: bridgeReloaded.milestoneSnapshots,
      buildConfig: bridgeReloaded.buildConfig,
    });
    const freshBridge = createInMemoryWorkspaceBridge();
    expect((await freshBridge.loadWorkspace(viewport)).hasSavedWorkspace).toBe(false);
    const imported = await importDockedWorkspaceZip(zipBytes, { viewport });
    const importedSaved = await freshBridge.saveWorkspace({
      playerFiles: imported.vfs.getPlayerFiles(),
      layout: imported.layout,
      stageProgress: imported.stageProgress,
      milestoneSnapshots: imported.milestoneSnapshots,
      buildConfig: imported.buildConfig,
    });
    expect(importedSaved.hasSavedWorkspace).toBe(true);
    expect((await freshBridge.loadWorkspace(viewport)).hasSavedWorkspace).toBe(true);
  });

  it('resets workspace atomically via resetDocked, bridge.resetWorkspace, and IPC handler', async () => {
    const storage = new InMemoryStorage();
    const persistence = new WorkspacePersistence(storage);
    const viewport = { width: 1280, height: 720 };
    const starterFiles = { 'src/main.c': '// starter 0-1\nint main(void) { return 0; }\n' };
    const overlayFiles = { 'system/crt0.s': '.globl _start\n' };

    const dirtyVfs = new WorkspaceVfs({ overlayFiles });
    dirtyVfs.write('src/main.c', '// modified by player\nint main(void) { return 99; }\n');
    dirtyVfs.write('src/custom_driver.c', 'void custom(void) {}\n');

    const dirtyLayout = createDefaultDockedWorkbenchLayout(viewport);
    dirtyLayout.activeMode = 'lab';
    dirtyLayout.activeStageId = '2-1';
    dirtyLayout.leftSidebar.view = 'explorer';
    dirtyLayout.leftSidebar.isOpen = false;

    await persistence.saveDocked({
      vfs: dirtyVfs,
      layout: dirtyLayout,
      stageProgress: {
        '0-1': { status: 'cleared', verifiedScenarioRev: 1 },
        '2-1': { status: 'cleared', verifiedScenarioRev: 1 },
      },
      milestoneSnapshots: {
        'ch1-cert': {
          certId: 'ch1-cert',
          capturedAt: '2026-01-01T00:00:00.000Z',
          files: [{ path: 'src/main.c', content: '// snap', mtimeSeq: 1 }],
        },
      },
      buildConfig: {
        compileSources: ['src/main.c', 'src/custom_driver.c'],
        linkObjects: ['build/src/main.o', 'build/src/custom_driver.o'],
        optLevel: '-O2',
        wall: true,
        includeDirs: ['include', 'custom_inc'],
        defines: ['DEBUG=1'],
      },
    });

    const resetLoaded = await persistence.resetDocked({
      overlayFiles,
      starterFiles,
      viewport,
    });

    expect(resetLoaded.hasSavedWorkspace).toBe(true);
    expect(resetLoaded.vfs.getPlayerFiles().map((f) => f.path)).toEqual(['src/main.c']);
    expect(resetLoaded.vfs.read('src/main.c')?.content).toBe(starterFiles['src/main.c']);
    expect(resetLoaded.stageProgress).toEqual({});
    expect(resetLoaded.milestoneSnapshots).toEqual({});
    expect(resetLoaded.buildConfig.compileSources).toEqual(['src/main.c']);
    expect(resetLoaded.buildConfig.optLevel).toBe('-O0');
    expect(resetLoaded.buildConfig.wall).toBe(false);
    expect(resetLoaded.buildConfig.defines).toEqual([]);
    expect(resetLoaded.layout.activeMode).toBe('tech_tree');
    expect(resetLoaded.layout.activeStageId).toBe('0-1');
    expect(resetLoaded.layout.leftSidebar.view).toBe('briefing');
    expect(resetLoaded.layout.leftSidebar.isOpen).toBe(true);

    const reloaded = await persistence.loadDocked({
      overlayFiles,
      starterFiles,
      viewport,
    });
    expect(reloaded.hasSavedWorkspace).toBe(true);
    expect(reloaded.vfs.getPlayerFiles().map((f) => f.path)).toEqual(['src/main.c']);
    expect(reloaded.vfs.read('src/main.c')?.content).toBe(starterFiles['src/main.c']);
    expect(reloaded.stageProgress).toEqual({});
    expect(reloaded.milestoneSnapshots).toEqual({});
    expect(reloaded.layout.activeMode).toBe('tech_tree');
    expect(reloaded.layout.activeStageId).toBe('0-1');

    // In-memory bridge contract
    const bridge = createInMemoryWorkspaceBridge();
    const initial = await bridge.loadWorkspace(viewport);
    await bridge.saveWorkspace({
      playerFiles: [
        ...initial.playerFiles.filter((f) => f.path !== 'src/main.c'),
        { path: 'src/main.c', content: '// custom', mtimeSeq: 2 },
        { path: 'src/extra.c', content: 'int x = 1;\n', mtimeSeq: 3 },
      ],
      layout: { ...initial.layout, activeMode: 'lab', activeStageId: '1-4' },
      stageProgress: { '0-1': { status: 'cleared' }, '1-1': { status: 'cleared' } },
      milestoneSnapshots: {
        'ch1-cert': {
          certId: 'ch1-cert',
          capturedAt: '2026-01-01T00:00:00.000Z',
          files: [{ path: 'src/main.c', content: '// snap', mtimeSeq: 1 }],
        },
      },
      buildConfig: {
        ...initial.buildConfig!,
        optLevel: '-O2',
        wall: true,
      },
    });

    const bridgeReset = await bridge.resetWorkspace!(viewport);
    expect(bridgeReset.hasSavedWorkspace).toBe(true);
    expect(bridgeReset.playerFiles.some((f) => f.path === 'src/extra.c')).toBe(false);
    expect(bridgeReset.stageProgress).toEqual({});
    expect(bridgeReset.milestoneSnapshots).toEqual({});
    expect(bridgeReset.layout.activeMode).toBe('tech_tree');
    expect(bridgeReset.layout.activeStageId).toBe('0-1');
    expect(bridgeReset.layout.leftSidebar.view).toBe('briefing');
    expect(bridgeReset.buildConfig?.optLevel).toBe('-O0');
    expect(bridgeReset.buildConfig?.wall).toBe(false);

    const bridgeReloaded = await bridge.loadWorkspace(viewport);
    expect(bridgeReloaded.hasSavedWorkspace).toBe(true);
    expect(bridgeReloaded.playerFiles.some((f) => f.path === 'src/extra.c')).toBe(false);
    expect(bridgeReloaded.stageProgress).toEqual({});
    expect(bridgeReloaded.milestoneSnapshots).toEqual({});

    // Electron IPC handler contract
    const handlers = new Map<string, (event: unknown, ...args: any[]) => unknown>();
    const fakeIpcMain: IpcMainLike = {
      handle: (channel, listener) => {
        handlers.set(channel, listener);
      },
      on: () => {},
    };
    const ipcStorage = new InMemoryStorage();
    registerWorkspaceIpcHandlers(ipcStorage, { ipcMain: fakeIpcMain });
    const saveHandler = handlers.get(IPC_CHANNELS.WORKSPACE_SAVE);
    const resetHandler = handlers.get(IPC_CHANNELS.WORKSPACE_RESET);
    const loadHandler = handlers.get(IPC_CHANNELS.WORKSPACE_LOAD);
    expect(resetHandler).toBeDefined();

    await saveHandler!({}, {
      playerFiles: [{ path: 'src/extra.c', content: 'int y = 2;\n', mtimeSeq: 1 }],
      layout: dirtyLayout,
      stageProgress: { '0-1': { status: 'cleared' } },
      milestoneSnapshots: {},
    });

    const ipcResetDto = (await resetHandler!({}, viewport)) as Awaited<
      ReturnType<typeof bridge.loadWorkspace>
    >;
    expect(ipcResetDto.hasSavedWorkspace).toBe(true);
    expect(ipcResetDto.playerFiles.some((f) => f.path === 'src/extra.c')).toBe(false);
    expect(ipcResetDto.stageProgress).toEqual({});
    expect(ipcResetDto.layout.activeMode).toBe('tech_tree');
    expect(ipcResetDto.layout.activeStageId).toBe('0-1');

    const ipcReloaded = (await loadHandler!({}, viewport)) as Awaited<
      ReturnType<typeof bridge.loadWorkspace>
    >;
    expect(ipcReloaded.hasSavedWorkspace).toBe(true);
    expect(ipcReloaded.playerFiles.some((f) => f.path === 'src/extra.c')).toBe(false);
    expect(ipcReloaded.stageProgress).toEqual({});
  });
});
