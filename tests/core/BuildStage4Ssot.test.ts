import { describe, expect, it } from 'vitest';
import {
  createDefaultBuildConfiguration,
  createDefaultMakefile,
  ensureStage4Makefile,
  isBuildStage3Unlocked,
  isBuildStage4Active,
  isO2OptimizationUnlocked,
} from '../../src/core/build/BuildConfig';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';

describe('Build Stage 4 SSOT (BuildConfig & WorkspaceService)', () => {
  it('activates Build Stage 4 only for stage 3-1 and beyond', () => {
    expect(isBuildStage4Active('1-1')).toBe(false);
    expect(isBuildStage4Active('2-2')).toBe(false);
    expect(isBuildStage4Active('2-4')).toBe(false);
    expect(isBuildStage4Active('ch2-cert')).toBe(false);

    expect(isBuildStage4Active('3-1')).toBe(true);
    expect(isBuildStage4Active('b2')).toBe(true);
    expect(isBuildStage4Active('3-2')).toBe(true);
    expect(isBuildStage4Active('3-3')).toBe(true);
    expect(isBuildStage4Active('3-4')).toBe(true);
    expect(isBuildStage4Active('ch3-cert')).toBe(true);
  });

  it('non-destructively adds default Makefile on 3-1+ entry without overwriting existing Makefile', () => {
    const initialFiles = [{ path: 'src/main.c', content: 'int main(void) { return 0; }\n', mtimeSeq: 1 }];
    const config = createDefaultBuildConfiguration(initialFiles);

    const injected = ensureStage4Makefile(initialFiles, '3-1', config);
    expect(injected.added).toBe(true);
    const makefile = injected.playerFiles.find((f) => f.path === 'Makefile');
    expect(makefile).toBeDefined();
    expect(makefile?.content).toContain('build/%.o: %.c');
    expect(makefile?.content).toContain('\t$(CC)');

    const customMakefile = 'all: build/firmware.elf\n';
    const withCustom = [
      ...initialFiles,
      { path: 'Makefile', content: customMakefile, mtimeSeq: 5 },
    ];
    const preserved = ensureStage4Makefile(withCustom, '3-1', config);
    expect(preserved.added).toBe(false);
    expect(preserved.playerFiles.find((f) => f.path === 'Makefile')?.content).toBe(customMakefile);
  });

  it('uses Makefile as SSOT in Build Stage 4, tracks Rebuilt/Cached via mtimeSeq, and persists Makefile', async () => {
    const bridge = createInMemoryWorkspaceBridge(new NativeCompilerToolchain());
    const loaded = await bridge.loadWorkspace({ width: 1440, height: 900 });

    const mainFile = {
      path: 'src/main.c',
      content: 'int main(void) { return 0; }\n',
      mtimeSeq: 1,
    };
    const makefile = {
      path: 'Makefile',
      content: createDefaultMakefile(loaded.buildConfig),
      mtimeSeq: 2,
    };
    const playerFiles = [mainFile, makefile];

    await bridge.saveWorkspace({
      ...loaded,
      playerFiles,
      layout: { ...loaded.layout, activeStageId: '3-1' },
    });

    // Build 1: Rebuilt
    const res1 = await bridge.buildProject(playerFiles, '3-1', loaded.buildConfig);
    expect(res1.ok).toBe(true);
    if (res1.ok) {
      expect(res1.targetStatuses?.['build/src/main.o']).toBe('Rebuilt');
      expect(res1.targetStatuses?.['build/firmware.elf']).toBe('Rebuilt');
    }

    // Build 2 (same mtimeSeq): Cached
    const res2 = await bridge.buildProject(playerFiles, '3-1', loaded.buildConfig);
    expect(res2.ok).toBe(true);
    if (res2.ok) {
      expect(res2.targetStatuses?.['build/src/main.o']).toBe('Cached');
      expect(res2.targetStatuses?.['build/firmware.elf']).toBe('Cached');
    }

    // Build 3 (main.c edited -> mtimeSeq incremented): Rebuilt
    const updatedFiles = [
      { ...mainFile, content: 'int main(void) { return 1; }\n', mtimeSeq: 3 },
      makefile,
    ];
    const res3 = await bridge.buildProject(updatedFiles, '3-1', loaded.buildConfig);
    expect(res3.ok).toBe(true);
    if (res3.ok) {
      expect(res3.targetStatuses?.['build/src/main.o']).toBe('Rebuilt');
      expect(res3.targetStatuses?.['build/firmware.elf']).toBe('Rebuilt');
    }

    // Persistence check: Makefile survives reload
    const reloaded = await bridge.loadWorkspace({ width: 1440, height: 900 });
    expect(reloaded.playerFiles.some((f) => f.path === 'Makefile')).toBe(true);
  });

  it('evaluates Build Stage 3, -O2 optimization, and Build Stage 4 capabilities via catalog without regex guessing', () => {
    expect(isBuildStage3Unlocked('2-1')).toBe(false);
    expect(isBuildStage3Unlocked('0-1', { '2-1': { status: 'cleared' } })).toBe(true);
    expect(isBuildStage3Unlocked('2-2')).toBe(true);
    expect(isBuildStage3Unlocked('b1')).toBe(true);
    expect(isBuildStage3Unlocked('hw-1')).toBe(false);

    expect(isO2OptimizationUnlocked('2-2')).toBe(false);
    expect(isO2OptimizationUnlocked('0-1', { '2-2': { status: 'cleared' } })).toBe(true);
    expect(isO2OptimizationUnlocked('b1')).toBe(true);
    expect(isO2OptimizationUnlocked('3-1')).toBe(true);
    expect(isO2OptimizationUnlocked('b99')).toBe(false);

    expect(isBuildStage4Active('b3')).toBe(true);
    expect(isBuildStage4Active('ch5-cert')).toBe(true);
    expect(isBuildStage4Active('3-circuit')).toBe(false);
    expect(isBuildStage4Active('b99')).toBe(false);
    expect(isBuildStage4Active('hw-1')).toBe(false);
  });
});
