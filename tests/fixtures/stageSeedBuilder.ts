import { join } from 'node:path';
import {
  applyStageStarterFiles,
  createDefaultBuildConfiguration,
  ensureStage4Makefile,
  normalizeBuildConfiguration,
  type BuildConfiguration,
} from '../../src/core/build/BuildConfig';
import { CurriculumRegistry } from '../../src/core/curriculum/CurriculumRegistry';
import { SaveDirectoryStore, type SaveManifestV4 } from '../../src/core/persistence/SaveDirectoryStore';
import {
  createDefaultDockedWorkbenchLayout,
  createInitialDockedLayout,
  type DockedWorkbenchLayout,
  type ViewportSize,
} from '../../src/core/persistence/DockedWorkbenchLayout';
import {
  DEFAULT_FALLBACK_VIEWPORT,
  DEFAULT_SAVE_ID,
  DEFAULT_SAVE_NAME,
  createSeededWorkspaceVfs,
  type StageProgressEntry,
} from '../../src/core/persistence/SaveSchema';
import { STARTER_FILES, SYSTEM_OVERLAY_FILES } from '../../src/core/starter/starterFiles';
import { getSystemOverlayFilesForStage } from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { LocalFsStorage } from '../../src/main/LocalFsStorage';
import { buildGoldenFixtureForStage } from './goldenStageFixtures';

export interface SeedStageOptions {
  userDataDir: string;
  stageId: string;
  saveId?: string;
  saveName?: string;
  viewport?: ViewportSize;
}

export interface SeedStageResult {
  saveId: string;
  storageRoot: string;
  activeStageId: string;
  clearedStageIds: string[];
  manifest: SaveManifestV4;
}

interface PreparedSeedState {
  vfs: WorkspaceVfs;
  layout: DockedWorkbenchLayout;
  stageProgress: Record<string, StageProgressEntry>;
  buildConfig: BuildConfiguration;
  clearedStageIds: string[];
}

function prepareSeedState(
  registry: CurriculumRegistry,
  playableStages: readonly string[],
  targetIndex: number,
  stageId: string,
  viewport: ViewportSize,
): PreparedSeedState {
  if (targetIndex === 0) {
    const vfs = createSeededWorkspaceVfs(SYSTEM_OVERLAY_FILES, STARTER_FILES);
    return {
      vfs,
      layout: { ...createInitialDockedLayout(viewport), activeStageId: stageId },
      stageProgress: {},
      buildConfig: normalizeBuildConfiguration(undefined, vfs.getPlayerFiles()),
      clearedStageIds: [],
    };
  }

  const now = new Date().toISOString();
  const clearedStageIds = playableStages.slice(0, targetIndex);
  const stageProgress: Record<string, StageProgressEntry> = {};
  for (const priorId of clearedStageIds) {
    stageProgress[priorId] = {
      status: 'cleared',
      clearedAt: now,
      verifiedScenarioRev: registry.getScenarioRev(priorId),
    };
  }

  const prevFixture = buildGoldenFixtureForStage(playableStages[targetIndex - 1], registry);
  const prevBuildConfig =
    prevFixture.buildConfig ?? createDefaultBuildConfiguration(prevFixture.playerFiles);
  const targetStage = registry.getStage(stageId);
  if (!targetStage) {
    throw new Error(`Stage definition not found for stageId: "${stageId}"`);
  }

  const injected = applyStageStarterFiles(
    prevFixture.playerFiles,
    prevBuildConfig,
    targetStage.starterFiles,
    { replaceStarterDemoMain: stageId === '1-1' || stageId === '1-2' },
  );
  const ensured = ensureStage4Makefile(injected.playerFiles, stageId, injected.buildConfig);
  const vfs = new WorkspaceVfs({
    overlayFiles: getSystemOverlayFilesForStage(stageId),
    playerFiles: ensured.playerFiles,
  });

  return {
    vfs,
    layout: { ...createDefaultDockedWorkbenchLayout(viewport), activeStageId: stageId },
    stageProgress,
    buildConfig: normalizeBuildConfiguration(injected.buildConfig, vfs.getPlayerFiles()),
    clearedStageIds,
  };
}

/**
 * Seeds an isolated `LocalFsStorage` save at the entry of the requested playable stage.
 * Test-only helper that writes a `SaveManifestV4` save under `<userDataDir>/workspace`.
 */
export async function seedStageEntrySave(options: SeedStageOptions): Promise<SeedStageResult> {
  const registry = new CurriculumRegistry();
  const playableStages = registry.getPlayableStageIds();
  const targetIndex = playableStages.indexOf(options.stageId);
  if (targetIndex < 0) {
    throw new Error(`Unknown playable stageId: "${options.stageId}"`);
  }

  const saveId = options.saveId ?? DEFAULT_SAVE_ID;
  const saveName = options.saveName ?? DEFAULT_SAVE_NAME;
  const viewport = options.viewport ?? DEFAULT_FALLBACK_VIEWPORT;
  const storageRoot = join(options.userDataDir, 'workspace');
  const saveStore = new SaveDirectoryStore(new LocalFsStorage(storageRoot));

  const state = prepareSeedState(registry, playableStages, targetIndex, options.stageId, viewport);
  const manifest = await saveStore.saveSave(saveId, {
    name: saveName,
    activeStageId: options.stageId,
    vfs: state.vfs,
    layout: state.layout,
    stageProgress: state.stageProgress,
    milestoneSnapshots: {},
    buildConfig: state.buildConfig,
  });

  return {
    saveId,
    storageRoot,
    activeStageId: options.stageId,
    clearedStageIds: state.clearedStageIds,
    manifest,
  };
}
