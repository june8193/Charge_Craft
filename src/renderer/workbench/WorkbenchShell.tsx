import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  renameSourceInBuildConfig,
  validateEditableSourcePath,
  type BuildConfiguration,
} from '../../core/build/BuildConfig';
import type { BuildSuccessResult } from '../../core/build/BuildEngine';
import type { BuildDiagnostic, DiagnosticQuickFix } from '../../core/build/DiagnosticsParser';
import {
  debugPathsMatch,
  type MemoryUsageSummary,
} from '../../core/build/ElfParser';
import {
  CurriculumRegistry,
  DEFAULT_STAGE_ID,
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
import { buildLiveMmioRegisterMap } from '../../core/simulation/MmioBitfields';
import {
  LEFT_SIDEBAR_DEFAULT_WIDTH,
  RIGHT_SIDEBAR_DEFAULT_WIDTH,
  clampDockedWorkbenchLayout,
  createDefaultDockedWorkbenchLayout,
  getActiveFilePathFromDockedLayout,
  openEditorTab,
  removeFileFromDockedLayout,
  renameFileInDockedLayout,
  setLeftSidebarWidth,
  setRightSidebarWidth,
  toggleActivityBarView,
  toggleBottomPanel,
  toggleLeftSidebar,
  toggleRightSidebar,
  type BottomPanelTab,
  type DockedWorkbenchLayout,
  type MilestoneSnapshotRecord,
  type StageProgressEntry,
} from '../../core/persistence/WorkspacePersistence';
import {
  createMilestoneSnapshot,
  isCertStageId,
  restoreSnapshotFiles,
} from '../../core/persistence/MilestoneSnapshots';
import {
  exportWorkspaceZip,
  importDockedWorkspaceZip,
} from '../../core/persistence/ZipArchive';
import { SYSTEM_OVERLAY_FILES } from '../../core/starter/starterFiles';
import type { PlayerFileRecord } from '../../core/vfs/WorkspaceVfs';
import type {
  WorkspaceBridgeApi,
  WorkspaceSavePayload,
} from '../../main/ipcContract';
import { SimulationClient } from '../simulation/SimulationClient';
import { CodeMirrorEditor, type EditorJumpLocation } from './CodeMirrorEditor';
import { DiagnosticsDrawer, type DrawerTab } from './DiagnosticsDrawer';
import { DebugWatchPanel } from './DebugWatchPanel';
import { ExplorerSidebar } from './ExplorerSidebar';
import { FloatingDatasheet } from './FloatingDatasheet';
import { MissionBriefingPanel } from './MissionBriefingPanel';
import { InlineConceptProvider } from './InlineConceptText';
import { BuildPipelineOverlay } from './BuildPipelineOverlay';
import { formatMemoryUsageBadge, StatusBar } from './StatusBar';
import { TechTreeOverlay } from './TechTreeOverlay';
import { TestbedStage } from './TestbedStage';
import { useDatasheetNavigation } from './useDatasheetNavigation';
import { getViewportSize } from './useWindowResize';

const INITIAL_SIM_SNAPSHOT: SimulationSnapshot = {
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

function toDrawerTab(tab: BottomPanelTab): DrawerTab {
  if (tab === 'raw' || tab === 'preprocessed' || tab === 'watch' || tab === 'uart0') {
    return tab;
  }
  return 'diag';
}

interface WorkbenchShellProps {
  bridge: WorkspaceBridgeApi;
}

export function WorkbenchShell({ bridge }: WorkbenchShellProps) {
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

  const [isBuilding, setIsBuilding] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [memoryUsage, setMemoryUsage] = useState<MemoryUsageSummary | null>(null);
  const [diagnostics, setDiagnostics] = useState<BuildDiagnostic[]>([]);
  const [rawLog, setRawLog] = useState('');
  const [preprocessedSource, setPreprocessedSource] = useState<string | null>(null);
  const [lastBuildSuccess, setLastBuildSuccess] = useState<BuildSuccessResult | null>(null);
  const [jumpToLocation, setJumpToLocation] = useState<EditorJumpLocation | null>(null);
  const [simSnapshot, setSimSnapshot] = useState<SimulationSnapshot>(INITIAL_SIM_SNAPSHOT);
  const [cursorSnapshot, setCursorSnapshot] = useState<SimulationSnapshot | null>(null);
  const [uartLog, setUartLog] = useState('');
  const [simSpeed, setSimSpeed] = useState(1);
  const [breakpoints, setBreakpoints] = useState<SourceBreakpoint[]>([]);
  const breakpointsRef = useRef<SourceBreakpoint[]>([]);
  breakpointsRef.current = breakpoints;

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const simClientRef = useRef<SimulationClient | null>(null);
  const elfDirtyRef = useRef(true);
  const cachedMainObjectRef = useRef<Uint8Array | null>(null);
  const lastFaultCycleRef = useRef<number | null>(null);
  const sidebarDragRef = useRef<{
    side: 'left' | 'right';
    pointerId: number;
    startX: number;
    startWidth: number;
  } | null>(null);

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

  const persistNow = useCallback(
    (payload: WorkspaceSavePayload) => {
      void bridge.saveWorkspace(payload);
    },
    [bridge],
  );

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
      updateLayout((prev) => ({
        ...prev,
        bottomPanel: {
          ...prev.bottomPanel,
          isOpen: true,
          activeTab: tab,
        },
      }));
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
      setIsVerifying(false);
      setSimSnapshot(result.snapshot);
      if (result.passed) {
        setDiagnostics([]);
        updateLayout((prev) => ({
          ...prev,
          bottomPanel: { ...prev.bottomPanel, isOpen: false },
        }));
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
        if (currentLatest.layout) {
          void bridge.saveWorkspace({
            playerFiles: currentLatest.playerFiles,
            layout: currentLatest.layout,
            stageProgress: reconciled,
            milestoneSnapshots: snapshots,
            buildConfig: currentLatest.buildConfig,
          });
        }
      };

      if (result.passed) {
        commitProgress(nextProgress, nextSnapshots);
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
          if (!disposed && recheckedProgress) {
            commitProgress(recheckedProgress, nextSnapshots);
          }
        });
    });

    const unsubCursor = client.subscribeSnapshotCursor((snap) => {
      setCursorSnapshot(snap);
    });

    return () => {
      disposed = true;
      unsubscribe();
      unsubVerify();
      unsubCursor();
      client.dispose();
    };
  }, [bridge, openBottomTab, registry, updateLayout]);

  useEffect(() => {
    let active = true;
    void bridge.loadWorkspace(getViewportSize()).then((snapshot) => {
      if (!active) {
        return;
      }
      const loadedBuildConfig =
        snapshot.buildConfig ?? createDefaultBuildConfiguration(snapshot.playerFiles);
      const ensured = ensureStage4Makefile(
        snapshot.playerFiles,
        snapshot.layout.activeStageId,
        loadedBuildConfig,
      );
      setPlayerFiles(ensured.playerFiles);
      setLayout(snapshot.layout);
      setStageProgress(snapshot.stageProgress);
      setMilestoneSnapshots(snapshot.milestoneSnapshots ?? {});
      setBuildConfig(loadedBuildConfig);
      if (ensured.added) {
        void bridge.saveWorkspace({
          playerFiles: ensured.playerFiles,
          layout: snapshot.layout,
          stageProgress: snapshot.stageProgress,
          milestoneSnapshots: snapshot.milestoneSnapshots ?? {},
          buildConfig: loadedBuildConfig,
        });
      }
    });

    return () => {
      active = false;
      if (saveTimerRef.current !== null) {
        clearTimeout(saveTimerRef.current);
      }
    };
  }, [bridge]);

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
    setActiveConceptId,
    selectManualTab,
    openManualSection,
    openConceptHelp,
  } = useDatasheetNavigation(registry, updateLayout, activeStageId);

  const activeFilePath = useMemo(
    () => getActiveFilePathFromDockedLayout(layout, playerFiles[0]?.path ?? 'src/main.c'),
    [layout, playerFiles],
  );

  const updateFileContent = useCallback(
    (targetPath: string, nextCode: string) => {
      if (!layout) {
        return;
      }
      elfDirtyRef.current = true;
      cachedMainObjectRef.current = null;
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
    },
    [buildConfig, layout, milestoneSnapshots, schedulePersist, stageProgress],
  );

  const handleCodeChange = useCallback(
    (nextCode: string) => {
      updateFileContent(activeFilePath, nextCode);
    },
    [activeFilePath, updateFileContent],
  );

  const commitWorkspaceMutation = useCallback(
    (
      nextFiles: PlayerFileRecord[],
      nextBuildConfig: BuildConfiguration,
      updateLayoutFn: (prev: DockedWorkbenchLayout) => DockedWorkbenchLayout,
    ) => {
      elfDirtyRef.current = true;
      cachedMainObjectRef.current = null;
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

  const activeFile = playerFiles.find((f) => f.path === activeFilePath);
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
        setDiagnostics([]);
        updateLayout((prev) => ({
          ...prev,
          bottomPanel: { ...prev.bottomPanel, isOpen: false },
        }));
        elfDirtyRef.current = false;
        cachedMainObjectRef.current = result.objectBytes;
        lastFaultCycleRef.current = null;
        setCursorSnapshot(null);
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
      setUartLog('');
      simClientRef.current?.reset();
    }
    simClientRef.current?.run();
  }, [handleBuild, simSnapshot.status]);

  const handleSandboxPause = useCallback(() => {
    simClientRef.current?.pause();
  }, []);

  const handleSandboxReset = useCallback(() => {
    lastFaultCycleRef.current = null;
    setCursorSnapshot(null);
    setUartLog('');
    simClientRef.current?.reset();
  }, []);

  const handleVerify = useCallback(async () => {
    setIsVerifying(true);
    setCursorSnapshot(null);
    try {
      const result = await bridge.buildVerify(
        playerFiles,
        activeStageId,
        cachedMainObjectRef.current ?? undefined,
        buildConfig,
      );
      setRawLog(result.rawLog);
      if (!result.ok) {
        setDiagnostics(result.diagnostics);
        openBottomTab('diag');
        setIsVerifying(false);
        return;
      }
      cachedMainObjectRef.current = result.objectBytes;
      lastFaultCycleRef.current = null;
      simClientRef.current?.verifyElf(result.elf, activeStageId);
    } catch (err) {
      setIsVerifying(false);
      throw err;
    }
  }, [activeStageId, bridge, buildConfig, openBottomTab, playerFiles]);

  const handleChangeSpeed = useCallback((nextSpeed: number) => {
    setSimSpeed(nextSpeed);
    simClientRef.current?.setSpeed(nextSpeed);
  }, []);

  const handleToggleAux = useCallback(() => {
    simClientRef.current?.setAuxInput(!simSnapshot.auxInputOn);
  }, [simSnapshot.auxInputOn]);

  const handleToggleBreakpoint = useCallback(
    (line: number) => {
      setBreakpoints((prev) => {
        const exists = prev.some((bp) => bp.file === activeFilePath && bp.line === line);
        const next = exists
          ? prev.filter((bp) => !(bp.file === activeFilePath && bp.line === line))
          : [...prev, { file: activeFilePath, line }];
        simClientRef.current?.setBreakpoints(next);
        return next;
      });
    },
    [activeFilePath],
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

  const activeFileBreakpoints = useMemo(
    () => breakpoints.filter((bp) => bp.file === activeFilePath).map((bp) => bp.line),
    [activeFilePath, breakpoints],
  );

  const executionLine = useMemo(() => {
    if (displayedSnapshot.status !== 'paused' && displayedSnapshot.status !== 'fault') {
      return null;
    }
    if (!displayedSnapshot.location) {
      return null;
    }
    return debugPathsMatch(displayedSnapshot.location.file, activeFilePath)
      ? displayedSnapshot.location.line
      : null;
  }, [activeFilePath, displayedSnapshot.location, displayedSnapshot.status]);

  const liveRegisters = useMemo(
    () => buildLiveMmioRegisterMap(displayedSnapshot),
    [displayedSnapshot],
  );

  const handleSelectDiagnostic = useCallback(
    (diag: BuildDiagnostic) => {
      if (diag.file) {
        updateLayout(
          (prev) => openEditorTab(prev, { kind: 'file', path: diag.file! }, getViewportSize()),
          false,
        );
      }
      if (diag.line) {
        setJumpToLocation((prev) => ({
          line: diag.line!,
          column: diag.column,
          seq: (prev?.seq ?? 0) + 1,
        }));
      }
    },
    [updateLayout],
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
      const injected = applyStageStarterFiles(playerFiles, buildConfig, nextStage.starterFiles);
      const ensured = ensureStage4Makefile(injected.playerFiles, stageId, injected.buildConfig);
      if (injected.addedPaths.length > 0 || ensured.added) {
        setPlayerFiles(ensured.playerFiles);
        setBuildConfig(injected.buildConfig);
      }
      setManualSectionId(nextStage.defaultManualSectionId ?? 'mcu-gpio');
      updateLayout((prev) => ({
        ...prev,
        activeStageId: stageId,
        activeMode: 'lab',
      }));
    },
    [buildConfig, playerFiles, registry, setManualSectionId, updateLayout],
  );

  const activeStage = registry.getStage(activeStageId) ?? registry.getStage(DEFAULT_STAGE_ID);
  const techTree = useMemo(
    () => registry.getTechTree(stageProgress),
    [registry, stageProgress],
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
        certLabel: 'Ch 1 Certified',
        certTestId: 'hud-ch1-cert-badge',
        generalIds: CH1_GENERAL_STAGE_IDS,
        regressionOkLabel: 'Ch 1 회귀: 통과',
      },
      {
        certId: 'ch2-cert',
        certLabel: 'Ch 2 Certified',
        certTestId: 'hud-ch2-cert-badge',
        generalIds: CH2_GENERAL_STAGE_IDS,
        regressionOkLabel: 'Ch 2 회귀: 통과',
      },
      {
        certId: 'ch3-cert',
        certLabel: 'Ch 3 Certified',
        certTestId: 'hud-ch3-cert-badge',
        generalIds: CH3_GENERAL_STAGE_IDS,
        regressionOkLabel: 'Ch 3 회귀: 통과',
      },
      {
        certId: 'ch4-cert',
        certLabel: 'Ch 4 Certified',
        certTestId: 'hud-ch4-cert-badge',
        generalIds: CH4_GENERAL_STAGE_IDS,
        regressionOkLabel: 'Ch 4 회귀: 통과',
      },
      {
        certId: 'ch5-cert',
        certLabel: 'Final EVSE Certified',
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
    event: React.PointerEvent<HTMLDivElement>,
    immediate: boolean,
  ) => {
    const drag = sidebarDragRef.current;
    if (!drag || drag.side !== side || drag.pointerId !== event.pointerId) {
      return;
    }
    if (immediate) {
      sidebarDragRef.current = null;
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    }
    const delta = event.clientX - drag.startX;
    const nextWidth = side === 'left' ? drag.startWidth + delta : drag.startWidth - delta;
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
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={`Resize ${side} sidebar`}
      className="cc-sash cc-sash-vertical"
      data-testid={`${side}-sidebar-sash`}
      onPointerDown={(event) => {
        event.stopPropagation();
        sidebarDragRef.current = {
          side,
          pointerId: event.pointerId,
          startX: event.clientX,
          startWidth: width,
        };
        event.currentTarget.setPointerCapture?.(event.pointerId);
      }}
      onPointerMove={(event) => commitSidebarResize(side, event, false)}
      onPointerUp={(event) => commitSidebarResize(side, event, true)}
      onPointerCancel={() => {
        sidebarDragRef.current = null;
      }}
      onDoubleClick={() =>
        updateLayout((prev) =>
          side === 'left'
            ? setLeftSidebarWidth(prev, defaultWidth, getViewportSize())
            : setRightSidebarWidth(prev, defaultWidth, getViewportSize()),
        )
      }
    />
  );

  if (!layout) {
    return (
      <div className="cc-workbench-root cc-docked-shell" data-testid="workbench-loading" />
    );
  }

  return (
    <InlineConceptProvider
      registry={registry}
      activeStageId={activeStageId}
      onOpenConceptHelp={(conceptId) => openConceptHelp(conceptId)}
      onOpenManualSection={openManualSection}
    >
      <div className="cc-workbench-root cc-docked-shell" data-testid="docked-workbench-shell">
        {/* Top HUD */}
        <header className="cc-top-hud">
          <nav className="cc-hud-modes" aria-label="Workbench Modes">
            <button
              type="button"
              className={`cc-hud-btn ${layout.activeMode === 'lab' ? 'is-active' : ''}`}
              onClick={() => updateLayout((prev) => ({ ...prev, activeMode: 'lab' }))}
            >
              [1. Lab &amp; Code]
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
              {buildPipelineUnlocked ? '[2. Build Pipeline]' : '[🔒 2. Build Pipeline]'}
            </button>
            <button
              type="button"
              className={`cc-hud-btn ${layout.activeMode === 'tech_tree' ? 'is-active' : ''}`}
              onClick={() => updateLayout((prev) => ({ ...prev, activeMode: 'tech_tree' }))}
            >
              [3. Tech Tree &amp; Cert]
            </button>
          </nav>

          <div className="cc-hud-right">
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
                ◧ Left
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
                ⬓ Bottom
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
                ◨ Right
              </button>
            </div>
          </div>
        </header>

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
              📁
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
              📋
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
              📖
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
                    buildStage4Active={buildStage4Active}
                    onSelectFile={handleSelectFile}
                    onCreateFile={handleCreateFile}
                    onRenameFile={handleRenameFile}
                    onDeleteFile={handleDeleteFile}
                  />
                )}
                {layout.leftSidebar.view === 'briefing' && activeStage && (
                  <MissionBriefingPanel
                    key={activeStage.id}
                    stage={activeStage}
                    isCleared={stageProgress[activeStageId]?.status === 'cleared'}
                    onOpenManualSection={openManualSection}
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
                    liveRegisters={liveRegisters}
                    onSelectTab={selectManualTab}
                    onSelectSection={setManualSectionId}
                    onSelectConceptFilter={setConceptFilter}
                    onSelectConcept={setActiveConceptId}
                  />
                )}
              </aside>
              {renderSidebarSash('left', layout.leftSidebar.width, LEFT_SIDEBAR_DEFAULT_WIDTH)}
            </>
          )}

          {/* Center Workspace (Editor + Bottom Panel) */}
          <main className="cc-center-workspace" data-testid="center-workspace">
            <div className="cc-editor-area">
              <div className="cc-tab-bar">
                <span className="cc-tab-active-file" data-testid="active-editor-file">
                  {activeFilePath}
                </span>
                <div className="cc-tab-actions">
                  {memoryUsage && (
                    <span className="cc-memory-badge" data-testid="build-memory-usage">
                      {formatMemoryUsageBadge(memoryUsage)}
                    </span>
                  )}
                  <button
                    type="button"
                    className="cc-action-btn"
                    data-testid="preprocessed-preview-btn"
                    disabled={preprocessedSource === null}
                    onClick={() => openBottomTab('preprocessed')}
                  >
                    .i Preview
                  </button>
                  <button
                    type="button"
                    className="cc-action-btn is-build"
                    data-testid="build-button"
                    disabled={isBuilding}
                    onClick={() => void handleBuild()}
                  >
                    {isBuilding ? 'Building…' : 'Build'}
                  </button>
                </div>
              </div>

              {simSnapshot.status === 'paused' && (
                <div className="cc-debug-toolbar" data-testid="debug-toolbar">
                  <span className="cc-debug-badge">PAUSED</span>
                  <button
                    type="button"
                    className="cc-debug-btn"
                    data-testid="debug-continue-btn"
                    onClick={handleDebugContinue}
                  >
                    Continue
                  </button>
                  <button
                    type="button"
                    className="cc-debug-btn"
                    data-testid="debug-step-over-btn"
                    onClick={handleDebugStepOver}
                  >
                    Step Over
                  </button>
                  <button
                    type="button"
                    className="cc-debug-btn"
                    data-testid="debug-step-into-btn"
                    onClick={handleDebugStepInto}
                  >
                    Step Into
                  </button>
                  <button
                    type="button"
                    className="cc-debug-btn"
                    data-testid="debug-step-inst-btn"
                    onClick={handleDebugStepInstruction}
                  >
                    Inst Step (1 cyc)
                  </button>
                </div>
              )}

              <div className="cc-editor-body">
                <CodeMirrorEditor
                  value={activeFile?.content ?? ''}
                  jumpToLocation={jumpToLocation}
                  breakpoints={activeFileBreakpoints}
                  executionLine={executionLine}
                  onToggleBreakpoint={handleToggleBreakpoint}
                  onChange={handleCodeChange}
                  onOpenManualSection={openManualSection}
                />
              </div>
            </div>

            {layout.bottomPanel.isOpen && (
              <section
                className="cc-bottom-panel"
                data-testid="bottom-panel"
                style={{ height: `${layout.bottomPanel.height}px` }}
              >
                <DiagnosticsDrawer
                  isOpen
                  activeTab={toDrawerTab(layout.bottomPanel.activeTab)}
                  diagnostics={diagnostics}
                  rawLog={rawLog}
                  preprocessedSource={preprocessedSource}
                  watchPanelSlot={<DebugWatchPanel snapshot={displayedSnapshot} />}
                  uartMonitorUnlocked={
                    stageProgress['1-3']?.status === 'cleared' ||
                    stageProgress['1-3']?.status === 'needs_reverify'
                  }
                  uartLog={uartLog}
                  onClearUartLog={() => setUartLog('')}
                  onSelectTab={(tab) => openBottomTab(tab)}
                  onClose={() =>
                    updateLayout((prev) => ({
                      ...prev,
                      bottomPanel: { ...prev.bottomPanel, isOpen: false },
                    }))
                  }
                  onSelectDiagnostic={handleSelectDiagnostic}
                  onApplyQuickFix={handleApplyQuickFix}
                  onOpenManualSection={openManualSection}
                />
              </section>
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
                  windowState={null}
                  stageId={activeStageId}
                  snapshot={simSnapshot}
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
              const zipBytes = exportWorkspaceZip({
                playerFiles,
                layout,
                stageProgress,
                milestoneSnapshots,
                buildConfig,
              });
              const blobBytes = new Uint8Array(zipBytes);
              const blob = new Blob([blobBytes], { type: 'application/zip' });
              const url = URL.createObjectURL(blob);
              const link = document.createElement('a');
              link.href = url;
              link.download = 'charge-craft-backup.zip';
              link.click();
              URL.revokeObjectURL(url);
            }}
            onImportZip={async (zipBytes) => {
              const imported = await importDockedWorkspaceZip(zipBytes, {
                viewport: getViewportSize(),
                overlayFiles: SYSTEM_OVERLAY_FILES,
                stageScenarioRevs: registry.getAllScenarioRevs(),
              });
              const importedFiles = imported.vfs.getPlayerFiles();
              elfDirtyRef.current = true;
              cachedMainObjectRef.current = null;
              setPlayerFiles(importedFiles);
              setLayout(imported.layout);
              setStageProgress(imported.stageProgress);
              setMilestoneSnapshots(imported.milestoneSnapshots);
              setBuildConfig(imported.buildConfig);
              await bridge.saveWorkspace({
                playerFiles: importedFiles,
                layout: imported.layout,
                stageProgress: imported.stageProgress,
                milestoneSnapshots: imported.milestoneSnapshots,
                buildConfig: imported.buildConfig,
              });
            }}
            onReturnToLab={() => updateLayout((prev) => ({ ...prev, activeMode: 'lab' }))}
          />
        )}
      </div>
    </InlineConceptProvider>
  );
}
