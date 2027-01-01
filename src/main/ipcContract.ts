import type { BuildConfiguration } from '../core/build/BuildConfig';
import type { BuildResult } from '../core/build/BuildEngine';
import type { ViewportSize } from '../core/persistence/DockedWorkbenchLayout';
import type { ListSavesResult } from '../core/persistence/SaveDirectoryStore';
import type { SaveSummary } from '../core/persistence/SaveSchema';
import type {
  AuxiliaryClosedEvent,
  AuxiliaryCommand,
  AuxiliaryOpenResult,
  AuxiliarySyncState,
  AuxiliaryWindowTarget,
  BuildVerifyOptions,
  CreateSavePayload,
  VerifyBuildProgressEvent,
  WorkspaceSavePayload,
  WorkspaceSnapshotDto,
} from '../core/session/workspaceContracts';
import type { PlayerFileRecord } from '../core/vfs/WorkspaceVfs';

export type { ListSavesResult, SaveSummary };
export {
  formatAuxiliaryResourceKey,
  type AuxiliaryClosedEvent,
  type AuxiliaryCommand,
  type AuxiliaryJumpLocation,
  type AuxiliaryOpenResult,
  type AuxiliarySyncState,
  type AuxiliaryWindowTarget,
  type BuildVerifyOptions,
  type CreateSavePayload,
  type VerifyBuildProgressEvent,
  type WorkspaceSavePayload,
  type WorkspaceSnapshotDto,
} from '../core/session/workspaceContracts';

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
