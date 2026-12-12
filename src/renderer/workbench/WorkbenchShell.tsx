import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { WorkbenchIcon } from './WorkbenchIcons';
import {
  addSourceToBuildConfig,
  applyStageStarterFiles,
  createDefaultBuildConfiguration,
  ensureStage4Makefile,
  getNextMtimeSeq,
  isBuildStage3Unlocked,
  isBuildStage4Active,
  isO2OptimizationUnlocked,
  removeSourceFromBuildConfig,
  removeSourcesFromBuildConfig,
  renameSourceInBuildConfig,
  renameSourcesInBuildConfig,
  validateEditableSourcePath,
  type BuildConfiguration,
} from '../../core/build/BuildConfig';
import type { BuildSuccessResult } from '../../core/build/BuildEngine';
import type { BuildDiagnostic, DiagnosticQuickFix } from '../../core/build/DiagnosticsParser';
import type { MemoryUsageSummary } from '../../core/build/ElfParser';
import { WorkspaceSymbolIndexer } from '../../core/editor/CSymbolIndexer';
import {
  findReferencesAt,
  findReferencesForSymbol,
  type FindReferencesResult,
  type SymbolReference,
} from '../../core/editor/FindReferences';
import {
  resolveDefinitionAt,
  resolveHoverLinkRange as resolveSymbolHoverLinkRange,
} from '../../core/editor/GoToDefinition';
import type { CompletionContext } from '@codemirror/autocomplete';
import { resolveSymbolHoverInfo } from '../../core/editor/SymbolHover';
import { resolveCodeMirrorWorkspaceCompletions } from '../../core/editor/WorkspaceAutocomplete';
import {
  CurriculumRegistry,
  DEFAULT_STAGE_ID,
  resolveStageInitialFilePath,
} from '../../core/curriculum/CurriculumRegistry';
import type {
  SimulationSnapshot,
  SourceBreakpoint,
} from '../../core/simulation/SimulationSession';
import {
  CH1_GENERAL_STAGE_IDS,
  CH2_GENERAL_STAGE_IDS,
  CH3_GENERAL_STAGE_IDS,
  CH4_GENERAL_STAGE_IDS,
  CH5_GENERAL_STAGE_IDS,
  recheckCh1Stages,
  recheckCh2Stages,
  recheckCh3Stages,
  recheckCh4Stages,
} from '../../core/simulation/VerificationRunner';
import {
  BOTTOM_PANEL_DEFAULT_HEIGHT,
  LEFT_SIDEBAR_DEFAULT_WIDTH,
  RIGHT_SIDEBAR_DEFAULT_WIDTH,
  clampDockedWorkbenchLayout,
  closeEditorTab,
  createDefaultDockedWorkbenchLayout,
  getActiveFilePathFromDockedLayout,
  mergeEditorPanesSelectingTab,
  openEditorTab,
  openLeftSidebarView,
  openSideBySideEditorTabs,
  removeFileFromDockedLayout,
  removeFilesFromDockedLayout,
  renameFileInDockedLayout,
  renameFilesInDockedLayout,
  resetEditorToTab,
  selectBottomPanelTab,
  setBottomPanelHeight,
  setBottomPanelSplitRatio,
  setLeftSidebarWidth,
  setRightSidebarWidth,
  toggleActivityBarView,
  toggleBottomPanel,
  toggleBottomPanelMaximize,
  toggleBottomPanelSplitWatch,
  toggleLeftSidebar,
  toggleRightSidebar,
  type BottomPanelTab,
  type DockedWorkbenchLayout,
  type EditorPaneId,
  type EditorTabKind,
  type MilestoneSnapshotRecord,
  type StageProgressEntry,
} from '../../core/persistence/WorkspacePersistence';
import {
  createMilestoneSnapshot,
  isCertStageId,
  restoreSnapshotFiles,
} from '../../core/persistence/MilestoneSnapshots';
import {
  exportSaveV4Zip,
  formatSaveZipFileName,
  importDockedWorkspaceZip,
} from '../../core/persistence/ZipArchive';
import { DEFAULT_SAVE_ID, DEFAULT_SAVE_NAME } from '../../core/persistence/SaveSchema';
import { downloadZipBlob } from './zipDownload';
import {
  unpackAnalogScopeBuffer,
  unpackScopeBuffer,
} from '../../core/simulation/OscilloscopeTrace';
import { SYSTEM_OVERLAY_FILES } from '../../core/starter/starterFiles';
import {
  getPublicSystemHeadersForStage,
  getStageRank,
  isPublicSystemHeaderPath,
  resolveEditorFile,
} from '../../core/starter/systemOverlay';
import type { PlayerFileRecord } from '../../core/vfs/WorkspaceVfs';
import {
  formatAuxiliaryResourceKey,
  type AppUpdateStatus,
  type AuxiliarySyncState,
  type WorkspaceBridgeApi,
  type WorkspaceSavePayload,
  type WorkspaceSnapshotDto,
} from '../../main/ipcContract';
import { SimulationClient } from '../simulation/SimulationClient';
import { type EditorJumpLocation } from './CodeMirrorEditor';
import { PaneWorkspace } from './PaneWorkspace';
import { DiagnosticsDrawer, type DrawerTab } from './DiagnosticsDrawer';
import { DebugWatchPanel } from './DebugWatchPanel';
import { OscilloscopePanel, type ScopeWaveformFrame } from './OscilloscopePanel';
import { ResizeSash } from './ResizeSash';
import { getViewportSize } from './viewport';
import {
  ExplorerSidebar,
  type DeleteFolderResult,
  type MoveExplorerItemResult,
  type RenameFolderResult,
} from './ExplorerSidebar';
import {
  isProtectedExplorerPath,
  planExplorerMove,
  planFolderDelete,
  planFolderRename,
} from './explorerTreeModel';
import { FloatingDatasheet } from './FloatingDatasheet';
import { MissionBriefingPanel } from './MissionBriefingPanel';
import { SearchSidebar } from './SearchSidebar';
import type { WorkspaceSearchMatch } from '../../core/editor/WorkspaceSearch';
import { InlineConceptProvider } from './InlineConceptText';
import { BuildPipelineOverlay } from './BuildPipelineOverlay';
import { StatusBar } from './StatusBar';
import { TechTreeOverlay } from './TechTreeOverlay';
import {
  HomeScreen,
  type HomeCampaignSummary,
  type MainSurfaceScreen,
} from './HomeScreen';
import { SaveManagerModal } from './SaveManagerModal';
import { CERT_LABEL_BY_ID, formatCertLabel, useSaveManager } from './useSaveManager';
import { TestbedStage } from './TestbedStage';
import { VerifyClearModal } from './VerifyClearModal';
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
  recommendNextStage,
  startVerifyScenarioTesting,
  type VerifyFeedbackScenario,
  type VerifyFeedbackState,
} from './verifyFeedbackModel';
import { TitleBar, type TitleBarMenu } from './TitleBar';
import { formatUpdateProgressLabel, UpdateBanner } from './UpdateBanner';
import { formatWindowTitle } from '../../main/windowChrome';
import { useDatasheetNavigation } from './useDatasheetNavigation';
import { SpotlightOverlay } from './SpotlightOverlay';
import { StageGoalDialog } from './StageGoalDialog';
import {
  INITIAL_STAGE_GOAL_DIALOG_STATE,
  closeStageGoalDialog,
  openStageGoalDialog,
  type StageGoalDialogState,
} from './stageGoalDialogModel';
import {
  SPOTLIGHT_STAGE_ID,
  SPOTLIGHT_STEPS,
  advanceSpotlightStep,
  completeSpotlightTour,
  createInitialSpotlightState,
  goToPreviousSpotlightStep,
  hideSpotlightTour,
  hasStage01Pin1Code,
  resumeSpotlightTour,
  startSpotlightSteps,
  type SpotlightWalkthroughState,
} from './spotlightWalkthroughModel';
import {
  buildLineStarts,
  offsetToLineColumn,
} from '../../core/editor/CSymbolIndexer';
import {
  createNavigationHistory,
  goBack,
  goForward,
  recordNavigationJump,
  type NavigationHistoryState,
  type NavigationLocation,
} from '../../core/editor/NavigationHistory';

export const INITIAL_SIM_SNAPSHOT: SimulationSnapshot = {
  status: 'idle',
  cycleCount: 0,
  elapsedMs: 0,
  pc: 0,
  location: null,
  sysRstSr: 1,
  sysCycleLo: 0,
  sysCycleHi: 0,
  gpioDir: 0,
  gpioOut: 0,
  gpioIn: 0,
  uart0Sr: 1,
  adc0Cr: 0,
  adc0Sr: 0,
  adc0Dr: 0,
  irqCtrlIer: 0,
  irqCtrlIpr: 0,
  irqCtrlPrio0: 0,
  irqCtrlGie: 0,
  tim0Cr: 0,
  tim0Psc: 0,
  tim0Arr: 1000,
  tim0Ccr: 500,
  tim0Sr: 0,
  tim0Ier: 0,
  tim0Cnt: 0,
  cpVoltageMv: 12000,
  ppVoltageMv: 3300,
  contactorCoilOn: false,
  statusLedOn: false,
  faultLedOn: false,
  auxInputOn: false,
  diodeShort: false,
  cpGlitchActive: false,
  hardFault: null,
  watchVariables: [],
};

function isScopeUnlockedForStage(stageId?: string): boolean {
  return getStageRank(stageId ?? DEFAULT_STAGE_ID) >= getStageRank('1-3');
}

function toDrawerTab(tab: BottomPanelTab, isScopeUnlocked: boolean): DrawerTab {
  if (tab === 'scope' && !isScopeUnlocked) {
    return 'diag';
  }
  return tab;
}

interface WorkbenchShellProps {
  bridge: WorkspaceBridgeApi;
  initialScreen?: MainSurfaceScreen;
}

export function WorkbenchShell({ bridge, initialScreen = 'workbench' }: WorkbenchShellProps) {
  const [screen, setScreen] = useState<MainSurfaceScreen>(initialScreen);
  const [hasSavedWorkspace, setHasSavedWorkspace] = useState(false);
  const [playerFiles, setPlayerFiles] = useState<PlayerFileRecord[]>([]);
  const [layout, setLayout] = useState<DockedWorkbenchLayout | null>(null);
  const [stageProgress, setStageProgress] = useState<Record<string, StageProgressEntry>>({});
  const [milestoneSnapshots, setMilestoneSnapshots] = useState<
    Record<string, MilestoneSnapshotRecord>
  >({});
  const [buildConfig, setBuildConfig] = useState<BuildConfiguration>(() =>
    createDefaultBuildConfiguration(),
  );
  const registry = useMemo(() => new CurriculumRegistry(), []);
  const playableStageIds = useMemo(() => new Set(registry.getPlayableStageIds()), [registry]);
  const activeStageId = layout?.activeStageId ?? DEFAULT_STAGE_ID;
  const isScopeUnlocked = isScopeUnlockedForStage(activeStageId);

  const [isBuilding, setIsBuilding] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifyFeedback, setVerifyFeedback] = useState<VerifyFeedbackState | null>(null);
  const verifyRunSeqRef = useRef(0);
  const activeVerifyRunIdRef = useRef<string | null>(null);
  const pendingVerifySeqRef = useRef<number | null>(null);
  const verifyPlaybackTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const recommendedNextStage = useMemo(
    () =>
      verifyFeedback?.outcome === 'pass'
        ? recommendNextStage(activeStageId, stageProgress, registry)
        : null,
    [activeStageId, registry, stageProgress, verifyFeedback?.outcome],
  );
  const [memoryUsage, setMemoryUsage] = useState<MemoryUsageSummary | null>(null);
  const [diagnostics, setDiagnostics] = useState<BuildDiagnostic[]>([]);
  const [rawLog, setRawLog] = useState('');
  const [preprocessedSource, setPreprocessedSource] = useState<string | null>(null);
  const [lastBuildSuccess, setLastBuildSuccess] = useState<BuildSuccessResult | null>(null);
  const [jumpToLocation, setJumpToLocation] = useState<EditorJumpLocation | null>(null);
  const [searchFocusSeq, setSearchFocusSeq] = useState(0);
  const [simSnapshot, setSimSnapshot] = useState<SimulationSnapshot>(INITIAL_SIM_SNAPSHOT);
  const [cursorSnapshot, setCursorSnapshot] = useState<SimulationSnapshot | null>(null);
  const [scopeFrames, setScopeFrames] = useState<ScopeWaveformFrame[]>([]);
  const [isScopePoppedOut, setIsScopePoppedOut] = useState(false);
  const [openAuxCount, setOpenAuxCount] = useState(0);
  const poppedOutTabsRef = useRef<Map<string, { paneId: EditorPaneId; tab: EditorTabKind }>>(new Map());
  const [uartLog, setUartLog] = useState('');
  const [simSpeed, setSimSpeed] = useState(1);
  const [breakpoints, setBreakpoints] = useState<SourceBreakpoint[]>([]);
  const [dirtyPaths, setDirtyPaths] = useState<ReadonlySet<string>>(() => new Set());
  const [appVersion, setAppVersion] = useState('');
  const [updateStatus, setUpdateStatus] = useState<AppUpdateStatus>({ state: 'idle' });
  const [isUpdateBannerDismissed, setIsUpdateBannerDismissed] = useState(false);
  const [isDirtyUpdateConfirmOpen, setIsDirtyUpdateConfirmOpen] = useState(false);
  const [isInstallingUpdate, setIsInstallingUpdate] = useState(false);
  const [spotlightState, setSpotlightState] = useState<SpotlightWalkthroughState>(() =>
    createInitialSpotlightState(DEFAULT_STAGE_ID, true),
  );
  const [stageGoalDialogState, setStageGoalDialogState] = useState<StageGoalDialogState>(
    INITIAL_STAGE_GOAL_DIALOG_STATE,
  );

  useEffect(() => {
    if (layout && layout.activeMode !== 'lab') {
      setStageGoalDialogState((prev) => closeStageGoalDialog(prev));
    }
  }, [layout?.activeMode]);
  const breakpointsRef = useRef<SourceBreakpoint[]>([]);
  breakpointsRef.current = breakpoints;

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const simClientRef = useRef<SimulationClient | null>(null);
  const elfDirtyRef = useRef(true);
  const cachedMainObjectRef = useRef<Uint8Array | null>(null);
  const lastFaultCycleRef = useRef<number | null>(null);
  const sidebarStartWidthRef = useRef<Record<'left' | 'right', number>>({
    left: LEFT_SIDEBAR_DEFAULT_WIDTH,
    right: RIGHT_SIDEBAR_DEFAULT_WIDTH,
  });
  const bottomStartHeightRef = useRef(BOTTOM_PANEL_DEFAULT_HEIGHT);

  const latestWorkspaceRef = useRef<{
    playerFiles: PlayerFileRecord[];
    layout: DockedWorkbenchLayout | null;
    stageProgress: Record<string, StageProgressEntry>;
    milestoneSnapshots: Record<string, MilestoneSnapshotRecord>;
    buildConfig: BuildConfiguration;
  }>({
    playerFiles: [],
    layout: null,
    stageProgress: {},
    milestoneSnapshots: {},
    buildConfig: createDefaultBuildConfiguration(),
  });

  latestWorkspaceRef.current = {
    playerFiles,
    layout,
    stageProgress,
    milestoneSnapshots,
    buildConfig,
  };

  if (simClientRef.current === null) {
    simClientRef.current = new SimulationClient();
  }

  const clearPendingSaveTimer = useCallback(() => {
    if (saveTimerRef.current !== null) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
  }, []);

  const resetSimulationSession = useCallback(() => {
    lastFaultCycleRef.current = null;
    setCursorSnapshot(null);
    setScopeFrames([]);
    setUartLog('');
    setSimSnapshot(INITIAL_SIM_SNAPSHOT);
    simClientRef.current?.reset();
  }, []);

  const clearVerifyPlaybackTimers = useCallback(() => {
    for (const timerId of verifyPlaybackTimersRef.current) {
      clearTimeout(timerId);
    }
    verifyPlaybackTimersRef.current.clear();
  }, []);

  const invalidateVerifyRun = useCallback(() => {
    clearVerifyPlaybackTimers();
    verifyRunSeqRef.current += 1;
    activeVerifyRunIdRef.current = null;
    pendingVerifySeqRef.current = null;
    setIsVerifying(false);
  }, [clearVerifyPlaybackTimers]);

  const resetSimulationAndFeedbackState = useCallback(() => {
    resetSimulationSession();
    invalidateVerifyRun();
    setVerifyFeedback(null);
    setStageGoalDialogState(INITIAL_STAGE_GOAL_DIALOG_STATE);
  }, [invalidateVerifyRun, resetSimulationSession]);

  useEffect(() => {
    const unsubscribe = bridge.onBuildVerifyProgress?.((event) => {
      if (!activeVerifyRunIdRef.current || event.verifyRunId !== activeVerifyRunIdRef.current) {
        return;
      }
      setVerifyFeedback((prev) => advanceVerifyBuildPhase(prev, event.phase));
    });
    return () => {
      unsubscribe?.();
    };
  }, [bridge]);

  const resetTransientSessionState = useCallback(() => {
    setIsBuilding(false);
    setIsVerifying(false);
    setMemoryUsage(null);
    setDiagnostics([]);
    setRawLog('');
    setPreprocessedSource(null);
    setLastBuildSuccess(null);
    setJumpToLocation(null);
    setSimSpeed(1);
    setBreakpoints([]);
    setDirtyPaths(new Set());
    elfDirtyRef.current = true;
    cachedMainObjectRef.current = null;
    navigationHistoryRef.current = createNavigationHistory();
    cursorLocationsRef.current.clear();
    setReferencesPeek(null);
    resetSimulationAndFeedbackState();
  }, [resetSimulationAndFeedbackState]);

  const {
    activeSaveId,
    activeSaveName,
    saveList,
    lastActiveSaveId,
    isSaveManagerOpen,
    setIsSaveManagerOpen,
    recentOkSave,
    syncActiveSaveMeta,
    refreshSaveList,
    openSaveManager,
    loadSaveFromManager: loadSaveRawFromManager,
    renameSaveFromManager: handleRenameSaveFromManager,
    duplicateSaveFromManager: handleDuplicateSaveFromManager,
    deleteSaveFromManager: handleDeleteSaveFromManager,
    exportSaveZipFromManager: handleExportSaveZipFromManager,
    importSaveZipFromManager: handleImportSaveZipFromManager,
  } = useSaveManager({
    bridge,
    clearPendingSaveTimer,
    resetTransientSessionState,
    onUpdateHasSavedWorkspace: setHasSavedWorkspace,
  });

  const persistNow = useCallback(
    (payload: WorkspaceSavePayload) => {
      void bridge.saveWorkspace(payload).then(() => {
        setDirtyPaths((prev) => (prev.size === 0 ? prev : new Set()));
      });
    },
    [bridge],
  );

  useEffect(() => {
    let active = true;
    void bridge.getAppVersion?.().then((ver) => {
      if (active && ver) {
        setAppVersion(ver);
      }
    });
    void bridge.getUpdateStatus?.().then((status) => {
      if (active && status) {
        setUpdateStatus(status);
      }
    });
    const unsub = bridge.onUpdateStatus?.((nextStatus) => {
      setUpdateStatus(nextStatus);
      setIsUpdateBannerDismissed(false);
      if (nextStatus.state !== 'downloaded') {
        setIsInstallingUpdate(false);
      }
    });
    return () => {
      active = false;
      unsub?.();
    };
  }, [bridge]);

  const handleCheckForUpdates = useCallback(() => {
    setIsUpdateBannerDismissed(false);
    if (updateStatus.state === 'downloaded') {
      return;
    }
    void bridge.checkForUpdates?.();
  }, [bridge, updateStatus.state]);

  const triggerQuitAndInstall = useCallback(async () => {
    if (isInstallingUpdate) {
      return;
    }
    setIsInstallingUpdate(true);
    try {
      const accepted = await bridge.quitAndInstallUpdate?.();
      if (!accepted) {
        setIsInstallingUpdate(false);
      }
    } catch {
      setIsInstallingUpdate(false);
    }
  }, [bridge, isInstallingUpdate]);

  const handleRestartAndInstall = useCallback(() => {
    if (isInstallingUpdate) {
      return;
    }
    if (dirtyPaths.size > 0) {
      setIsDirtyUpdateConfirmOpen(true);
      return;
    }
    void triggerQuitAndInstall();
  }, [dirtyPaths, isInstallingUpdate, triggerQuitAndInstall]);

  const handleConfirmDirtyRestartAndInstall = useCallback(() => {
    setIsDirtyUpdateConfirmOpen(false);
    void triggerQuitAndInstall();
  }, [triggerQuitAndInstall]);

  const schedulePersist = useCallback(
    (payload: WorkspaceSavePayload) => {
      if (saveTimerRef.current !== null) {
        clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = setTimeout(() => {
        saveTimerRef.current = null;
        persistNow(payload);
      }, 150);
    },
    [persistNow],
  );

  const updateLayout = useCallback(
    (
      updater: (prev: DockedWorkbenchLayout) => DockedWorkbenchLayout,
      immediate = true,
    ) => {
      setLayout((prev) => {
        const base = prev ?? createDefaultDockedWorkbenchLayout(getViewportSize());
        const next = clampDockedWorkbenchLayout(updater(base), getViewportSize());
        const latest = latestWorkspaceRef.current;
        const payload: WorkspaceSavePayload = {
          playerFiles: latest.playerFiles,
          layout: next,
          stageProgress: latest.stageProgress,
          milestoneSnapshots: latest.milestoneSnapshots,
          buildConfig: latest.buildConfig,
        };
        if (immediate) {
          persistNow(payload);
        } else {
          schedulePersist(payload);
        }
        return next;
      });
    },
    [persistNow, schedulePersist],
  );

  const openBottomTab = useCallback(
    (tab: BottomPanelTab) => {
      updateLayout((prev) =>
        selectBottomPanelTab(prev, tab, getViewportSize(), {
          isScopeUnlocked: isScopeUnlockedForStage(prev.activeStageId),
        }),
      );
    },
    [updateLayout],
  );

  useEffect(() => {
    const client = simClientRef.current!;
    const unsubscribe = client.subscribe((snapshot, delta) => {
      setSimSnapshot(snapshot);
      if (delta.uartTxText) {
        setUartLog((prev) => prev + delta.uartTxText);
      }
      if (delta.scopeBuffer.byteLength > 0) {
        const unpacked = unpackScopeBuffer(delta.scopeBuffer);
        const analog =
          delta.analogScopeBuffer.byteLength > 0
            ? unpackAnalogScopeBuffer(delta.analogScopeBuffer)
            : null;
        if (unpacked.bucketCount > 0) {
          setScopeFrames((prev) => {
            const next = [
              ...prev,
              {
                startCycle: delta.scopeFrameStartCycle,
                endCycle: delta.scopeFrameEndCycle,
                bucketCount: unpacked.bucketCount,
                minMasks: unpacked.minMasks,
                maxMasks: unpacked.maxMasks,
                cpMinMv: analog?.cpMinMv,
                cpMaxMv: analog?.cpMaxMv,
                ppMinMv: analog?.ppMinMv,
                ppMaxMv: analog?.ppMaxMv,
              },
            ];
            return next.length > 240 ? next.slice(next.length - 240) : next;
          });
        }
      }
      if (snapshot.status === 'paused' && snapshot.cycleCount > 0) {
        updateLayout((prev) => ({
          ...prev,
          bottomPanel: {
            ...prev.bottomPanel,
            isOpen: true,
            activeTab: prev.bottomPanel.activeTab === 'diag' ? 'watch' : prev.bottomPanel.activeTab,
          },
        }));
      }
      if (snapshot.hardFault && lastFaultCycleRef.current !== snapshot.cycleCount) {
        lastFaultCycleRef.current = snapshot.cycleCount;
        const fault = snapshot.hardFault;
        const faultDiag: BuildDiagnostic = {
          stage: 'runtime',
          stageLabel: 'HardFault',
          severity: 'error',
          message: fault.reason,
          explanation: `PC=0x${fault.pc.toString(16).padStart(8, '0')}, 접근 주소=0x${fault.faultAddress.toString(16).padStart(8, '0')}`,
          file: fault.file,
          line: fault.line,
          column: fault.column,
          manualSectionId: 'mcu-memory-map',
        };
        setDiagnostics([faultDiag]);
        openBottomTab('diag');
        if (fault.line) {
          setJumpToLocation((prev) => ({
            line: fault.line!,
            column: fault.column,
            seq: (prev?.seq ?? 0) + 1,
          }));
        }
      }
    });

    let disposed = false;
    const unsubVerify = client.subscribeVerify((result) => {
      if (
        disposed ||
        pendingVerifySeqRef.current !== verifyRunSeqRef.current ||
        result.stageId !== (latestWorkspaceRef.current.layout?.activeStageId ?? DEFAULT_STAGE_ID)
      ) {
        return;
      }
      const runSeq = verifyRunSeqRef.current;
      pendingVerifySeqRef.current = null;

      const finalizeVerification = () => {
        setIsVerifying(false);
        setVerifyFeedback((prev) =>
          applyVerificationResult(result, {
            openModal: false,
            buildStep: prev?.buildStep,
          }),
        );
        if (result.passed) {
          setDiagnostics([]);
        } else if (result.failureDiagnostic) {
          setDiagnostics([result.failureDiagnostic]);
          openBottomTab('diag');
          if (result.failureDiagnostic.line) {
            setJumpToLocation((prev) => ({
              line: result.failureDiagnostic!.line!,
              column: result.failureDiagnostic!.column,
              seq: (prev?.seq ?? 0) + 1,
            }));
          }
        }

        const latest = latestWorkspaceRef.current;
        const nextLayout =
          result.passed && latest.layout
            ? {
                ...latest.layout,
                bottomPanel: { ...latest.layout.bottomPanel, isOpen: false },
              }
            : latest.layout;
        if (result.passed && nextLayout) {
          setLayout(nextLayout);
        }

        const nextProgress: Record<string, StageProgressEntry> = {
          ...latest.stageProgress,
        };
        if (result.passed) {
          nextProgress[result.stageId] = {
            status: 'cleared',
            clearedAt: new Date().toISOString(),
            verifiedScenarioRev: registry.getScenarioRev(result.stageId),
          };
        }

        const nextSnapshots =
          result.passed && isCertStageId(result.stageId)
            ? {
                ...latest.milestoneSnapshots,
                [result.stageId]: createMilestoneSnapshot(result.stageId, latest.playerFiles),
              }
            : latest.milestoneSnapshots;

        const commitProgress = (
          progress: Record<string, StageProgressEntry>,
          snapshots: Record<string, MilestoneSnapshotRecord>,
        ) => {
          const reconciled = registry.withUnlockedDefaults(progress);
          setStageProgress(reconciled);
          setMilestoneSnapshots(snapshots);
          const currentLatest = latestWorkspaceRef.current;
          const layoutToSave = nextLayout ?? currentLatest.layout;
          if (layoutToSave) {
            persistNow({
              playerFiles: currentLatest.playerFiles,
              layout: layoutToSave,
              stageProgress: reconciled,
              milestoneSnapshots: snapshots,
              buildConfig: currentLatest.buildConfig,
            });
          }
        };

        if (result.passed) {
          commitProgress(nextProgress, nextSnapshots);
          if (result.stageId === SPOTLIGHT_STAGE_ID) {
            setSpotlightState((prev) => completeSpotlightTour(prev));
          }
          const modalTimerId = setTimeout(() => {
            verifyPlaybackTimersRef.current.delete(modalTimerId);
            if (disposed || verifyRunSeqRef.current !== runSeq) {
              return;
            }
            setVerifyFeedback((prev) => openVerifyFeedbackModal(prev));
          }, VERIFY_CLEAR_MODAL_DELAY_MS);
          verifyPlaybackTimersRef.current.add(modalTimerId);
        }

        const runRecheckBuild = (prevStageId: string) =>
          bridge.buildVerify(
            latest.playerFiles,
            prevStageId,
            cachedMainObjectRef.current ?? undefined,
            latest.buildConfig,
          );
        void recheckCh1Stages(result.stageId, nextProgress, runRecheckBuild)
          .then(
            (recheckedCh1) =>
              recheckedCh1 ?? recheckCh2Stages(result.stageId, nextProgress, runRecheckBuild),
          )
          .then(
            (recheckedCh1Or2) =>
              recheckedCh1Or2 ?? recheckCh3Stages(result.stageId, nextProgress, runRecheckBuild),
          )
          .then(
            (recheckedCh1To3) =>
              recheckedCh1To3 ?? recheckCh4Stages(result.stageId, nextProgress, runRecheckBuild),
          )
          .then((recheckedProgress) => {
            if (disposed || !recheckedProgress) {
              return;
            }
            commitProgress(recheckedProgress, nextSnapshots);
            if (
              result.passed &&
              verifyRunSeqRef.current === runSeq &&
              latestWorkspaceRef.current.layout?.activeStageId === result.stageId
            ) {
              const regressedIds = extractRegressedStageIds(recheckedProgress, result.stageId);
              if (regressedIds.length > 0) {
                setVerifyFeedback((prev) =>
                  mergeVerifyRegressions(prev, result.stageId, regressedIds),
                );
              }
            }
          });
      };

      const targetScenarios: VerifyFeedbackScenario[] = result.scenarios.map((scenario) => ({
        id: scenario.id,
        name: scenario.name,
        status: scenario.status,
        ...(scenario.failureSummary ? { failureSummary: scenario.failureSummary } : {}),
      }));
      const executedScenarios = result.scenarios.filter((scenario) => scenario.status !== 'pending');

      if (executedScenarios.length === 0) {
        setSimSnapshot(result.snapshot);
        finalizeVerification();
        return;
      }

      setVerifyFeedback((prev) =>
        startVerifyScenarioTesting(prev, targetScenarios, prev?.buildStep?.elapsedMs),
      );
      const stepDelayMs = computeVerifyScenarioStepDelayMs(executedScenarios.length);

      for (let stepIndex = 1; stepIndex <= executedScenarios.length; stepIndex += 1) {
        const timerId = setTimeout(() => {
          verifyPlaybackTimersRef.current.delete(timerId);
          if (disposed || verifyRunSeqRef.current !== runSeq) {
            return;
          }
          const completedScenario = executedScenarios[stepIndex - 1];
          setSimSnapshot(completedScenario?.snapshot ?? result.snapshot);
          if (stepIndex < executedScenarios.length) {
            setVerifyFeedback((prev) =>
              advanceVerifyScenarioPlayback(prev, stepIndex, targetScenarios),
            );
            return;
          }
          finalizeVerification();
        }, stepIndex * stepDelayMs);
        verifyPlaybackTimersRef.current.add(timerId);
      }
    });

    const unsubCursor = client.subscribeSnapshotCursor((snap) => {
      setCursorSnapshot(snap);
    });

    return () => {
      disposed = true;
      clearVerifyPlaybackTimers();
      unsubscribe();
      unsubVerify();
      unsubCursor();
      client.dispose();
    };
  }, [bridge, clearVerifyPlaybackTimers, openBottomTab, registry, updateLayout]);

  const applyWorkspaceSnapshot = useCallback(
    (snapshot: WorkspaceSnapshotDto, fallbackBuildConfig?: BuildConfiguration) => {
      const resolvedBuildConfig =
        snapshot.buildConfig ??
        fallbackBuildConfig ??
        createDefaultBuildConfiguration(snapshot.playerFiles);
      const ensured = ensureStage4Makefile(
        snapshot.playerFiles,
        snapshot.layout.activeStageId,
        resolvedBuildConfig,
      );
      setPlayerFiles(ensured.playerFiles);
      setLayout(snapshot.layout);
      setStageProgress(snapshot.stageProgress);
      setMilestoneSnapshots(snapshot.milestoneSnapshots ?? {});
      setBuildConfig(resolvedBuildConfig);
      setHasSavedWorkspace(snapshot.hasSavedWorkspace);
      syncActiveSaveMeta(snapshot);
      const loadedStageId = snapshot.layout.activeStageId ?? DEFAULT_STAGE_ID;
      const isStage01Cleared = snapshot.stageProgress[SPOTLIGHT_STAGE_ID]?.status === 'cleared';
      setSpotlightState(createInitialSpotlightState(loadedStageId, isStage01Cleared));
      return { ensured, resolvedBuildConfig };
    },
    [syncActiveSaveMeta],
  );

  useEffect(() => {
    let active = true;
    void bridge.loadWorkspace(getViewportSize()).then((snapshot) => {
      if (!active) {
        return;
      }
      const { ensured, resolvedBuildConfig } = applyWorkspaceSnapshot(snapshot);
      if (ensured.added) {
        void bridge.saveWorkspace({
          playerFiles: ensured.playerFiles,
          layout: snapshot.layout,
          stageProgress: snapshot.stageProgress,
          milestoneSnapshots: snapshot.milestoneSnapshots ?? {},
          buildConfig: resolvedBuildConfig,
        });
      }
      void refreshSaveList();
    });

    return () => {
      active = false;
      if (saveTimerRef.current !== null) {
        clearTimeout(saveTimerRef.current);
      }
    };
  }, [applyWorkspaceSnapshot, bridge, refreshSaveList]);

  useEffect(() => {
    const handleResize = () => {
      setLayout((prev) => {
        if (!prev) {
          return prev;
        }
        const clamped = clampDockedWorkbenchLayout(prev, getViewportSize());
        const latest = latestWorkspaceRef.current;
        schedulePersist({
          playerFiles: latest.playerFiles,
          layout: clamped,
          stageProgress: latest.stageProgress,
          milestoneSnapshots: latest.milestoneSnapshots,
          buildConfig: latest.buildConfig,
        });
        return clamped;
      });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [schedulePersist]);

  const {
    manualTab,
    manualSectionId,
    conceptFilter,
    activeConceptId,
    setManualSectionId,
    setConceptFilter,
    selectManualTab,
    openManualSection,
    openConceptHelp,
  } = useDatasheetNavigation(registry, updateLayout, activeStageId);

  const activeFilePath = useMemo(
    () => getActiveFilePathFromDockedLayout(layout, playerFiles[0]?.path ?? 'src/main.c'),
    [layout, playerFiles],
  );

  const handleOpenManualSection = useCallback(
    (sectionIdOrAlias: string) => {
      openManualSection(sectionIdOrAlias);
      if (activeStageId === SPOTLIGHT_STAGE_ID) {
        const resolved = registry.resolveManualSection(sectionIdOrAlias, activeStageId);
        if ((resolved?.id ?? sectionIdOrAlias) === 'mcu-gpio') {
          setSpotlightState((prev) => advanceSpotlightStep(prev, 'open-gpio-doc'));
        }
      }
    },
    [activeStageId, openManualSection, registry],
  );

  const updateFileContent = useCallback(
    (targetPath: string, nextCode: string) => {
      if (!layout || targetPath.startsWith('system/')) {
        return;
      }
      elfDirtyRef.current = true;
      cachedMainObjectRef.current = null;
      setVerifyFeedback((prev) => markVerifyFeedbackStale(prev));
      setDirtyPaths((prev) => {
        if (prev.has(targetPath)) {
          return prev;
        }
        const next = new Set(prev);
        next.add(targetPath);
        return next;
      });
      setPlayerFiles((prev) => {
        const nextSeq = getNextMtimeSeq(prev);
        const exists = prev.some((f) => f.path === targetPath);
        const nextFiles = exists
          ? prev.map((f) =>
              f.path === targetPath ? { ...f, content: nextCode, mtimeSeq: nextSeq } : f,
            )
          : [...prev, { path: targetPath, content: nextCode, mtimeSeq: nextSeq }];
        schedulePersist({
          playerFiles: nextFiles,
          layout,
          stageProgress,
          milestoneSnapshots,
          buildConfig,
        });
        return nextFiles;
      });
      if (
        activeStageId === SPOTLIGHT_STAGE_ID &&
        targetPath === 'src/main.c' &&
        hasStage01Pin1Code(nextCode)
      ) {
        setSpotlightState((prev) => advanceSpotlightStep(prev, 'write-pin1-code'));
      }
    },
    [activeStageId, buildConfig, layout, milestoneSnapshots, schedulePersist, stageProgress],
  );

  const commitWorkspaceMutation = useCallback(
    (
      nextFiles: PlayerFileRecord[],
      nextBuildConfig: BuildConfiguration,
      updateLayoutFn: (prev: DockedWorkbenchLayout) => DockedWorkbenchLayout,
    ) => {
      elfDirtyRef.current = true;
      cachedMainObjectRef.current = null;
      setVerifyFeedback((prev) => markVerifyFeedbackStale(prev));
      setPlayerFiles(nextFiles);
      setBuildConfig(nextBuildConfig);
      setLayout((prev) => {
        if (!prev) return prev;
        const nextLayout = clampDockedWorkbenchLayout(updateLayoutFn(prev), getViewportSize());
        persistNow({
          playerFiles: nextFiles,
          layout: nextLayout,
          stageProgress,
          milestoneSnapshots,
          buildConfig: nextBuildConfig,
        });
        return nextLayout;
      });
    },
    [milestoneSnapshots, persistNow, stageProgress],
  );

  const handleSelectFile = useCallback(
    (path: string) => {
      if (path.startsWith('system/') && !isPublicSystemHeaderPath(path)) {
        return;
      }
      updateLayout((prev) => openEditorTab(prev, { kind: 'file', path }, getViewportSize()));
    },
    [updateLayout],
  );

  const handleCreateFile = useCallback(
    (rawPath: string): string | null => {
      const check = validateEditableSourcePath(
        rawPath,
        playerFiles.map((f) => f.path),
        SYSTEM_OVERLAY_FILES,
      );
      if (!check.ok) {
        return check.error;
      }
      const newPath = check.path;
      const starterContent = newPath.endsWith('.h') ? '#pragma once\n\n' : '\n';
      const nextSeq = getNextMtimeSeq(playerFiles);
      const nextFiles = [
        ...playerFiles,
        { path: newPath, content: starterContent, mtimeSeq: nextSeq },
      ];
      const nextBuildConfig = addSourceToBuildConfig(buildConfig, newPath);

      commitWorkspaceMutation(nextFiles, nextBuildConfig, (prev) =>
        openEditorTab(prev, { kind: 'file', path: newPath }, getViewportSize()),
      );
      return null;
    },
    [buildConfig, commitWorkspaceMutation, playerFiles],
  );

  const handleRenameFile = useCallback(
    (oldPath: string, rawNewPath: string): string | null => {
      if (isProtectedExplorerPath(oldPath)) {
        return `보호된 파일은 이름을 변경할 수 없습니다: ${oldPath}`;
      }
      if (oldPath === rawNewPath.trim()) {
        return null;
      }
      const check = validateEditableSourcePath(
        rawNewPath,
        playerFiles.map((f) => f.path),
        SYSTEM_OVERLAY_FILES,
      );
      if (!check.ok) {
        return check.error;
      }
      const newPath = check.path;
      const nextFiles = playerFiles.map((f) =>
        f.path === oldPath ? { ...f, path: newPath } : f,
      );
      const nextBuildConfig = renameSourceInBuildConfig(buildConfig, oldPath, newPath);

      commitWorkspaceMutation(nextFiles, nextBuildConfig, (prev) =>
        renameFileInDockedLayout(prev, oldPath, newPath, getViewportSize()),
      );
      return null;
    },
    [buildConfig, commitWorkspaceMutation, playerFiles],
  );

  const handleDeleteFile = useCallback(
    (targetPath: string) => {
      if (isProtectedExplorerPath(targetPath)) {
        return;
      }
      const nextFiles = playerFiles.filter((f) => f.path !== targetPath);
      if (nextFiles.length === 0) {
        return;
      }
      const nextBuildConfig = removeSourceFromBuildConfig(buildConfig, targetPath);
      const fallbackPath = nextFiles[0].path;

      commitWorkspaceMutation(nextFiles, nextBuildConfig, (prev) =>
        removeFileFromDockedLayout(prev, targetPath, fallbackPath, getViewportSize()),
      );
    },
    [buildConfig, commitWorkspaceMutation, playerFiles],
  );

  const applyBatchFileRenames = useCallback(
    (fileRenames: readonly { oldPath: string; newPath: string }[]) => {
      if (fileRenames.length === 0) return;
      const renameMap = new Map(fileRenames.map((r) => [r.oldPath, r.newPath]));
      const nextFiles = playerFiles.map((f) => {
        const nextPath = renameMap.get(f.path);
        return nextPath ? { ...f, path: nextPath } : f;
      });
      const nextBuildConfig = renameSourcesInBuildConfig(buildConfig, fileRenames);
      commitWorkspaceMutation(nextFiles, nextBuildConfig, (prev) =>
        renameFilesInDockedLayout(prev, fileRenames, getViewportSize()),
      );
    },
    [buildConfig, commitWorkspaceMutation, playerFiles],
  );

  const handleRenameFolder = useCallback(
    (
      oldFolderPath: string,
      newFolderName: string,
      emptyFolders: readonly string[],
    ): RenameFolderResult => {
      const result = planFolderRename(
        oldFolderPath,
        newFolderName,
        playerFiles.map((f) => f.path),
        emptyFolders,
        SYSTEM_OVERLAY_FILES,
      );
      if (!result.ok) {
        return result;
      }
      const { plan } = result;
      applyBatchFileRenames(plan.fileRenames);
      return {
        ok: true,
        newFolderPath: plan.newFolderPath,
        emptyFolderRenames: plan.emptyFolderRenames,
      };
    },
    [applyBatchFileRenames, playerFiles],
  );

  const handleMoveExplorerItem = useCallback(
    (
      sourceKind: 'file' | 'folder',
      sourcePath: string,
      targetFolderPath: string,
      emptyFolders: readonly string[],
    ): MoveExplorerItemResult => {
      const result = planExplorerMove(
        sourceKind,
        sourcePath,
        targetFolderPath,
        playerFiles.map((f) => f.path),
        emptyFolders,
        SYSTEM_OVERLAY_FILES,
      );
      if (!result.ok) {
        return result;
      }
      const { plan } = result;
      if (plan.changed) {
        applyBatchFileRenames(plan.fileRenames);
      }
      return {
        ok: true,
        newPath: plan.newPath,
        changed: plan.changed,
        emptyFolderRenames: plan.emptyFolderRenames,
      };
    },
    [applyBatchFileRenames, playerFiles],
  );

  const handleDeleteFolder = useCallback(
    (
      folderPath: string,
      emptyFolders: readonly string[],
    ): DeleteFolderResult => {
      const result = planFolderDelete(
        folderPath,
        playerFiles.map((f) => f.path),
        emptyFolders,
      );
      if (!result.ok) {
        return result;
      }
      const { plan } = result;
      if (plan.deletedFilePaths.length > 0) {
        const deletedSet = new Set(plan.deletedFilePaths);
        const nextFiles = playerFiles.filter((f) => !deletedSet.has(f.path));
        if (nextFiles.length === 0) {
          return { ok: false, error: '워크스페이스의 마지막 파일은 삭제할 수 없습니다.' };
        }
        const nextBuildConfig = removeSourcesFromBuildConfig(buildConfig, plan.deletedFilePaths);
        const fallbackPath = nextFiles[0].path;
        commitWorkspaceMutation(nextFiles, nextBuildConfig, (prev) =>
          removeFilesFromDockedLayout(prev, plan.deletedFilePaths, fallbackPath, getViewportSize()),
        );
      }
      return {
        ok: true,
        deletedEmptyFolders: plan.deletedEmptyFolders,
      };
    },
    [buildConfig, commitWorkspaceMutation, playerFiles],
  );

  const filePaths = useMemo(
    () => playerFiles.map((f) => f.path).sort((a, b) => a.localeCompare(b)),
    [playerFiles],
  );

  const handleBuild = useCallback(async (): Promise<boolean> => {
    setIsBuilding(true);
    try {
      const result = await bridge.buildProject(playerFiles, activeStageId, buildConfig);
      setRawLog(result.rawLog);
      if (result.ok) {
        setLastBuildSuccess(result);
        setMemoryUsage(result.elf.memoryUsage);
        setPreprocessedSource(result.preprocessedSource);
        const buildWarnings = result.diagnostics ?? [];
        setDiagnostics(buildWarnings);
        updateLayout((prev) =>
          buildWarnings.length === 0 &&
          prev.bottomPanel.activeTab === 'diag' &&
          !prev.bottomPanel.isSplitWatchOpen
            ? { ...prev, bottomPanel: { ...prev.bottomPanel, isOpen: false } }
            : prev,
        );
        elfDirtyRef.current = false;
        cachedMainObjectRef.current = result.objectBytes;
        lastFaultCycleRef.current = null;
        setCursorSnapshot(null);
        setScopeFrames([]);
        setUartLog('');
        simClientRef.current?.loadElf(result.elf);
        simClientRef.current?.setBreakpoints(breakpointsRef.current);
        return true;
      }
      cachedMainObjectRef.current = null;
      setLastBuildSuccess(null);
      setMemoryUsage(null);
      setPreprocessedSource(null);
      setDiagnostics(result.diagnostics);
      openBottomTab('diag');
      return false;
    } finally {
      setIsBuilding(false);
    }
  }, [activeStageId, bridge, buildConfig, openBottomTab, playerFiles, updateLayout]);

  const handleSandboxRun = useCallback(async () => {
    setCursorSnapshot(null);
    if (elfDirtyRef.current || simSnapshot.status === 'idle') {
      const built = await handleBuild();
      if (!built) {
        return;
      }
    } else if (simSnapshot.status === 'fault' || simSnapshot.status === 'halted') {
      lastFaultCycleRef.current = null;
      setScopeFrames([]);
      setUartLog('');
      simClientRef.current?.reset();
    }
    simClientRef.current?.run();
    if (activeStageId === SPOTLIGHT_STAGE_ID) {
      setSpotlightState((prev) => advanceSpotlightStep(prev, 'run-sandbox'));
    }
  }, [activeStageId, handleBuild, simSnapshot.status]);

  const handleSandboxPause = useCallback(() => {
    simClientRef.current?.pause();
  }, []);

  const handleSandboxReset = useCallback(() => {
    invalidateVerifyRun();
    lastFaultCycleRef.current = null;
    setCursorSnapshot(null);
    setScopeFrames([]);
    setUartLog('');
    simClientRef.current?.reset();
  }, [invalidateVerifyRun]);

  const handleVerify = useCallback(async () => {
    clearVerifyPlaybackTimers();
    verifyRunSeqRef.current += 1;
    const runSeq = verifyRunSeqRef.current;
    const verifyRunId = `verify-${runSeq}`;
    activeVerifyRunIdRef.current = verifyRunId;
    pendingVerifySeqRef.current = null;
    const buildStartedAt = performance.now();
    setIsVerifying(true);
    setVerifyFeedback(createVerifyBuildingState(activeStageId));
    setStageGoalDialogState((prev) => closeStageGoalDialog(prev));
    setCursorSnapshot(null);
    setScopeFrames([]);
    try {
      const result = await bridge.buildVerify(
        playerFiles,
        activeStageId,
        cachedMainObjectRef.current ?? undefined,
        buildConfig,
        { verifyRunId },
      );
      if (activeVerifyRunIdRef.current === verifyRunId) {
        activeVerifyRunIdRef.current = null;
      }
      if (verifyRunSeqRef.current !== runSeq) {
        return;
      }
      setRawLog(result.rawLog);
      if (!result.ok) {
        setDiagnostics(result.diagnostics);
        setVerifyFeedback(
          applyVerifyBuildError(activeStageId, result.diagnostics, {
            failedStage: result.failedStage,
          }),
        );
        openBottomTab('diag');
        setIsVerifying(false);
        return;
      }
      const buildElapsedMs = performance.now() - buildStartedAt;
      cachedMainObjectRef.current = result.objectBytes;
      lastFaultCycleRef.current = null;
      setVerifyFeedback((prev) =>
        startVerifyScenarioTesting(prev, prev?.scenarios ?? [], buildElapsedMs),
      );
      pendingVerifySeqRef.current = runSeq;
      simClientRef.current?.verifyElf(result.elf, activeStageId);
    } catch (err) {
      if (activeVerifyRunIdRef.current === verifyRunId) {
        activeVerifyRunIdRef.current = null;
      }
      if (verifyRunSeqRef.current === runSeq) {
        pendingVerifySeqRef.current = null;
        setIsVerifying(false);
      }
      throw err;
    }
  }, [activeStageId, bridge, buildConfig, clearVerifyPlaybackTimers, openBottomTab, playerFiles]);

  const handleChangeSpeed = useCallback((nextSpeed: number) => {
    setSimSpeed(nextSpeed);
    simClientRef.current?.setSpeed(nextSpeed);
  }, []);

  const handleToggleAux = useCallback(() => {
    simClientRef.current?.setAuxInput(!simSnapshot.auxInputOn);
  }, [simSnapshot.auxInputOn]);

  const handleToggleBreakpoint = useCallback((targetPath: string, line: number) => {
    setBreakpoints((prev) => {
      const exists = prev.some((bp) => bp.file === targetPath && bp.line === line);
      const next = exists
        ? prev.filter((bp) => !(bp.file === targetPath && bp.line === line))
        : [...prev, { file: targetPath, line }];
      simClientRef.current?.setBreakpoints(next);
      return next;
    });
  }, []);

  const handleDebugContinue = useCallback(() => {
    setCursorSnapshot(null);
    simClientRef.current?.run();
  }, []);

  const handleDebugStepOver = useCallback(() => {
    setCursorSnapshot(null);
    simClientRef.current?.stepOver();
  }, []);

  const handleDebugStepInto = useCallback(() => {
    setCursorSnapshot(null);
    simClientRef.current?.stepInto();
  }, []);

  const handleDebugStepInstruction = useCallback(() => {
    setCursorSnapshot(null);
    simClientRef.current?.stepInstruction();
  }, []);

  const displayedSnapshot = cursorSnapshot ?? simSnapshot;

  const buildAuxSyncState = useCallback(
    (): AuxiliarySyncState => ({
      activeStageId,
      playerFiles,
      dirtyPaths: [...dirtyPaths],
      breakpoints,
      simStatus: simSnapshot.status,
      displayedSnapshot,
      cursorSnapshot,
      isSnapshotCursorActive: cursorSnapshot !== null,
      scopeFrames,
    }),
    [
      activeStageId,
      breakpoints,
      cursorSnapshot,
      dirtyPaths,
      displayedSnapshot,
      playerFiles,
      scopeFrames,
      simSnapshot.status,
    ],
  );

  const buildAuxSyncStateRef = useRef(buildAuxSyncState);
  buildAuxSyncStateRef.current = buildAuxSyncState;

  useEffect(() => {
    if (openAuxCount > 0) {
      bridge.syncAuxiliaryState?.(buildAuxSyncState());
    }
  }, [bridge, buildAuxSyncState, openAuxCount]);

  useEffect(() => {
    const unsubSyncReq = bridge.onAuxiliarySyncRequested?.(() => {
      setOpenAuxCount((c) => Math.max(1, c));
      bridge.syncAuxiliaryState?.(buildAuxSyncStateRef.current());
    });
    const unsubClosed = bridge.onAuxiliaryClosed?.((ev) => {
      setOpenAuxCount((c) => Math.max(0, c - 1));
      if (ev.target.kind === 'scope') {
        setIsScopePoppedOut(false);
        return;
      }
      const popped = poppedOutTabsRef.current.get(ev.resourceKey);
      poppedOutTabsRef.current.delete(ev.resourceKey);
      const tabToRestore: EditorTabKind = popped?.tab ?? ev.target;
      const targetPane = popped?.paneId ?? 'primary';
      updateLayout((prev) => openEditorTab(prev, tabToRestore, getViewportSize(), targetPane));
    });
    const unsubCmd = bridge.onAuxiliaryCommand?.((cmd) => {
      if (cmd.type === 'code-change') {
        updateFileContent(cmd.filePath, cmd.content);
      } else if (cmd.type === 'toggle-breakpoint') {
        handleToggleBreakpoint(cmd.filePath, cmd.line);
      } else if (cmd.type === 'select-snapshot-cycle') {
        simClientRef.current?.querySnapshotAtCycle(cmd.cycle);
      } else if (cmd.type === 'open-manual-section') {
        openManualSection(cmd.manualSectionId);
      }
    });
    return () => {
      unsubSyncReq?.();
      unsubClosed?.();
      unsubCmd?.();
    };
  }, [bridge, handleToggleBreakpoint, openManualSection, updateFileContent, updateLayout]);

  const openAndSyncAuxiliaryWindow = useCallback(
    (target: Parameters<NonNullable<WorkspaceBridgeApi['openAuxiliaryWindow']>>[0]) => {
      if (!bridge.openAuxiliaryWindow) {
        return;
      }
      void bridge.openAuxiliaryWindow(target).then((res) => {
        if (!res.reused) {
          setOpenAuxCount((c) => c + 1);
        }
        bridge.syncAuxiliaryState?.(buildAuxSyncStateRef.current());
      });
    },
    [bridge],
  );

  const handlePopOutTab = useCallback(
    (paneId: EditorPaneId, tabIndex: number) => {
      if (!layout || !bridge.openAuxiliaryWindow) {
        return;
      }
      const pane =
        paneId === 'secondary' ? layout.editor.secondaryPane : layout.editor.primaryPane;
      const tab = pane?.tabs[tabIndex];
      if (!tab) {
        return;
      }
      const resourceKey = formatAuxiliaryResourceKey(tab);
      poppedOutTabsRef.current.set(resourceKey, { paneId, tab });
      updateLayout((prev) => closeEditorTab(prev, paneId, tabIndex, getViewportSize()));
      openAndSyncAuxiliaryWindow(tab);
    },
    [bridge.openAuxiliaryWindow, layout, openAndSyncAuxiliaryWindow, updateLayout],
  );

  const handlePopOutScope = useCallback(() => {
    if (!bridge.openAuxiliaryWindow) {
      return;
    }
    setIsScopePoppedOut(true);
    openAndSyncAuxiliaryWindow({ kind: 'scope' });
  }, [bridge.openAuxiliaryWindow, openAndSyncAuxiliaryWindow]);

  const navigationHistoryRef = useRef<NavigationHistoryState>(createNavigationHistory());
  const cursorLocationsRef = useRef<Map<string, { line: number; column: number }>>(new Map());
  const handleEditorCursorChange = useCallback(
    (filePath: string, line: number, column: number) => {
      cursorLocationsRef.current.set(filePath, { line, column });
    },
    [],
  );

  const publicSystemHeaders = useMemo(
    () => getPublicSystemHeadersForStage(activeStageId),
    [activeStageId],
  );

  const getCurrentActiveLocation = useCallback((): NavigationLocation | null => {
    if (!layout) {
      return null;
    }
    const activePane =
      layout.editor.activePane === 'secondary' && layout.editor.secondaryPane
        ? layout.editor.secondaryPane
        : layout.editor.primaryPane;
    const activeTab = activePane.tabs[activePane.activeTabIndex];
    if (!activeTab || activeTab.kind !== 'file') {
      return null;
    }
    const cursor = cursorLocationsRef.current.get(activeTab.path);
    return {
      file: activeTab.path,
      line: cursor?.line ?? 1,
      column: cursor?.column ?? 1,
    };
  }, [layout]);

  const applyNavigationTarget = useCallback(
    (target: NavigationLocation): boolean => {
      const resolved = resolveEditorFile(target.file, playerFiles, publicSystemHeaders);
      if (resolved.content === null) {
        return false;
      }
      setReferencesPeek(null);
      updateLayout(
        (prev) => openEditorTab(prev, { kind: 'file', path: target.file }, getViewportSize()),
        false,
      );
      setJumpToLocation((prev) => ({
        line: target.line,
        column: target.column,
        seq: (prev?.seq ?? 0) + 1,
      }));
      return true;
    },
    [playerFiles, publicSystemHeaders, updateLayout],
  );

  const navigateWithHistory = useCallback(
    (target: NavigationLocation, originOverride?: NavigationLocation | null) => {
      const origin = originOverride !== undefined ? originOverride : getCurrentActiveLocation();
      if (!applyNavigationTarget(target)) {
        return;
      }
      navigationHistoryRef.current = recordNavigationJump(
        navigationHistoryRef.current,
        origin,
        target,
      );
    },
    [applyNavigationTarget, getCurrentActiveLocation],
  );

  const stepNavigationHistory = useCallback(
    (direction: 'back' | 'forward') => {
      const step =
        direction === 'back'
          ? goBack(navigationHistoryRef.current)
          : goForward(navigationHistoryRef.current);
      navigationHistoryRef.current = step.state;
      if (step.location) {
        applyNavigationTarget(step.location);
      }
    },
    [applyNavigationTarget],
  );

  useEffect(() => {
    if (screen !== 'workbench' || layout?.activeMode !== 'lab') {
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepNavigationHistory('back');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepNavigationHistory('forward');
      }
    };
    const handleMouseDown = (e: MouseEvent) => {
      if (e.button === 3 || e.button === 4) {
        e.preventDefault();
      }
    };
    const handleMouseUp = (e: MouseEvent) => {
      if (e.button === 3) {
        e.preventDefault();
        stepNavigationHistory('back');
      } else if (e.button === 4) {
        e.preventDefault();
        stepNavigationHistory('forward');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [layout?.activeMode, screen, stepNavigationHistory]);

  useEffect(() => {
    if (screen !== 'workbench' || layout?.activeMode !== 'lab') {
      return;
    }
    const handleSearchShortcut = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !(e.ctrlKey || e.metaKey) || !e.shiftKey || e.altKey) {
        return;
      }
      if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        e.stopPropagation();
        updateLayout((prev) => openLeftSidebarView(prev, 'search', getViewportSize()));
        setSearchFocusSeq((prev) => prev + 1);
      }
    };
    window.addEventListener('keydown', handleSearchShortcut, true);
    return () => {
      window.removeEventListener('keydown', handleSearchShortcut, true);
    };
  }, [layout?.activeMode, screen, updateLayout]);

  const handleSelectSearchMatch = useCallback(
    (match: WorkspaceSearchMatch) => {
      navigateWithHistory({
        file: match.file,
        line: match.line,
        column: match.column,
      });
    },
    [navigateWithHistory],
  );

  const handleSelectDiagnostic = useCallback(
    (diag: BuildDiagnostic) => {
      if (diag.file && diag.line) {
        navigateWithHistory({
          file: diag.file,
          line: diag.line,
          column: diag.column ?? 1,
        });
        return;
      }
      if (diag.file) {
        updateLayout(
          (prev) => openEditorTab(prev, { kind: 'file', path: diag.file! }, getViewportSize()),
          false,
        );
      }
    },
    [navigateWithHistory, updateLayout],
  );

  const symbolIndexerRef = useRef<WorkspaceSymbolIndexer | null>(null);
  const symbolIndexCacheRef = useRef<{
    playerFiles: readonly PlayerFileRecord[];
    publicSystemHeaders: Record<string, string>;
    index: ReturnType<WorkspaceSymbolIndexer['indexWorkspace']>;
  } | null>(null);
  const getSymbolIndex = useCallback(() => {
    const cached = symbolIndexCacheRef.current;
    if (
      cached &&
      cached.playerFiles === playerFiles &&
      cached.publicSystemHeaders === publicSystemHeaders
    ) {
      return cached.index;
    }
    if (!symbolIndexerRef.current) {
      symbolIndexerRef.current = new WorkspaceSymbolIndexer();
    }
    const index = symbolIndexerRef.current.indexWorkspace(playerFiles, publicSystemHeaders);
    symbolIndexCacheRef.current = { playerFiles, publicSystemHeaders, index };
    return index;
  }, [playerFiles, publicSystemHeaders]);
  const goToDefinitionOptions = useMemo(
    () => ({
      includeDirs: buildConfig.includeDirs,
      playerFilePaths: playerFiles.map((f) => f.path),
      publicSystemHeaders,
    }),
    [buildConfig.includeDirs, playerFiles, publicSystemHeaders],
  );

  const [referencesPeek, setReferencesPeek] = useState<FindReferencesResult | null>(null);

  const handleGoToDefinition = useCallback(
    (filePath: string, offset: number) => {
      const resolved = resolveEditorFile(filePath, playerFiles, publicSystemHeaders);
      if (resolved.content === null) {
        return;
      }
      const index = getSymbolIndex();
      const result = resolveDefinitionAt(
        filePath,
        resolved.content,
        offset,
        index,
        goToDefinitionOptions,
      );
      if (result.kind === 'no-toggle-available') {
        const refs = findReferencesForSymbol(result.symbolName, {
          index,
          playerFiles,
          publicSystemHeaders,
        });
        if (refs) {
          setReferencesPeek(refs);
        }
        return;
      }
      if (result.kind !== 'jumped') {
        return;
      }
      const lineStarts = buildLineStarts(resolved.content);
      const originPos = offsetToLineColumn(lineStarts, offset);
      navigateWithHistory(
        {
          file: result.target.file,
          line: result.target.line,
          column: result.target.column,
        },
        {
          file: filePath,
          line: originPos.line,
          column: originPos.column,
        },
      );
    },
    [getSymbolIndex, goToDefinitionOptions, navigateWithHistory, playerFiles, publicSystemHeaders],
  );

  const handleFindReferences = useCallback(
    (filePath: string, offset: number) => {
      const resolved = resolveEditorFile(filePath, playerFiles, publicSystemHeaders);
      if (resolved.content === null) {
        return;
      }
      const refs = findReferencesAt(resolved.content, offset, {
        index: getSymbolIndex(),
        playerFiles,
        publicSystemHeaders,
      });
      if (refs) {
        setReferencesPeek(refs);
      }
    },
    [getSymbolIndex, playerFiles, publicSystemHeaders],
  );

  const handleSelectReference = useCallback(
    (ref: SymbolReference) => {
      navigateWithHistory({
        file: ref.file,
        line: ref.line,
        column: ref.column,
      });
    },
    [navigateWithHistory],
  );

  const handleGetHoverLinkRange = useCallback(
    (filePath: string, offset: number) => {
      const resolved = resolveEditorFile(filePath, playerFiles, publicSystemHeaders);
      if (resolved.content === null) {
        return null;
      }
      return resolveSymbolHoverLinkRange(
        filePath,
        resolved.content,
        offset,
        getSymbolIndex(),
        goToDefinitionOptions,
      );
    },
    [getSymbolIndex, goToDefinitionOptions, playerFiles, publicSystemHeaders],
  );

  const handleGetSymbolHoverInfo = useCallback(
    (filePath: string, offset: number) => {
      const resolved = resolveEditorFile(filePath, playerFiles, publicSystemHeaders);
      if (resolved.content === null) {
        return null;
      }
      return resolveSymbolHoverInfo(filePath, resolved.content, offset, getSymbolIndex());
    },
    [getSymbolIndex, playerFiles, publicSystemHeaders],
  );

  const handleGetCompletions = useCallback(
    (filePath: string, context: CompletionContext) => {
      return resolveCodeMirrorWorkspaceCompletions(filePath, context, {
        index: getSymbolIndex(),
        ...goToDefinitionOptions,
      });
    },
    [getSymbolIndex, goToDefinitionOptions],
  );

  const handleApplyQuickFix = useCallback(
    (fix: DiagnosticQuickFix) => {
      if (!layout) return;
      const target = playerFiles.find((f) => f.path === fix.file);
      if (!target) return;
      const lines = target.content.split(/\r?\n/);
      const lineIdx = Math.max(0, Math.min(fix.line - 1, lines.length - 1));
      lines[lineIdx] = fix.replacementLine;
      const nextContent = lines.join('\n');
      const nextSeq = getNextMtimeSeq(playerFiles);
      const nextFiles = playerFiles.map((f) =>
        f.path === fix.file ? { ...f, content: nextContent, mtimeSeq: nextSeq } : f,
      );
      setDiagnostics((prev) => prev.filter((d) => d.quickFix !== fix));
      commitWorkspaceMutation(nextFiles, buildConfig, (prev) =>
        openEditorTab(prev, { kind: 'file', path: fix.file }, getViewportSize()),
      );
      setJumpToLocation((prev) => ({
        line: fix.line,
        column: 1,
        seq: (prev?.seq ?? 0) + 1,
      }));
    },
    [buildConfig, commitWorkspaceMutation, layout, playerFiles],
  );

  const handleSelectStage = useCallback(
    (stageId: string) => {
      const nextStage = registry.getStage(stageId);
      if (!nextStage) {
        return;
      }
      const injected = applyStageStarterFiles(playerFiles, buildConfig, nextStage.starterFiles, {
        replaceStarterDemoMain: stageId === '1-1' || stageId === '1-2',
      });
      const ensured = ensureStage4Makefile(injected.playerFiles, stageId, injected.buildConfig);
      if (injected.addedPaths.length > 0 || ensured.added) {
        setPlayerFiles(ensured.playerFiles);
        setBuildConfig(injected.buildConfig);
      }
      const initialFilePath = resolveStageInitialFilePath(nextStage, ensured.playerFiles);
      setManualSectionId(nextStage.defaultManualSectionId ?? 'mcu-gpio');
      invalidateVerifyRun();
      setVerifyFeedback(null);
      setSpotlightState(
        createInitialSpotlightState(
          stageId,
          stageProgress[SPOTLIGHT_STAGE_ID]?.status === 'cleared',
        ),
      );
      setStageGoalDialogState(openStageGoalDialog(stageId));
      updateLayout((prev) => {
        const isStageChanged = (prev.activeStageId ?? DEFAULT_STAGE_ID) !== stageId;
        const nextLayout: DockedWorkbenchLayout = {
          ...prev,
          activeStageId: stageId,
          activeMode: 'lab',
          leftSidebar: {
            ...prev.leftSidebar,
            view: 'briefing',
            isOpen: true,
          },
        };
        return isStageChanged
          ? resetEditorToTab(nextLayout, { kind: 'file', path: initialFilePath }, getViewportSize())
          : nextLayout;
      });
    },
    [buildConfig, playerFiles, registry, setManualSectionId, stageProgress, updateLayout],
  );

  useEffect(() => {
    if (
      activeStageId !== SPOTLIGHT_STAGE_ID ||
      !spotlightState.isVisible ||
      spotlightState.phase !== 'steps'
    ) {
      return;
    }
    const stepId = SPOTLIGHT_STEPS[spotlightState.currentStepIndex]?.id;
    if (
      stepId === 'read-briefing' &&
      layout &&
      (!layout.leftSidebar.isOpen || layout.leftSidebar.view !== 'briefing')
    ) {
      updateLayout((prev) => ({
        ...prev,
        leftSidebar: {
          ...prev.leftSidebar,
          view: 'briefing',
          isOpen: true,
        },
      }));
    }
  }, [activeStageId, layout, spotlightState, updateLayout]);

  const handleToggleSpotlightEditorSplit = useCallback(() => {
    const currentStepId =
      spotlightState.phase === 'steps'
        ? SPOTLIGHT_STEPS[spotlightState.currentStepIndex]?.id
        : undefined;
    if (currentStepId !== 'inspect-gpio-pin1' && currentStepId !== 'write-pin1-code') {
      return;
    }
    const mainTab = { kind: 'file', path: 'src/main.c' } as const;
    const gpioDocTab = { kind: 'doc', tab: 'datasheet', sectionId: 'mcu-gpio' } as const;
    updateLayout((prev) => {
      if (prev.editor.secondaryPane !== null) {
        const targetTab = currentStepId === 'inspect-gpio-pin1' ? gpioDocTab : mainTab;
        return mergeEditorPanesSelectingTab(prev, targetTab, getViewportSize());
      }
      const targetPane = currentStepId === 'inspect-gpio-pin1' ? 'secondary' : 'primary';
      return openSideBySideEditorTabs(prev, mainTab, gpioDocTab, getViewportSize(), targetPane);
    });
  }, [spotlightState.currentStepIndex, spotlightState.phase, updateLayout]);

  const activeStage = registry.getStage(activeStageId) ?? registry.getStage(DEFAULT_STAGE_ID);
  const techTree = useMemo(
    () => registry.getTechTree(stageProgress, activeStageId),
    [activeStageId, registry, stageProgress],
  );
  const buildPipelineUnlocked = useMemo(
    () => isBuildStage3Unlocked(activeStageId, stageProgress),
    [activeStageId, stageProgress],
  );
  const buildStage4Active = useMemo(
    () => isBuildStage4Active(activeStageId),
    [activeStageId],
  );
  const o2Unlocked = useMemo(
    () => isO2OptimizationUnlocked(activeStageId, stageProgress),
    [activeStageId, stageProgress],
  );
  const availableSources = useMemo(
    () =>
      playerFiles
        .map((f) => f.path)
        .filter((p) => p.endsWith('.c'))
        .sort((a, b) => a.localeCompare(b)),
    [playerFiles],
  );

  const regressedStages = useMemo(
    () =>
      [
        ...CH1_GENERAL_STAGE_IDS,
        ...CH2_GENERAL_STAGE_IDS,
        ...CH3_GENERAL_STAGE_IDS,
        ...CH4_GENERAL_STAGE_IDS,
      ].filter((id) => stageProgress[id]?.status === 'needs_reverify'),
    [stageProgress],
  );

  const chapterBadgeMeta = useMemo(
    () => [
      {
        certId: 'ch1-cert',
        certLabel: CERT_LABEL_BY_ID['ch1-cert'],
        certTestId: 'hud-ch1-cert-badge',
        generalIds: CH1_GENERAL_STAGE_IDS,
        regressionOkLabel: 'Ch 1 회귀: 통과',
      },
      {
        certId: 'ch2-cert',
        certLabel: CERT_LABEL_BY_ID['ch2-cert'],
        certTestId: 'hud-ch2-cert-badge',
        generalIds: CH2_GENERAL_STAGE_IDS,
        regressionOkLabel: 'Ch 2 회귀: 통과',
      },
      {
        certId: 'ch3-cert',
        certLabel: CERT_LABEL_BY_ID['ch3-cert'],
        certTestId: 'hud-ch3-cert-badge',
        generalIds: CH3_GENERAL_STAGE_IDS,
        regressionOkLabel: 'Ch 3 회귀: 통과',
      },
      {
        certId: 'ch4-cert',
        certLabel: CERT_LABEL_BY_ID['ch4-cert'],
        certTestId: 'hud-ch4-cert-badge',
        generalIds: CH4_GENERAL_STAGE_IDS,
        regressionOkLabel: 'Ch 4 회귀: 통과',
      },
      {
        certId: 'ch5-cert',
        certLabel: CERT_LABEL_BY_ID['ch5-cert'],
        certTestId: 'hud-ch5-cert-badge',
        generalIds: CH5_GENERAL_STAGE_IDS,
        regressionOkLabel: 'Ch 5 회귀: 통과',
      },
    ],
    [],
  );

  const certifiedBadges = useMemo(
    () => chapterBadgeMeta.filter((ch) => stageProgress[ch.certId]?.status === 'cleared'),
    [chapterBadgeMeta, stageProgress],
  );

  const latestClearedChapterRegressionLabel = useMemo(() => {
    for (let i = chapterBadgeMeta.length - 1; i >= 0; i -= 1) {
      const ch = chapterBadgeMeta[i];
      if (ch.generalIds.some((id) => stageProgress[id]?.status === 'cleared')) {
        return ch.regressionOkLabel;
      }
    }
    return null;
  }, [chapterBadgeMeta, stageProgress]);

  const commitSidebarResize = (
    side: 'left' | 'right',
    deltaX: number,
    immediate: boolean,
  ) => {
    const startWidth = sidebarStartWidthRef.current[side];
    const nextWidth = side === 'left' ? startWidth + deltaX : startWidth - deltaX;
    const viewport = getViewportSize();
    updateLayout(
      (prev) =>
        side === 'left'
          ? setLeftSidebarWidth(prev, nextWidth, viewport)
          : setRightSidebarWidth(prev, nextWidth, viewport),
      immediate,
    );
  };

  const renderSidebarSash = (
    side: 'left' | 'right',
    width: number,
    defaultWidth: number,
  ) => (
    <ResizeSash
      orientation="vertical"
      ariaLabel={`Resize ${side} sidebar`}
      testId={`${side}-sidebar-sash`}
      onDragStart={() => {
        sidebarStartWidthRef.current[side] = width;
      }}
      onDrag={(_event, immediate, delta) => commitSidebarResize(side, delta.x, immediate)}
      onDoubleClick={() =>
        updateLayout((prev) =>
          side === 'left'
            ? setLeftSidebarWidth(prev, defaultWidth, getViewportSize())
            : setRightSidebarWidth(prev, defaultWidth, getViewportSize()),
        )
      }
    />
  );

  const commitBottomResize = (deltaY: number, immediate: boolean) => {
    const nextHeight = bottomStartHeightRef.current - deltaY;
    updateLayout(
      (prev) => setBottomPanelHeight(prev, nextHeight, getViewportSize()),
      immediate,
    );
  };

  const helpUpdateMenu = useMemo((): { label: string; disabled: boolean } => {
    const progressLabel = formatUpdateProgressLabel(updateStatus);
    if (progressLabel) {
      return { label: progressLabel, disabled: true };
    }
    if (updateStatus.state === 'downloaded') {
      return { label: '업데이트 설치 준비됨 (배너 열기)', disabled: false };
    }
    return { label: '업데이트 확인…', disabled: false };
  }, [updateStatus]);

  const homeSummary: HomeCampaignSummary = useMemo(() => {
    const allNodes = techTree.chapters.flatMap((c) => c.nodes);
    const clearedCount = allNodes.filter((n) => n.status === 'cleared').length;
    const latestCertLabel =
      certifiedBadges.length > 0
        ? certifiedBadges[certifiedBadges.length - 1]?.certLabel
        : undefined;

    if (bridge.listSaves && saveList.length > 0) {
      if (!recentOkSave) {
        return {
          hasSavedWorkspace: false,
          activeStageId: DEFAULT_STAGE_ID,
          activeStageTitle: registry.getStage(DEFAULT_STAGE_ID)?.title ?? DEFAULT_STAGE_ID,
          clearedCount: 0,
          totalCount: allNodes.length,
        };
      }
      const targetStageId = recentOkSave.activeStageId ?? DEFAULT_STAGE_ID;
      const targetStageTitle = registry.getStage(targetStageId)?.title ?? targetStageId;
      const targetCertLabel =
        formatCertLabel(recentOkSave.latestCertId) ??
        (recentOkSave.id === activeSaveId ? latestCertLabel : undefined);
      return {
        hasSavedWorkspace: true,
        saveId: recentOkSave.id,
        saveName: recentOkSave.name,
        activeStageId: targetStageId,
        activeStageTitle: targetStageTitle,
        clearedCount: recentOkSave.clearedCount ?? clearedCount,
        totalCount: allNodes.length,
        ...(targetCertLabel ? { latestCertLabel: targetCertLabel } : {}),
      };
    }

    return {
      hasSavedWorkspace,
      ...(activeSaveId ? { saveId: activeSaveId } : {}),
      ...(activeSaveName ? { saveName: activeSaveName } : {}),
      activeStageId,
      activeStageTitle: activeStage?.title ?? activeStageId,
      clearedCount,
      totalCount: allNodes.length,
      ...(latestCertLabel ? { latestCertLabel } : {}),
    };
  }, [
    activeSaveId,
    activeSaveName,
    activeStage?.title,
    activeStageId,
    bridge.listSaves,
    certifiedBadges,
    hasSavedWorkspace,
    recentOkSave,
    registry,
    saveList.length,
    techTree.chapters,
  ]);

  const enterSaveInTechTree = useCallback(
    async (saveId: string) => {
      const loaded = await loadSaveRawFromManager(saveId);
      if (!loaded) {
        return false;
      }
      applyWorkspaceSnapshot({
        ...loaded,
        layout: {
          ...loaded.layout,
          activeMode: 'tech_tree',
        },
      });
      await refreshSaveList();
      setScreen('workbench');
      return true;
    },
    [applyWorkspaceSnapshot, loadSaveRawFromManager, refreshSaveList],
  );

  const handleContinueFromHome = useCallback(async () => {
    if (homeSummary.saveId && homeSummary.saveId !== activeSaveId && bridge.loadSave) {
      await enterSaveInTechTree(homeSummary.saveId);
      return;
    }
    updateLayout((prev) => ({
      ...prev,
      activeMode: 'tech_tree',
    }));
    setScreen('workbench');
  }, [activeSaveId, bridge.loadSave, enterSaveInTechTree, homeSummary.saveId, updateLayout]);

  const handleStartNewGameFromHome = useCallback(
    async (saveName?: string) => {
      clearPendingSaveTimer();

      const viewport = getViewportSize();
      if (bridge.createSave) {
        const created = await bridge.createSave({
          ...(saveName ? { name: saveName } : {}),
          viewport,
        });
        const nextLayout: DockedWorkbenchLayout = {
          ...created.layout,
          activeStageId: DEFAULT_STAGE_ID,
          activeMode: 'tech_tree',
        };
        applyWorkspaceSnapshot({
          ...created,
          layout: nextLayout,
        });
        resetTransientSessionState();
        await bridge.saveWorkspace({
          activeSaveId: created.activeSaveId,
          activeSaveName: created.activeSaveName,
          playerFiles: created.playerFiles,
          layout: nextLayout,
          stageProgress: created.stageProgress,
          milestoneSnapshots: created.milestoneSnapshots ?? {},
          buildConfig: created.buildConfig,
        });
        await refreshSaveList();
        setScreen('workbench');
        return;
      }

      const nextLayout: DockedWorkbenchLayout = {
        ...createDefaultDockedWorkbenchLayout(viewport),
        activeStageId: DEFAULT_STAGE_ID,
        activeMode: 'tech_tree',
      };
      const nextFiles = playerFiles.length > 0 ? playerFiles : [];
      const saved = await bridge.saveWorkspace({
        playerFiles: nextFiles,
        layout: nextLayout,
        stageProgress,
        milestoneSnapshots,
        buildConfig,
      });
      applyWorkspaceSnapshot(saved, buildConfig);
      resetTransientSessionState();
      setScreen('workbench');
    },
    [
      applyWorkspaceSnapshot,
      bridge,
      buildConfig,
      clearPendingSaveTimer,
      milestoneSnapshots,
      playerFiles,
      refreshSaveList,
      resetTransientSessionState,
      stageProgress,
    ],
  );

  const handleLoadSaveFromManager = useCallback(
    async (saveId: string) => {
      const entered = await enterSaveInTechTree(saveId);
      if (entered) {
        setIsSaveManagerOpen(false);
      }
    },
    [enterSaveInTechTree, setIsSaveManagerOpen],
  );

  const handleReturnToHome = useCallback(async () => {
    clearPendingSaveTimer();
    resetSimulationAndFeedbackState();

    const pendingPopped = [...poppedOutTabsRef.current.values()];
    await bridge.closeAllAuxiliaryWindows?.();

    const viewport = getViewportSize();
    const latest = latestWorkspaceRef.current;
    let restoredLayout = latest.layout ?? createDefaultDockedWorkbenchLayout(viewport);
    for (const popped of [...pendingPopped, ...poppedOutTabsRef.current.values()]) {
      restoredLayout = openEditorTab(restoredLayout, popped.tab, viewport, popped.paneId);
    }
    poppedOutTabsRef.current.clear();
    setLayout(restoredLayout);
    setIsScopePoppedOut(false);
    setOpenAuxCount(0);

    const saved = await bridge.saveWorkspace({
      playerFiles: latest.playerFiles,
      layout: restoredLayout,
      stageProgress: latest.stageProgress,
      milestoneSnapshots: latest.milestoneSnapshots,
      buildConfig: latest.buildConfig,
    });
    setHasSavedWorkspace(saved.hasSavedWorkspace);
    syncActiveSaveMeta(saved);
    setDirtyPaths((prev) => (prev.size === 0 ? prev : new Set()));
    await refreshSaveList();
    setScreen('home');
  }, [bridge, clearPendingSaveTimer, refreshSaveList, resetSimulationAndFeedbackState, syncActiveSaveMeta]);

  const titleBarMenus: TitleBarMenu[] = useMemo(() => {
    const helpMenuItems: TitleBarMenu['items'] = [
      ...(screen === 'workbench'
        ? [
            {
              kind: 'item' as const,
              id: 'docs',
              label: 'Docs & Help',
              onSelect: () => {
                updateLayout((prev) => ({
                  ...prev,
                  activeMode: 'lab',
                  leftSidebar: {
                    ...prev.leftSidebar,
                    isOpen: true,
                    view: 'docs',
                  },
                }));
              },
            },
          ]
        : []),
      {
        kind: 'item',
        id: 'check-update',
        label: helpUpdateMenu.label,
        disabled: helpUpdateMenu.disabled,
        onSelect: handleCheckForUpdates,
      },
      { kind: 'separator', id: 'help-sep' },
      {
        kind: 'item',
        id: 'version',
        label: '버전 정보',
        onSelect: () => {
          void bridge.showAppVersion?.();
        },
      },
    ];

    return [
      {
        id: 'file',
        label: 'File',
        items: [
          ...(screen === 'workbench'
            ? [
                {
                  kind: 'item' as const,
                  id: 'return-to-home',
                  label: '홈 화면으로',
                  onSelect: () => {
                    void handleReturnToHome();
                  },
                },
                { kind: 'separator' as const, id: 'file-sep' },
              ]
            : []),
          {
            kind: 'item',
            id: 'quit',
            label: '종료',
            onSelect: () => {
              void bridge.quitApp?.();
            },
          },
        ],
      },
      {
        id: 'help',
        label: 'Help',
        items: helpMenuItems,
      },
    ];
  }, [
    bridge,
    handleCheckForUpdates,
    handleReturnToHome,
    helpUpdateMenu.disabled,
    helpUpdateMenu.label,
    screen,
    updateLayout,
  ]);

  if (!layout) {
    return (
      <div className="cc-workbench-root cc-docked-shell" data-testid="workbench-loading" />
    );
  }

  if (screen === 'home') {
    return (
      <div className="cc-workbench-root cc-docked-shell cc-home-shell" data-testid="home-shell">
        <TitleBar title={formatWindowTitle(appVersion)} menus={titleBarMenus} />
        <UpdateBanner
          status={updateStatus}
          dismissed={isUpdateBannerDismissed}
          isInstalling={isInstallingUpdate}
          onRestartAndInstall={handleRestartAndInstall}
          onRetry={handleCheckForUpdates}
          onDismiss={() => setIsUpdateBannerDismissed(true)}
        />
        <HomeScreen
          summary={homeSummary}
          existingSaveNames={saveList.map((s) => s.name)}
          onContinue={() => void handleContinueFromHome()}
          onNewGame={(saveName) => void handleStartNewGameFromHome(saveName)}
          onOpenSaveManager={bridge.listSaves ? openSaveManager : undefined}
          onQuit={() => void bridge.quitApp?.()}
        />
        <SaveManagerModal
          isOpen={isSaveManagerOpen}
          saves={saveList}
          lastActiveSaveId={lastActiveSaveId}
          totalStageCount={homeSummary.totalCount}
          formatCertLabel={formatCertLabel}
          onClose={() => setIsSaveManagerOpen(false)}
          onLoadSave={handleLoadSaveFromManager}
          onRenameSave={handleRenameSaveFromManager}
          onDuplicateSave={handleDuplicateSaveFromManager}
          onDeleteSave={handleDeleteSaveFromManager}
          onExportSaveZip={bridge.exportSaveZip ? handleExportSaveZipFromManager : undefined}
          onImportSaveZip={bridge.importSaveZip ? handleImportSaveZipFromManager : undefined}
        />
      </div>
    );
  }

  return (
    <InlineConceptProvider
      registry={registry}
      activeStageId={activeStageId}
      onOpenConceptHelp={(conceptId) => openConceptHelp(conceptId)}
      onOpenManualSection={handleOpenManualSection}
    >
      <div className="cc-workbench-root cc-docked-shell" data-testid="docked-workbench-shell">
        <TitleBar title={formatWindowTitle(appVersion)} menus={titleBarMenus} />
        {/* Top HUD */}
        <header className="cc-top-hud">
          <nav className="cc-hud-modes" aria-label="Workbench Modes">
            <button
              type="button"
              className={`cc-hud-btn ${layout.activeMode === 'lab' ? 'is-active' : ''}`}
              onClick={() => updateLayout((prev) => ({ ...prev, activeMode: 'lab' }))}
            >
              <WorkbenchIcon name="lab" size={14} />
              <span>Lab &amp; Code</span>
            </button>
            <button
              type="button"
              className={`cc-hud-btn ${
                !buildPipelineUnlocked
                  ? 'is-locked'
                  : layout.activeMode === 'build_pipeline'
                    ? 'is-active'
                    : ''
              }`}
              disabled={!buildPipelineUnlocked}
              data-testid="hud-mode-build-pipeline"
              title={
                buildPipelineUnlocked
                  ? 'Build Pipeline & Artifact Inspector'
                  : '2-2 진입 시 해금됩니다'
              }
              onClick={() =>
                buildPipelineUnlocked &&
                updateLayout((prev) => ({ ...prev, activeMode: 'build_pipeline' }))
              }
            >
              <WorkbenchIcon name={buildPipelineUnlocked ? 'pipeline' : 'lock'} size={14} />
              <span>Build Pipeline</span>
            </button>
            <button
              type="button"
              className={`cc-hud-btn ${layout.activeMode === 'tech_tree' ? 'is-active' : ''}`}
              onClick={() => updateLayout((prev) => ({ ...prev, activeMode: 'tech_tree' }))}
            >
              <WorkbenchIcon name="tech-tree" size={14} />
              <span>Tech Tree &amp; Cert</span>
            </button>
          </nav>

          <div className="cc-hud-right">
            {activeStageId === SPOTLIGHT_STAGE_ID &&
              (!spotlightState.isVisible ||
                spotlightState.phase === 'completed' ||
                spotlightState.currentStepIndex >= SPOTLIGHT_STEPS.length) && (
                <button
                  type="button"
                  className="cc-hud-spotlight-resume-btn"
                  data-testid="spotlight-resume-btn"
                  onClick={() => setSpotlightState((prev) => resumeSpotlightTour(prev))}
                >
                  <WorkbenchIcon name="spotlight" size={14} />
                  <span>스포트라이트 가이드 다시 켜기</span>
                </button>
              )}
            {certifiedBadges.map((ch) => (
              <span key={ch.certId} className="cc-hud-badge is-cert" data-testid={ch.certTestId}>
                {ch.certLabel}
              </span>
            ))}
            {regressedStages.length > 0 ? (
              <button
                type="button"
                className="cc-hud-badge is-warning"
                data-testid="hud-regression-badge"
                onClick={() => updateLayout((prev) => ({ ...prev, activeMode: 'tech_tree' }))}
              >
                회귀 경고: {regressedStages.join(', ')}
              </button>
            ) : (
              latestClearedChapterRegressionLabel && (
                <button
                  type="button"
                  className="cc-hud-badge is-ok"
                  data-testid="hud-regression-badge"
                  onClick={() => updateLayout((prev) => ({ ...prev, activeMode: 'tech_tree' }))}
                >
                  {latestClearedChapterRegressionLabel}
                </button>
              )
            )}

            <div className="cc-hud-panel-toggles" role="group" aria-label="Panel Toggles">
              <button
                type="button"
                className={`cc-hud-toggle-btn ${layout.leftSidebar.isOpen ? 'is-active' : ''}`}
                data-testid="hud-toggle-left"
                aria-pressed={layout.leftSidebar.isOpen}
                title="왼쪽 사이드바 표시 전환"
                onClick={() =>
                  updateLayout((prev) => toggleLeftSidebar(prev, getViewportSize()))
                }
              >
                <WorkbenchIcon name="panel-left" size={14} />
                <span>Left</span>
              </button>
              <button
                type="button"
                className={`cc-hud-toggle-btn ${layout.bottomPanel.isOpen ? 'is-active' : ''}`}
                data-testid="hud-toggle-bottom"
                aria-pressed={layout.bottomPanel.isOpen}
                title="하단 패널 표시 전환"
                onClick={() =>
                  updateLayout((prev) => toggleBottomPanel(prev, getViewportSize()))
                }
              >
                <WorkbenchIcon name="panel-bottom" size={14} />
                <span>Bottom</span>
              </button>
              <button
                type="button"
                className={`cc-hud-toggle-btn ${layout.rightSidebar.isOpen ? 'is-active' : ''}`}
                data-testid="hud-toggle-right"
                aria-pressed={layout.rightSidebar.isOpen}
                title="오른쪽 사이드바(Testbed) 표시 전환"
                onClick={() =>
                  updateLayout((prev) => toggleRightSidebar(prev, getViewportSize()))
                }
              >
                <WorkbenchIcon name="panel-right" size={14} />
                <span>Right</span>
              </button>
            </div>
          </div>
        </header>

        <UpdateBanner
          status={updateStatus}
          dismissed={isUpdateBannerDismissed}
          isInstalling={isInstallingUpdate}
          onRestartAndInstall={handleRestartAndInstall}
          onRetry={handleCheckForUpdates}
          onDismiss={() => setIsUpdateBannerDismissed(true)}
        />

        {/* Main VS Code Docked Body */}
        <div className="cc-docked-body">
          {/* Far-Left Activity Bar */}
          <aside className="cc-activity-bar" aria-label="Activity Bar">
            <button
              type="button"
              className={`cc-activity-btn ${
                layout.leftSidebar.isOpen && layout.leftSidebar.view === 'explorer'
                  ? 'is-active'
                  : ''
              }`}
              data-testid="activity-bar-explorer"
              aria-label="Explorer"
              title="Explorer"
              onClick={() =>
                updateLayout((prev) =>
                  toggleActivityBarView(prev, 'explorer', getViewportSize()),
                )
              }
            >
              <WorkbenchIcon name="explorer" size={18} />
            </button>
            <button
              type="button"
              className={`cc-activity-btn ${
                layout.leftSidebar.isOpen && layout.leftSidebar.view === 'search'
                  ? 'is-active'
                  : ''
              }`}
              data-testid="activity-bar-search"
              aria-label="Search"
              title="Search (Ctrl+Shift+F)"
              onClick={() => {
                const willOpenSearch =
                  !layout.leftSidebar.isOpen || layout.leftSidebar.view !== 'search';
                updateLayout((prev) =>
                  toggleActivityBarView(prev, 'search', getViewportSize()),
                );
                if (willOpenSearch) {
                  setSearchFocusSeq((prev) => prev + 1);
                }
              }}
            >
              <WorkbenchIcon name="search" size={18} />
            </button>
            <button
              type="button"
              className={`cc-activity-btn ${
                layout.leftSidebar.isOpen && layout.leftSidebar.view === 'briefing'
                  ? 'is-active'
                  : ''
              }`}
              data-testid="activity-bar-briefing"
              aria-label="Briefing"
              title="Stage Briefing"
              onClick={() =>
                updateLayout((prev) =>
                  toggleActivityBarView(prev, 'briefing', getViewportSize()),
                )
              }
            >
              <WorkbenchIcon name="briefing" size={18} />
            </button>
            <button
              type="button"
              className={`cc-activity-btn ${
                layout.leftSidebar.isOpen && layout.leftSidebar.view === 'docs'
                  ? 'is-active'
                  : ''
              }`}
              data-testid="activity-bar-docs"
              aria-label="Docs & Help"
              title="Docs & Help"
              onClick={() =>
                updateLayout((prev) => toggleActivityBarView(prev, 'docs', getViewportSize()))
              }
            >
              <WorkbenchIcon name="docs" size={18} />
            </button>
          </aside>

          {/* Left Sidebar */}
          {layout.leftSidebar.isOpen && (
            <>
              <aside
                className="cc-left-sidebar"
                data-testid="left-sidebar"
                style={{ width: `${layout.leftSidebar.width}px` }}
              >
                {layout.leftSidebar.view === 'explorer' && (
                  <ExplorerSidebar
                    filePaths={filePaths}
                    activeFilePath={activeFilePath}
                    dirtyPaths={dirtyPaths}
                    diagnostics={diagnostics}
                    buildStage4Active={buildStage4Active}
                    onSelectFile={handleSelectFile}
                    onCreateFile={handleCreateFile}
                    onRenameFile={handleRenameFile}
                    onDeleteFile={handleDeleteFile}
                    onRenameFolder={handleRenameFolder}
                    onDeleteFolder={handleDeleteFolder}
                    onMoveExplorerItem={handleMoveExplorerItem}
                  />
                )}
                {layout.leftSidebar.view === 'search' && (
                  <SearchSidebar
                    playerFiles={playerFiles}
                    focusRequestSeq={searchFocusSeq}
                    onSelectMatch={handleSelectSearchMatch}
                  />
                )}
                {layout.leftSidebar.view === 'briefing' && activeStage && (
                  <MissionBriefingPanel
                    key={activeStage.id}
                    stage={activeStage}
                    isCleared={stageProgress[activeStageId]?.status === 'cleared'}
                    onOpenManualSection={handleOpenManualSection}
                    onOpenStageConcepts={() => openConceptHelp(undefined, 'stage')}
                  />
                )}
                {layout.leftSidebar.view === 'docs' && (
                  <FloatingDatasheet
                    registry={registry}
                    activeStageId={activeStageId}
                    activeTab={manualTab}
                    activeSectionId={manualSectionId}
                    conceptFilter={conceptFilter}
                    activeConceptId={activeConceptId}
                    onSelectTab={selectManualTab}
                    onSelectSection={handleOpenManualSection}
                    onSelectConceptFilter={setConceptFilter}
                    onSelectConcept={(conceptId) => openConceptHelp(conceptId)}
                  />
                )}
              </aside>
              {renderSidebarSash('left', layout.leftSidebar.width, LEFT_SIDEBAR_DEFAULT_WIDTH)}
            </>
          )}

          {/* Center Workspace (Editor + Bottom Panel) */}
          <main
            className={`cc-center-workspace ${layout.bottomPanel.isOpen && layout.bottomPanel.isMaximized ? 'is-bottom-maximized' : ''}`}
            data-testid="center-workspace"
          >
            <PaneWorkspace
              editorLayout={layout.editor}
              playerFiles={playerFiles}
              dirtyPaths={dirtyPaths}
              registry={registry}
              activeStageId={activeStageId}
              simStatus={simSnapshot.status}
              displayedSnapshot={displayedSnapshot}
              isSnapshotCursorActive={cursorSnapshot !== null}
              breakpoints={breakpoints}
              jumpToLocation={jumpToLocation}
              onUpdateLayout={updateLayout}
              onCodeChange={updateFileContent}
              onToggleBreakpoint={handleToggleBreakpoint}
              onDebugContinue={handleDebugContinue}
              onDebugStepOver={handleDebugStepOver}
              onDebugStepInto={handleDebugStepInto}
              onDebugStepInstruction={handleDebugStepInstruction}
              onOpenManualSection={handleOpenManualSection}
              onPopOutTab={handlePopOutTab}
              onGoToDefinition={handleGoToDefinition}
              onFindReferences={handleFindReferences}
              getHoverLinkRange={handleGetHoverLinkRange}
              getSymbolHoverInfo={handleGetSymbolHoverInfo}
              getCompletions={handleGetCompletions}
              diagnostics={diagnostics}
              referencesPeek={referencesPeek}
              onSelectReference={handleSelectReference}
              onCloseReferencesPeek={() => setReferencesPeek(null)}
              onCursorChange={handleEditorCursorChange}
              onNavigateBack={() => stepNavigationHistory('back')}
              onNavigateForward={() => stepNavigationHistory('forward')}
            />

            {layout.bottomPanel.isOpen && (
              <>
                {!layout.bottomPanel.isMaximized && (
                  <ResizeSash
                    orientation="horizontal"
                    ariaLabel="Resize bottom panel"
                    testId="bottom-panel-sash"
                    onDragStart={() => {
                      bottomStartHeightRef.current = layout.bottomPanel.height;
                    }}
                    onDrag={(_event, immediate, delta) => commitBottomResize(delta.y, immediate)}
                    onDoubleClick={() =>
                      updateLayout((prev) =>
                        setBottomPanelHeight(prev, BOTTOM_PANEL_DEFAULT_HEIGHT, getViewportSize()),
                      )
                    }
                  />
                )}
                <section
                  className={`cc-bottom-panel ${layout.bottomPanel.isMaximized ? 'is-maximized' : ''}`}
                  data-testid="bottom-panel"
                  data-maximized={String(layout.bottomPanel.isMaximized)}
                  style={
                    layout.bottomPanel.isMaximized
                      ? undefined
                      : { height: `${layout.bottomPanel.height}px` }
                  }
                >
                  <DiagnosticsDrawer
                    isOpen
                    isMaximized={layout.bottomPanel.isMaximized}
                    isSplitWatchOpen={layout.bottomPanel.isSplitWatchOpen}
                    splitRatio={layout.bottomPanel.splitRatio}
                    activeTab={toDrawerTab(layout.bottomPanel.activeTab, isScopeUnlocked)}
                    diagnostics={diagnostics}
                    rawLog={rawLog}
                    preprocessedSource={preprocessedSource}
                    scopeUnlocked={isScopeUnlocked}
                    isScopePoppedOut={isScopePoppedOut}
                    onPopOutScope={handlePopOutScope}
                    onFocusPoppedScope={handlePopOutScope}
                    scopePanelSlot={
                      <OscilloscopePanel
                        stageId={activeStageId}
                        simStatus={simSnapshot.status}
                        frames={scopeFrames}
                        cursorSnapshot={cursorSnapshot}
                        onSelectSnapshotCycle={(cycle) =>
                          simClientRef.current?.querySnapshotAtCycle(cycle)
                        }
                      />
                    }
                    watchPanelSlot={<DebugWatchPanel snapshot={displayedSnapshot} />}
                    uartMonitorUnlocked={
                      stageProgress['1-4']?.status === 'cleared' ||
                      stageProgress['1-4']?.status === 'needs_reverify'
                    }
                    uartLog={uartLog}
                    onClearUartLog={() => setUartLog('')}
                    onSelectTab={(tab) => openBottomTab(tab)}
                    onToggleSplitWatch={() =>
                      updateLayout((prev) =>
                        toggleBottomPanelSplitWatch(prev, getViewportSize(), { isScopeUnlocked }),
                      )
                    }
                    onChangeSplitRatio={(ratio, commit) =>
                      updateLayout(
                        (prev) => setBottomPanelSplitRatio(prev, ratio, getViewportSize()),
                        commit,
                      )
                    }
                    onToggleMaximize={() =>
                      updateLayout((prev) => toggleBottomPanelMaximize(prev, getViewportSize()))
                    }
                    onClose={() =>
                      updateLayout((prev) => ({
                        ...prev,
                        bottomPanel: { ...prev.bottomPanel, isOpen: false },
                      }))
                    }
                    onSelectDiagnostic={handleSelectDiagnostic}
                    onApplyQuickFix={handleApplyQuickFix}
                    onOpenManualSection={handleOpenManualSection}
                  />
                </section>
              </>
            )}
          </main>

          {/* Right Sidebar (Testbed 100%) or Collapsed Edge Tab */}
          {layout.rightSidebar.isOpen ? (
            <>
              {renderSidebarSash('right', layout.rightSidebar.width, RIGHT_SIDEBAR_DEFAULT_WIDTH)}
              <aside
                className="cc-right-sidebar"
                data-testid="right-sidebar"
                style={{ width: `${layout.rightSidebar.width}px` }}
              >
                <TestbedStage
                  stageId={activeStageId}
                  snapshot={displayedSnapshot}
                  isSnapshotCursorActive={cursorSnapshot !== null}
                  speed={simSpeed}
                  isBuilding={isBuilding}
                  isVerifying={isVerifying}
                  onRun={() => void handleSandboxRun()}
                  onPause={handleSandboxPause}
                  onReset={handleSandboxReset}
                  onVerify={() => void handleVerify()}
                  onChangeSpeed={handleChangeSpeed}
                  onToggleAux={handleToggleAux}
                  onCollapse={() =>
                    updateLayout((prev) => toggleRightSidebar(prev, getViewportSize()))
                  }
                  onSetCpVoltage={(mv) => simClientRef.current?.setCpVoltageMv(mv)}
                  onSetPpVoltage={(mv) => simClientRef.current?.setPpVoltageMv(mv)}
                  onSetDiodeShort={(shorted) => simClientRef.current?.setDiodeShort(shorted)}
                  onInjectCpGlitch={(mv, durationCycles) =>
                    simClientRef.current?.injectCpGlitch(mv, durationCycles)
                  }
                  onSetRcdTrip={(tripped) => simClientRef.current?.setRcdTrip(tripped)}
                  onSetRelayWelded={(welded) => simClientRef.current?.setRelayWelded(welded)}
                  onSetCurrentMa={(ma) => simClientRef.current?.setCurrentMa(ma)}
                  onSetTempC={(tempC) => simClientRef.current?.setTempC(tempC)}
                  verifyFeedback={verifyFeedback}
                  recommendedNextStage={recommendedNextStage}
                  onNavigateToStage={handleSelectStage}
                  onOpenTechTree={() =>
                    updateLayout((prev) => ({ ...prev, activeMode: 'tech_tree' }))
                  }
                  onOpenDiagnostics={() => openBottomTab('diag')}
                  onDismissVerifyFeedback={() =>
                    setVerifyFeedback((prev) => dismissVerifyFeedbackInline(prev))
                  }
                />
              </aside>
            </>
          ) : (
            <button
              type="button"
              className="cc-right-edge-tab"
              data-testid="right-sidebar-edge-tab"
              aria-label="Restore Testbed"
              title="Testbed 열기"
              onClick={() =>
                updateLayout((prev) => toggleRightSidebar(prev, getViewportSize()))
              }
            >
              Testbed
            </button>
          )}
        </div>

        {/* Bottom Status Bar */}
        <StatusBar
          stageId={activeStageId}
          simStatus={simSnapshot.status}
          diagnosticCount={diagnostics.length}
          memoryUsage={memoryUsage}
          onClickDiagnostics={() => openBottomTab('diag')}
          updateStatus={updateStatus}
        />

        {/* [2. Build Pipeline] Glass Overlay */}
        {layout.activeMode === 'build_pipeline' && buildPipelineUnlocked && (
          <BuildPipelineOverlay
            availableSources={availableSources}
            buildConfig={buildConfig}
            lastBuild={lastBuildSuccess}
            isBuilding={isBuilding}
            o2Unlocked={o2Unlocked}
            buildStage4Active={buildStage4Active}
            makefileContent={playerFiles.find((f) => f.path === 'Makefile')?.content}
            onChangeBuildConfig={(nextConfig) =>
              commitWorkspaceMutation(playerFiles, nextConfig, (prev) => prev)
            }
            onBuild={() => void handleBuild()}
            onReturnToLab={() => updateLayout((prev) => ({ ...prev, activeMode: 'lab' }))}
          />
        )}

        {/* [3. Tech Tree & Cert] 5-Chapter Overview */}
        {layout.activeMode === 'tech_tree' && (
          <TechTreeOverlay
            tree={techTree}
            activeStageId={activeStageId}
            playableStageIds={playableStageIds}
            playerFiles={playerFiles}
            milestoneSnapshots={milestoneSnapshots}
            onSelectStage={handleSelectStage}
            onRestoreSnapshotFiles={(certId, selectedPaths) => {
              const snap = milestoneSnapshots[certId];
              if (!snap) return;
              const restored = restoreSnapshotFiles(playerFiles, snap, selectedPaths);
              commitWorkspaceMutation(restored, buildConfig, (prev) => prev);
            }}
            onExportZip={() => {
              const now = new Date().toISOString();
              const zipBytes = exportSaveV4Zip({
                manifest: {
                  id: activeSaveId ?? DEFAULT_SAVE_ID,
                  name: activeSaveName ?? DEFAULT_SAVE_NAME,
                  createdAt: now,
                  updatedAt: now,
                  activeStageId: layout.activeStageId ?? activeStageId,
                  stageProgress,
                  workbenchLayout: layout,
                  domains: {
                    firmware: {
                      schemaVersion: 1,
                      buildConfig,
                    },
                  },
                },
                playerFiles,
                milestoneSnapshots,
              });
              downloadZipBlob(
                zipBytes,
                formatSaveZipFileName(activeSaveName, 'charge-craft-backup'),
              );
            }}
            onImportZip={async (zipBytes, mode) => {
              if (bridge.importSaveZip) {
                clearPendingSaveTimer();
                const imported = await bridge.importSaveZip({
                  zipBytes,
                  mode,
                  targetSaveId: mode === 'overwrite' ? (activeSaveId ?? undefined) : undefined,
                  viewport: getViewportSize(),
                });
                resetTransientSessionState();
                const nextLayout = {
                  ...imported.layout,
                  activeMode: 'tech_tree' as const,
                };
                applyWorkspaceSnapshot({ ...imported, layout: nextLayout }, imported.buildConfig);
                syncActiveSaveMeta(imported);
                await refreshSaveList();
                return;
              }

              const imported = await importDockedWorkspaceZip(zipBytes, {
                viewport: getViewportSize(),
                overlayFiles: SYSTEM_OVERLAY_FILES,
                stageScenarioRevs: registry.getAllScenarioRevs(),
              });
              const importedFiles = imported.vfs.getPlayerFiles();
              elfDirtyRef.current = true;
              cachedMainObjectRef.current = null;
              setPlayerFiles(importedFiles);
              setLayout({ ...imported.layout, activeMode: 'tech_tree' });
              setStageProgress(imported.stageProgress);
              setMilestoneSnapshots(imported.milestoneSnapshots);
              setBuildConfig(imported.buildConfig);
              setStageGoalDialogState(INITIAL_STAGE_GOAL_DIALOG_STATE);
              await bridge.saveWorkspace({
                playerFiles: importedFiles,
                layout: { ...imported.layout, activeMode: 'tech_tree' },
                stageProgress: imported.stageProgress,
                milestoneSnapshots: imported.milestoneSnapshots,
                buildConfig: imported.buildConfig,
              });
            }}
            onReturnToLab={() => updateLayout((prev) => ({ ...prev, activeMode: 'lab' }))}
            onReturnToHome={() => {
              void handleReturnToHome();
            }}
          />
        )}

        {isDirtyUpdateConfirmOpen && (
          <div
            className="cc-explorer-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="미저장 파일 확인"
            data-testid="update-dirty-confirm-modal"
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setIsDirtyUpdateConfirmOpen(false);
              }
            }}
          >
            <div className="cc-explorer-modal">
              <h3 className="cc-explorer-modal-title">미저장 파일 확인</h3>
              <p className="cc-explorer-modal-message">
                저장되지 않은 파일 {dirtyPaths.size}개({Array.from(dirtyPaths).join(', ')})가 있습니다. 지금 재시작하여 업데이트를 설치하시겠습니까?
              </p>
              <div className="cc-explorer-modal-actions">
                <button
                  type="button"
                  className="cc-tree-mini-btn"
                  data-testid="update-dirty-cancel-btn"
                  onClick={() => setIsDirtyUpdateConfirmOpen(false)}
                  autoFocus
                >
                  취소
                </button>
                <button
                  type="button"
                  className="cc-tree-mini-btn cc-tree-danger-btn"
                  data-testid="update-dirty-confirm-btn"
                  onClick={handleConfirmDirtyRestartAndInstall}
                >
                  재시작하여 설치
                </button>
              </div>
            </div>
          </div>
        )}
        <VerifyClearModal
          feedback={verifyFeedback}
          stageTitle={activeStage?.title ?? activeStageId}
          recommendedNextStage={recommendedNextStage}
          onClose={() => setVerifyFeedback((prev) => dismissVerifyFeedbackModal(prev))}
          onNavigateToStage={handleSelectStage}
          onOpenTechTree={() => {
            setVerifyFeedback((prev) => dismissVerifyFeedbackModal(prev));
            updateLayout((prev) => ({ ...prev, activeMode: 'tech_tree' }));
          }}
        />
        {layout.activeMode === 'lab' && !verifyFeedback?.isModalOpen && (
          <StageGoalDialog
            isOpen={stageGoalDialogState.isOpen}
            stage={
              stageGoalDialogState.stageId
                ? (registry.getStage(stageGoalDialogState.stageId) ?? null)
                : null
            }
            isCleared={
              stageGoalDialogState.stageId !== null &&
              stageProgress[stageGoalDialogState.stageId]?.status === 'cleared'
            }
            onClose={() => setStageGoalDialogState((prev) => closeStageGoalDialog(prev))}
          />
        )}
        {layout.activeMode === 'lab' &&
          activeStageId === SPOTLIGHT_STAGE_ID &&
          spotlightState.isVisible &&
          spotlightState.phase !== 'completed' &&
          spotlightState.currentStepIndex < SPOTLIGHT_STEPS.length && (
            <SpotlightOverlay
              state={spotlightState}
              isEditorSplit={layout.editor.secondaryPane !== null}
              onToggleEditorSplit={handleToggleSpotlightEditorSplit}
              onStart={() => setSpotlightState((prev) => startSpotlightSteps(prev))}
              onPrev={() => setSpotlightState((prev) => goToPreviousSpotlightStep(prev))}
              onNext={() => {
                const currentStepId =
                  spotlightState.phase === 'steps'
                    ? SPOTLIGHT_STEPS[spotlightState.currentStepIndex]?.id
                    : undefined;
                setSpotlightState((prev) => advanceSpotlightStep(prev, currentStepId));
                if (currentStepId === 'inspect-gpio-pin1') {
                  updateLayout((prev) =>
                    openEditorTab(
                      prev,
                      { kind: 'file', path: 'src/main.c' },
                      getViewportSize(),
                      'primary',
                    ),
                  );
                }
              }}
              onHide={() => setSpotlightState((prev) => hideSpotlightTour(prev))}
            />
          )}
      </div>
    </InlineConceptProvider>
  );
}
