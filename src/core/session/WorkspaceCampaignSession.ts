import type { BuildDiagnostic, DiagnosticQuickFix } from '../build/DiagnosticsParser';
import type { BuildResult, BuildSuccessResult } from '../build/BuildEngine';
import { debugPathsMatch, type MemoryUsageSummary, type ParsedElf } from '../build/ElfParser';
import {
  addSourceToBuildConfig,
  applyStageStarterFiles,
  createDefaultBuildConfiguration,
  ensureStage4Makefile,
  removeSourcesFromBuildConfig,
  renameSourcesInBuildConfig,
  validateEditableSourcePath,
  type BuildConfiguration,
} from '../build/BuildConfig';
import {
  DEFAULT_STAGE_ID,
  getSharedCurriculumRegistry,
  getStageCapabilities,
  getStagePolicy,
  resolveStageInitialFilePath,
} from '../curriculum/CurriculumRegistry';
import type { NavigationLocation } from '../editor/NavigationHistory';
import {
  clampDockedWorkbenchLayout,
  closeEditorTab,
  openEditorTab,
  removeFilesFromDockedLayout,
  renameFilesInDockedLayout,
  resetEditorToTab,
  selectBottomPanelTab,
  type BottomPanelTab,
  type DockedWorkbenchLayout,
  type EditorPaneId,
  type EditorTabKind,
  type ViewportSize,
} from '../persistence/DockedWorkbenchLayout';
import { createMilestoneSnapshot, isCertStageId } from '../persistence/MilestoneSnapshots';
import {
  DEFAULT_FALLBACK_VIEWPORT,
  type MilestoneSnapshotRecord,
  type StageProgressEntry,
} from '../persistence/SaveSchema';
import {
  unpackAnalogScopeBuffer,
  unpackScopeBuffer,
  type ScopeWaveformFrame,
} from '../simulation/OscilloscopeTrace';
import type { SimulationFrameDelta } from '../simulation/SimulationProtocol';
import {
  createInitialSimulationSnapshot,
  type CanFrameLogEntry,
  type PlcFrameLogEntry,
  type SimulationSnapshot,
  type SourceBreakpoint,
} from '../simulation/SimulationSession';
import type {
  StageProgressMap,
  TestbedStimulusPatch,
} from '../simulation/TestbedStimulus';
import {
  recheckChapterRegression,
  type VerificationResult,
} from '../simulation/VerificationRunner';
import { buildHardFaultDiagnostic } from '../simulation/verificationResults';
import { SYSTEM_OVERLAY_FILES } from '../starter/systemOverlay';
import {
  VfsError,
  WorkspaceVfs,
  createStarterFileContent,
  type PlayerFileRecord,
  type VfsFileEntry,
} from '../vfs/WorkspaceVfs';
import {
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
} from './workspaceContracts';
import {
  isProtectedExplorerPath,
  planExplorerMove,
  planFolderDelete,
  planFolderRename,
  resolveNewFolderPath,
} from '../vfs/explorerTreeModel';
import {
  VERIFY_CLEAR_MODAL_DELAY_MS,
  advanceVerifyBuildPhase,
  advanceVerifyScenarioPlayback,
  applyVerificationResult,
  applyVerifyBuildError,
  computeVerifyScenarioStepDelayMs,
  createVerifyBuildingState,
  dismissVerifyFeedbackInline,
  dismissVerifyFeedbackModal,
  extractRegressedStageIds,
  markVerifyFeedbackStale,
  mergeVerifyRegressions,
  openVerifyFeedbackModal,
  startVerifyScenarioTesting,
  type VerifyFeedbackScenario,
  type VerifyFeedbackState,
} from './verifyFeedbackModel';

export const DEFAULT_SAVE_DEBOUNCE_MS = 150;
const MAX_SCOPE_FRAMES = 240;
const MAX_BUS_LOG_FRAMES = 512;

function appendCapped<T>(current: readonly T[], added: readonly T[], max: number): T[] {
  const merged = [...current, ...added];
  return merged.length > max ? merged.slice(merged.length - max) : merged;
}

export interface WorkspacePersistencePort {
  loadWorkspace(viewport: ViewportSize): Promise<WorkspaceSnapshotDto>;
  saveWorkspace(payload: WorkspaceSavePayload): Promise<WorkspaceSnapshotDto>;
  resetWorkspace?(viewport: ViewportSize): Promise<WorkspaceSnapshotDto>;
  createSave(payload?: CreateSavePayload): Promise<WorkspaceSnapshotDto>;
  loadSave(saveId: string, viewport?: ViewportSize): Promise<WorkspaceSnapshotDto>;
}

export interface WorkspaceBuildPort {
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
  onBuildVerifyProgress?(listener: (event: VerifyBuildProgressEvent) => void): () => void;
}

export interface WorkspaceSimulationPort {
  verifyElf(elf: ParsedElf, stageId: string): Promise<VerificationResult>;
  verifyElfBackground(elf: ParsedElf, stageId: string): Promise<VerificationResult>;
  loadElf?(elf: ParsedElf): void;
  run?(): void;
  pause?(): void;
  reset?(): void;
  setSpeed?(speed: number): void;
  applyTestbedStimulus?(patch: TestbedStimulusPatch): void;
  applyStagePreset?(stageId: string, stageProgress?: StageProgressMap): void;
  setBreakpoints?(breakpoints: SourceBreakpoint[]): void;
  stepInstruction?(): void;
  stepInto?(): void;
  stepOver?(): void;
  querySnapshotAtCycle?(cycle: number | null): void;
  subscribe?(
    listener: (snapshot: SimulationSnapshot, delta: SimulationFrameDelta) => void,
  ): () => void;
  subscribeSnapshotCursor?(
    listener: (snapshot: SimulationSnapshot | null) => void,
  ): () => void;
}

export interface WorkspaceAuxiliaryPort {
  openAuxiliaryWindow(target: AuxiliaryWindowTarget): Promise<AuxiliaryOpenResult>;
  closeAllAuxiliaryWindows(): Promise<number>;
  syncAuxiliaryState(state: AuxiliarySyncState): void;
  onAuxiliarySyncRequested?(listener: (windowId: string) => void): () => void;
  onAuxiliaryClosed?(listener: (event: AuxiliaryClosedEvent) => void): () => void;
  onAuxiliaryCommand?(listener: (command: AuxiliaryCommand) => void): () => void;
}

export interface EditorJumpRequest {
  file?: string | null;
  line: number;
  column?: number | null;
  seq: number;
}

export type VerifyRunOutcome =
  | { status: 'build_error'; diagnostics: readonly BuildDiagnostic[] }
  | { status: 'failed'; result: VerificationResult }
  | { status: 'passed'; result: VerificationResult; regressedStageIds: string[] };

export interface WorkspaceCampaignSessionOptions {
  persistence: WorkspacePersistencePort;
  build?: WorkspaceBuildPort;
  simulation?: WorkspaceSimulationPort;
  auxiliary?: WorkspaceAuxiliaryPort;
  onOpenManualSection?: (manualSectionId: string) => void;
  onAuxiliaryNavigate?: (target: NavigationLocation, origin: NavigationLocation | null) => void;
  overlayFiles?: Record<string, string>;
  getViewport?: () => ViewportSize;
  saveDebounceMs?: number;
}

export interface WorkspaceCampaignSessionSnapshot {
  activeSaveId: string | null;
  activeSaveName: string | undefined;
  hasSavedWorkspace: boolean;
  playerFiles: readonly PlayerFileRecord[];
  emptyFolders: readonly string[];
  layout: DockedWorkbenchLayout | null;
  activeStageId: string;
  stageProgress: Readonly<Record<string, StageProgressEntry>>;
  milestoneSnapshots: Readonly<Record<string, MilestoneSnapshotRecord>>;
  buildConfig: BuildConfiguration;
  breakpoints: readonly SourceBreakpoint[];
  dirtyPaths: ReadonlySet<string>;
  elfDirty: boolean;
  cachedElf: ParsedElf | null;
  isBuilding: boolean;
  memoryUsage: MemoryUsageSummary | null;
  rawLog: string;
  preprocessedSource: string | null;
  lastBuildSuccess: BuildSuccessResult | null;
  isVerifying: boolean;
  diagnostics: readonly BuildDiagnostic[];
  verifyFeedback: VerifyFeedbackState | null;
  simSnapshot: SimulationSnapshot;
  cursorSnapshot: SimulationSnapshot | null;
  scopeFrames: readonly ScopeWaveformFrame[];
  uartLog: string;
  canFrames: readonly CanFrameLogEntry[];
  plcFrames: readonly PlcFrameLogEntry[];
  simSpeed: number;
  editorJumpRequest: EditorJumpRequest | null;
  isScopePoppedOut: boolean;
  openAuxiliaryCount: number;
  auxJumpToLocation: AuxiliaryJumpLocation | null;
}

export type SessionMutationResult = { ok: true } | { ok: false; error: string };

const WORKSPACE_NOT_LOADED_ERROR = '워크스페이스가 아직 로드되지 않았습니다.';

interface PoppedOutTabEntry {
  paneId: EditorPaneId;
  tab: EditorTabKind;
}

/**
 * Headless deep module owning the authoritative workspace campaign state,
 * overlay VFS, docked layout, build configuration, breakpoints, and persistence lifecycle.
 */
export class WorkspaceCampaignSession {
  private readonly persistence: WorkspacePersistencePort;
  private readonly build?: WorkspaceBuildPort;
  private readonly simulation?: WorkspaceSimulationPort;
  private readonly auxiliary?: WorkspaceAuxiliaryPort;
  private readonly onOpenManualSection?: (manualSectionId: string) => void;
  private readonly onAuxiliaryNavigate?: (
    target: NavigationLocation,
    origin: NavigationLocation | null,
  ) => void;
  private readonly overlayFiles: Record<string, string>;
  private readonly getViewport: () => ViewportSize;
  private readonly saveDebounceMs: number;
  private readonly registry = getSharedCurriculumRegistry();
  private readonly listeners = new Set<(snapshot: WorkspaceCampaignSessionSnapshot) => void>();

  private vfs: WorkspaceVfs;
  private activeSaveId: string | null = null;
  private activeSaveName: string | undefined = undefined;
  private hasSavedWorkspace = false;
  private emptyFolders: string[] = [];
  private layout: DockedWorkbenchLayout | null = null;
  private stageProgress: Record<string, StageProgressEntry> = {};
  private milestoneSnapshots: Record<string, MilestoneSnapshotRecord> = {};
  private buildConfig: BuildConfiguration = createDefaultBuildConfiguration();
  private breakpoints: SourceBreakpoint[] = [];
  private dirtyPaths = new Set<string>();
  private saveEpoch = 0;
  private elfDirty = true;
  private cachedElf: ParsedElf | null = null;
  private isBuilding = false;
  private memoryUsage: MemoryUsageSummary | null = null;
  private rawLog = '';
  private preprocessedSource: string | null = null;
  private lastBuildSuccess: BuildSuccessResult | null = null;
  private isVerifying = false;
  private awaitingVerifyRunSeq: number | null = null;
  private diagnostics: BuildDiagnostic[] = [];
  private verifyFeedback: VerifyFeedbackState | null = null;
  private simSnapshot: SimulationSnapshot = createInitialSimulationSnapshot();
  private cursorSnapshot: SimulationSnapshot | null = null;
  private scopeFrames: ScopeWaveformFrame[] = [];
  private uartLog = '';
  private canFrames: CanFrameLogEntry[] = [];
  private plcFrames: PlcFrameLogEntry[] = [];
  private simSpeed = 1;
  private lastFaultCycle: number | null = null;
  private editorJumpSeq = 0;
  private editorJumpRequest: EditorJumpRequest | null = null;
  private suppressTelemetryAndNotify = false;
  private verifyRunSeq = 0;
  private activeVerifyRunId: string | null = null;
  private verifyPlaybackTimers = new Set<ReturnType<typeof setTimeout>>();
  private verifyPlaybackCancelResolvers = new Set<() => void>();
  private unsubscribeBuildVerifyProgress: (() => void) | null = null;
  private unsubscribeSimFrame: (() => void) | null = null;
  private unsubscribeSimCursor: (() => void) | null = null;
  private poppedOutTabs = new Map<string, PoppedOutTabEntry>();
  private pendingRestoreOnCloseAll: Map<string, PoppedOutTabEntry> | null = null;
  private openAuxWindowIds = new Set<string>();
  private isScopePoppedOut = false;
  private auxJumpSeq = 0;
  private auxJumpToLocation: AuxiliaryJumpLocation | null = null;
  private auxEpoch = 0;
  private isClosingAllAuxiliaries = false;
  private unsubscribeAuxSyncReq: (() => void) | null = null;
  private unsubscribeAuxClosed: (() => void) | null = null;
  private unsubscribeAuxCommand: (() => void) | null = null;

  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingPersistPromise: Promise<WorkspaceSnapshotDto | null> = Promise.resolve(null);
  private isDisposed = false;
  private cachedSnapshot: WorkspaceCampaignSessionSnapshot;

  constructor(options: WorkspaceCampaignSessionOptions) {
    this.persistence = options.persistence;
    this.build = options.build;
    this.simulation = options.simulation;
    this.auxiliary = options.auxiliary;
    this.onOpenManualSection = options.onOpenManualSection;
    this.onAuxiliaryNavigate = options.onAuxiliaryNavigate;
    this.overlayFiles = options.overlayFiles ?? SYSTEM_OVERLAY_FILES;
    this.getViewport = options.getViewport ?? (() => DEFAULT_FALLBACK_VIEWPORT);
    this.saveDebounceMs = options.saveDebounceMs ?? DEFAULT_SAVE_DEBOUNCE_MS;
    this.vfs = new WorkspaceVfs({ overlayFiles: this.overlayFiles });
    this.cachedSnapshot = this.buildSnapshot();
    this.unsubscribeBuildVerifyProgress =
      this.build?.onBuildVerifyProgress?.((event) => {
        if (!this.activeVerifyRunId || event.verifyRunId !== this.activeVerifyRunId) {
          return;
        }
        const next = advanceVerifyBuildPhase(this.verifyFeedback, event.phase);
        if (next !== this.verifyFeedback) {
          this.verifyFeedback = next;
          this.commitAndNotify();
        }
      }) ?? null;
    this.unsubscribeSimFrame =
      this.simulation?.subscribe?.((snapshot, delta) => {
        this.handleSimulationFrame(snapshot, delta);
      }) ?? null;
    this.unsubscribeSimCursor =
      this.simulation?.subscribeSnapshotCursor?.((snapshot) => {
        if (this.isDisposed) {
          return;
        }
        this.cursorSnapshot = snapshot;
        if (!this.suppressTelemetryAndNotify) {
          this.commitAndNotify();
        }
      }) ?? null;
    this.unsubscribeAuxSyncReq =
      this.auxiliary?.onAuxiliarySyncRequested?.((windowId) => {
        if (this.isDisposed || this.isClosingAllAuxiliaries) {
          return;
        }
        this.openAuxWindowIds.add(windowId);
        this.commitAndNotify();
      }) ?? null;
    this.unsubscribeAuxClosed =
      this.auxiliary?.onAuxiliaryClosed?.((event) => {
        this.handleAuxiliaryClosed(event);
      }) ?? null;
    this.unsubscribeAuxCommand =
      this.auxiliary?.onAuxiliaryCommand?.((command) => {
        this.handleAuxiliaryCommand(command);
      }) ?? null;
  }

  getSnapshot(): WorkspaceCampaignSessionSnapshot {
    return this.cachedSnapshot;
  }

  subscribe(listener: (snapshot: WorkspaceCampaignSessionSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  readFile(path: string): VfsFileEntry | null {
    return this.vfs.read(path);
  }

  async loadWorkspace(): Promise<WorkspaceCampaignSessionSnapshot> {
    const dto = await this.persistence.loadWorkspace(this.getViewport());
    return this.applyAndFinalizeLoadedDto(dto);
  }

  async createSave(payload?: CreateSavePayload): Promise<WorkspaceCampaignSessionSnapshot> {
    await this.flushPendingSave();
    await this.closeAllAuxiliaryWindows({ restoreTabs: false });
    const dto = await this.persistence.createSave({
      ...payload,
      viewport: payload?.viewport ?? this.getViewport(),
    });
    return this.applyAndFinalizeLoadedDto(dto);
  }

  async loadSave(saveId: string): Promise<WorkspaceCampaignSessionSnapshot> {
    await this.flushPendingSave();
    await this.closeAllAuxiliaryWindows({ restoreTabs: false });
    const dto = await this.persistence.loadSave(saveId, this.getViewport());
    return this.applyAndFinalizeLoadedDto(dto);
  }

  async resetWorkspace(): Promise<WorkspaceCampaignSessionSnapshot> {
    if (!this.persistence.resetWorkspace) {
      throw new Error('Persistence port does not support resetWorkspace.');
    }
    this.clearPendingDebounceTimer();
    await this.closeAllAuxiliaryWindows({ restoreTabs: false });
    const dto = await this.persistence.resetWorkspace(this.getViewport());
    return this.applyAndFinalizeLoadedDto(dto);
  }

  async applyImportedSnapshot(
    dto: WorkspaceSnapshotDto,
  ): Promise<WorkspaceCampaignSessionSnapshot> {
    await this.closeAllAuxiliaryWindows({ restoreTabs: false });
    return this.applyAndFinalizeLoadedDto(dto);
  }

  updateLayout(
    updater: (prev: DockedWorkbenchLayout) => DockedWorkbenchLayout,
    options?: { immediate?: boolean },
  ): void {
    if (!this.layout) {
      return;
    }
    const viewport = this.getViewport();
    this.layout = clampDockedWorkbenchLayout(updater(this.layout), viewport);
    this.commitAndNotify();
    if (options?.immediate ?? true) {
      void this.persistNow();
    } else {
      this.schedulePersist();
    }
  }

  openBottomTab(tab: BottomPanelTab): void {
    if (!this.layout) {
      return;
    }
    const changed = this.openBottomTabInternal(tab);
    if (!changed) {
      return;
    }
    this.commitAndNotify();
    void this.persistNow();
  }

  updateBuildConfig(nextConfig: BuildConfiguration): void {
    if (!this.layout) {
      return;
    }
    this.buildConfig = nextConfig;
    this.invalidateBuildAndVerify();
    this.commitAndNotify();
    void this.persistNow();
  }

  setDiagnostics(diagnostics: readonly BuildDiagnostic[]): void {
    this.diagnostics = [...diagnostics];
    this.commitAndNotify();
  }

  dismissVerifyFeedbackInline(): void {
    const next = dismissVerifyFeedbackInline(this.verifyFeedback);
    if (next === this.verifyFeedback) {
      return;
    }
    this.verifyFeedback = next;
    this.commitAndNotify();
  }

  dismissVerifyFeedbackModal(): void {
    const next = dismissVerifyFeedbackModal(this.verifyFeedback);
    if (next === this.verifyFeedback) {
      return;
    }
    this.verifyFeedback = next;
    this.commitAndNotify();
  }

  setActiveSaveName(name: string): void {
    this.activeSaveName = name;
    this.commitAndNotify();
  }

  clearActiveSaveMeta(hasSavedWorkspace: boolean): void {
    this.activeSaveId = null;
    this.activeSaveName = undefined;
    this.hasSavedWorkspace = hasSavedWorkspace;
    this.resetSessionRuntimeInternal();
    this.commitAndNotify();
  }

  applyQuickFix(fix: DiagnosticQuickFix): SessionMutationResult {
    return this.withLoadedLayout((layout) => {
      const target = this.vfs.read(fix.file);
      if (!target) {
        return { ok: false, error: `파일을 찾을 수 없습니다: ${fix.file}` };
      }
      if (target.readonly) {
        return { ok: false, error: `읽기 전용 시스템 파일은 수정할 수 없습니다: ${fix.file}` };
      }
      const lines = target.content.split(/\r?\n/);
      const lineIdx = Math.max(0, Math.min(fix.line - 1, lines.length - 1));
      lines[lineIdx] = fix.replacementLine;
      const nextContent = lines.join('\n');
      const vfsRes = this.runVfsMutation(() => {
        this.vfs.write(fix.file, nextContent);
      });
      if (!vfsRes.ok) {
        return vfsRes;
      }

      this.diagnostics = this.diagnostics.filter((d) => d.quickFix !== fix);
      this.layout = clampDockedWorkbenchLayout(
        openEditorTab(layout, { kind: 'file', path: fix.file }, this.getViewport()),
        this.getViewport(),
      );
      this.finalizeStructuralMutation(true);
      return { ok: true };
    });
  }

  updateFileContent(path: string, content: string): SessionMutationResult {
    return this.withLoadedLayout(() => {
      if (path.startsWith('system/')) {
        return { ok: false, error: '읽기 전용 시스템 파일은 수정할 수 없습니다.' };
      }
      const vfsRes = this.runVfsMutation(() => {
        this.vfs.write(path, content);
      });
      if (!vfsRes.ok) {
        return vfsRes;
      }

      this.dirtyPaths.add(path);
      this.invalidateBuildAndVerify();
      this.commitAndNotify();
      this.schedulePersist();
      return { ok: true };
    });
  }

  createFile(rawPath: string): SessionMutationResult {
    return this.withLoadedLayout((layout) => {
      const existingPaths = this.vfs.getPlayerFiles().map((f) => f.path);
      const check = validateEditableSourcePath(rawPath, existingPaths, this.overlayFiles);
      if (!check.ok) {
        return check;
      }
      const newPath = check.path;
      const starterContent = createStarterFileContent(newPath);
      const vfsRes = this.runVfsMutation(() => {
        this.vfs.write(newPath, starterContent);
      });
      if (!vfsRes.ok) {
        return vfsRes;
      }

      this.buildConfig = addSourceToBuildConfig(this.buildConfig, newPath);
      this.layout = clampDockedWorkbenchLayout(
        openEditorTab(layout, { kind: 'file', path: newPath }, this.getViewport()),
        this.getViewport(),
      );
      this.pruneEmptyFoldersContaining([newPath]);
      this.finalizeStructuralMutation(true);
      return { ok: true };
    });
  }

  createFolder(
    rawInput: string,
    targetFolder = 'src',
  ): { ok: true; path: string } | { ok: false; error: string } {
    return this.withLoadedLayout(() => {
      const filePaths = this.vfs.getPlayerFiles().map((f) => f.path);
      const resolved = resolveNewFolderPath(targetFolder, rawInput, filePaths, this.emptyFolders);
      if (!resolved.ok) {
        return resolved;
      }
      this.emptyFolders = [...this.emptyFolders, resolved.path];
      this.pruneEmptyFoldersContaining([resolved.path]);
      this.finalizeStructuralMutation(false);
      return { ok: true, path: resolved.path };
    });
  }

  renameFile(oldPath: string, rawNewPath: string): SessionMutationResult {
    return this.withLoadedLayout(() => {
      if (isProtectedExplorerPath(oldPath)) {
        return { ok: false, error: `보호된 파일은 이름을 변경할 수 없습니다: ${oldPath}` };
      }
      const trimmedNewPath = rawNewPath.trim();
      if (oldPath === trimmedNewPath) {
        return { ok: true };
      }
      const existingPaths = this.vfs.getPlayerFiles().map((f) => f.path);
      const check = validateEditableSourcePath(trimmedNewPath, existingPaths, this.overlayFiles);
      if (!check.ok) {
        return check;
      }
      if (this.emptyFolders.some((f) => f === check.path || f.startsWith(`${check.path}/`))) {
        return { ok: false, error: `이미 존재하는 경로입니다: ${check.path}` };
      }

      return this.applyBatchRenames([{ oldPath, newPath: check.path }], []);
    });
  }

  renameFolder(
    oldFolderPath: string,
    newFolderName: string,
  ): { ok: true; newFolderPath: string } | { ok: false; error: string } {
    return this.withLoadedLayout(() => {
      const filePaths = this.vfs.getPlayerFiles().map((f) => f.path);
      const result = planFolderRename(
        oldFolderPath,
        newFolderName,
        filePaths,
        this.emptyFolders,
        this.overlayFiles,
      );
      if (!result.ok) {
        return result;
      }
      const { plan } = result;
      const applied = this.applyBatchRenames(plan.fileRenames, plan.emptyFolderRenames);
      if (!applied.ok) {
        return applied;
      }
      return { ok: true, newFolderPath: plan.newFolderPath };
    });
  }

  moveExplorerItem(
    sourceKind: 'file' | 'folder',
    sourcePath: string,
    targetFolderPath: string,
  ): { ok: true; newPath: string; changed: boolean } | { ok: false; error: string } {
    return this.withLoadedLayout(() => {
      const filePaths = this.vfs.getPlayerFiles().map((f) => f.path);
      const result = planExplorerMove(
        sourceKind,
        sourcePath,
        targetFolderPath,
        filePaths,
        this.emptyFolders,
        this.overlayFiles,
      );
      if (!result.ok) {
        return result;
      }
      const { plan } = result;
      if (!plan.changed) {
        return { ok: true, newPath: plan.newPath, changed: false };
      }
      const applied = this.applyBatchRenames(plan.fileRenames, plan.emptyFolderRenames);
      if (!applied.ok) {
        return applied;
      }
      return { ok: true, newPath: plan.newPath, changed: true };
    });
  }

  deleteFile(targetPath: string): SessionMutationResult {
    return this.withLoadedLayout(() => {
      if (isProtectedExplorerPath(targetPath)) {
        return { ok: false, error: `보호된 파일은 삭제할 수 없습니다: ${targetPath}` };
      }
      const existing = this.vfs.read(targetPath);
      if (!existing) {
        return { ok: false, error: `파일을 찾을 수 없습니다: ${targetPath}` };
      }
      if (existing.readonly) {
        return { ok: false, error: `읽기 전용 시스템 파일은 삭제할 수 없습니다: ${targetPath}` };
      }
      return this.applyBatchDeletes([targetPath], []);
    });
  }

  deleteFolder(folderPath: string): SessionMutationResult {
    return this.withLoadedLayout(() => {
      const filePaths = this.vfs.getPlayerFiles().map((f) => f.path);
      const result = planFolderDelete(folderPath, filePaths, this.emptyFolders);
      if (!result.ok) {
        return result;
      }
      const { plan } = result;
      return this.applyBatchDeletes(plan.deletedFilePaths, plan.deletedEmptyFolders);
    });
  }

  restoreMilestoneSnapshot(
    certId: string,
    selectedPaths?: readonly string[],
  ): SessionMutationResult {
    return this.withLoadedLayout(() => {
      const snapshot = this.milestoneSnapshots[certId];
      if (!snapshot) {
        return { ok: false, error: `마일스톤 스냅샷을 찾을 수 없습니다: ${certId}` };
      }

      const targetSet = selectedPaths ? new Set(selectedPaths) : null;
      const filesToRestore = snapshot.files.filter(
        (f) => !targetSet || targetSet.has(f.path),
      );
      if (filesToRestore.length === 0) {
        return { ok: true };
      }

      const vfsRes = this.runVfsMutation(() => {
        for (const file of filesToRestore) {
          this.vfs.write(file.path, file.content);
          this.buildConfig = addSourceToBuildConfig(this.buildConfig, file.path);
        }
      });
      if (!vfsRes.ok) {
        return vfsRes;
      }

      this.pruneEmptyFoldersContaining(filesToRestore.map((f) => f.path));
      this.finalizeStructuralMutation(true);
      return { ok: true };
    });
  }

  toggleBreakpoint(filePath: string, line: number): void {
    const exists = this.breakpoints.some((bp) => bp.file === filePath && bp.line === line);
    this.breakpoints = exists
      ? this.breakpoints.filter((bp) => !(bp.file === filePath && bp.line === line))
      : [...this.breakpoints, { file: filePath, line }];
    this.syncBreakpointsToSimulation();
    this.commitAndNotify();
  }

  setBreakpoints(breakpoints: readonly SourceBreakpoint[]): void {
    this.breakpoints = breakpoints.map((bp) => ({ file: bp.file, line: bp.line }));
    this.syncBreakpointsToSimulation();
    this.commitAndNotify();
  }

  consumeEditorJumpRequest(seq: number): void {
    if (this.editorJumpRequest?.seq !== seq) {
      return;
    }
    this.editorJumpRequest = null;
    this.commitAndNotify();
  }

  getAuxiliarySyncState(): AuxiliarySyncState {
    return {
      activeStageId: this.layout?.activeStageId ?? DEFAULT_STAGE_ID,
      playerFiles: this.vfs.getPlayerFiles(),
      dirtyPaths: [...this.dirtyPaths],
      breakpoints: [...this.breakpoints],
      simStatus: this.simSnapshot.status,
      displayedSnapshot: this.cursorSnapshot ?? this.simSnapshot,
      cursorSnapshot: this.cursorSnapshot,
      isSnapshotCursorActive: this.cursorSnapshot !== null,
      scopeFrames: this.scopeFrames,
      includeDirs: this.buildConfig.includeDirs,
      diagnostics: [...this.diagnostics],
      auxJumpToLocation: this.auxJumpToLocation,
    };
  }

  isFilePoppedOut(filePath: string): boolean {
    return this.poppedOutTabs.has(formatAuxiliaryResourceKey({ kind: 'file', path: filePath }));
  }

  popOutTab(paneId: EditorPaneId, tabIndex: number): void {
    if (!this.layout) {
      return;
    }
    const pane =
      paneId === 'secondary' ? this.layout.editor.secondaryPane : this.layout.editor.primaryPane;
    const tab = pane?.tabs[tabIndex];
    if (!tab) {
      return;
    }
    const resourceKey = formatAuxiliaryResourceKey(tab);
    if (!this.poppedOutTabs.has(resourceKey)) {
      this.poppedOutTabs.set(resourceKey, { paneId, tab });
    }
    this.layout = clampDockedWorkbenchLayout(
      closeEditorTab(this.layout, paneId, tabIndex, this.getViewport()),
      this.getViewport(),
    );
    this.commitAndNotify();
    void this.persistNow();
    this.openAuxiliaryAndRegister(tab);
  }

  popOutScope(): void {
    this.isScopePoppedOut = true;
    this.commitAndNotify();
    this.openAuxiliaryAndRegister({ kind: 'scope' });
  }

  tryFocusPoppedOutFile(target: NavigationLocation): boolean {
    if (!this.isFilePoppedOut(target.file)) {
      return false;
    }
    this.auxJumpSeq += 1;
    this.auxJumpToLocation = {
      filePath: target.file,
      line: target.line,
      column: target.column ?? null,
      seq: this.auxJumpSeq,
    };
    this.commitAndNotify();
    this.openAuxiliaryAndRegister({ kind: 'file', path: target.file });
    return true;
  }

  async closeAllAuxiliaryWindows(options: { restoreTabs?: boolean } = {}): Promise<void> {
    const restoreQueue = options.restoreTabs ? new Map<string, PoppedOutTabEntry>() : null;
    if (restoreQueue) {
      for (const [key, entry] of this.poppedOutTabs.entries()) {
        restoreQueue.set(key, entry);
      }
    }
    this.auxEpoch += 1;
    const prevClosing = this.isClosingAllAuxiliaries;
    const prevRestoreQueue = this.pendingRestoreOnCloseAll;
    this.isClosingAllAuxiliaries = true;
    this.pendingRestoreOnCloseAll = restoreQueue;
    try {
      await this.auxiliary?.closeAllAuxiliaryWindows();
    } finally {
      this.isClosingAllAuxiliaries = prevClosing;
      this.pendingRestoreOnCloseAll = prevRestoreQueue;
    }

    if (this.isDisposed) {
      return;
    }
    const shouldRestoreAndPersist = Boolean(
      restoreQueue && this.layout && restoreQueue.size > 0,
    );
    if (shouldRestoreAndPersist && restoreQueue && this.layout) {
      const viewport = this.getViewport();
      let restored = this.layout;
      for (const entry of restoreQueue.values()) {
        restored = openEditorTab(restored, entry.tab, viewport, entry.paneId);
      }
      this.layout = clampDockedWorkbenchLayout(restored, viewport);
    }

    this.resetAuxiliaryStateInternal();
    this.commitAndNotify();
    if (shouldRestoreAndPersist) {
      await this.persistNow();
    }
  }

  clearUartLog(): void {
    if (this.uartLog === '') {
      return;
    }
    this.uartLog = '';
    this.commitAndNotify();
  }

  clearCanFrames(): void {
    if (this.canFrames.length === 0) {
      return;
    }
    this.canFrames = [];
    this.commitAndNotify();
  }

  clearPlcFrames(): void {
    if (this.plcFrames.length === 0) {
      return;
    }
    this.plcFrames = [];
    this.commitAndNotify();
  }

  setSimulationSpeed(speed: number): void {
    this.simSpeed = speed;
    this.simulation?.setSpeed?.(speed);
    this.commitAndNotify();
  }

  applyTestbedStimulus(patch: TestbedStimulusPatch): void {
    this.simulation?.applyTestbedStimulus?.(patch);
  }

  querySnapshotAtCycle(cycle: number | null): void {
    this.simulation?.querySnapshotAtCycle?.(cycle);
  }

  pauseSandbox(): void {
    this.simulation?.pause?.();
  }

  resetSandbox(): void {
    this.cancelActiveVerifyRun();
    this.resetTelemetryInternal();
    this.simSnapshot = createInitialSimulationSnapshot();
    this.runCapturingSnapshotOnly(() => {
      this.simulation?.reset?.();
    });
    this.commitAndNotify();
  }

  /**
   * Single authoritative runtime reset transition (ADR-0010) clearing build artifacts,
   * telemetry, waveforms, logs, diagnostics, breakpoints, verify feedback, and sim state.
   */
  resetSessionRuntime(): void {
    this.resetSessionRuntimeInternal();
    this.commitAndNotify();
  }

  /**
   * Single authoritative transition for returning to the home screen (ADR-0010):
   * closes auxiliary windows restoring docked tabs, resets runtime state, and flushes saves.
   */
  async returnToHome(): Promise<void> {
    await this.closeAllAuxiliaryWindows({ restoreTabs: true });
    if (this.isDisposed) {
      return;
    }
    this.resetSessionRuntimeInternal();
    this.commitAndNotify();
    await this.flushPendingSave({ force: true });
  }

  async runSandbox(): Promise<boolean> {
    if (this.cursorSnapshot !== null) {
      this.cursorSnapshot = null;
    }
    if (this.elfDirty || this.simSnapshot.status === 'idle') {
      const result = await this.buildActiveStage();
      if (!result.ok) {
        return false;
      }
    } else if (this.simSnapshot.status === 'fault' || this.simSnapshot.status === 'halted') {
      this.resetTelemetryInternal();
      this.runCapturingSnapshotOnly(() => {
        this.simulation?.reset?.();
      });
      this.commitAndNotify();
    }
    this.simulation?.run?.();
    this.commitAndNotify();
    return true;
  }

  debugContinue(): void {
    this.cursorSnapshot = null;
    this.simulation?.run?.();
    this.commitAndNotify();
  }

  debugStepOver(): void {
    this.cursorSnapshot = null;
    this.simulation?.stepOver?.();
    this.commitAndNotify();
  }

  debugStepInto(): void {
    this.cursorSnapshot = null;
    this.simulation?.stepInto?.();
    this.commitAndNotify();
  }

  debugStepInstruction(): void {
    this.cursorSnapshot = null;
    this.simulation?.stepInstruction?.();
    this.commitAndNotify();
  }

  selectStage(stageId: string): SessionMutationResult {
    return this.withLoadedLayout((layout) => {
      const stage = this.registry.getStage(stageId);
      if (!stage) {
        return { ok: false, error: `스테이지를 찾을 수 없습니다: ${stageId}` };
      }

      const targetStageId = stage.id;
      const isStageChanged = (layout.activeStageId ?? DEFAULT_STAGE_ID) !== targetStageId;
      const currentFiles = this.vfs.getPlayerFiles();
      const injected = applyStageStarterFiles(
        currentFiles,
        this.buildConfig,
        stage.starterFiles,
        { replaceStarterDemoMain: getStagePolicy(targetStageId).replaceStarterDemoMain },
      );
      const ensured = ensureStage4Makefile(
        injected.playerFiles,
        targetStageId,
        injected.buildConfig,
      );

      const changedPaths = new Set(injected.addedPaths);
      if (ensured.added) {
        changedPaths.add('Makefile');
      }

      if (changedPaths.size > 0) {
        const vfsRes = this.runVfsMutation(() => {
          for (const file of ensured.playerFiles) {
            if (changedPaths.has(file.path)) {
              this.vfs.write(file.path, file.content);
            }
          }
        });
        if (!vfsRes.ok) {
          return vfsRes;
        }
        this.buildConfig = injected.buildConfig;
        this.pruneEmptyFoldersContaining([...changedPaths]);
      }
      if (changedPaths.size > 0 || isStageChanged) {
        this.clearCachedElf();
      }

      const updatedFiles = this.vfs.getPlayerFiles();
      const initialFilePath = resolveStageInitialFilePath(stage, updatedFiles);
      const viewport = this.getViewport();
      const baseLayout: DockedWorkbenchLayout = {
        ...layout,
        activeStageId: targetStageId,
        activeMode: 'lab',
        leftSidebar: {
          ...layout.leftSidebar,
          view: 'briefing',
          isOpen: true,
        },
      };
      this.layout = clampDockedWorkbenchLayout(
        isStageChanged
          ? resetEditorToTab(baseLayout, { kind: 'file', path: initialFilePath }, viewport)
          : baseLayout,
        viewport,
      );

      this.cancelActiveVerifyRun({ clearFeedback: true });
      this.runCapturingSnapshotOnly(() => {
        this.simulation?.applyStagePreset?.(targetStageId, this.stageProgress);
      });
      this.commitAndNotify();
      void this.persistNow();
      return { ok: true };
    });
  }

  invalidateVerifyRun(options?: { clearFeedback?: boolean }): void {
    this.cancelActiveVerifyRun(options);
    this.commitAndNotify();
  }

  async buildActiveStage(): Promise<BuildResult> {
    if (!this.layout) {
      throw new Error(WORKSPACE_NOT_LOADED_ERROR);
    }
    if (!this.build) {
      throw new Error('Build port is not configured.');
    }
    this.isBuilding = true;
    this.commitAndNotify();
    try {
      const result = await this.build.buildProject(
        this.vfs.getPlayerFiles(),
        this.layout.activeStageId,
        this.buildConfig,
      );
      if (this.isDisposed) {
        return result;
      }
      this.rawLog = result.rawLog;
      if (result.ok) {
        const buildWarnings = result.diagnostics ?? [];
        this.lastBuildSuccess = result;
        this.memoryUsage = result.elf.memoryUsage;
        this.preprocessedSource = result.preprocessedSource;
        this.diagnostics = [...buildWarnings];
        this.elfDirty = false;
        this.cachedElf = result.elf;
        let shouldPersistLayout = false;
        if (
          this.layout &&
          buildWarnings.length === 0 &&
          this.layout.bottomPanel.isOpen &&
          this.layout.bottomPanel.activeTab === 'diag' &&
          !this.layout.bottomPanel.isSplitWatchOpen
        ) {
          this.layout = clampDockedWorkbenchLayout(
            {
              ...this.layout,
              bottomPanel: { ...this.layout.bottomPanel, isOpen: false },
            },
            this.getViewport(),
          );
          shouldPersistLayout = true;
        }
        this.resetTelemetryInternal();
        this.runCapturingSnapshotOnly(() => {
          this.simulation?.loadElf?.(result.elf);
          this.simulation?.applyStagePreset?.(
            this.layout?.activeStageId ?? DEFAULT_STAGE_ID,
            this.stageProgress,
          );
          this.syncBreakpointsToSimulation();
        });
        this.commitAndNotify();
        if (shouldPersistLayout) {
          void this.persistNow();
        }
      } else {
        this.lastBuildSuccess = null;
        this.memoryUsage = null;
        this.preprocessedSource = null;
        this.diagnostics = [...result.diagnostics];
        this.clearCachedElf();
        const shouldPersistLayout = this.openBottomTabInternal('diag');
        this.commitAndNotify();
        if (shouldPersistLayout) {
          void this.persistNow();
        }
      }
      return result;
    } finally {
      if (!this.isDisposed && this.isBuilding) {
        this.isBuilding = false;
        this.commitAndNotify();
      }
    }
  }

  async verifyActiveStage(): Promise<VerifyRunOutcome | null> {
    if (!this.layout) {
      throw new Error(WORKSPACE_NOT_LOADED_ERROR);
    }
    if (!this.build || !this.simulation) {
      throw new Error('Build and simulation ports are required for verification.');
    }

    this.clearVerifyPlaybackTimers();
    const runSeq = ++this.verifyRunSeq;
    const verifyRunId = `verify-${runSeq}`;
    this.activeVerifyRunId = verifyRunId;
    const targetStageId = this.layout.activeStageId ?? DEFAULT_STAGE_ID;
    const filesSnapshot = this.vfs.getPlayerFiles();
    const buildConfigSnapshot = this.buildConfig;
    const buildStartedAt = Date.now();

    const overlayStageId = this.resolveOverlayStageId(targetStageId);

    this.isVerifying = true;
    this.cursorSnapshot = null;
    this.scopeFrames = [];
    this.lastFaultCycle = null;
    this.verifyFeedback = createVerifyBuildingState(targetStageId);
    this.diagnostics = [];
    this.commitAndNotify();

    try {
      const buildRes = await this.build.buildVerify(
        filesSnapshot,
        targetStageId,
        buildConfigSnapshot,
        { verifyRunId, overlayStageId },
      );
      if (this.activeVerifyRunId === verifyRunId) {
        this.activeVerifyRunId = null;
      }
      if (this.isStaleVerifyRun(runSeq, targetStageId)) {
        return null;
      }
      this.rawLog = buildRes.rawLog;
      if (!buildRes.ok) {
        this.isVerifying = false;
        this.diagnostics = [...buildRes.diagnostics];
        this.verifyFeedback = applyVerifyBuildError(targetStageId, buildRes.diagnostics, {
          failedStage: buildRes.failedStage,
        });
        const shouldPersistLayout = this.openBottomTabInternal('diag');
        this.commitAndNotify();
        if (shouldPersistLayout) {
          void this.persistNow();
        }
        return { status: 'build_error', diagnostics: buildRes.diagnostics };
      }

      const buildElapsedMs = Date.now() - buildStartedAt;
      this.verifyFeedback = startVerifyScenarioTesting(
        this.verifyFeedback,
        this.verifyFeedback?.scenarios ?? [],
        buildElapsedMs,
      );
      this.commitAndNotify();

      this.awaitingVerifyRunSeq = runSeq;
      let verifyResult: VerificationResult;
      try {
        verifyResult = await this.simulation.verifyElf(buildRes.elf, targetStageId);
      } finally {
        if (this.awaitingVerifyRunSeq === runSeq) {
          this.awaitingVerifyRunSeq = null;
        }
      }
      if (this.isStaleVerifyRun(runSeq, targetStageId)) {
        return null;
      }

      const targetScenarios: VerifyFeedbackScenario[] = verifyResult.scenarios.map((scenario) => ({
        id: scenario.id,
        name: scenario.name,
        status: scenario.status,
        ...(scenario.failureSummary ? { failureSummary: scenario.failureSummary } : {}),
      }));
      const executedScenarios = verifyResult.scenarios.filter(
        (scenario) => scenario.status !== 'pending',
      );

      if (executedScenarios.length === 0) {
        this.simSnapshot = verifyResult.snapshot;
      } else {
        this.verifyFeedback = startVerifyScenarioTesting(
          this.verifyFeedback,
          targetScenarios,
          this.verifyFeedback?.buildStep?.elapsedMs,
        );
        this.commitAndNotify();
        const stepDelayMs = computeVerifyScenarioStepDelayMs(executedScenarios.length);

        for (let stepIndex = 1; stepIndex <= executedScenarios.length; stepIndex += 1) {
          const completed = await this.waitVerifyPlaybackDelay(stepDelayMs);
          if (!completed || this.isStaleVerifyRun(runSeq, targetStageId)) {
            return null;
          }
          const completedScenario = executedScenarios[stepIndex - 1];
          this.simSnapshot = completedScenario?.snapshot ?? verifyResult.snapshot;
          if (stepIndex < executedScenarios.length) {
            this.verifyFeedback = advanceVerifyScenarioPlayback(
              this.verifyFeedback,
              stepIndex,
              targetScenarios,
            );
            this.commitAndNotify();
          }
        }
      }

      this.isVerifying = false;
      this.verifyFeedback = applyVerificationResult(verifyResult, {
        openModal: false,
        buildStep: this.verifyFeedback?.buildStep,
      });

      if (!verifyResult.passed) {
        let shouldPersistLayout = false;
        if (verifyResult.failureDiagnostic) {
          shouldPersistLayout = this.presentFailureDiagnostic(verifyResult.failureDiagnostic);
        } else {
          this.diagnostics = [];
        }
        this.commitAndNotify();
        if (shouldPersistLayout) {
          void this.persistNow();
        }
        return { status: 'failed', result: verifyResult };
      }

      await this.recordPrimaryVerifyPass(targetStageId, filesSnapshot);
      const modalTimerId = setTimeout(() => {
        this.verifyPlaybackTimers.delete(modalTimerId);
        if (this.isStaleVerifyRun(runSeq, targetStageId)) {
          return;
        }
        const nextModal = openVerifyFeedbackModal(this.verifyFeedback);
        if (nextModal !== this.verifyFeedback) {
          this.verifyFeedback = nextModal;
          this.commitAndNotify();
        }
      }, VERIFY_CLEAR_MODAL_DELAY_MS);
      this.verifyPlaybackTimers.add(modalTimerId);

      const regressedStageIds = await this.runPostVerifyRegression(
        runSeq,
        targetStageId,
        filesSnapshot,
        buildConfigSnapshot,
      );
      if (regressedStageIds === null) {
        return null;
      }

      return { status: 'passed', result: verifyResult, regressedStageIds };
    } catch (err) {
      if (this.activeVerifyRunId === verifyRunId) {
        this.activeVerifyRunId = null;
      }
      if (!this.isStaleVerifyRun(runSeq, targetStageId)) {
        this.isVerifying = false;
        this.commitAndNotify();
      }
      throw err;
    }
  }

  async flushPendingSave(options?: { force?: boolean }): Promise<WorkspaceSnapshotDto | null> {
    if (!options?.force && this.debounceTimer === null && this.dirtyPaths.size === 0) {
      return this.pendingPersistPromise;
    }
    return this.persistNow();
  }

  dispose(): void {
    this.isDisposed = true;
    this.cancelActiveVerifyRun();
    this.unsubscribeBuildVerifyProgress?.();
    this.unsubscribeBuildVerifyProgress = null;
    this.unsubscribeSimFrame?.();
    this.unsubscribeSimFrame = null;
    this.unsubscribeSimCursor?.();
    this.unsubscribeSimCursor = null;
    this.unsubscribeAuxSyncReq?.();
    this.unsubscribeAuxSyncReq = null;
    this.unsubscribeAuxClosed?.();
    this.unsubscribeAuxClosed = null;
    this.unsubscribeAuxCommand?.();
    this.unsubscribeAuxCommand = null;
    this.resetAuxiliaryStateInternal();
    this.clearPendingDebounceTimer();
    this.listeners.clear();
  }

  private openAuxiliaryAndRegister(target: AuxiliaryWindowTarget): void {
    if (!this.auxiliary) {
      return;
    }
    const epoch = this.auxEpoch;
    void this.auxiliary.openAuxiliaryWindow(target).then((res) => {
      if (this.isDisposed || epoch !== this.auxEpoch) {
        return;
      }
      this.openAuxWindowIds.add(res.windowId);
      this.commitAndNotify();
    });
  }

  private handleAuxiliaryClosed(event: AuxiliaryClosedEvent): void {
    if (this.isDisposed) {
      return;
    }
    this.openAuxWindowIds.delete(event.windowId);
    if (event.target.kind === 'scope') {
      this.isScopePoppedOut = false;
      if (!this.isClosingAllAuxiliaries) {
        this.commitAndNotify();
      }
      return;
    }
    const popped = this.poppedOutTabs.get(event.resourceKey);
    this.poppedOutTabs.delete(event.resourceKey);
    const entry: PoppedOutTabEntry = {
      paneId: popped?.paneId ?? 'primary',
      tab: popped?.tab ?? event.target,
    };
    if (this.isClosingAllAuxiliaries) {
      if (this.pendingRestoreOnCloseAll && !this.pendingRestoreOnCloseAll.has(event.resourceKey)) {
        this.pendingRestoreOnCloseAll.set(event.resourceKey, entry);
      }
      return;
    }
    if (this.layout) {
      this.layout = clampDockedWorkbenchLayout(
        openEditorTab(this.layout, entry.tab, this.getViewport(), entry.paneId),
        this.getViewport(),
      );
      this.commitAndNotify();
      void this.persistNow();
      return;
    }
    this.commitAndNotify();
  }

  private handleAuxiliaryCommand(command: AuxiliaryCommand): void {
    if (this.isDisposed) {
      return;
    }
    if (command.type === 'code-change') {
      this.updateFileContent(command.filePath, command.content);
    } else if (command.type === 'toggle-breakpoint') {
      this.toggleBreakpoint(command.filePath, command.line);
    } else if (command.type === 'select-snapshot-cycle') {
      this.querySnapshotAtCycle(command.cycle);
    } else if (command.type === 'open-manual-section') {
      this.onOpenManualSection?.(command.manualSectionId);
    } else if (command.type === 'navigate-to-location') {
      this.onAuxiliaryNavigate?.(command.target, command.origin ?? null);
    }
  }

  private resetAuxiliaryStateInternal(): void {
    this.auxEpoch += 1;
    this.poppedOutTabs.clear();
    this.openAuxWindowIds.clear();
    this.isScopePoppedOut = false;
    this.auxJumpToLocation = null;
  }

  private cancelActiveVerifyRun(options?: { clearFeedback?: boolean }): void {
    this.clearVerifyPlaybackTimers();
    this.verifyRunSeq += 1;
    this.activeVerifyRunId = null;
    this.isVerifying = false;
    this.awaitingVerifyRunSeq = null;
    if (options?.clearFeedback) {
      this.verifyFeedback = null;
    }
  }

  private clearVerifyPlaybackTimers(): void {
    for (const timerId of this.verifyPlaybackTimers) {
      clearTimeout(timerId);
    }
    this.verifyPlaybackTimers.clear();
    for (const cancel of this.verifyPlaybackCancelResolvers) {
      cancel();
    }
    this.verifyPlaybackCancelResolvers.clear();
  }

  private waitVerifyPlaybackDelay(delayMs: number): Promise<boolean> {
    return new Promise((resolve) => {
      const cancel = () => {
        this.verifyPlaybackCancelResolvers.delete(cancel);
        resolve(false);
      };
      this.verifyPlaybackCancelResolvers.add(cancel);
      const timerId = setTimeout(() => {
        this.verifyPlaybackTimers.delete(timerId);
        this.verifyPlaybackCancelResolvers.delete(cancel);
        resolve(true);
      }, delayMs);
      this.verifyPlaybackTimers.add(timerId);
    });
  }

  private isStaleVerifyRun(runSeq: number, targetStageId: string): boolean {
    return (
      this.isDisposed ||
      this.verifyRunSeq !== runSeq ||
      this.layout?.activeStageId !== targetStageId
    );
  }

  private async recordPrimaryVerifyPass(
    targetStageId: string,
    filesSnapshot: PlayerFileRecord[],
  ): Promise<void> {
    this.diagnostics = [];
    if (this.layout) {
      this.layout = clampDockedWorkbenchLayout(
        {
          ...this.layout,
          bottomPanel: { ...this.layout.bottomPanel, isOpen: false },
        },
        this.getViewport(),
      );
    }

    const nextProgress: Record<string, StageProgressEntry> = {
      ...this.stageProgress,
      [targetStageId]: {
        status: 'cleared',
        clearedAt: new Date().toISOString(),
        verifiedScenarioRev: this.registry.getScenarioRev(targetStageId),
      },
    };
    this.stageProgress = this.registry.withUnlockedDefaults(nextProgress, targetStageId);
    if (isCertStageId(targetStageId)) {
      this.milestoneSnapshots = {
        ...this.milestoneSnapshots,
        [targetStageId]: createMilestoneSnapshot(targetStageId, filesSnapshot),
      };
    }
    this.commitAndNotify();
    await this.persistNow();
  }

  private resolveOverlayStageId(targetStageId: string): string {
    const tree = this.registry.getTechTree(this.stageProgress, targetStageId);
    let bestStageId = targetStageId;
    let bestRank = getStagePolicy(targetStageId).rank;
    for (const chapter of tree.chapters) {
      for (const node of chapter.nodes) {
        if (node.status === 'locked') {
          continue;
        }
        const rank = getStagePolicy(node.id).rank;
        if (rank > bestRank) {
          bestRank = rank;
          bestStageId = node.id;
        }
      }
    }
    return bestStageId;
  }

  private async runPostVerifyRegression(
    runSeq: number,
    targetStageId: string,
    filesSnapshot: PlayerFileRecord[],
    buildConfigSnapshot: BuildConfiguration,
  ): Promise<string[] | null> {
    const overlayStageId = this.resolveOverlayStageId(targetStageId);
    const recheckedProgress = await recheckChapterRegression(
      targetStageId,
      this.stageProgress,
      (prevStageId) =>
        this.build!.buildVerify(filesSnapshot, prevStageId, buildConfigSnapshot, {
          overlayStageId,
        }),
      {
        verifyElf: (elf, prevStageId) =>
          this.simulation!.verifyElfBackground(elf, prevStageId),
        getScenarioRev: (prevStageId) => this.registry.getScenarioRev(prevStageId),
      },
    );
    if (this.isStaleVerifyRun(runSeq, targetStageId)) {
      return null;
    }

    if (!recheckedProgress) {
      return [];
    }

    this.stageProgress = this.registry.withUnlockedDefaults(
      recheckedProgress,
      targetStageId,
    );
    const regressedStageIds = extractRegressedStageIds(this.stageProgress, targetStageId);
    if (regressedStageIds.length > 0) {
      this.verifyFeedback = mergeVerifyRegressions(
        this.verifyFeedback,
        targetStageId,
        regressedStageIds,
      );
    }
    this.commitAndNotify();
    await this.persistNow();
    return regressedStageIds;
  }

  private applyBatchRenames(
    fileRenames: readonly { oldPath: string; newPath: string }[],
    emptyFolderRenames: readonly { oldPath: string; newPath: string }[],
  ): SessionMutationResult {
    return this.withLoadedLayout((layout) => {
      if (fileRenames.length === 0 && emptyFolderRenames.length === 0) {
        return { ok: true };
      }

      const vfsRes = this.runVfsMutation(() => {
        for (const rename of fileRenames) {
          this.vfs.rename(rename.oldPath, rename.newPath);
        }
      });
      if (!vfsRes.ok) {
        return vfsRes;
      }

      const fileRenameMap = new Map(fileRenames.map((r) => [r.oldPath, r.newPath]));
      const emptyRenameMap = new Map(emptyFolderRenames.map((r) => [r.oldPath, r.newPath]));

      if (fileRenames.length > 0) {
        this.applyFileDomainTransform(layout, {
          buildConfig: (c) => renameSourcesInBuildConfig(c, fileRenames),
          layout: (l, v) => renameFilesInDockedLayout(l, fileRenames, v),
          breakpoints: (bps) =>
            bps.map((bp) => {
              const nextFile = fileRenameMap.get(bp.file);
              return nextFile ? { file: nextFile, line: bp.line } : bp;
            }),
          dirtyPaths: (dirty) => {
            if (dirty.size === 0) return dirty;
            const nextDirty = new Set<string>();
            for (const p of dirty) {
              nextDirty.add(fileRenameMap.get(p) ?? p);
            }
            return nextDirty;
          },
        });
      }

      if (emptyFolderRenames.length > 0) {
        this.emptyFolders = this.emptyFolders.map((f) => emptyRenameMap.get(f) ?? f);
      }
      this.pruneEmptyFoldersContaining([
        ...fileRenames.map((r) => r.newPath),
        ...emptyFolderRenames.map((r) => r.newPath),
      ]);

      this.finalizeStructuralMutation(fileRenames.length > 0);
      return { ok: true };
    });
  }

  private applyBatchDeletes(
    deletedFilePaths: readonly string[],
    deletedEmptyFolders: readonly string[],
  ): SessionMutationResult {
    return this.withLoadedLayout((layout) => {
      if (deletedFilePaths.length === 0 && deletedEmptyFolders.length === 0) {
        return { ok: true };
      }

      const currentFiles = this.vfs.getPlayerFiles();
      const deletedFileSet = new Set(deletedFilePaths);
      const remainingFiles = currentFiles.filter((f) => !deletedFileSet.has(f.path));
      if (deletedFilePaths.length > 0 && remainingFiles.length === 0) {
        return { ok: false, error: '워크스페이스의 마지막 파일은 삭제할 수 없습니다.' };
      }

      const vfsRes = this.runVfsMutation(() => {
        for (const filePath of deletedFilePaths) {
          this.vfs.delete(filePath);
        }
      });
      if (!vfsRes.ok) {
        return vfsRes;
      }

      if (deletedFilePaths.length > 0) {
        const fallbackPath = remainingFiles[0]!.path;
        this.applyFileDomainTransform(layout, {
          buildConfig: (c) => removeSourcesFromBuildConfig(c, deletedFilePaths),
          layout: (l, v) => removeFilesFromDockedLayout(l, deletedFilePaths, fallbackPath, v),
          breakpoints: (bps) => bps.filter((bp) => !deletedFileSet.has(bp.file)),
          dirtyPaths: (dirty) => {
            if (dirty.size === 0) return dirty;
            const nextDirty = new Set(dirty);
            for (const filePath of deletedFilePaths) {
              nextDirty.delete(filePath);
            }
            return nextDirty;
          },
        });
      }

      if (deletedEmptyFolders.length > 0) {
        const deletedEmptySet = new Set(deletedEmptyFolders);
        this.emptyFolders = this.emptyFolders.filter((f) => !deletedEmptySet.has(f));
      }

      this.finalizeStructuralMutation(deletedFilePaths.length > 0);
      return { ok: true };
    });
  }

  private applyFileDomainTransform(
    layout: DockedWorkbenchLayout,
    transform: {
      buildConfig: (config: BuildConfiguration) => BuildConfiguration;
      layout: (layout: DockedWorkbenchLayout, viewport: ViewportSize) => DockedWorkbenchLayout;
      breakpoints: (breakpoints: SourceBreakpoint[]) => SourceBreakpoint[];
      dirtyPaths: (dirtyPaths: Set<string>) => Set<string>;
    },
  ): void {
    const viewport = this.getViewport();
    this.buildConfig = transform.buildConfig(this.buildConfig);
    this.layout = clampDockedWorkbenchLayout(transform.layout(layout, viewport), viewport);
    this.breakpoints = transform.breakpoints(this.breakpoints);
    this.syncBreakpointsToSimulation();
    this.dirtyPaths = transform.dirtyPaths(this.dirtyPaths);
    this.invalidateBuildAndVerify();
  }

  private withLoadedLayout<T extends { ok: boolean }>(
    fn: (layout: DockedWorkbenchLayout) => T,
  ): T | { ok: false; error: string } {
    if (!this.layout) {
      return { ok: false, error: WORKSPACE_NOT_LOADED_ERROR };
    }
    return fn(this.layout);
  }

  private runVfsMutation(fn: () => void): SessionMutationResult {
    try {
      fn();
      return { ok: true };
    } catch (err) {
      if (err instanceof VfsError) {
        return { ok: false, error: err.message };
      }
      throw err;
    }
  }

  private clearCachedElf(): void {
    this.elfDirty = true;
    this.cachedElf = null;
  }

  private invalidateBuildAndVerify(): void {
    this.clearCachedElf();
    this.verifyFeedback = markVerifyFeedbackStale(this.verifyFeedback);
  }

  private finalizeStructuralMutation(hasFileMutation: boolean): void {
    if (hasFileMutation) {
      this.invalidateBuildAndVerify();
    }
    this.commitAndNotify();
    if (hasFileMutation || this.debounceTimer !== null) {
      void this.persistNow();
    }
  }

  private pruneEmptyFoldersContaining(childPaths: readonly string[]): void {
    if (this.emptyFolders.length === 0 || childPaths.length === 0) {
      return;
    }
    this.emptyFolders = this.emptyFolders.filter(
      (folder) => !childPaths.some((childPath) => childPath.startsWith(`${folder}/`)),
    );
  }

  private async applyAndFinalizeLoadedDto(
    dto: WorkspaceSnapshotDto,
  ): Promise<WorkspaceCampaignSessionSnapshot> {
    const addedMakefile = this.applyLoadedDto(dto);
    if (addedMakefile) {
      await this.persistNow();
    }
    return this.cachedSnapshot;
  }

  private handleSimulationFrame(
    snapshot: SimulationSnapshot,
    delta: SimulationFrameDelta,
  ): void {
    if (this.isDisposed || this.awaitingVerifyRunSeq !== null) {
      return;
    }
    this.simSnapshot = snapshot;
    if (this.suppressTelemetryAndNotify) {
      return;
    }

    if (delta.uartTxText) {
      this.uartLog += delta.uartTxText;
    }
    if (delta.canFrames && delta.canFrames.length > 0) {
      this.canFrames = appendCapped(this.canFrames, delta.canFrames, MAX_BUS_LOG_FRAMES);
    }
    if (delta.plcFrames && delta.plcFrames.length > 0) {
      this.plcFrames = appendCapped(this.plcFrames, delta.plcFrames, MAX_BUS_LOG_FRAMES);
    }
    if (delta.scopeBuffer.byteLength > 0) {
      const unpacked = unpackScopeBuffer(delta.scopeBuffer);
      const analog =
        delta.analogScopeBuffer.byteLength > 0
          ? unpackAnalogScopeBuffer(delta.analogScopeBuffer)
          : null;
      if (unpacked.bucketCount > 0) {
        const nextFrame: ScopeWaveformFrame = {
          startCycle: delta.scopeFrameStartCycle,
          endCycle: delta.scopeFrameEndCycle,
          bucketCount: unpacked.bucketCount,
          minMasks: unpacked.minMasks,
          maxMasks: unpacked.maxMasks,
          cpMinMv: analog?.cpMinMv,
          cpMaxMv: analog?.cpMaxMv,
          ppMinMv: analog?.ppMinMv,
          ppMaxMv: analog?.ppMaxMv,
        };
        this.scopeFrames = appendCapped(this.scopeFrames, [nextFrame], MAX_SCOPE_FRAMES);
      }
    }

    let shouldPersistLayout = false;
    if (
      snapshot.status === 'paused' &&
      snapshot.cycleCount > 0 &&
      this.layout &&
      (!this.layout.bottomPanel.isOpen || this.layout.bottomPanel.activeTab === 'diag')
    ) {
      this.layout = clampDockedWorkbenchLayout(
        {
          ...this.layout,
          bottomPanel: {
            ...this.layout.bottomPanel,
            isOpen: true,
            activeTab:
              this.layout.bottomPanel.activeTab === 'diag'
                ? 'watch'
                : this.layout.bottomPanel.activeTab,
          },
        },
        this.getViewport(),
      );
      shouldPersistLayout = true;
    }
    if (snapshot.hardFault && this.lastFaultCycle !== snapshot.cycleCount) {
      this.lastFaultCycle = snapshot.cycleCount;
      shouldPersistLayout =
        this.presentFailureDiagnostic(buildHardFaultDiagnostic(snapshot.hardFault, 'live')) ||
        shouldPersistLayout;
    }

    this.commitAndNotify();
    if (shouldPersistLayout) {
      void this.persistNow();
    }
  }

  private resolveDiagnosticFilePath(
    file: string | null | undefined,
  ): string | null | undefined {
    if (!file) {
      return file;
    }
    const matched = this.vfs.getPlayerFiles().find((pf) => debugPathsMatch(file, pf.path));
    return matched ? matched.path : file;
  }

  private presentFailureDiagnostic(diag: BuildDiagnostic): boolean {
    const normalizedFile = this.resolveDiagnosticFilePath(diag.file);
    const normalizedDiag: BuildDiagnostic =
      normalizedFile === diag.file ? diag : { ...diag, file: normalizedFile ?? null };
    this.diagnostics = [normalizedDiag];
    const layoutChanged = this.openBottomTabInternal('diag');
    if (normalizedDiag.line) {
      this.emitEditorJumpRequest(normalizedDiag.file, normalizedDiag.line, normalizedDiag.column);
    }
    return layoutChanged;
  }

  private openBottomTabInternal(tab: BottomPanelTab): boolean {
    if (!this.layout) {
      return false;
    }
    const prev = this.layout;
    const isScopeUnlocked = getStageCapabilities({
      activeStageId: prev.activeStageId ?? DEFAULT_STAGE_ID,
      stageProgress: this.stageProgress,
    }).oscilloscopeUnlocked;
    const next = selectBottomPanelTab(prev, tab, this.getViewport(), {
      isScopeUnlocked,
    });
    this.layout = next;
    return (
      prev.bottomPanel.isOpen !== next.bottomPanel.isOpen ||
      prev.bottomPanel.activeTab !== next.bottomPanel.activeTab ||
      prev.bottomPanel.isSplitWatchOpen !== next.bottomPanel.isSplitWatchOpen ||
      prev.bottomPanel.isMaximized !== next.bottomPanel.isMaximized ||
      prev.bottomPanel.height !== next.bottomPanel.height ||
      prev.bottomPanel.splitRatio !== next.bottomPanel.splitRatio
    );
  }

  private emitEditorJumpRequest(
    file: string | null | undefined,
    line: number,
    column?: number | null,
  ): void {
    this.editorJumpSeq += 1;
    this.editorJumpRequest = {
      ...(file !== undefined ? { file } : {}),
      line,
      column: column ?? null,
      seq: this.editorJumpSeq,
    };
  }

  private syncBreakpointsToSimulation(): void {
    this.simulation?.setBreakpoints?.([...this.breakpoints]);
  }

  private runCapturingSnapshotOnly(fn: () => void): void {
    const prev = this.suppressTelemetryAndNotify;
    this.suppressTelemetryAndNotify = true;
    try {
      fn();
    } finally {
      this.suppressTelemetryAndNotify = prev;
    }
  }

  private resetTelemetryInternal(): void {
    this.lastFaultCycle = null;
    this.cursorSnapshot = null;
    this.scopeFrames = [];
    this.uartLog = '';
    this.canFrames = [];
    this.plcFrames = [];
  }

  private resetSessionRuntimeInternal(): void {
    this.isBuilding = false;
    this.memoryUsage = null;
    this.rawLog = '';
    this.preprocessedSource = null;
    this.lastBuildSuccess = null;
    this.clearCachedElf();
    this.cancelActiveVerifyRun({ clearFeedback: true });
    this.diagnostics = [];
    this.editorJumpRequest = null;
    this.breakpoints = [];
    this.simSpeed = 1;
    this.resetAuxiliaryStateInternal();
    this.resetTelemetryInternal();
    this.runCapturingSnapshotOnly(() => {
      this.simulation?.setSpeed?.(1);
      this.simulation?.setBreakpoints?.([]);
      this.simulation?.reset?.();
    });
    this.simSnapshot = createInitialSimulationSnapshot();
  }

  private applyLoadedDto(dto: WorkspaceSnapshotDto): boolean {
    this.clearPendingDebounceTimer();
    const resolvedBuildConfig =
      dto.buildConfig ?? createDefaultBuildConfiguration(dto.playerFiles);
    const ensured = ensureStage4Makefile(
      dto.playerFiles,
      dto.layout.activeStageId,
      resolvedBuildConfig,
    );

    this.vfs = new WorkspaceVfs({
      overlayFiles: this.overlayFiles,
      playerFiles: ensured.playerFiles,
    });
    this.activeSaveId = dto.activeSaveId ?? null;
    this.activeSaveName = dto.activeSaveName;
    this.hasSavedWorkspace = dto.hasSavedWorkspace;
    this.emptyFolders = [];
    this.layout = clampDockedWorkbenchLayout(dto.layout, this.getViewport());
    this.stageProgress = { ...dto.stageProgress };
    this.milestoneSnapshots = { ...(dto.milestoneSnapshots ?? {}) };
    this.buildConfig = resolvedBuildConfig;
    this.dirtyPaths = new Set();
    this.saveEpoch += 1;
    this.resetSessionRuntimeInternal();
    this.runCapturingSnapshotOnly(() => {
      this.simulation?.applyStagePreset?.(
        this.layout?.activeStageId ?? DEFAULT_STAGE_ID,
        this.stageProgress,
      );
    });
    this.simSnapshot = { ...this.simSnapshot, status: 'idle' };
    this.commitAndNotify();
    return ensured.added;
  }

  private clearPendingDebounceTimer(): void {
    if (this.debounceTimer !== null) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
  }

  private schedulePersist(): void {
    if (this.isDisposed || !this.layout) {
      return;
    }
    this.clearPendingDebounceTimer();
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      void this.persistNow();
    }, this.saveDebounceMs);
  }

  private persistNow(): Promise<WorkspaceSnapshotDto | null> {
    this.clearPendingDebounceTimer();
    if (this.isDisposed || !this.layout) {
      return Promise.resolve(null);
    }

    const epoch = this.saveEpoch;
    const playerFiles = this.vfs.getPlayerFiles();
    const persistedMtimeByPath = new Map<string, number>();
    for (const file of playerFiles) {
      if (this.dirtyPaths.has(file.path)) {
        persistedMtimeByPath.set(file.path, file.mtimeSeq);
      }
    }

    const payload: WorkspaceSavePayload = {
      playerFiles,
      layout: this.layout,
      stageProgress: this.stageProgress,
      milestoneSnapshots: this.milestoneSnapshots,
      buildConfig: this.buildConfig,
    };

    const run = this.persistence.saveWorkspace(payload).then((saved) => {
      if (!this.isDisposed && epoch === this.saveEpoch) {
        if (persistedMtimeByPath.size > 0) {
          const currentMtimeByPath = new Map(
            this.vfs.getPlayerFiles().map((file) => [file.path, file.mtimeSeq]),
          );
          const nextDirty = new Set(this.dirtyPaths);
          for (const [path, savedMtime] of persistedMtimeByPath) {
            const currentMtime = currentMtimeByPath.get(path);
            if (currentMtime === undefined || currentMtime === savedMtime) {
              nextDirty.delete(path);
            }
          }
          this.dirtyPaths = nextDirty;
        }
        this.hasSavedWorkspace = saved.hasSavedWorkspace;
        if (saved.activeSaveId !== undefined) {
          this.activeSaveId = saved.activeSaveId;
        }
        if (saved.activeSaveName !== undefined) {
          this.activeSaveName = saved.activeSaveName;
        }
        this.commitAndNotify();
      }
      return saved;
    });

    this.pendingPersistPromise = run.catch(() => null);
    return run;
  }

  private buildSnapshot(): WorkspaceCampaignSessionSnapshot {
    return {
      activeSaveId: this.activeSaveId,
      activeSaveName: this.activeSaveName,
      hasSavedWorkspace: this.hasSavedWorkspace,
      playerFiles: this.vfs.getPlayerFiles(),
      emptyFolders: [...this.emptyFolders],
      layout: this.layout,
      activeStageId: this.layout?.activeStageId ?? DEFAULT_STAGE_ID,
      stageProgress: this.stageProgress,
      milestoneSnapshots: this.milestoneSnapshots,
      buildConfig: this.buildConfig,
      breakpoints: [...this.breakpoints],
      dirtyPaths: new Set(this.dirtyPaths),
      elfDirty: this.elfDirty,
      cachedElf: this.cachedElf,
      isBuilding: this.isBuilding,
      memoryUsage: this.memoryUsage,
      rawLog: this.rawLog,
      preprocessedSource: this.preprocessedSource,
      lastBuildSuccess: this.lastBuildSuccess,
      isVerifying: this.isVerifying,
      diagnostics: [...this.diagnostics],
      verifyFeedback: this.verifyFeedback,
      simSnapshot: this.simSnapshot,
      cursorSnapshot: this.cursorSnapshot,
      scopeFrames: this.scopeFrames,
      uartLog: this.uartLog,
      canFrames: this.canFrames,
      plcFrames: this.plcFrames,
      simSpeed: this.simSpeed,
      editorJumpRequest: this.editorJumpRequest,
      isScopePoppedOut: this.isScopePoppedOut,
      openAuxiliaryCount: this.openAuxWindowIds.size,
      auxJumpToLocation: this.auxJumpToLocation,
    };
  }

  private commitAndNotify(): void {
    this.cachedSnapshot = this.buildSnapshot();
    for (const listener of this.listeners) {
      listener(this.cachedSnapshot);
    }
    if (
      !this.isDisposed &&
      !this.isClosingAllAuxiliaries &&
      this.auxiliary &&
      this.openAuxWindowIds.size > 0
    ) {
      this.auxiliary.syncAuxiliaryState(this.getAuxiliarySyncState());
    }
  }
}
