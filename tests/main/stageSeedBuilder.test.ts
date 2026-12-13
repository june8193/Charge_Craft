import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LocalFsStorage } from '../../src/main/LocalFsStorage';
import { createWorkspaceService } from '../../src/main/workspaceService';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { isBuildStage4Active } from '../../src/core/build/BuildConfig';
import { CurriculumRegistry } from '../../src/core/curriculum/CurriculumRegistry';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import { VerificationRunner } from '../../src/core/simulation/VerificationRunner';
import { STAGE_0_1_STARTER_MAIN_C } from '../../src/core/starter/starterFiles';
import { seedStageEntrySave } from '../fixtures/stageSeedBuilder';

describe('stageSeedBuilder', () => {
  let userDataDir: string;

  beforeEach(async () => {
    userDataDir = await mkdtemp(join(tmpdir(), 'charge-craft-seed-'));
  });

  afterEach(async () => {
    await rm(userDataDir, { recursive: true, force: true });
  });

  it('seeds 0-1 as an initial new-campaign save and reloads cleanly via WorkspaceService', async () => {
    const seeded = await seedStageEntrySave({
      userDataDir,
      stageId: '0-1',
    });

    expect(seeded.activeStageId).toBe('0-1');
    expect(seeded.clearedStageIds).toEqual([]);

    const storage = new LocalFsStorage(join(userDataDir, 'workspace'));
    const service = createWorkspaceService(storage, new NativeCompilerToolchain());

    const listed = await service.listSaves();
    expect(listed.saves).toHaveLength(1);
    expect(listed.saves[0]).toMatchObject({
      id: seeded.saveId,
      status: 'ok',
      activeStageId: '0-1',
      clearedCount: 0,
    });

    const loaded = await service.loadSave(seeded.saveId);
    expect(loaded.layout.activeStageId).toBe('0-1');
    expect(loaded.stageProgress).toEqual({});
    expect(loaded.playerFiles.map((f) => f.path)).toEqual(['docs/memo.md', 'src/main.c']);
    expect(loaded.playerFiles.find((f) => f.path === 'src/main.c')?.content).toBe(
      STAGE_0_1_STARTER_MAIN_C,
    );

    const buildRes = await service.build(loaded.playerFiles, '0-1', loaded.buildConfig);
    expect(buildRes.ok).toBe(true);
  });

  it('seeds a mid-campaign stage (2-3) with prior stages cleared, golden files + starter files merged, and buildable state', async () => {
    const registry = new CurriculumRegistry();
    const seeded = await seedStageEntrySave({
      userDataDir,
      stageId: '2-3',
      saveId: 'seed-2-3',
      saveName: 'Seed 2-3',
    });

    const playable = registry.getPlayableStageIds();
    const expectedPrior = playable.slice(0, playable.indexOf('2-3'));
    expect(seeded.clearedStageIds).toEqual(expectedPrior);

    const storage = new LocalFsStorage(join(userDataDir, 'workspace'));
    const service = createWorkspaceService(storage, new NativeCompilerToolchain());

    const listed = await service.listSaves();
    expect(listed.saves[0]).toMatchObject({
      id: 'seed-2-3',
      name: 'Seed 2-3',
      status: 'ok',
      activeStageId: '2-3',
      clearedCount: expectedPrior.length,
    });

    const loaded = await service.loadSave('seed-2-3');
    expect(loaded.layout.activeStageId).toBe('2-3');
    for (const priorId of expectedPrior) {
      expect(loaded.stageProgress[priorId]).toMatchObject({
        status: 'cleared',
        verifiedScenarioRev: registry.getScenarioRev(priorId),
      });
    }
    expect(loaded.stageProgress['2-3']).toBeUndefined();

    const paths = loaded.playerFiles.map((f) => f.path);
    expect(paths).toContain('src/main.c');
    expect(paths).toContain('include/b1_volatile.h');
    expect(paths).toContain('src/b1_volatile.c');
    expect(paths).toContain('include/tim0_hal.h');
    expect(paths).toContain('src/tim0_hal.c');

    const buildRes = await service.build(loaded.playerFiles, '2-3', loaded.buildConfig);
    expect(buildRes.ok).toBe(true);
  });

  it('seeds Stage 4 Makefile stages (3-1, b3, ch5-cert) and reloads all 25 playable stages with matching summary, progress, and files', async () => {
    const registry = new CurriculumRegistry();
    const playableStages = registry.getPlayableStageIds();
    expect(playableStages).toHaveLength(28);

    const toolchain = new NativeCompilerToolchain();

    for (let i = 0; i < playableStages.length; i += 1) {
      const stageId = playableStages[i];
      const stageDir = join(userDataDir, `stage-${stageId}`);
      const seeded = await seedStageEntrySave({
        userDataDir: stageDir,
        stageId,
        saveId: 'seed',
        saveName: `Stage ${stageId}`,
      });

      const storage = new LocalFsStorage(join(stageDir, 'workspace'));
      const service = createWorkspaceService(storage, toolchain);
      const listed = await service.listSaves();
      expect(listed.saves).toHaveLength(1);
      expect(listed.saves[0]).toMatchObject({
        id: 'seed',
        name: `Stage ${stageId}`,
        status: 'ok',
        activeStageId: stageId,
        clearedCount: i,
      });

      const loaded = await service.loadSave('seed');
      expect(loaded.layout.activeStageId).toBe(stageId);
      expect(loaded.stageProgress[stageId]).toBeUndefined();
      expect(seeded.clearedStageIds).toHaveLength(i);
      for (const priorId of seeded.clearedStageIds) {
        expect(loaded.stageProgress[priorId]).toMatchObject({
          status: 'cleared',
          verifiedScenarioRev: registry.getScenarioRev(priorId),
        });
      }

      const paths = loaded.playerFiles.map((f) => f.path);
      expect(paths).toContain('src/main.c');
      if (isBuildStage4Active(stageId)) {
        expect(paths).toContain('Makefile');
      }

      // Stages whose starter files are complete/non-broken stubs should build cleanly out of the box.
      if (stageId === '3-1' || stageId === 'b3' || stageId === 'ch5-cert') {
        const buildRes = await service.build(loaded.playerFiles, stageId, loaded.buildConfig);
        expect(buildRes.ok, `Stage ${stageId} build failed: ${buildRes.ok ? '' : buildRes.rawLog}`).toBe(true);
      }
    }
  }, 60_000);

  it('starts every intermediate stage in an unsolved state when seeded via seedStageEntrySave', async () => {
    const toolchain = new NativeCompilerToolchain();
    const runner = new VerificationRunner();
    // Exclude Ch 1–5 certification gates (satisfied by cumulative prior-stage code)
    // and 5-1 (whose scenarios are already a subset of ch4-cert).
    const stagesToCheck = [
      '0-1',
      '1-1',
      '1-2',
      '1-3',
      '1-4',
      '1-5',
      '2-1',
      '2-2',
      'b1',
      '2-3',
      '2-4',
      '3-1',
      'b2',
      '3-2',
      '3-3',
      '4-1',
      '4-2',
      'b4',
      '4-3',
      'b3',
      '5-2',
      '5-3',
    ];

    const alreadySolved: string[] = [];
    for (const stageId of stagesToCheck) {
      const stageDir = join(userDataDir, `unsolved-${stageId}`);
      await seedStageEntrySave({ userDataDir: stageDir, stageId, saveId: 'seed' });
      const storage = new LocalFsStorage(join(stageDir, 'workspace'));
      const service = createWorkspaceService(storage, toolchain);
      const loaded = await service.loadSave('seed');

      const buildRes = await service.buildVerify(loaded.playerFiles, stageId, loaded.buildConfig);
      if (buildRes.ok) {
        const verifyRes = runner.runStage(new SimulationSession(), buildRes.elf, stageId);
        if (verifyRes.passed) {
          alreadySolved.push(stageId);
        }
      }
    }
    expect(alreadySolved).toEqual([]);
  }, 120_000);
});
