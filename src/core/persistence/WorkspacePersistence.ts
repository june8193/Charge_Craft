import {
  normalizeBuildConfiguration,
  type BuildConfiguration,
} from '../build/BuildConfig';
import {
  WorkspaceVfs,
  validateVfsPath,
  type PlayerFileRecord,
} from '../vfs/WorkspaceVfs';
import {
  clampDockedWorkbenchLayout,
  clampWorkbenchLayout,
  createDefaultDockedWorkbenchLayout,
  createDefaultWorkbenchLayout,
  migrateLegacyLayoutToDocked,
  type DockedWorkbenchLayout,
  type ViewportSize,
  type WorkbenchLayout,
} from './WorkbenchLayout';

export {
  BOTTOM_PANEL_DEFAULT_HEIGHT,
  LEFT_SIDEBAR_DEFAULT_WIDTH,
  RIGHT_SIDEBAR_DEFAULT_WIDTH,
  applyWindowSnap,
  clampBottomPanelHeight,
  clampBottomSplitRatio,
  clampDockedWorkbenchLayout,
  clampEditorSplitRatio,
  clampLeftSidebarWidth,
  clampRightSidebarWidth,
  clampSplitRatio,
  clampWindowToViewport,
  clampWorkbenchLayout,
  closeEditorTab,
  collapseSecondaryEditorPane,
  computeResizedBounds,
  createDefaultDockedWorkbenchLayout,
  createDefaultWorkbenchLayout,
  detectSnapTarget,
  getActiveFilePathFromDockedLayout,
  getSnapTargetBounds,
  getSplitDividerBounds,
  getWindowSnapEdge,
  hasActiveSplitPair,
  isDockedWorkbenchLayout,
  isSameEditorTab,
  isWindowSnappedOrMaximized,
  mergeEditorPanesSelectingTab,
  migrateLegacyLayoutToDocked,
  moveEditorTabToPane,
  openEditorTab,
  openLeftSidebarView,
  openSideBySideEditorTabs,
  removeFileFromDockedLayout,
  removeFilesFromDockedLayout,
  renameFileInDockedLayout,
  renameFilesInDockedLayout,
  reorderEditorTab,
  resetEditorToTab,
  selectBottomPanelTab,
  selectEditorTab,
  setActiveEditorPane,
  setBottomPanelHeight,
  setBottomPanelSplitRatio,
  setEditorSplitRatio,
  setLeftSidebarWidth,
  setRightSidebarWidth,
  splitEditorPane,
  toggleActivityBarView,
  toggleBottomPanel,
  toggleBottomPanelMaximize,
  toggleBottomPanelSplitWatch,
  toggleLauncherWindowFocusFirst,
  toggleLeftSidebar,
  toggleMainEditorSnapLeft,
  toggleOscilloscopeSnapBottom,
  toggleRightSidebar,
  toggleWindowMaximize,
  unsnapWindowForDrag,
  updateSplitRatio,
  withFocusedWindow,
  type BottomPanelTab,
  type BottomPanelUnlockOptions,
  type DockedWorkbenchLayout,
  type EditorDocTab,
  type EditorPaneId,
  type EditorPaneState,
  type EditorTabKind,
  type FloatingWindowState,
  type LeftSidebarView,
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
  listKeys(prefix?: string): Promise<string[]>;
  deleteKey(key: string): Promise<void>;
  deleteTree(prefix: string): Promise<void>;
  copyTree(srcPrefix: string, destPrefix: string): Promise<void>;
}

export function normalizeStoragePrefix(prefix: string): string {
  const trimmed = prefix.length > 1 && prefix.endsWith('/') ? prefix.slice(0, -1) : prefix;
  return validateVfsPath(trimmed);
}

export function compareStorageKeys(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export class InMemoryStorage implements StorageBackend {
  private readonly store = new Map<string, string>();

  async readText(key: string): Promise<string | null> {
    const normalized = validateVfsPath(key);
    return this.store.get(normalized) ?? null;
  }

  async writeTextAtomic(key: string, content: string): Promise<void> {
    const normalized = validateVfsPath(key);
    this.store.set(normalized, content);
  }

  async listKeys(prefix?: string): Promise<string[]> {
    if (prefix === undefined || prefix === '') {
      return [...this.store.keys()].sort(compareStorageKeys);
    }
    const norm = normalizeStoragePrefix(prefix);
    return [...this.store.keys()]
      .filter((k) => k === norm || k.startsWith(`${norm}/`))
      .sort(compareStorageKeys);
  }

  async deleteKey(key: string): Promise<void> {
    const normalized = validateVfsPath(key);
    this.store.delete(normalized);
  }

  async deleteTree(prefix: string): Promise<void> {
    const norm = normalizeStoragePrefix(prefix);
    for (const key of [...this.store.keys()]) {
      if (key === norm || key.startsWith(`${norm}/`)) {
        this.store.delete(key);
      }
    }
  }

  async copyTree(srcPrefix: string, destPrefix: string): Promise<void> {
    const src = normalizeStoragePrefix(srcPrefix);
    const dest = normalizeStoragePrefix(destPrefix);
    const keys = await this.listKeys(src);
    for (const key of keys) {
      const content = this.store.get(key);
      if (content === undefined) {
        continue;
      }
      const targetKey = key === src ? dest : `${dest}/${key.slice(src.length + 1)}`;
      this.store.set(targetKey, content);
    }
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

export interface SaveEnvelopeV3 {
  schemaVersion: 3;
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

export interface ResetDockedWorkspaceOptions {
  overlayFiles?: Record<string, string>;
  starterFiles?: Record<string, string>;
  viewport: ViewportSize;
}

export interface LoadedWorkspace {
  hasSavedWorkspace: boolean;
  vfs: WorkspaceVfs;
  layout: WorkbenchLayout;
  stageProgress: Record<string, StageProgressEntry>;
  milestoneSnapshots: Record<string, MilestoneSnapshotRecord>;
  buildConfig: BuildConfiguration;
}

export interface SaveDockedWorkspaceInput {
  vfs: WorkspaceVfs;
  layout: DockedWorkbenchLayout;
  stageProgress: Record<string, StageProgressEntry>;
  milestoneSnapshots?: Record<string, MilestoneSnapshotRecord>;
  buildConfig?: BuildConfiguration;
}

export interface LoadedDockedWorkspace {
  hasSavedWorkspace: boolean;
  vfs: WorkspaceVfs;
  layout: DockedWorkbenchLayout;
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

function normalizeSaveEnvelopeWithVersion<V extends 2 | 3>(
  schemaVersion: V,
  raw: Partial<SaveEnvelopeV1 | SaveEnvelopeV2 | SaveEnvelopeV3>,
  defaultViewport: ViewportSize,
  milestoneSnapshots: Record<string, MilestoneSnapshotRecord>,
): V extends 2 ? SaveEnvelopeV2 : SaveEnvelopeV3 {
  return {
    schemaVersion,
    playerFiles: Array.isArray(raw.playerFiles) ? raw.playerFiles : [],
    stageProgress: raw.stageProgress ?? {},
    milestoneSnapshots,
    workbenchLayout: raw.workbenchLayout ?? createDefaultWorkbenchLayout(defaultViewport),
    ...(raw.buildConfig ? { buildConfig: raw.buildConfig } : {}),
  } as V extends 2 ? SaveEnvelopeV2 : SaveEnvelopeV3;
}

const V2_TO_V3_CH1_STAGE_MAP: Record<string, string> = {
  '1-1': '1-2',
  '1-2': '1-3',
  '1-3': '1-4',
  '1-4': '1-5',
  '1-5': 'ch1-cert',
};

const STAGE_PROGRESS_PRIORITY: Record<StageProgressStatus, number> = {
  not_started: 0,
  needs_reverify: 1,
  cleared: 2,
};

function shiftCh1StageIdV2ToV3(stageId: string): string {
  return V2_TO_V3_CH1_STAGE_MAP[stageId] ?? stageId;
}

function shiftStageProgressV2ToV3(
  stageProgress: Record<string, StageProgressEntry>,
): Record<string, StageProgressEntry> {
  const next: Record<string, StageProgressEntry> = {};
  for (const [stageId, entry] of Object.entries(stageProgress)) {
    const mappedId = shiftCh1StageIdV2ToV3(stageId);
    const existing = next[mappedId];
    if (
      !existing ||
      STAGE_PROGRESS_PRIORITY[entry.status] > STAGE_PROGRESS_PRIORITY[existing.status]
    ) {
      next[mappedId] = entry;
    }
  }
  return next;
}

function shiftMilestoneSnapshotsV2ToV3(
  snapshots: Record<string, MilestoneSnapshotRecord>,
): Record<string, MilestoneSnapshotRecord> {
  const next: Record<string, MilestoneSnapshotRecord> = {};
  for (const [certId, record] of Object.entries(snapshots)) {
    const mappedId = shiftCh1StageIdV2ToV3(certId);
    if (!next[mappedId]) {
      next[mappedId] = {
        ...record,
        certId: shiftCh1StageIdV2ToV3(record.certId),
      };
    }
  }
  return next;
}

/**
 * Pure sequential schema upcaster: v1 -> v2.
 */
export function upcastV1ToV2(
  v1: Partial<SaveEnvelopeV1>,
  defaultViewport: ViewportSize,
): SaveEnvelopeV2 {
  return normalizeSaveEnvelopeWithVersion(2, v1, defaultViewport, {});
}

/**
 * Pure sequential schema upcaster: v2 -> v3.
 * Shifts legacy Chapter 1 stage IDs (1-1..1-4 -> 1-2..1-5, 1-5 -> ch1-cert)
 * across stageProgress, milestoneSnapshots, and workbenchLayout.activeStageId.
 */
export function upcastV2ToV3(v2: SaveEnvelopeV2): SaveEnvelopeV3 {
  const activeStageId =
    typeof v2.workbenchLayout?.activeStageId === 'string'
      ? shiftCh1StageIdV2ToV3(v2.workbenchLayout.activeStageId)
      : v2.workbenchLayout?.activeStageId;
  const workbenchLayout =
    activeStageId !== v2.workbenchLayout?.activeStageId
      ? { ...v2.workbenchLayout, activeStageId }
      : v2.workbenchLayout;

  return {
    schemaVersion: 3,
    playerFiles: v2.playerFiles,
    stageProgress: shiftStageProgressV2ToV3(v2.stageProgress),
    milestoneSnapshots: shiftMilestoneSnapshotsV2ToV3(v2.milestoneSnapshots),
    workbenchLayout,
    ...(v2.buildConfig ? { buildConfig: v2.buildConfig } : {}),
  };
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
 * Pure sequential schema upcaster chain converting any supported SaveEnvelope into v3.
 */
export function upcastSaveEnvelope(
  raw: unknown,
  defaultViewport: ViewportSize,
): SaveEnvelopeV3 | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const candidate = raw as { schemaVersion?: unknown };
  if (candidate.schemaVersion === 1) {
    return upcastV2ToV3(upcastV1ToV2(raw as Partial<SaveEnvelopeV1>, defaultViewport));
  }
  if (candidate.schemaVersion === 2) {
    const v2 = raw as Partial<SaveEnvelopeV2>;
    return upcastV2ToV3(
      normalizeSaveEnvelopeWithVersion(
        2,
        v2,
        defaultViewport,
        normalizeMilestoneSnapshots(v2.milestoneSnapshots),
      ),
    );
  }
  if (candidate.schemaVersion === 3) {
    const v3 = raw as Partial<SaveEnvelopeV3>;
    return normalizeSaveEnvelopeWithVersion(
      3,
      v3,
      defaultViewport,
      normalizeMilestoneSnapshots(v3.milestoneSnapshots),
    );
  }
  return null;
}

function hydrateWorkspaceCore(
  envelope: SaveEnvelopeV3 | null,
  options: LoadWorkspaceOptions,
  overridePlayerFiles?: PlayerFileRecord[],
) {
  const playerFiles =
    overridePlayerFiles && overridePlayerFiles.length > 0
      ? overridePlayerFiles
      : envelope?.playerFiles;

  const vfs = createSeededWorkspaceVfs(
    options.overlayFiles,
    options.starterFiles,
    playerFiles,
  );

  const buildConfig = normalizeBuildConfiguration(envelope?.buildConfig, vfs.getPlayerFiles());

  return {
    vfs,
    stageProgress: applyScenarioRevisionMigration(
      envelope?.stageProgress ?? {},
      options.stageScenarioRevs,
    ),
    milestoneSnapshots: envelope?.milestoneSnapshots ?? {},
    buildConfig,
  };
}

/**
 * Hydrates a LoadedWorkspace from an upcasted SaveEnvelopeV3 and optional override files.
 */
export function hydrateLoadedWorkspace(
  envelope: SaveEnvelopeV3 | null,
  options: LoadWorkspaceOptions,
  overridePlayerFiles?: PlayerFileRecord[],
): LoadedWorkspace {
  const core = hydrateWorkspaceCore(envelope, options, overridePlayerFiles);
  const rawLayout = envelope?.workbenchLayout ?? createDefaultWorkbenchLayout(options.viewport);
  const layout = clampWorkbenchLayout(rawLayout, options.viewport);

  return {
    hasSavedWorkspace: envelope !== null,
    ...core,
    layout,
  };
}

/**
 * Hydrates a LoadedDockedWorkspace from an upcasted SaveEnvelopeV3, migrating
 * legacy floating layouts into DockedWorkbenchLayout defaults.
 */
export function hydrateLoadedDockedWorkspace(
  envelope: SaveEnvelopeV3 | null,
  options: LoadWorkspaceOptions,
  overridePlayerFiles?: PlayerFileRecord[],
): LoadedDockedWorkspace {
  const core = hydrateWorkspaceCore(envelope, options, overridePlayerFiles);
  const layout = migrateLegacyLayoutToDocked(envelope?.workbenchLayout, options.viewport);

  return {
    hasSavedWorkspace: envelope !== null,
    ...core,
    layout,
  };
}

export function createSeededWorkspaceVfs(
  overlayFiles?: Record<string, string>,
  starterFiles?: Record<string, string>,
  playerFiles?: readonly PlayerFileRecord[],
): WorkspaceVfs {
  const vfs = new WorkspaceVfs({
    overlayFiles,
    playerFiles,
  });
  if (starterFiles) {
    const hasExistingDocsFiles = vfs
      .getPlayerFiles()
      .some((file) => file.path.startsWith('docs/'));
    for (const [path, content] of Object.entries(starterFiles)) {
      if (path.startsWith('docs/') && hasExistingDocsFiles) {
        continue;
      }
      vfs.seedIfAbsent(path, content);
    }
  }
  return vfs;
}

export function createInitialDockedLayout(viewport: ViewportSize): DockedWorkbenchLayout {
  const defaultLayout = createDefaultDockedWorkbenchLayout(viewport);
  return clampDockedWorkbenchLayout(
    {
      ...defaultLayout,
      activeMode: 'tech_tree',
      leftSidebar: {
        ...defaultLayout.leftSidebar,
        view: 'briefing',
        isOpen: true,
      },
    },
    viewport,
  );
}

/**
 * Persists and restores player workspace files (excluding build artifacts),
 * stage progress, milestone snapshots, and viewport-clamped workbench layout as SaveEnvelope v3.
 */
export class WorkspacePersistence {
  private readonly storage: StorageBackend;
  private readonly key: string;

  constructor(storage: StorageBackend, key = WORKSPACE_STORAGE_KEY) {
    this.storage = storage;
    this.key = key;
  }

  private async writeEnvelope(
    input: {
      vfs: WorkspaceVfs;
      stageProgress: Record<string, StageProgressEntry>;
      milestoneSnapshots?: Record<string, MilestoneSnapshotRecord>;
      buildConfig?: BuildConfiguration;
    },
    workbenchLayout: WorkbenchLayout | DockedWorkbenchLayout,
  ): Promise<void> {
    const playerFiles = cloneSourceFiles(input.vfs.getPlayerFiles());
    const envelope = {
      schemaVersion: 3 as const,
      playerFiles,
      stageProgress: input.stageProgress,
      milestoneSnapshots: normalizeMilestoneSnapshots(input.milestoneSnapshots),
      workbenchLayout,
      ...(input.buildConfig ? { buildConfig: input.buildConfig } : {}),
    };
    await this.storage.writeTextAtomic(this.key, JSON.stringify(envelope, null, 2));
  }

  private async readUpcastedEnvelope(viewport: ViewportSize): Promise<SaveEnvelopeV3 | null> {
    const raw = await this.storage.readText(this.key);
    if (raw === null) {
      return null;
    }
    const parsed = JSON.parse(raw) as unknown;
    return upcastSaveEnvelope(parsed, viewport);
  }

  async save(input: SaveWorkspaceInput): Promise<void> {
    await this.writeEnvelope(input, input.layout);
  }

  async load(options: LoadWorkspaceOptions): Promise<LoadedWorkspace> {
    const envelope = await this.readUpcastedEnvelope(options.viewport);
    return hydrateLoadedWorkspace(envelope, options);
  }

  async saveDocked(input: SaveDockedWorkspaceInput): Promise<void> {
    await this.writeEnvelope(input, input.layout);
  }

  async loadDocked(options: LoadWorkspaceOptions): Promise<LoadedDockedWorkspace> {
    const envelope = await this.readUpcastedEnvelope(options.viewport);
    return hydrateLoadedDockedWorkspace(envelope, options);
  }

  async resetDocked(options: ResetDockedWorkspaceOptions): Promise<LoadedDockedWorkspace> {
    const vfs = createSeededWorkspaceVfs(options.overlayFiles, options.starterFiles);
    const buildConfig = normalizeBuildConfiguration(undefined, vfs.getPlayerFiles());
    const layout = createInitialDockedLayout(options.viewport);
    const stageProgress: Record<string, StageProgressEntry> = {};
    const milestoneSnapshots: Record<string, MilestoneSnapshotRecord> = {};

    await this.writeEnvelope(
      {
        vfs,
        stageProgress,
        milestoneSnapshots,
        buildConfig,
      },
      layout,
    );

    return {
      hasSavedWorkspace: true,
      vfs,
      layout,
      stageProgress,
      milestoneSnapshots,
      buildConfig,
    };
  }
}
