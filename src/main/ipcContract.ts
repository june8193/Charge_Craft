import type { BuildConfiguration } from '../core/build/BuildConfig';
import type { BuildResult, VerifyBuildProgressPhase } from '../core/build/BuildEngine';
import type { BuildDiagnostic } from '../core/build/DiagnosticsParser';
import type { NavigationLocation } from '../core/editor/NavigationHistory';
import type { ListSavesResult } from '../core/persistence/SaveDirectoryStore';
import type { SaveSummary } from '../core/persistence/SaveSchema';
import type {
  DockedWorkbenchLayout,
  EditorDocTab,
  ViewportSize,
} from '../core/persistence/DockedWorkbenchLayout';
import type {
  MilestoneSnapshotRecord,
  StageProgressEntry,
} from '../core/persistence/SaveSchema';
import type {
  SimulationSnapshot,
  SimulationStatus,
  SourceBreakpoint,
} from '../core/simulation/SimulationSession';
import type { PlayerFileRecord } from '../core/vfs/WorkspaceVfs';
import type { ScopeWaveformFrame } from '../core/simulation/OscilloscopeTrace';

export const IPC_CHANNELS = {
  WORKSPACE_LOAD: 'charge-craft:workspace:load',
  WORKSPACE_SAVE: 'charge-craft:workspace:save',
  WORKSPACE_RESET: 'charge-craft:workspace:reset',
  SAVES_LIST: 'charge-craft:saves:list',
  SAVES_CREATE: 'charge-craft:saves:create',
  SAVES_LOAD: 'charge-craft:saves:load',
  SAVES_RENAME: 'charge-craft:saves:rename',
  SAVES_DUPLICATE: 'charge-craft:saves:duplicate',
  SAVES_DELETE: 'charge-craft:saves:delete',
  SAVES_EXPORT_ZIP: 'charge-craft:saves:export-zip',
  SAVES_IMPORT_ZIP: 'charge-craft:saves:import-zip',
  BUILD_RUN: 'charge-craft:build:run',
  BUILD_VERIFY: 'charge-craft:build:verify',
  BUILD_VERIFY_PROGRESS_EVENT: 'charge-craft:build:verify-progress',
  AUX_OPEN: 'charge-craft:aux:open',
  AUX_CLOSE: 'charge-craft:aux:close',
  AUX_CLOSE_ALL: 'charge-craft:aux:close-all',
  AUX_CLOSED_EVENT: 'charge-craft:aux:closed',
  AUX_REQUEST_SYNC: 'charge-craft:aux:request-sync',
  AUX_SYNC_REQUESTED_EVENT: 'charge-craft:aux:sync-requested',
  AUX_STATE_SYNC: 'charge-craft:aux:state-sync',
  AUX_COMMAND: 'charge-craft:aux:command',
  APP_GET_VERSION: 'charge-craft:app:get-version',
  APP_QUIT: 'charge-craft:app:quit',
  APP_SHOW_VERSION: 'charge-craft:app:show-version',
  UPDATE_GET_STATUS: 'charge-craft:update:get-status',
  UPDATE_CHECK: 'charge-craft:update:check',
  UPDATE_QUIT_AND_INSTALL: 'charge-craft:update:quit-and-install',
  UPDATE_STATUS_EVENT: 'charge-craft:update:status',
} as const;

export type AppUpdateSource = 'auto' | 'manual';

export type AppUpdateStatus =
  | { state: 'idle' }
  | { state: 'checking'; source: AppUpdateSource }
  | { state: 'available'; version: string; source: AppUpdateSource }
  | { state: 'downloading'; version: string; percent: number; source: AppUpdateSource }
  | { state: 'downloaded'; version: string; source: AppUpdateSource }
  | { state: 'up-to-date'; currentVersion: string; source: AppUpdateSource }
  | { state: 'unsupported'; reason: 'not-packaged'; source: AppUpdateSource }
  | { state: 'error'; message: string; source: AppUpdateSource };

export type AuxiliaryWindowTarget =
  | { kind: 'file'; path: string }
  | { kind: 'doc'; tab: EditorDocTab; sectionId: string }
  | { kind: 'scope' };

export function formatAuxiliaryResourceKey(target: AuxiliaryWindowTarget): string {
  if (target.kind === 'file') {
    return `file:${target.path}`;
  }
  if (target.kind === 'doc') {
    return `doc:${target.tab}:${target.sectionId}`;
  }
  return 'scope';
}

export interface AuxiliaryOpenResult {
  windowId: string;
  resourceKey: string;
  reused: boolean;
}

export interface AuxiliaryClosedEvent {
  windowId: string;
  resourceKey: string;
  target: AuxiliaryWindowTarget;
}

export interface AuxiliaryJumpLocation {
  filePath: string;
  line: number;
  column?: number | null;
  seq: number;
}

export interface AuxiliarySyncState {
  activeStageId: string;
  playerFiles: readonly PlayerFileRecord[];
  dirtyPaths: readonly string[];
  breakpoints: readonly SourceBreakpoint[];
  simStatus: SimulationStatus;
  displayedSnapshot: SimulationSnapshot;
  cursorSnapshot: SimulationSnapshot | null;
  isSnapshotCursorActive: boolean;
  scopeFrames: readonly ScopeWaveformFrame[];
  includeDirs: readonly string[];
  diagnostics: readonly BuildDiagnostic[];
  auxJumpToLocation?: AuxiliaryJumpLocation | null;
}

export type AuxiliaryCommand =
  | { type: 'code-change'; filePath: string; content: string }
  | { type: 'toggle-breakpoint'; filePath: string; line: number }
  | { type: 'select-snapshot-cycle'; cycle: number | null }
  | { type: 'open-manual-section'; manualSectionId: string }
  | {
      type: 'navigate-to-location';
      target: NavigationLocation;
      origin?: NavigationLocation | null;
    };

export interface WorkspaceSnapshotDto {
  hasSavedWorkspace: boolean;
  activeSaveId?: string;
  activeSaveName?: string;
  playerFiles: PlayerFileRecord[];
  layout: DockedWorkbenchLayout;
  stageProgress: Record<string, StageProgressEntry>;
  milestoneSnapshots?: Record<string, MilestoneSnapshotRecord>;
  buildConfig?: BuildConfiguration;
}

export interface CreateSavePayload {
  name?: string;
  viewport?: ViewportSize;
}

export interface ExportSaveZipResult {
  fileName: string;
  zipBytes: Uint8Array;
}

export interface ImportSaveZipPayload {
  zipBytes: Uint8Array;
  mode: 'new' | 'overwrite';
  targetSaveId?: string;
  saveName?: string;
  viewport?: ViewportSize;
}

export type { ListSavesResult, SaveSummary };

export interface BuildVerifyOptions {
  verifyRunId?: string;
  overlayStageId?: string;
}

export interface VerifyBuildProgressEvent {
  verifyRunId: string;
  stageId: string;
  phase: VerifyBuildProgressPhase;
}

export type WorkspaceSavePayload = Omit<WorkspaceSnapshotDto, 'hasSavedWorkspace'> & {
  hasSavedWorkspace?: boolean;
};

export interface WorkspaceBridgeApi {
  loadWorkspace(viewport: ViewportSize): Promise<WorkspaceSnapshotDto>;
  saveWorkspace(payload: WorkspaceSavePayload): Promise<WorkspaceSnapshotDto>;
  resetWorkspace(viewport: ViewportSize): Promise<WorkspaceSnapshotDto>;
  listSaves(): Promise<ListSavesResult>;
  createSave(payload?: CreateSavePayload): Promise<WorkspaceSnapshotDto>;
  loadSave(saveId: string, viewport?: ViewportSize): Promise<WorkspaceSnapshotDto>;
  renameSave(saveId: string, newName: string): Promise<SaveSummary>;
  duplicateSave(saveId: string, newName?: string): Promise<SaveSummary>;
  deleteSave(saveId: string): Promise<ListSavesResult>;
  exportSaveZip(saveId?: string): Promise<ExportSaveZipResult>;
  importSaveZip(payload: ImportSaveZipPayload): Promise<WorkspaceSnapshotDto>;
  buildProject(
    playerFiles: PlayerFileRecord[],
    stageId?: string,
    buildConfig?: BuildConfiguration,
  ): Promise<BuildResult>;
  buildVerify(
    playerFiles: PlayerFileRecord[],
    stageId: string,
    buildConfig?: BuildConfiguration,
    options?: BuildVerifyOptions,
  ): Promise<BuildResult>;
  onBuildVerifyProgress(listener: (event: VerifyBuildProgressEvent) => void): () => void;
  openAuxiliaryWindow(target: AuxiliaryWindowTarget): Promise<AuxiliaryOpenResult>;
  closeAuxiliaryWindow(windowId: string): Promise<boolean>;
  closeAllAuxiliaryWindows(): Promise<number>;
  requestAuxiliarySync(windowId: string): void;
  syncAuxiliaryState(state: AuxiliarySyncState): void;
  sendAuxiliaryCommand(command: AuxiliaryCommand): void;
  onAuxiliaryStateSync(listener: (state: AuxiliarySyncState) => void): () => void;
  onAuxiliaryCommand(listener: (command: AuxiliaryCommand) => void): () => void;
  onAuxiliaryClosed(listener: (event: AuxiliaryClosedEvent) => void): () => void;
  onAuxiliarySyncRequested(listener: (windowId: string) => void): () => void;
  getAppVersion(): Promise<string>;
  quitApp(): Promise<void>;
  showAppVersion(): Promise<void>;
  getUpdateStatus(): Promise<AppUpdateStatus>;
  checkForUpdates(): Promise<AppUpdateStatus>;
  quitAndInstallUpdate(): Promise<boolean>;
  onUpdateStatus(listener: (status: AppUpdateStatus) => void): () => void;
}
