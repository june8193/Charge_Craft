import type { BuildConfiguration } from '../build/BuildConfig';
import type { VerifyBuildProgressPhase } from '../build/BuildEngine';
import type { BuildDiagnostic } from '../build/DiagnosticsParser';
import type { NavigationLocation } from '../editor/NavigationHistory';
import type {
  DockedWorkbenchLayout,
  EditorDocTab,
  ViewportSize,
} from '../persistence/DockedWorkbenchLayout';
import type {
  MilestoneSnapshotRecord,
  StageProgressEntry,
} from '../persistence/SaveSchema';
import type { ScopeWaveformFrame } from '../simulation/OscilloscopeTrace';
import type {
  SimulationSnapshot,
  SimulationStatus,
  SourceBreakpoint,
} from '../simulation/SimulationSession';
import type { PlayerFileRecord } from '../vfs/WorkspaceVfs';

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
