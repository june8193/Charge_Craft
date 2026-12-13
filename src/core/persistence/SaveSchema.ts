import type { BuildConfiguration } from '../build/BuildConfig';
import {
  WorkspaceVfs,
  validateVfsPath,
  type PlayerFileRecord,
} from '../vfs/WorkspaceVfs';
import {
  migrateLegacyLayoutToDocked,
  type DockedWorkbenchLayout,
  type ViewportSize,
} from './DockedWorkbenchLayout';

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

const BINARY_ARTIFACT_EXTENSIONS = ['.i', '.o', '.elf'] as const;

/**
 * Returns true if the file path represents a compiler/linker build artifact (.i, .o, .elf).
 */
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

/**
 * Transitions cleared stages whose current scenarioRev exceeds verifiedScenarioRev to 'needs_reverify'.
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
 * Creates a WorkspaceVfs hydrated with overlay files, player files, and missing starter files.
 */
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

export const CURRENT_SCHEMA_VERSION = 5 as const;
export const SAVES_ROOT_PREFIX = 'saves';
export const SAVES_INDEX_KEY = 'saves/index.json';
export const BACKUPS_ROOT_PREFIX = 'backups';
export const LEGACY_WORKSPACE_KEY = 'workspace.json';
export const DEFAULT_SAVE_ID = 'default';
export const DEFAULT_SAVE_NAME = '기본 세이브';
export const DEFAULT_FALLBACK_VIEWPORT = { width: 1280, height: 720 } as const;

export type SaveHealthStatus = 'ok' | 'future_version' | 'corrupt';

export interface MilestoneSnapshotManifestEntry {
  certId: string;
  capturedAt: string;
  filesPath: string;
  circuitsPath?: string;
}

export interface FirmwareDomainState {
  schemaVersion: 1;
  buildConfig?: BuildConfiguration;
  fileMeta: Record<string, { mtimeSeq: number }>;
}

export interface HardwareDomainState {
  schemaVersion: number;
  boardCircuitPath?: string;
  stageCircuits?: Record<string, { path: string; rev?: number }>;
}

export interface SaveManifestV5 {
  schemaVersion: 5;
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  activeStageId: string;
  stageProgress: Record<string, StageProgressEntry>;
  milestoneSnapshots: Record<string, MilestoneSnapshotManifestEntry>;
  workbenchLayout: DockedWorkbenchLayout;
  domains: {
    firmware: FirmwareDomainState;
    hardware?: HardwareDomainState;
  };
}

export type SaveManifestV4 = Omit<SaveManifestV5, 'schemaVersion'> & {
  schemaVersion: 4;
};

export type SaveManifest = SaveManifestV5;

export interface SaveIndexEntry {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  activeStageId: string;
  clearedCount: number;
  latestCertId?: string;
  schemaVersion: number;
}

export interface SaveIndex {
  lastActiveSaveId: string | null;
  saves: Record<string, SaveIndexEntry>;
}

export interface SaveSummary {
  id: string;
  name: string;
  status: SaveHealthStatus;
  isActive?: boolean;
  error?: string;
  schemaVersion?: number;
  createdAt?: string;
  updatedAt?: string;
  activeStageId?: string;
  clearedCount?: number;
  latestCertId?: string;
}

export class SaveQuarantineError extends Error {
  readonly saveId: string;
  readonly status: 'future_version' | 'corrupt';

  constructor(saveId: string, status: 'future_version' | 'corrupt', message: string) {
    super(message);
    this.name = 'SaveQuarantineError';
    this.saveId = saveId;
    this.status = status;
  }
}

export function validateSingleSegmentId(id: string, label = 'id'): string {
  const normalized = validateVfsPath(id);
  if (normalized.includes('/')) {
    throw new Error(`Invalid ${label} "${id}": must be a single path segment`);
  }
  return normalized;
}

export function validateSchemaVersion(
  version: unknown,
): { ok: true; version: number; isFuture: boolean } | { ok: false; error: string } {
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return { ok: false, error: `Invalid or missing schemaVersion: ${String(version)}` };
  }
  if (version > CURRENT_SCHEMA_VERSION) {
    return {
      ok: true,
      version,
      isFuture: true,
    };
  }
  return { ok: true, version, isFuture: false };
}

export function isValidSaveManifestV5(candidate: unknown): candidate is SaveManifestV5 {
  if (!candidate || typeof candidate !== 'object') {
    return false;
  }
  const m = candidate as Partial<SaveManifestV5>;
  return (
    m.schemaVersion === CURRENT_SCHEMA_VERSION &&
    typeof m.id === 'string' &&
    typeof m.name === 'string' &&
    !!m.stageProgress &&
    typeof m.stageProgress === 'object' &&
    !!m.workbenchLayout &&
    typeof m.workbenchLayout === 'object'
  );
}

export const isValidSaveManifestV4 = isValidSaveManifestV5;

/**
 * Normalizes any raw layout (docked or legacy floating) into a viewport-clamped
 * DockedWorkbenchLayout and resolves the canonical activeStageId.
 */
export function resolveDockedLayoutWithStage(
  rawLayout: unknown,
  preferredStageId: string | undefined,
  viewport: ViewportSize,
): { activeStageId: string; workbenchLayout: DockedWorkbenchLayout } {
  const workbenchLayout = migrateLegacyLayoutToDocked(rawLayout, viewport);
  const activeStageId =
    typeof preferredStageId === 'string' && preferredStageId.length > 0
      ? preferredStageId
      : workbenchLayout.activeStageId || '1-1';
  workbenchLayout.activeStageId = activeStageId;
  return { activeStageId, workbenchLayout };
}

/**
 * Normalizes a SaveManifestV4's workbenchLayout to DockedWorkbenchLayout and
 * synchronizes activeStageId across the manifest and layout.
 */
export function normalizeManifestDockedLayout<
  T extends { activeStageId: string; workbenchLayout: DockedWorkbenchLayout },
>(manifest: T, viewport: ViewportSize): T {
  const { activeStageId, workbenchLayout } = resolveDockedLayoutWithStage(
    manifest.workbenchLayout,
    manifest.activeStageId,
    viewport,
  );
  return {
    ...manifest,
    activeStageId,
    workbenchLayout,
  };
}
