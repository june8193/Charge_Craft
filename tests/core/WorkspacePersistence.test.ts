import { describe, expect, it } from 'vitest';
import {
  WorkspacePersistence,
  InMemoryStorage,
  clampWorkbenchLayout,
  createDefaultWorkbenchLayout,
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
});
