import type { BuildConfiguration } from '../core/build/BuildConfig';
import type { BuildResult } from '../core/build/BuildEngine';
import type {
  DockedWorkbenchLayout,
  EditorDocTab,
  MilestoneSnapshotRecord,
  StageProgressEntry,
  ViewportSize,
} from '../core/persistence/WorkspacePersistence';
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
  BUILD_RUN: 'charge-craft:build:run',
  BUILD_VERIFY: 'charge-craft:build:verify',
  AUX_OPEN: 'charge-craft:aux:open',
  AUX_CLOSE: 'charge-craft:aux:close',
  AUX_CLOSED_EVENT: 'charge-craft:aux:closed',
  AUX_REQUEST_SYNC: 'charge-craft:aux:request-sync',
  AUX_SYNC_REQUESTED_EVENT: 'charge-craft:aux:sync-requested',
  AUX_STATE_SYNC: 'charge-craft:aux:state-sync',
  AUX_COMMAND: 'charge-craft:aux:command',
} as const;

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

export interface AuxiliarySyncState {
  activeStageId: string;
  playerFiles: readonly PlayerFileRecord[];
  dirtyPaths: readonly string[];
  breakpoints: readonly SourceBreakpoint[];
  simStatus: SimulationStatus;
  displayedSnapshot: SimulationSnapshot;
  cursorSnapshot: SimulationSnapshot | null;
  isSnapshotCursorActive: boolean;
  liveRegisters: Record<string, number>;
  scopeFrames: readonly ScopeWaveformFrame[];
}

export type AuxiliaryCommand =
  | { type: 'code-change'; filePath: string; content: string }
  | { type: 'toggle-breakpoint'; filePath: string; line: number }
  | { type: 'select-snapshot-cycle'; cycle: number | null }
  | { type: 'open-manual-section'; manualSectionId: string };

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
  openAuxiliaryWindow?(target: AuxiliaryWindowTarget): Promise<AuxiliaryOpenResult>;
  closeAuxiliaryWindow?(windowId: string): Promise<boolean>;
  requestAuxiliarySync?(windowId: string): void;
  syncAuxiliaryState?(state: AuxiliarySyncState): void;
  sendAuxiliaryCommand?(command: AuxiliaryCommand): void;
  onAuxiliaryStateSync?(listener: (state: AuxiliarySyncState) => void): () => void;
  onAuxiliaryCommand?(listener: (command: AuxiliaryCommand) => void): () => void;
  onAuxiliaryClosed?(listener: (event: AuxiliaryClosedEvent) => void): () => void;
  onAuxiliarySyncRequested?(listener: (windowId: string) => void): () => void;
}
