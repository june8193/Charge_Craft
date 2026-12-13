import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { WorkbenchIcon } from './WorkbenchIcons';
import type { BuildSuccessResult } from '../../core/build/BuildEngine';
import type { BuildDiagnostic, DiagnosticQuickFix } from '../../core/build/DiagnosticsParser';
import type { MemoryUsageSummary } from '../../core/build/ElfParser';
import {
  CurriculumRegistry,
  DEFAULT_STAGE_ID,
  getAllRegressionStageIds,
  getCertStageMetas,
  getStageCapabilities,
} from '../../core/curriculum/CurriculumRegistry';
import { getStagePolicy } from '../../core/curriculum/stagePolicyCatalog';
import type {
  CanFrameLogEntry,
  PlcFrameLogEntry,
  SimulationSnapshot,
} from '../../core/simulation/SimulationSession';
import {
  BOTTOM_PANEL_DEFAULT_HEIGHT,
  LEFT_SIDEBAR_DEFAULT_WIDTH,
  RIGHT_SIDEBAR_DEFAULT_WIDTH,
  closeEditorTab,
  getActiveFilePathFromDockedLayout,
  mergeEditorPanesSelectingTab,
  openEditorTab,
  openLeftSidebarView,
  openSideBySideEditorTabs,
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
} from '../../core/persistence/DockedWorkbenchLayout';
import { WorkspaceCampaignSession } from '../../core/session/WorkspaceCampaignSession';
import { downloadZipBlob } from './zipDownload';
import {
  unpackAnalogScopeBuffer,
  unpackScopeBuffer,
} from '../../core/simulation/OscilloscopeTrace';
import { isPublicSystemHeaderPath } from '../../core/starter/systemOverlay';
import {
  formatAuxiliaryResourceKey,
  type AppUpdateStatus,
  type AuxiliaryJumpLocation,
  type AuxiliarySyncState,
  type WorkspaceBridgeApi,
} from '../../main/ipcContract';
import { SimulationClient } from '../simulation/SimulationClient';
import { type EditorJumpLocation } from './CodeMirrorEditor';
import { PaneWorkspace } from './PaneWorkspace';
import { useCWorkspaceIntelligence } from './useCWorkspaceIntelligence';
import { DiagnosticsDrawer, type DrawerTab } from './DiagnosticsDrawer';
import { DebugWatchPanel } from './DebugWatchPanel';
import { OscilloscopePanel, type ScopeWaveformFrame } from './OscilloscopePanel';
import { ResizeSash } from './ResizeSash';
import { getViewportSize } from './viewport';
import { ExplorerSidebar } from './ExplorerSidebar';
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
import { formatCertLabel, useSaveManager } from './useSaveManager';
import { TestbedStage } from './TestbedStage';
import { VerifyClearModal } from './VerifyClearModal';
import { recommendNextStage } from './verifyFeedbackModel';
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
import type { NavigationLocation } from '../../core/editor/NavigationHistory';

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
  const registry = useMemo(() => new CurriculumRegistry(), []);
  const playableStageIds = useMemo(() => new Set(registry.getPlayableStageIds()), [registry]);

  const [isBuilding, setIsBuilding] = useState(false);
  const [memoryUsage, setMemoryUsage] = useState<MemoryUsageSummary | null>(null);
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
  const [canFrames, setCanFrames] = useState<CanFrameLogEntry[]>([]);
  const [plcFrames, setPlcFrames] = useState<PlcFrameLogEntry[]>([]);
  const [simSpeed, setSimSpeed] = useState(1);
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

  const simClientRef = useRef<SimulationClient | null>(null);
  if (simClientRef.current === null) {
    simClientRef.current = new SimulationClient();
  }

  const sessionRef = useRef<WorkspaceCampaignSession | null>(null);
  if (sessionRef.current === null) {
    sessionRef.current = new WorkspaceCampaignSession({
      persistence: bridge,
      build: {
        buildProject: (files, stageId, config) => bridge.buildProject(files, stageId, config),
        buildVerify: async (files, stageId, config, options) => {
          const res = await bridge.buildVerify(files, stageId, config, options);
          setRawLog(res.rawLog);
          return res;
        },
        onBuildVerifyProgress: (listener) => bridge.onBuildVerifyProgress(listener),
      },
      simulation: simClientRef.current,
      getViewport: getViewportSize,
      onVerifyScenarioSnapshot: (snap) => setSimSnapshot(snap),
    });
  }
  const session = sessionRef.current;
  const subscribeSession = useCallback(
    (listener: () => void) => session.subscribe(listener),
    [session],
  );
  const getSessionSnapshot = useCallback(() => session.getSnapshot(), [session]);
  const sessionSnapshot = useSyncExternalStore(subscribeSession, getSessionSnapshot);

  const {
    activeSaveId,
    activeSaveName,
    hasSavedWorkspace,
    playerFiles,
    emptyFolders,
    layout,
    activeStageId,
    stageProgress,
    milestoneSnapshots,
    buildConfig,
    breakpoints,
    dirtyPaths,
    isVerifying,
    diagnostics,
    verifyFeedback,
  } = sessionSnapshot;

  const stageCapabilities = useMemo(
    () => registry.getStageCapabilities({ activeStageId, stageProgress }),
    [activeStageId, registry, stageProgress],
  );
  const isScopeUnlocked = stageCapabilities.oscilloscopeUnlocked;
  const recommendedNextStage = useMemo(
    () =>
      verifyFeedback?.outcome === 'pass'
        ? recommendNextStage(activeStageId, stageProgress, registry)
        : null,
    [activeStageId, registry, stageProgress, verifyFeedback?.outcome],
  );

  useEffect(() => {
    if (layout && layout.activeMode !== 'lab') {
      setStageGoalDialogState((prev) => closeStageGoalDialog(prev));
    }
  }, [layout?.activeMode]);

  const lastFaultCycleRef = useRef<number | null>(null);
  const sidebarStartWidthRef = useRef<Record<'left' | 'right', number>>({
    left: LEFT_SIDEBAR_DEFAULT_WIDTH,
    right: RIGHT_SIDEBAR_DEFAULT_WIDTH,
  });
  const bottomStartHeightRef = useRef(BOTTOM_PANEL_DEFAULT_HEIGHT);

  useEffect(() => {
    return () => {
      session.dispose();
      sessionRef.current = null;
    };
  }, [session]);

  const resetSimulationTelemetry = useCallback(() => {
    lastFaultCycleRef.current = null;
    setCursorSnapshot(null);
    setScopeFrames([]);
    setUartLog('');
    setCanFrames([]);
    setPlcFrames([]);
  }, []);

  const resetSimulationSession = useCallback(() => {
    resetSimulationTelemetry();
    setSimSnapshot(INITIAL_SIM_SNAPSHOT);
    simClientRef.current?.reset();
  }, [resetSimulationTelemetry]);

  const resetSimulationAndFeedbackState = useCallback(() => {
    resetSimulationSession();
    session.invalidateVerifyRun({ clearFeedback: true });
    setStageGoalDialogState(INITIAL_STAGE_GOAL_DIALOG_STATE);
  }, [resetSimulationSession, session]);

  const resetTransientUiState = useCallback(() => {
    setIsBuilding(false);
    setMemoryUsage(null);
    setRawLog('');
    setPreprocessedSource(null);
    setLastBuildSuccess(null);
    setJumpToLocation(null);
    setSimSpeed(1);
    simClientRef.current?.setBreakpoints([]);
    resetNavigationStateRef.current();
    cursorLocationsRef.current.clear();
    resetSimulationAndFeedbackState();
  }, [resetSimulationAndFeedbackState]);

  const handleRenameActiveSave = useCallback(
    (name: string) => {
      session.setActiveSaveName(name);
    },
    [session],
  );

  const handleDeleteActiveSave = useCallback(
    (hasOkSave: boolean) => {
      session.clearActiveSaveMeta(hasOkSave);
    },
    [session],
  );

  const {
    saveList,
    lastActiveSaveId,
    isSaveManagerOpen,
    setIsSaveManagerOpen,
    recentOkSave,
    refreshSaveList,
    openSaveManager,
    renameSaveFromManager: handleRenameSaveFromManager,
    duplicateSaveFromManager: handleDuplicateSaveFromManager,
    deleteSaveFromManager: handleDeleteSaveFromManager,
    exportSaveZipFromManager: handleExportSaveZipFromManager,
    importSaveZipFromManager: handleImportSaveZipFromManager,
  } = useSaveManager({
    bridge,
    activeSaveId,
    onRenameActiveSave: handleRenameActiveSave,
    onDeleteActiveSave: handleDeleteActiveSave,
  });

  useEffect(() => {
    let active = true;
    void bridge.getAppVersion().then((ver) => {
      if (active && ver) {
        setAppVersion(ver);
      }
    });
    void bridge.getUpdateStatus().then((status) => {
      if (active && status) {
        setUpdateStatus(status);
      }
    });
    const unsub = bridge.onUpdateStatus((nextStatus) => {
      setUpdateStatus(nextStatus);
      setIsUpdateBannerDismissed(false);
      if (nextStatus.state !== 'downloaded') {
        setIsInstallingUpdate(false);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [bridge]);

  const handleCheckForUpdates = useCallback(() => {
    setIsUpdateBannerDismissed(false);
    if (updateStatus.state === 'downloaded') {
      return;
    }
    void bridge.checkForUpdates();
  }, [bridge, updateStatus.state]);

  const triggerQuitAndInstall = useCallback(async () => {
    if (isInstallingUpdate) {
      return;
    }
    setIsInstallingUpdate(true);
    try {
      const accepted = await bridge.quitAndInstallUpdate();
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
    void session.flushPendingSave();
    void triggerQuitAndInstall();
  }, [session, triggerQuitAndInstall]);

  const updateLayout = useCallback(
    (
      updater: (prev: DockedWorkbenchLayout) => DockedWorkbenchLayout,
      immediate = true,
    ) => {
      session.updateLayout(updater, { immediate });
    },
    [session],
  );

  const openBottomTab = useCallback(
    (tab: BottomPanelTab) => {
      session.updateLayout((prev) =>
        selectBottomPanelTab(prev, tab, getViewportSize(), {
          isScopeUnlocked: getStageCapabilities({
            activeStageId: prev.activeStageId ?? DEFAULT_STAGE_ID,
            stageProgress: session.getSnapshot().stageProgress,
          }).oscilloscopeUnlocked,
        }),
      );
    },
    [session],
  );

  useEffect(() => {
    const client = simClientRef.current!;
    const unsubscribe = client.subscribe((snapshot, delta) => {
      setSimSnapshot(snapshot);
      if (delta.uartTxText) {
        setUartLog((prev) => prev + delta.uartTxText);
      }
      if (delta.canFrames && delta.canFrames.length > 0) {
        setCanFrames((prev) => [...prev, ...delta.canFrames!].slice(-512));
      }
      if (delta.plcFrames && delta.plcFrames.length > 0) {
        setPlcFrames((prev) => [...prev, ...delta.plcFrames!].slice(-512));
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
        session.updateLayout((prev) => ({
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
        session.setDiagnostics([faultDiag]);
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

    const unsubCursor = client.subscribeSnapshotCursor((snap) => {
      setCursorSnapshot(snap);
    });

    return () => {
      unsubscribe();
      unsubCursor();
      client.dispose();
    };
  }, [openBottomTab, session]);

  useEffect(() => {
    let active = true;
    void session.loadWorkspace().then((loaded) => {
      if (!active) {
        return;
      }
      const isStage01Cleared = loaded.stageProgress[SPOTLIGHT_STAGE_ID]?.status === 'cleared';
      setSpotlightState(createInitialSpotlightState(loaded.activeStageId, isStage01Cleared));
      void refreshSaveList();
    });

    return () => {
      active = false;
    };
  }, [refreshSaveList, session]);

  useEffect(() => {
    const handleResize = () => {
      session.updateLayout((prev) => prev, { immediate: false });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [session]);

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
      const res = session.updateFileContent(targetPath, nextCode);
      if (!res.ok) {
        return;
      }
      if (
        session.getSnapshot().activeStageId === SPOTLIGHT_STAGE_ID &&
        targetPath === 'src/main.c' &&
        hasStage01Pin1Code(nextCode)
      ) {
        setSpotlightState((prev) => advanceSpotlightStep(prev, 'write-pin1-code'));
      }
    },
    [session],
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
      const res = session.createFile(rawPath);
      return res.ok ? null : res.error;
    },
    [session],
  );

  const handleCreateFolder = useCallback(
    (rawInput: string, targetFolder: string) => session.createFolder(rawInput, targetFolder),
    [session],
  );

  const handleRenameFile = useCallback(
    (oldPath: string, rawNewPath: string): string | null => {
      const res = session.renameFile(oldPath, rawNewPath);
      return res.ok ? null : res.error;
    },
    [session],
  );

  const handleDeleteFile = useCallback(
    (targetPath: string) => {
      session.deleteFile(targetPath);
    },
    [session],
  );

  const handleRenameFolder = useCallback(
    (oldFolderPath: string, newFolderName: string) =>
      session.renameFolder(oldFolderPath, newFolderName),
    [session],
  );

  const handleMoveExplorerItem = useCallback(
    (sourceKind: 'file' | 'folder', sourcePath: string, targetFolderPath: string) =>
      session.moveExplorerItem(sourceKind, sourcePath, targetFolderPath),
    [session],
  );

  const handleDeleteFolder = useCallback(
    (folderPath: string) => session.deleteFolder(folderPath),
    [session],
  );

  const filePaths = useMemo(
    () => playerFiles.map((f) => f.path).sort((a, b) => a.localeCompare(b)),
    [playerFiles],
  );

  const handleBuild = useCallback(async (): Promise<boolean> => {
    setIsBuilding(true);
    try {
      const result = await session.buildActiveStage();
      setRawLog(result.rawLog);
      if (result.ok) {
        setLastBuildSuccess(result);
        setMemoryUsage(result.elf.memoryUsage);
        setPreprocessedSource(result.preprocessedSource);
        const buildWarnings = result.diagnostics ?? [];
        session.updateLayout((prev) =>
          buildWarnings.length === 0 &&
          prev.bottomPanel.activeTab === 'diag' &&
          !prev.bottomPanel.isSplitWatchOpen
            ? { ...prev, bottomPanel: { ...prev.bottomPanel, isOpen: false } }
            : prev,
        );
        resetSimulationTelemetry();
        simClientRef.current?.loadElf(result.elf);
        const activeStageId = session.getSnapshot().activeStageId;
        const isEvccInletStage =
          getStagePolicy(activeStageId).rank >= getStagePolicy('3-2').rank;
        const isVehicleCanStage =
          getStageCapabilities({ activeStageId, stageProgress: session.getSnapshot().stageProgress }).canMonitorUnlocked;
        const stageCapabilities = getStageCapabilities({
          activeStageId,
          stageProgress: session.getSnapshot().stageProgress,
        });
        const isSeccSlacStage = stageCapabilities.seccSlacControlsUnlocked;
        const isSeccSdpStage = stageCapabilities.seccSdpEnabled;
        const isSeccV2gStage = stageCapabilities.seccV2gControlsUnlocked;
        simClientRef.current?.setEvccInletMode(isEvccInletStage);
        simClientRef.current?.setVehicleCanBusEnabled(isVehicleCanStage);
        simClientRef.current?.setSeccSlacEnabled(isSeccSlacStage);
        simClientRef.current?.setSeccSdpEnabled(isSeccSdpStage);
        simClientRef.current?.setSeccV2gEnabled(isSeccV2gStage);
        if (isEvccInletStage) {
          simClientRef.current?.setCpVoltageMv(9000);
          simClientRef.current?.setEvseCpPwmDutyPermille(533);
        }
        simClientRef.current?.setBreakpoints([...session.getSnapshot().breakpoints]);
        return true;
      }
      setLastBuildSuccess(null);
      setMemoryUsage(null);
      setPreprocessedSource(null);
      openBottomTab('diag');
      return false;
    } finally {
      setIsBuilding(false);
    }
  }, [openBottomTab, session]);

  const handleSandboxRun = useCallback(async () => {
    setCursorSnapshot(null);
    if (session.getSnapshot().elfDirty || simSnapshot.status === 'idle') {
      const built = await handleBuild();
      if (!built) {
        return;
      }
    } else if (simSnapshot.status === 'fault' || simSnapshot.status === 'halted') {
      resetSimulationTelemetry();
      simClientRef.current?.reset();
    }
    simClientRef.current?.run();
    if (session.getSnapshot().activeStageId === SPOTLIGHT_STAGE_ID) {
      setSpotlightState((prev) => advanceSpotlightStep(prev, 'run-sandbox'));
    }
  }, [handleBuild, session, simSnapshot.status]);

  const handleSandboxPause = useCallback(() => {
    simClientRef.current?.pause();
  }, []);

  const handleSandboxReset = useCallback(() => {
    session.invalidateVerifyRun();
    resetSimulationTelemetry();
    simClientRef.current?.reset();
  }, [resetSimulationTelemetry, session]);

  const handleVerify = useCallback(async () => {
    setStageGoalDialogState((prev) => closeStageGoalDialog(prev));
    setCursorSnapshot(null);
    setScopeFrames([]);
    lastFaultCycleRef.current = null;
    const outcome = await session.verifyActiveStage();
    if (outcome?.status === 'build_error') {
      openBottomTab('diag');
    } else if (outcome?.status === 'failed' && outcome.result.failureDiagnostic) {
      openBottomTab('diag');
      if (outcome.result.failureDiagnostic.line) {
        setJumpToLocation((prev) => ({
          line: outcome.result.failureDiagnostic!.line!,
          column: outcome.result.failureDiagnostic!.column,
          seq: (prev?.seq ?? 0) + 1,
        }));
      }
    } else if (outcome?.status === 'passed' && outcome.result.stageId === SPOTLIGHT_STAGE_ID) {
      setSpotlightState((prev) => completeSpotlightTour(prev));
    }
  }, [openBottomTab, session]);

  const handleChangeSpeed = useCallback((nextSpeed: number) => {
    setSimSpeed(nextSpeed);
    simClientRef.current?.setSpeed(nextSpeed);
  }, []);

  const handleToggleAux = useCallback(() => {
    simClientRef.current?.setAuxInput(!simSnapshot.auxInputOn);
  }, [simSnapshot.auxInputOn]);

  const handleToggleBreakpoint = useCallback(
    (targetPath: string, line: number) => {
      session.toggleBreakpoint(targetPath, line);
      simClientRef.current?.setBreakpoints([...session.getSnapshot().breakpoints]);
    },
    [session],
  );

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

  const [auxJumpToLocation, setAuxJumpToLocation] = useState<AuxiliaryJumpLocation | null>(null);
  const navigateWithHistoryRef = useRef<
    (target: NavigationLocation, originOverride?: NavigationLocation | null) => void
  >(() => {});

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
      includeDirs: buildConfig.includeDirs,
      diagnostics,
      auxJumpToLocation,
    }),
    [
      activeStageId,
      auxJumpToLocation,
      breakpoints,
      buildConfig.includeDirs,
      cursorSnapshot,
      diagnostics,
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
      bridge.syncAuxiliaryState(buildAuxSyncState());
    }
  }, [bridge, buildAuxSyncState, openAuxCount]);

  useEffect(() => {
    const unsubSyncReq = bridge.onAuxiliarySyncRequested(() => {
      setOpenAuxCount((c) => Math.max(1, c));
      bridge.syncAuxiliaryState(buildAuxSyncStateRef.current());
    });
    const unsubClosed = bridge.onAuxiliaryClosed((ev) => {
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
    const unsubCmd = bridge.onAuxiliaryCommand((cmd) => {
      if (cmd.type === 'code-change') {
        updateFileContent(cmd.filePath, cmd.content);
      } else if (cmd.type === 'toggle-breakpoint') {
        handleToggleBreakpoint(cmd.filePath, cmd.line);
      } else if (cmd.type === 'select-snapshot-cycle') {
        simClientRef.current?.querySnapshotAtCycle(cmd.cycle);
      } else if (cmd.type === 'open-manual-section') {
        openManualSection(cmd.manualSectionId);
      } else if (cmd.type === 'navigate-to-location') {
        navigateWithHistoryRef.current(cmd.target, cmd.origin ?? null);
      }
    });
    return () => {
      unsubSyncReq();
      unsubClosed();
      unsubCmd();
    };
  }, [bridge, handleToggleBreakpoint, openManualSection, updateFileContent, updateLayout]);

  const openAndSyncAuxiliaryWindow = useCallback(
    (target: Parameters<WorkspaceBridgeApi['openAuxiliaryWindow']>[0]) => {
      void bridge.openAuxiliaryWindow(target).then((res) => {
        if (!res.reused) {
          setOpenAuxCount((c) => c + 1);
        }
        bridge.syncAuxiliaryState(buildAuxSyncStateRef.current());
      });
    },
    [bridge],
  );

  const handlePopOutTab = useCallback(
    (paneId: EditorPaneId, tabIndex: number) => {
      if (!layout) {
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
    [layout, openAndSyncAuxiliaryWindow, updateLayout],
  );

  const handlePopOutScope = useCallback(() => {
    setIsScopePoppedOut(true);
    openAndSyncAuxiliaryWindow({ kind: 'scope' });
  }, [openAndSyncAuxiliaryWindow]);

  const resetNavigationStateRef = useRef<() => void>(() => {});
  const cursorLocationsRef = useRef<Map<string, { line: number; column: number }>>(new Map());
  const handleEditorCursorChange = useCallback(
    (filePath: string, line: number, column: number) => {
      cursorLocationsRef.current.set(filePath, { line, column });
    },
    [],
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

  const handleNavigateToLocation = useCallback(
    (target: NavigationLocation) => {
      const poppedKey = formatAuxiliaryResourceKey({ kind: 'file', path: target.file });
      if (poppedOutTabsRef.current.has(poppedKey)) {
        void bridge.openAuxiliaryWindow({ kind: 'file', path: target.file });
        setAuxJumpToLocation((prev) => ({
          filePath: target.file,
          line: target.line,
          column: target.column,
          seq: (prev?.seq ?? 0) + 1,
        }));
        return;
      }
      updateLayout(
        (prev) => openEditorTab(prev, { kind: 'file', path: target.file }, getViewportSize()),
        false,
      );
      setJumpToLocation((prev) => ({
        line: target.line,
        column: target.column,
        seq: (prev?.seq ?? 0) + 1,
        filePath: target.file,
      }));
    },
    [bridge, updateLayout],
  );

  const {
    intelligence,
    navigateWithHistory,
    stepNavigationHistory,
    resetNavigationState,
  } = useCWorkspaceIntelligence({
    playerFiles,
    stageId: activeStageId,
    includeDirs: buildConfig.includeDirs,
    diagnostics,
    getCurrentActiveLocation,
    onNavigateToLocation: handleNavigateToLocation,
    onCursorChange: handleEditorCursorChange,
  });
  resetNavigationStateRef.current = resetNavigationState;
  navigateWithHistoryRef.current = navigateWithHistory;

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
        e.stopPropagation();
        stepNavigationHistory('back');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        e.stopPropagation();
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
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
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

  const handleApplyQuickFix = useCallback(
    (fix: DiagnosticQuickFix) => {
      const res = session.applyQuickFix(fix);
      if (!res.ok) {
        return;
      }
      setJumpToLocation((prev) => ({
        line: fix.line,
        column: 1,
        seq: (prev?.seq ?? 0) + 1,
      }));
    },
    [session],
  );

  const handleSelectStage = useCallback(
    (stageId: string) => {
      const nextStage = registry.getStage(stageId);
      if (!nextStage) {
        return;
      }
      const res = session.selectStage(stageId);
      if (!res.ok) {
        return;
      }
      setManualSectionId(nextStage.defaultManualSectionId ?? 'mcu-gpio');
      setSpotlightState(
        createInitialSpotlightState(
          stageId,
          session.getSnapshot().stageProgress[SPOTLIGHT_STAGE_ID]?.status === 'cleared',
        ),
      );
      setStageGoalDialogState(openStageGoalDialog(stageId));
    },
    [registry, session, setManualSectionId],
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
  const buildPipelineUnlocked = stageCapabilities.visualBuildPipelineUnlocked;
  const buildStage4Active = stageCapabilities.makefileSsotActive;
  const o2Unlocked = stageCapabilities.o2OptimizationUnlocked;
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
      getAllRegressionStageIds().filter(
        (id) => stageProgress[id]?.status === 'needs_reverify',
      ),
    [stageProgress],
  );

  const chapterBadgeMeta = useMemo(
    () =>
      getCertStageMetas().map((meta) => ({
        certId: meta.id,
        certLabel: meta.label,
        certTestId: meta.hudTestId,
        generalIds: meta.generalStageIds,
        regressionOkLabel: meta.regressionOkLabel,
      })),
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

    if (saveList.length > 0) {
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
    certifiedBadges,
    hasSavedWorkspace,
    recentOkSave,
    registry,
    saveList.length,
    techTree.chapters,
  ]);

  const enterSaveInTechTree = useCallback(
    async (saveId: string) => {
      await bridge.closeAllAuxiliaryWindows();
      resetTransientUiState();
      const loaded = await session.loadSave(saveId);
      session.updateLayout((prev) => ({
        ...prev,
        activeMode: 'tech_tree',
      }));
      setSpotlightState(
        createInitialSpotlightState(
          loaded.activeStageId,
          loaded.stageProgress[SPOTLIGHT_STAGE_ID]?.status === 'cleared',
        ),
      );
      await refreshSaveList();
      setScreen('workbench');
      return true;
    },
    [bridge, refreshSaveList, resetTransientUiState, session],
  );

  const handleContinueFromHome = useCallback(async () => {
    if (homeSummary.saveId && homeSummary.saveId !== activeSaveId) {
      await enterSaveInTechTree(homeSummary.saveId);
      return;
    }
    updateLayout((prev) => ({
      ...prev,
      activeMode: 'tech_tree',
    }));
    setScreen('workbench');
  }, [activeSaveId, enterSaveInTechTree, homeSummary.saveId, updateLayout]);

  const handleStartNewGameFromHome = useCallback(
    async (saveName?: string) => {
      resetTransientUiState();
      const viewport = getViewportSize();
      await session.createSave({
        ...(saveName ? { name: saveName } : {}),
        viewport,
      });
      session.updateLayout((prev) => ({
        ...prev,
        activeStageId: DEFAULT_STAGE_ID,
        activeMode: 'tech_tree',
      }));
      setSpotlightState(createInitialSpotlightState(DEFAULT_STAGE_ID, false));
      await refreshSaveList();
      setScreen('workbench');
    },
    [refreshSaveList, resetTransientUiState, session],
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
    resetSimulationAndFeedbackState();

    const pendingPopped = [...poppedOutTabsRef.current.values()];
    await bridge.closeAllAuxiliaryWindows();

    const viewport = getViewportSize();
    const allPopped = [...pendingPopped, ...poppedOutTabsRef.current.values()];
    if (allPopped.length > 0) {
      session.updateLayout((prev) => {
        let restored = prev;
        for (const popped of allPopped) {
          restored = openEditorTab(restored, popped.tab, viewport, popped.paneId);
        }
        return restored;
      });
    }
    poppedOutTabsRef.current.clear();
    setIsScopePoppedOut(false);
    setOpenAuxCount(0);

    await session.flushPendingSave({ force: true });
    await refreshSaveList();
    setScreen('home');
  }, [bridge, refreshSaveList, resetSimulationAndFeedbackState, session]);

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
          void bridge.showAppVersion();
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
              void bridge.quitApp();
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
          onOpenSaveManager={openSaveManager}
          onQuit={() => void bridge.quitApp()}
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
          onExportSaveZip={handleExportSaveZipFromManager}
          onImportSaveZip={handleImportSaveZipFromManager}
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
                    emptyFolders={emptyFolders}
                    activeFilePath={activeFilePath}
                    dirtyPaths={dirtyPaths}
                    diagnostics={diagnostics}
                    buildStage4Active={buildStage4Active}
                    onSelectFile={handleSelectFile}
                    onCreateFile={handleCreateFile}
                    onCreateFolder={handleCreateFolder}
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
              onJumpHandled={(seq) =>
                setJumpToLocation((prev) => (prev?.seq === seq ? null : prev))
              }
              onUpdateLayout={updateLayout}
              onCodeChange={updateFileContent}
              onToggleBreakpoint={handleToggleBreakpoint}
              onDebugContinue={handleDebugContinue}
              onDebugStepOver={handleDebugStepOver}
              onDebugStepInto={handleDebugStepInto}
              onDebugStepInstruction={handleDebugStepInstruction}
              onOpenManualSection={handleOpenManualSection}
              onPopOutTab={handlePopOutTab}
              diagnostics={diagnostics}
              intelligence={intelligence}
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
                        stageProgress={stageProgress}
                        simStatus={simSnapshot.status}
                        frames={scopeFrames}
                        cursorSnapshot={cursorSnapshot}
                        onSelectSnapshotCycle={(cycle) =>
                          simClientRef.current?.querySnapshotAtCycle(cycle)
                        }
                      />
                    }
                    watchPanelSlot={<DebugWatchPanel snapshot={displayedSnapshot} />}
                    uartMonitorUnlocked={stageCapabilities.uartMonitorUnlocked}
                    uartLog={uartLog}
                    onClearUartLog={() => setUartLog('')}
                    canMonitorUnlocked={stageCapabilities.canMonitorUnlocked}
                    canFrames={canFrames}
                    vehicleCanState={displayedSnapshot.vehicleCanState}
                    onClearCanFrames={() => setCanFrames([])}
                    plcV2gAnalyzerUnlocked={stageCapabilities.plcV2gAnalyzerUnlocked}
                    plcFrames={plcFrames}
                    onClearPlcFrames={() => setPlcFrames([])}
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
                  stageProgress={stageProgress}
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
                  onSetInletLockStall={(stalled) => simClientRef.current?.setInletLockStall(stalled)}
                  onSetEvseCpPwmDuty={(duty) => simClientRef.current?.setEvseCpPwmDutyPermille(duty)}
                  onSetCurrentMa={(ma) => simClientRef.current?.setCurrentMa(ma)}
                  onSetTempC={(tempC) => simClientRef.current?.setTempC(tempC)}
                  onSetVehicleCanE2eFaults={(faults) =>
                    simClientRef.current?.setVehicleCanE2eFaults(faults)
                  }
                  onSetSeccSlacFaults={(faults) =>
                    simClientRef.current?.setSeccSlacFaults(faults)
                  }
                  onSetSeccV2gFaults={(faults) =>
                    simClientRef.current?.setSeccV2gFaults(faults)
                  }
                  verifyFeedback={verifyFeedback}
                  recommendedNextStage={recommendedNextStage}
                  onNavigateToStage={handleSelectStage}
                  onOpenTechTree={() =>
                    updateLayout((prev) => ({ ...prev, activeMode: 'tech_tree' }))
                  }
                  onOpenDiagnostics={() => openBottomTab('diag')}
                  onDismissVerifyFeedback={() => session.dismissVerifyFeedbackInline()}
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
              onChangeBuildConfig={(nextConfig) => session.updateBuildConfig(nextConfig)}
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
                session.restoreMilestoneSnapshot(certId, selectedPaths);
              }}
              onExportZip={async () => {
                await session.flushPendingSave();
                const result = await bridge.exportSaveZip(activeSaveId ?? undefined);
                downloadZipBlob(result.zipBytes, result.fileName);
              }}
              onImportZip={async (zipBytes, mode) => {
                const imported = await bridge.importSaveZip({
                  zipBytes,
                  mode,
                  targetSaveId: mode === 'overwrite' ? (activeSaveId ?? undefined) : undefined,
                  viewport: getViewportSize(),
                });
                resetTransientUiState();
                const loaded = await session.applyImportedSnapshot({
                  ...imported,
                  layout: {
                    ...imported.layout,
                    activeMode: 'tech_tree',
                  },
                });
                setSpotlightState(
                  createInitialSpotlightState(
                    loaded.activeStageId,
                    loaded.stageProgress[SPOTLIGHT_STAGE_ID]?.status === 'cleared',
                  ),
                );
                await refreshSaveList();
              }}
              onReturnToLab={() => updateLayout((prev) => ({ ...prev, activeMode: 'lab' }))}
              onReturnToHome={() => {
                void handleReturnToHome();
              }}
            />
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
          onClose={() => session.dismissVerifyFeedbackModal()}
          onNavigateToStage={handleSelectStage}
          onOpenTechTree={() => {
            session.dismissVerifyFeedbackModal();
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
