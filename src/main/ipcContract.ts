import type {
  StageProgressEntry,
  ViewportSize,
  WorkbenchLayout,
} from '../core/persistence/WorkspacePersistence';
import type { PlayerFileRecord } from '../core/vfs/WorkspaceVfs';

export const IPC_CHANNELS = {
  WORKSPACE_LOAD: 'charge-craft:workspace:load',
  WORKSPACE_SAVE: 'charge-craft:workspace:save',
} as const;

export interface WorkspaceSnapshotDto {
  playerFiles: PlayerFileRecord[];
  layout: WorkbenchLayout;
  stageProgress: Record<string, StageProgressEntry>;
}

export interface WorkspaceSavePayload {
  playerFiles: PlayerFileRecord[];
  layout: WorkbenchLayout;
  stageProgress: Record<string, StageProgressEntry>;
}

export interface WorkspaceBridgeApi {
  loadWorkspace(viewport: ViewportSize): Promise<WorkspaceSnapshotDto>;
  saveWorkspace(payload: WorkspaceSavePayload): Promise<WorkspaceSnapshotDto>;
}
