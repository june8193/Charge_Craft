import type { BuildConfiguration } from '../build/BuildConfig';
import { validateVfsPath } from '../vfs/WorkspaceVfs';
import type {
  DockedWorkbenchLayout,
  StageProgressEntry,
  WorkbenchLayout,
} from './WorkspacePersistence';

export const CURRENT_SCHEMA_VERSION = 4 as const;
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

export interface SaveManifestV4 {
  schemaVersion: 4;
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  activeStageId: string;
  stageProgress: Record<string, StageProgressEntry>;
  milestoneSnapshots: Record<string, MilestoneSnapshotManifestEntry>;
  workbenchLayout: WorkbenchLayout | DockedWorkbenchLayout;
  domains: {
    firmware: FirmwareDomainState;
    hardware?: HardwareDomainState;
  };
}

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

export function isValidSaveManifestV4(candidate: unknown): candidate is SaveManifestV4 {
  if (!candidate || typeof candidate !== 'object') {
    return false;
  }
  const m = candidate as Partial<SaveManifestV4>;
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
