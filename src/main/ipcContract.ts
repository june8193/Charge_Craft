import type { BuildConfiguration } from '../core/build/BuildConfig';
import type { BuildResult } from '../core/build/BuildEngine';
import type {
  DockedWorkbenchLayout,
  MilestoneSnapshotRecord,
  StageProgressEntry,
  ViewportSize,
} from '../core/persistence/WorkspacePersistence';
import type { PlayerFileRecord } from '../core/vfs/WorkspaceVfs';

export const IPC_CHANNELS = {
  WORKSPACE_LOAD: 'charge-craft:workspace:load',
  WORKSPACE_SAVE: 'charge-craft:workspace:save',
  BUILD_RUN: 'charge-craft:build:run',
  BUILD_VERIFY: 'charge-craft:build:verify',
} as const;

export interface WorkspaceSnapshotDto {
  playerFiles: PlayerFileRecord[];
  layout: DockedWorkbenchLayout;
  stageProgress: Record<string, StageProgressEntry>;
  milestoneSnapshots?: Record<string, MilestoneSnapshotRecord>;
  buildConfig?: BuildConfiguration;
}

export type WorkspaceSavePayload = WorkspaceSnapshotDto;

export interface WorkspaceBridgeApi {
  loadWorkspace(viewport: ViewportSize): Promise<WorkspaceSnapshotDto>;
  saveWorkspace(payload: WorkspaceSavePayload): Promise<WorkspaceSnapshotDto>;
  buildProject(
    playerFiles: PlayerFileRecord[],
    stageId?: string,
    buildConfig?: BuildConfiguration,
  ): Promise<BuildResult>;
  buildVerify(
    playerFiles: PlayerFileRecord[],
    stageId: string,
    cachedMainObjectBytes?: Uint8Array,
    buildConfig?: BuildConfiguration,
  ): Promise<BuildResult>;
}
