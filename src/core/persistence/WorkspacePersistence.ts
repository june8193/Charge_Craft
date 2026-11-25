import {
  normalizeBuildConfiguration,
  type BuildConfiguration,
} from '../build/BuildConfig';
import {
  WorkspaceVfs,
  type PlayerFileRecord,
} from '../vfs/WorkspaceVfs';
import {
  clampWorkbenchLayout,
  createDefaultWorkbenchLayout,
  type ViewportSize,
  type WorkbenchLayout,
} from './WorkbenchLayout';

export {
  applyWindowSnap,
  clampSplitRatio,
  clampWindowToViewport,
  clampWorkbenchLayout,
  computeResizedBounds,
  createDefaultWorkbenchLayout,
  detectSnapTarget,
  getSnapTargetBounds,
  getSplitDividerBounds,
  getWindowSnapEdge,
  hasActiveSplitPair,
  isWindowSnappedOrMaximized,
  toggleLauncherWindowFocusFirst,
  toggleMainEditorSnapLeft,
  toggleOscilloscopeSnapBottom,
  toggleWindowMaximize,
  unsnapWindowForDrag,
  updateSplitRatio,
  withFocusedWindow,
  type FloatingWindowState,
  type ResizeDirection,
  type SnapEdge,
  type SnapTarget,
  type ViewportSize,
  type WindowBounds,
  type WorkbenchLayout,
  type WorkbenchMode,
  type WorkbenchWindowId,
} from './WorkbenchLayout';

export interface StorageBackend {
  readText(key: string): Promise<string | null>;
  writeTextAtomic(key: string, content: string): Promise<void>;
}

export class InMemoryStorage implements StorageBackend {
  private readonly store = new Map<string, string>();

  async readText(key: string): Promise<string | null> {
    return this.store.get(key) ?? null;
  }

  async writeTextAtomic(key: string, content: string): Promise<void> {
    this.store.set(key, content);
  }
}

export type StageProgressStatus = 'not_started' | 'cleared' | 'needs_reverify';

export interface StageProgressEntry {
  status: StageProgressStatus;
  clearedAt?: string;
  verifiedScenarioRev?: number;
}

export interface MilestoneSnapshotRecord {
  certId: string;
  capturedAt: string;
  files: PlayerFileRecord[];
}

export interface SaveEnvelopeV1 {
  schemaVersion: 1;
  playerFiles: PlayerFileRecord[];
  stageProgress: Record<string, StageProgressEntry>;
  workbenchLayout: WorkbenchLayout;
  buildConfig?: BuildConfiguration;
}

export interface SaveEnvelopeV2 {
  schemaVersion: 2;
  playerFiles: PlayerFileRecord[];
  stageProgress: Record<string, StageProgressEntry>;
  milestoneSnapshots: Record<string, MilestoneSnapshotRecord>;
  workbenchLayout: WorkbenchLayout;
  buildConfig?: BuildConfiguration;
}

export interface SaveWorkspaceInput {
  vfs: WorkspaceVfs;
  layout: WorkbenchLayout;
  stageProgress: Record<string, StageProgressEntry>;
  milestoneSnapshots?: Record<string, MilestoneSnapshotRecord>;
  buildConfig?: BuildConfiguration;
}

export interface LoadWorkspaceOptions {
  overlayFiles?: Record<string, string>;
  starterFiles?: Record<string, string>;
  viewport: ViewportSize;
  stageScenarioRevs?: Record<string, number>;
}

export interface LoadedWorkspace {
  vfs: WorkspaceVfs;
  layout: WorkbenchLayout;
  stageProgress: Record<string, StageProgressEntry>;
  milestoneSnapshots: Record<string, MilestoneSnapshotRecord>;
  buildConfig: BuildConfiguration;
}

const BINARY_ARTIFACT_EXTENSIONS = ['.i', '.o', '.elf'] as const;
const WORKSPACE_STORAGE_KEY = 'workspace.json';

export function isBinaryArtifact(path: string): boolean {
  return BINARY_ARTIFACT_EXTENSIONS.some((ext) => path.endsWith(ext));
}

/**
 * Filters out binary artifacts (.i, .o, .elf), clones records, and sorts deterministically by path.
 */
export function cloneSourceFiles(files: readonly PlayerFileRecord[]): PlayerFileRecord[] {
  return files
    .filter((file) => !isBinaryArtifact(file.path))
    .map((file) => ({
      path: file.path,
      content: file.content,
      mtimeSeq: file.mtimeSeq,
    }))
    .sort((a, b) => a.path.localeCompare(b.path));
}

function normalizeMilestoneSnapshots(
  raw: unknown,
): Record<string, MilestoneSnapshotRecord> {
  if (!raw || typeof raw !== 'object') {
    return {};
  }
  const result: Record<string, MilestoneSnapshotRecord> = {};
  for (const [certId, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (!entry || typeof entry !== 'object') {
      continue;
    }
    const candidate = entry as Partial<MilestoneSnapshotRecord>;
    if (typeof candidate.capturedAt !== 'string' || !Array.isArray(candidate.files)) {
      continue;
    }
    result[certId] = {
      certId: typeof candidate.certId === 'string' ? candidate.certId : certId,
      capturedAt: candidate.capturedAt,
      files: candidate.files
        .filter((f) => f && typeof f.path === 'string' && typeof f.content === 'string' && !isBinaryArtifact(f.path))
        .map((f) => ({ path: f.path, content: f.content, mtimeSeq: f.mtimeSeq })),
    };
  }
  return result;
}

function normalizeSaveEnvelopeV2(
  raw: Partial<SaveEnvelopeV1 | SaveEnvelopeV2>,
  defaultViewport: ViewportSize,
  milestoneSnapshots: Record<string, MilestoneSnapshotRecord>,
): SaveEnvelopeV2 {
  return {
    schemaVersion: 2,
    playerFiles: Array.isArray(raw.playerFiles) ? raw.playerFiles : [],
    stageProgress: raw.stageProgress ?? {},
    milestoneSnapshots,
    workbenchLayout: raw.workbenchLayout ?? createDefaultWorkbenchLayout(defaultViewport),
    ...(raw.buildConfig ? { buildConfig: raw.buildConfig } : {}),
  };
}

/**
 * Pure sequential schema upcaster: v1 -> v2.
 */
export function upcastV1ToV2(
  v1: Partial<SaveEnvelopeV1>,
  defaultViewport: ViewportSize,
): SaveEnvelopeV2 {
  return normalizeSaveEnvelopeV2(v1, defaultViewport, {});
}

/**
 * Pure non-blocking patch migration: transitions any cleared stage whose current
 * scenarioRev exceeds the stored verifiedScenarioRev to 'needs_reverify' while
 * preserving unlock/clear history.
 */
export function applyScenarioRevisionMigration(
  stageProgress: Record<string, StageProgressEntry>,
  stageScenarioRevs?: Record<string, number>,
): Record<string, StageProgressEntry> {
  if (!stageScenarioRevs) {
    return stageProgress;
  }
  const next: Record<string, StageProgressEntry> = {};
  for (const [stageId, entry] of Object.entries(stageProgress)) {
    const currentRev = stageScenarioRevs[stageId];
    if (
      entry.status === 'cleared' &&
      currentRev !== undefined &&
      currentRev > (entry.verifiedScenarioRev ?? 1)
    ) {
      next[stageId] = {
        ...entry,
        status: 'needs_reverify',
      };
    } else {
      next[stageId] = entry;
    }
  }
  return next;
}

/**
 * Pure sequential schema upcaster chain converting any supported SaveEnvelope into v2.
 */
export function upcastSaveEnvelope(
  raw: unknown,
  defaultViewport: ViewportSize,
): SaveEnvelopeV2 | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const candidate = raw as { schemaVersion?: unknown };
  if (candidate.schemaVersion === 1) {
    return upcastV1ToV2(raw as Partial<SaveEnvelopeV1>, defaultViewport);
  }
  if (candidate.schemaVersion === 2) {
    const v2 = raw as Partial<SaveEnvelopeV2>;
    return normalizeSaveEnvelopeV2(
      v2,
      defaultViewport,
      normalizeMilestoneSnapshots(v2.milestoneSnapshots),
    );
  }
  return null;
}

/**
 * Hydrates a LoadedWorkspace from an upcasted SaveEnvelopeV2 and optional override files.
 */
export function hydrateLoadedWorkspace(
  envelope: SaveEnvelopeV2 | null,
  options: LoadWorkspaceOptions,
  overridePlayerFiles?: PlayerFileRecord[],
): LoadedWorkspace {
  const playerFiles =
    overridePlayerFiles && overridePlayerFiles.length > 0
      ? overridePlayerFiles
      : envelope?.playerFiles;

  const vfs = new WorkspaceVfs({
    overlayFiles: options.overlayFiles,
    playerFiles,
  });

  if (options.starterFiles) {
    for (const [path, content] of Object.entries(options.starterFiles)) {
      vfs.seedIfAbsent(path, content);
    }
  }

  const rawLayout = envelope?.workbenchLayout ?? createDefaultWorkbenchLayout(options.viewport);
  const layout = clampWorkbenchLayout(rawLayout, options.viewport);
  const buildConfig = normalizeBuildConfiguration(envelope?.buildConfig, vfs.getPlayerFiles());

  return {
    vfs,
    layout,
    stageProgress: applyScenarioRevisionMigration(
      envelope?.stageProgress ?? {},
      options.stageScenarioRevs,
    ),
    milestoneSnapshots: envelope?.milestoneSnapshots ?? {},
    buildConfig,
  };
}

/**
 * Persists and restores player workspace files (excluding build artifacts),
 * stage progress, milestone snapshots, and viewport-clamped floating workbench layout as SaveEnvelope v2.
 */
export class WorkspacePersistence {
  private readonly storage: StorageBackend;
  private readonly key: string;

  constructor(storage: StorageBackend, key = WORKSPACE_STORAGE_KEY) {
    this.storage = storage;
    this.key = key;
  }

  async save(input: SaveWorkspaceInput): Promise<void> {
    const playerFiles = cloneSourceFiles(input.vfs.getPlayerFiles());

    const envelope: SaveEnvelopeV2 = {
      schemaVersion: 2,
      playerFiles,
      stageProgress: input.stageProgress,
      milestoneSnapshots: normalizeMilestoneSnapshots(input.milestoneSnapshots),
      workbenchLayout: input.layout,
      ...(input.buildConfig ? { buildConfig: input.buildConfig } : {}),
    };

    await this.storage.writeTextAtomic(this.key, JSON.stringify(envelope, null, 2));
  }

  async load(options: LoadWorkspaceOptions): Promise<LoadedWorkspace> {
    const raw = await this.storage.readText(this.key);
    let envelope: SaveEnvelopeV2 | null = null;

    if (raw !== null) {
      const parsed = JSON.parse(raw) as unknown;
      envelope = upcastSaveEnvelope(parsed, options.viewport);
    }

    return hydrateLoadedWorkspace(envelope, options);
  }
}
