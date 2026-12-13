import type { BuildDiagnostic, DiagnosticQuickFix } from '../build/DiagnosticsParser';
import type { BuildResult } from '../build/BuildEngine';
import type { ParsedElf } from '../build/ElfParser';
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
  CurriculumRegistry,
  DEFAULT_STAGE_ID,
  getStagePolicy,
  resolveStageInitialFilePath,
} from '../curriculum/CurriculumRegistry';
import {
  clampDockedWorkbenchLayout,
  openEditorTab,
  removeFilesFromDockedLayout,
  renameFilesInDockedLayout,
  resetEditorToTab,
  type DockedWorkbenchLayout,
  type ViewportSize,
} from '../persistence/DockedWorkbenchLayout';
import { createMilestoneSnapshot, isCertStageId } from '../persistence/MilestoneSnapshots';
import {
  DEFAULT_FALLBACK_VIEWPORT,
  type MilestoneSnapshotRecord,
  type StageProgressEntry,
} from '../persistence/SaveSchema';
import type { SourceBreakpoint, SimulationSnapshot } from '../simulation/SimulationSession';
import {
  recheckChapterRegression,
  type VerificationResult,
} from '../simulation/VerificationRunner';
import { SYSTEM_OVERLAY_FILES } from '../starter/systemOverlay';
import {
  VfsError,
  WorkspaceVfs,
  createStarterFileContent,
  type PlayerFileRecord,
  type VfsFileEntry,
} from '../vfs/WorkspaceVfs';
import type {
  BuildVerifyOptions,
  CreateSavePayload,
  VerifyBuildProgressEvent,
  WorkspaceSavePayload,
  WorkspaceSnapshotDto,
} from '../../main/ipcContract';
import {
  isProtectedExplorerPath,
  planExplorerMove,
  planFolderDelete,
  planFolderRename,
  resolveNewFolderPath,
} from '../../renderer/workbench/explorerTreeModel';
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
} from '../../renderer/workbench/verifyFeedbackModel';

export const DEFAULT_SAVE_DEBOUNCE_MS = 150;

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
}

export type VerifyRunOutcome =
  | { status: 'build_error'; diagnostics: readonly BuildDiagnostic[] }
  | { status: 'failed'; result: VerificationResult }
  | { status: 'passed'; result: VerificationResult; regressedStageIds: string[] };

export interface WorkspaceCampaignSessionOptions {
  persistence: WorkspacePersistencePort;
  build?: WorkspaceBuildPort;
  simulation?: WorkspaceSimulationPort;
  overlayFiles?: Record<string, string>;
  getViewport?: () => ViewportSize;
  saveDebounceMs?: number;
  onVerifyScenarioSnapshot?: (snapshot: SimulationSnapshot) => void;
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
  isVerifying: boolean;
  diagnostics: readonly BuildDiagnostic[];
  verifyFeedback: VerifyFeedbackState | null;
}

export type SessionMutationResult = { ok: true } | { ok: false; error: string };

const WORKSPACE_NOT_LOADED_ERROR = '워크스페이스가 아직 로드되지 않았습니다.';

/**
 * Headless deep module owning the authoritative workspace campaign state,
 * overlay VFS, docked layout, build configuration, breakpoints, and persistence lifecycle.
 */
export class WorkspaceCampaignSession {
  private readonly persistence: WorkspacePersistencePort;
  private readonly build?: WorkspaceBuildPort;
  private readonly simulation?: WorkspaceSimulationPort;
  private readonly overlayFiles: Record<string, string>;
  private readonly getViewport: () => ViewportSize;
  private readonly saveDebounceMs: number;
  private readonly onVerifyScenarioSnapshot?: (snapshot: SimulationSnapshot) => void;
  private readonly registry = new CurriculumRegistry();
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
  private elfDirty = true;
  private cachedElf: ParsedElf | null = null;
  private isVerifying = false;
  private diagnostics: BuildDiagnostic[] = [];
  private verifyFeedback: VerifyFeedbackState | null = null;
  private verifyRunSeq = 0;
  private activeVerifyRunId: string | null = null;
  private verifyPlaybackTimers = new Set<ReturnType<typeof setTimeout>>();
  private verifyPlaybackCancelResolvers = new Set<() => void>();
  private unsubscribeBuildVerifyProgress: (() => void) | null = null;

  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingPersistPromise: Promise<WorkspaceSnapshotDto | null> = Promise.resolve(null);
  private isDisposed = false;
  private cachedSnapshot: WorkspaceCampaignSessionSnapshot;

  constructor(options: WorkspaceCampaignSessionOptions) {
    this.persistence = options.persistence;
    this.build = options.build;
    this.simulation = options.simulation;
    this.overlayFiles = options.overlayFiles ?? SYSTEM_OVERLAY_FILES;
    this.getViewport = options.getViewport ?? (() => DEFAULT_FALLBACK_VIEWPORT);
    this.saveDebounceMs = options.saveDebounceMs ?? DEFAULT_SAVE_DEBOUNCE_MS;
    this.onVerifyScenarioSnapshot = options.onVerifyScenarioSnapshot;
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
    const dto = await this.persistence.createSave({
      ...payload,
      viewport: payload?.viewport ?? this.getViewport(),
    });
    return this.applyAndFinalizeLoadedDto(dto);
  }

  async loadSave(saveId: string): Promise<WorkspaceCampaignSessionSnapshot> {
    await this.flushPendingSave();
    const dto = await this.persistence.loadSave(saveId, this.getViewport());
    return this.applyAndFinalizeLoadedDto(dto);
  }

  async resetWorkspace(): Promise<WorkspaceCampaignSessionSnapshot> {
    if (!this.persistence.resetWorkspace) {
      throw new Error('Persistence port does not support resetWorkspace.');
    }
    this.clearPendingDebounceTimer();
    const dto = await this.persistence.resetWorkspace(this.getViewport());
    return this.applyAndFinalizeLoadedDto(dto);
  }

  async applyImportedSnapshot(
    dto: WorkspaceSnapshotDto,
  ): Promise<WorkspaceCampaignSessionSnapshot> {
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
    this.commitAndNotify();
  }

  setBreakpoints(breakpoints: readonly SourceBreakpoint[]): void {
    this.breakpoints = breakpoints.map((bp) => ({ file: bp.file, line: bp.line }));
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

      this.clearVerifyPlaybackTimers();
      this.verifyRunSeq += 1;
      this.activeVerifyRunId = null;
      this.isVerifying = false;
      this.verifyFeedback = null;
      this.commitAndNotify();
      void this.persistNow();
      return { ok: true };
    });
  }

  invalidateVerifyRun(options?: { clearFeedback?: boolean }): void {
    this.clearVerifyPlaybackTimers();
    this.verifyRunSeq += 1;
    this.activeVerifyRunId = null;
    this.isVerifying = false;
    if (options?.clearFeedback) {
      this.verifyFeedback = null;
    }
    this.commitAndNotify();
  }

  async buildActiveStage(): Promise<BuildResult> {
    if (!this.layout) {
      throw new Error(WORKSPACE_NOT_LOADED_ERROR);
    }
    if (!this.build) {
      throw new Error('Build port is not configured.');
    }
    const result = await this.build.buildProject(
      this.vfs.getPlayerFiles(),
      this.layout.activeStageId,
      this.buildConfig,
    );
    if (this.isDisposed) {
      return result;
    }
    if (result.ok) {
      this.diagnostics = [...(result.diagnostics ?? [])];
      this.elfDirty = false;
      this.cachedElf = result.elf;
    } else {
      this.diagnostics = [...result.diagnostics];
      this.clearCachedElf();
    }
    this.commitAndNotify();
    return result;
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
      if (!buildRes.ok) {
        this.isVerifying = false;
        this.diagnostics = [...buildRes.diagnostics];
        this.verifyFeedback = applyVerifyBuildError(targetStageId, buildRes.diagnostics, {
          failedStage: buildRes.failedStage,
        });
        this.commitAndNotify();
        return { status: 'build_error', diagnostics: buildRes.diagnostics };
      }

      const buildElapsedMs = Date.now() - buildStartedAt;
      this.verifyFeedback = startVerifyScenarioTesting(
        this.verifyFeedback,
        this.verifyFeedback?.scenarios ?? [],
        buildElapsedMs,
      );
      this.commitAndNotify();

      const verifyResult = await this.simulation.verifyElf(buildRes.elf, targetStageId);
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
        this.onVerifyScenarioSnapshot?.(verifyResult.snapshot);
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
          this.onVerifyScenarioSnapshot?.(completedScenario?.snapshot ?? verifyResult.snapshot);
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
        this.diagnostics = verifyResult.failureDiagnostic ? [verifyResult.failureDiagnostic] : [];
        this.commitAndNotify();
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
    this.clearVerifyPlaybackTimers();
    this.verifyRunSeq += 1;
    this.activeVerifyRunId = null;
    this.isVerifying = false;
    this.unsubscribeBuildVerifyProgress?.();
    this.unsubscribeBuildVerifyProgress = null;
    this.clearPendingDebounceTimer();
    this.listeners.clear();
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
    this.breakpoints = [];
    this.dirtyPaths = new Set();
    this.clearCachedElf();
    this.clearVerifyPlaybackTimers();
    this.isVerifying = false;
    this.diagnostics = [];
    this.verifyFeedback = null;
    this.verifyRunSeq += 1;
    this.activeVerifyRunId = null;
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

    const hadDirty = this.dirtyPaths.size > 0;
    if (hadDirty) {
      this.dirtyPaths = new Set();
      this.commitAndNotify();
    }

    const payload: WorkspaceSavePayload = {
      playerFiles: this.vfs.getPlayerFiles(),
      layout: this.layout,
      stageProgress: this.stageProgress,
      milestoneSnapshots: this.milestoneSnapshots,
      buildConfig: this.buildConfig,
    };

    const run = this.persistence.saveWorkspace(payload).then((saved) => {
      if (!this.isDisposed) {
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
      isVerifying: this.isVerifying,
      diagnostics: [...this.diagnostics],
      verifyFeedback: this.verifyFeedback,
    };
  }

  private commitAndNotify(): void {
    this.cachedSnapshot = this.buildSnapshot();
    for (const listener of this.listeners) {
      listener(this.cachedSnapshot);
    }
  }
}
