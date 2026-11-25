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
  unpackAnalogScopeBuffer,
  unpackScopeBuffer,
} from '../../core/simulation/OscilloscopeTrace';
import {
  applyWindowSnap,
  clampWorkbenchLayout,
  getSnapTargetBounds,
  getSplitDividerBounds,
  toggleOscilloscopeSnapBottom,
  toggleWindowMaximize,
  updateSplitRatio,
  withFocusedWindow,
  type FloatingWindowState,
  type MilestoneSnapshotRecord,
  type SnapTarget,
  type StageProgressEntry,
  type WindowBounds,
  type WorkbenchLayout,
  type WorkbenchWindowId,
} from '../../core/persistence/WorkspacePersistence';
import {
  createMilestoneSnapshot,
  isCertStageId,
  restoreSnapshotFiles,
} from '../../core/persistence/MilestoneSnapshots';
import {
  exportWorkspaceZip,
  importWorkspaceZip,
} from '../../core/persistence/ZipArchive';
import { SYSTEM_OVERLAY_FILES } from '../../core/starter/starterFiles';
import type { PlayerFileRecord } from '../../core/vfs/WorkspaceVfs';
import type {
  WorkspaceBridgeApi,
  WorkspaceSavePayload,
} from '../../main/ipcContract';
import { SimulationClient } from '../simulation/SimulationClient';
import type { EditorJumpLocation } from './CodeMirrorEditor';
import { DiagnosticsDrawer, type DrawerTab } from './DiagnosticsDrawer';
import { DebugWatchPanel } from './DebugWatchPanel';
import { FloatingDatasheet } from './FloatingDatasheet';
import { FloatingEditor } from './FloatingEditor';
import { FloatingOscilloscope, type ScopeWaveformFrame } from './FloatingOscilloscope';
import { FloatingSecondaryEditor } from './FloatingSecondaryEditor';
import { MissionBriefingPanel } from './MissionBriefingPanel';
import { BuildPipelineOverlay } from './BuildPipelineOverlay';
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

interface WorkbenchShellProps {
  bridge: WorkspaceBridgeApi;
}

export function WorkbenchShell({ bridge }: WorkbenchShellProps) {
  const [playerFiles, setPlayerFiles] = useState<PlayerFileRecord[]>([]);
  const [layout, setLayout] = useState<WorkbenchLayout | null>(null);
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
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('diag');
  const [diagnostics, setDiagnostics] = useState<BuildDiagnostic[]>([]);
  const [rawLog, setRawLog] = useState('');
  const [preprocessedSource, setPreprocessedSource] = useState<string | null>(null);
  const [lastBuildSuccess, setLastBuildSuccess] = useState<BuildSuccessResult | null>(null);
  const [jumpToLocation, setJumpToLocation] = useState<EditorJumpLocation | null>(null);
  const [simSnapshot, setSimSnapshot] = useState<SimulationSnapshot>(INITIAL_SIM_SNAPSHOT);
  const [cursorSnapshot, setCursorSnapshot] = useState<SimulationSnapshot | null>(null);
  const [scopeFrames, setScopeFrames] = useState<ScopeWaveformFrame[]>([]);
  const [uartLog, setUartLog] = useState('');
  const [simSpeed, setSimSpeed] = useState(1);
  const [snapPreviewTarget, setSnapPreviewTarget] = useState<SnapTarget>(null);
  const [breakpoints, setBreakpoints] = useState<SourceBreakpoint[]>([]);
  const breakpointsRef = useRef<SourceBreakpoint[]>([]);
  breakpointsRef.current = breakpoints;

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const simClientRef = useRef<SimulationClient | null>(null);
  const elfDirtyRef = useRef(true);
  const cachedMainObjectRef = useRef<Uint8Array | null>(null);
  const lastFaultCycleRef = useRef<number | null>(null);
  const splitDragPointerIdRef = useRef<number | null>(null);
  const latestWorkspaceRef = useRef<{
    playerFiles: PlayerFileRecord[];
    layout: WorkbenchLayout | null;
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
            return next.length > 32 ? next.slice(next.length - 32) : next;
          });
        }
      }
      if (snapshot.status === 'paused' && snapshot.cycleCount > 0) {
        setDrawerTab((prev) => (prev === 'diag' ? 'watch' : prev));
        setDrawerOpen(true);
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
        setDrawerTab('diag');
        setDrawerOpen(true);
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
        setDrawerOpen(false);
      } else if (result.failureDiagnostic) {
        setDiagnostics([result.failureDiagnostic]);
        setDrawerTab('diag');
        setDrawerOpen(true);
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
  }, [bridge]);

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
        const clamped = clampWorkbenchLayout(prev, getViewportSize());
        schedulePersist({ playerFiles, layout: clamped, stageProgress, buildConfig });
        return clamped;
      });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [buildConfig, playerFiles, schedulePersist, stageProgress]);

  const updateLayout = useCallback(
    (updater: (prev: WorkbenchLayout) => WorkbenchLayout, immediate = true) => {
      setLayout((prev) => {
        if (!prev) {
          return prev;
        }
        const next = clampWorkbenchLayout(updater(prev), getViewportSize());
        const payload: WorkspaceSavePayload = {
          playerFiles,
          layout: next,
          stageProgress,
          milestoneSnapshots,
          buildConfig,
        };
        if (immediate) {
          persistNow(payload);
        } else {
          schedulePersist(payload);
        }
        return next;
      });
    },
    [buildConfig, milestoneSnapshots, persistNow, playerFiles, schedulePersist, stageProgress],
  );

  const updateWindow = useCallback(
    (
      windowKey: WorkbenchWindowId,
      updater: (prev: FloatingWindowState) => FloatingWindowState,
      immediate = true,
    ) => {
      updateLayout(
        (prev) => ({
          ...prev,
          windows: {
            ...prev.windows,
            [windowKey]: updater(prev.windows[windowKey]),
          },
        }),
        immediate,
      );
    },
    [updateLayout],
  );

  const focusWindow = useCallback(
    (target: WorkbenchWindowId) => {
      updateLayout(
        (prev) => ({
          ...prev,
          windows: withFocusedWindow(prev.windows, target),
        }),
        false,
      );
    },
    [updateLayout],
  );

  const getWindowControlProps = useCallback(
    (windowKey: WorkbenchWindowId) => {
      const applyWindowBounds = (patch: Partial<WindowBounds>) =>
        updateWindow(
          windowKey,
          (win) => ({
            ...win,
            ...patch,
            snapEdge: null,
            isSnappedLeft: false,
            isSnappedBottom: false,
            isMaximized: false,
            restoreBounds: undefined,
          }),
          false,
        );

      return {
        onMoveWindow: (nextX: number, nextY: number) =>
          applyWindowBounds({ x: nextX, y: nextY }),
        onResizeWindow: (nextBounds: WindowBounds) => applyWindowBounds(nextBounds),
        onMinimize: () =>
          updateWindow(windowKey, (win) => ({ ...win, isMinimized: true })),
        onToggleMaximize: () =>
          updateLayout((prev) => toggleWindowMaximize(prev, windowKey, getViewportSize())),
        onFocusWindow: () => focusWindow(windowKey),
        onSnapWindow: (target: Exclude<SnapTarget, null>) =>
          updateLayout((prev) => applyWindowSnap(prev, windowKey, target, getViewportSize())),
        onSnapPreviewChange: setSnapPreviewTarget,
      };
    },
    [focusWindow, updateLayout, updateWindow],
  );

  const {
    manualTab,
    manualSectionId,
    setManualSectionId,
    selectManualTab,
    openManualSection,
    toggleDatasheet,
  } = useDatasheetNavigation(registry, updateLayout);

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
      if (!layout) return;
      updateFileContent(layout.activeFilePath, nextCode);
    },
    [layout, updateFileContent],
  );

  const commitWorkspaceMutation = useCallback(
    (
      nextFiles: PlayerFileRecord[],
      nextBuildConfig: BuildConfiguration,
      updateLayoutFn: (prev: WorkbenchLayout) => WorkbenchLayout,
    ) => {
      elfDirtyRef.current = true;
      cachedMainObjectRef.current = null;
      setPlayerFiles(nextFiles);
      setBuildConfig(nextBuildConfig);
      setLayout((prev) => {
        if (!prev) return prev;
        const nextLayout = clampWorkbenchLayout(updateLayoutFn(prev), getViewportSize());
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
      updateLayout((prev) => ({ ...prev, activeFilePath: path }));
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

      commitWorkspaceMutation(nextFiles, nextBuildConfig, (prev) => ({
        ...prev,
        activeFilePath: newPath,
      }));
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

      commitWorkspaceMutation(nextFiles, nextBuildConfig, (prev) => ({
        ...prev,
        activeFilePath: prev.activeFilePath === oldPath ? newPath : prev.activeFilePath,
        secondaryFilePath:
          prev.secondaryFilePath === oldPath ? newPath : prev.secondaryFilePath,
      }));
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
      commitWorkspaceMutation(nextFiles, nextBuildConfig, (prev) => ({
        ...prev,
        activeFilePath: prev.activeFilePath === targetPath ? fallbackPath : prev.activeFilePath,
        secondaryFilePath:
          prev.secondaryFilePath === targetPath ? fallbackPath : prev.secondaryFilePath,
      }));
    },
    [buildConfig, commitWorkspaceMutation, playerFiles],
  );

  const handleTearOff = useCallback(
    (targetPath: string) => {
      updateLayout((prev) => ({
        ...prev,
        secondaryFilePath: targetPath,
        windows: {
          ...withFocusedWindow(prev.windows, 'secondaryEditor'),
          secondaryEditor: {
            ...prev.windows.secondaryEditor,
            isOpen: true,
            isMinimized: false,
            zIndex: 25,
          },
        },
      }));
    },
    [updateLayout],
  );

  const activeFile = layout
    ? playerFiles.find((f) => f.path === layout.activeFilePath)
    : undefined;

  const secondaryFilePath =
    layout?.secondaryFilePath && playerFiles.some((f) => f.path === layout.secondaryFilePath)
      ? layout.secondaryFilePath
      : (playerFiles[0]?.path ?? 'src/main.c');

  const secondaryFile = playerFiles.find((f) => f.path === secondaryFilePath);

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
        setDrawerOpen(false);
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
      setDrawerTab('diag');
      setDrawerOpen(true);
      return false;
    } finally {
      setIsBuilding(false);
    }
  }, [activeStageId, bridge, buildConfig, playerFiles]);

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
  }, [handleBuild, simSnapshot.status]);

  const handleSandboxPause = useCallback(() => {
    simClientRef.current?.pause();
  }, []);

  const handleSandboxReset = useCallback(() => {
    lastFaultCycleRef.current = null;
    setCursorSnapshot(null);
    setScopeFrames([]);
    setUartLog('');
    simClientRef.current?.reset();
  }, []);

  const handleVerify = useCallback(async () => {
    setIsVerifying(true);
    setCursorSnapshot(null);
    setScopeFrames([]);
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
        setDrawerTab('diag');
        setDrawerOpen(true);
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
  }, [activeStageId, bridge, buildConfig, playerFiles]);

  const handleChangeSpeed = useCallback((nextSpeed: number) => {
    setSimSpeed(nextSpeed);
    simClientRef.current?.setSpeed(nextSpeed);
  }, []);

  const handleToggleAux = useCallback(() => {
    simClientRef.current?.setAuxInput(!simSnapshot.auxInputOn);
  }, [simSnapshot.auxInputOn]);

  const activeFilePath = layout?.activeFilePath ?? 'src/main.c';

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

  const handleSelectSnapshotCycle = useCallback((cycle: number | null) => {
    if (cycle === null) {
      setCursorSnapshot(null);
      return;
    }
    simClientRef.current?.querySnapshotAtCycle(cycle);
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

  const handleSelectDiagnostic = useCallback((diag: BuildDiagnostic) => {
    if (diag.file) {
      updateLayout((prev) => ({ ...prev, activeFilePath: diag.file! }), false);
    }
    if (diag.line) {
      setJumpToLocation((prev) => ({
        line: diag.line!,
        column: diag.column,
        seq: (prev?.seq ?? 0) + 1,
      }));
    }
  }, [updateLayout]);

  const toggleLauncherWindow = useCallback(
    (windowKey: WorkbenchWindowId) => {
      updateWindow(windowKey, (win) => ({
        ...win,
        isOpen: true,
        isMinimized: win.isOpen && !win.isMinimized,
      }));
    },
    [updateWindow],
  );

  const isLauncherWindowActive = (windowKey: WorkbenchWindowId) =>
    Boolean(layout?.windows[windowKey].isOpen && !layout.windows[windowKey].isMinimized);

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
      elfDirtyRef.current = true;
      cachedMainObjectRef.current = null;
      setPlayerFiles(nextFiles);
      setDiagnostics((prev) => prev.filter((d) => d.quickFix !== fix));
      updateLayout((prev) => ({ ...prev, activeFilePath: fix.file }));
      persistNow({
        playerFiles: nextFiles,
        layout: { ...layout, activeFilePath: fix.file },
        stageProgress,
        buildConfig,
      });
      setJumpToLocation((prev) => ({
        line: fix.line,
        column: 1,
        seq: (prev?.seq ?? 0) + 1,
      }));
    },
    [buildConfig, layout, persistNow, playerFiles, stageProgress, updateLayout],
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

  const viewport = getViewportSize();
  const snapPreviewBounds = snapPreviewTarget
    ? getSnapTargetBounds(snapPreviewTarget, viewport, layout?.splitRatio)
    : null;
  const splitDividerBounds =
    layout && layout.activeMode === 'lab'
      ? getSplitDividerBounds(layout, viewport)
      : null;

  return (
    <div className="cc-workbench-root">
      {snapPreviewTarget && snapPreviewBounds && (
        <div
          className="cc-snap-ghost-preview"
          data-testid="snap-ghost-preview"
          data-snap-target={snapPreviewTarget}
          style={{
            left: `${snapPreviewBounds.x}px`,
            top: `${snapPreviewBounds.y}px`,
            width: `${snapPreviewBounds.width}px`,
            height: `${snapPreviewBounds.height}px`,
          }}
        />
      )}
      {splitDividerBounds && (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Center split divider"
          className="cc-split-divider"
          data-testid="split-divider"
          style={{
            left: `${splitDividerBounds.x - Math.floor(splitDividerBounds.width / 2)}px`,
            top: `${splitDividerBounds.y}px`,
            width: `${splitDividerBounds.width}px`,
            height: `${splitDividerBounds.height}px`,
          }}
          onPointerDown={(event) => {
            event.stopPropagation();
            splitDragPointerIdRef.current = event.pointerId;
            event.currentTarget.setPointerCapture?.(event.pointerId);
          }}
          onPointerMove={(event) => {
            if (splitDragPointerIdRef.current !== event.pointerId) {
              return;
            }
            event.stopPropagation();
            const currentViewport = getViewportSize();
            const nextRatio = event.clientX / Math.max(1, currentViewport.width);
            updateLayout((prev) => updateSplitRatio(prev, nextRatio, currentViewport), false);
          }}
          onPointerUp={(event) => {
            if (splitDragPointerIdRef.current !== event.pointerId) {
              return;
            }
            event.stopPropagation();
            splitDragPointerIdRef.current = null;
            event.currentTarget.releasePointerCapture?.(event.pointerId);
            const currentViewport = getViewportSize();
            const nextRatio = event.clientX / Math.max(1, currentViewport.width);
            updateLayout((prev) => updateSplitRatio(prev, nextRatio, currentViewport), true);
          }}
          onPointerCancel={(event) => {
            if (splitDragPointerIdRef.current === event.pointerId) {
              splitDragPointerIdRef.current = null;
              event.currentTarget.releasePointerCapture?.(event.pointerId);
            }
          }}
        />
      )}
      {/* 100% Fullscreen Testbed Background Stage + Floating Testbed Window */}
      <TestbedStage
        windowState={layout?.windows.testbed ?? null}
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
        {...getWindowControlProps('testbed')}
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

      {/* Top HUD */}
      <header className="cc-top-hud">
        <nav className="cc-hud-modes" aria-label="Workbench Modes">
          <button
            type="button"
            className={`cc-hud-btn ${layout?.activeMode === 'lab' ? 'is-active' : ''}`}
            onClick={() => updateLayout((prev) => ({ ...prev, activeMode: 'lab' }))}
          >
            [1. Lab &amp; Code]
          </button>
          <button
            type="button"
            className={`cc-hud-btn ${
              !buildPipelineUnlocked
                ? 'is-locked'
                : layout?.activeMode === 'build_pipeline'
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
            className={`cc-hud-btn ${layout?.activeMode === 'tech_tree' ? 'is-active' : ''}`}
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
          <button
            type="button"
            className={`cc-peek-btn ${layout?.peekActive ? 'is-active' : ''}`}
            aria-pressed={layout?.peekActive ?? false}
            onClick={() => updateLayout((prev) => ({ ...prev, peekActive: !prev.peekActive }))}
          >
            Peek
          </button>
        </div>
      </header>

      {/* Floating Main Editor */}
      {layout && (
        <FloatingEditor
          windowState={layout.windows.mainEditor}
          peekActive={layout.peekActive}
          folderTreeExpanded={layout.folderTreeExpanded}
          filePaths={filePaths}
          activeFilePath={layout.activeFilePath}
          code={activeFile?.content ?? ''}
          isBuilding={isBuilding}
          buildStage4Active={buildStage4Active}
          memoryUsage={memoryUsage}
          hasPreprocessedSource={preprocessedSource !== null}
          jumpToLocation={jumpToLocation}
          simStatus={simSnapshot.status}
          breakpoints={activeFileBreakpoints}
          executionLine={executionLine}
          onToggleBreakpoint={handleToggleBreakpoint}
          onContinue={handleDebugContinue}
          onStepOver={handleDebugStepOver}
          onStepInto={handleDebugStepInto}
          onStepInstruction={handleDebugStepInstruction}
          diagnosticsDrawerSlot={
            <DiagnosticsDrawer
              isOpen={drawerOpen}
              activeTab={drawerTab}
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
              onSelectTab={setDrawerTab}
              onClose={() => setDrawerOpen(false)}
              onSelectDiagnostic={handleSelectDiagnostic}
              onApplyQuickFix={handleApplyQuickFix}
              onOpenManualSection={openManualSection}
            />
          }
          onSelectFile={handleSelectFile}
          onCreateFile={handleCreateFile}
          onRenameFile={handleRenameFile}
          onDeleteFile={handleDeleteFile}
          onTearOff={handleTearOff}
          onCodeChange={handleCodeChange}
          onBuild={() => void handleBuild()}
          onTogglePreprocessedPreview={() => {
            setDrawerTab('preprocessed');
            setDrawerOpen(true);
          }}
          onToggleFolderTree={() =>
            updateLayout((prev) => ({
              ...prev,
              folderTreeExpanded: !prev.folderTreeExpanded,
            }))
          }
          {...getWindowControlProps('mainEditor')}
          onOpenManualSection={openManualSection}
        />
      )}

      {/* Floating Secondary Editor (Tear-off) */}
      {layout && (
        <FloatingSecondaryEditor
          windowState={layout.windows.secondaryEditor}
          peekActive={layout.peekActive}
          filePaths={filePaths}
          activeFilePath={secondaryFilePath}
          code={secondaryFile?.content ?? ''}
          onSelectFile={(path) =>
            updateLayout((prev) => ({ ...prev, secondaryFilePath: path }))
          }
          onCodeChange={(nextCode) => updateFileContent(secondaryFilePath, nextCode)}
          onOpenManualSection={openManualSection}
          onClose={() =>
            updateWindow('secondaryEditor', (win) => ({ ...win, isOpen: false }))
          }
          {...getWindowControlProps('secondaryEditor')}
        />
      )}

      {/* Active Stage Mission Briefing & Hints (Floating Window) */}
      {layout && layout.activeMode === 'lab' && activeStage && (
        <MissionBriefingPanel
          key={activeStage.id}
          stage={activeStage}
          isCleared={stageProgress[activeStageId]?.status === 'cleared'}
          windowState={layout.windows.briefing}
          peekActive={layout.peekActive}
          onOpenManualSection={openManualSection}
          {...getWindowControlProps('briefing')}
        />
      )}

      {/* Floating Reference Manual (Datasheet) */}
      {layout && (
        <FloatingDatasheet
          registry={registry}
          windowState={layout.windows.datasheet}
          peekActive={layout.peekActive}
          activeStageId={activeStageId}
          activeTab={manualTab}
          activeSectionId={manualSectionId}
          liveRegisters={liveRegisters}
          onSelectTab={selectManualTab}
          onSelectSection={setManualSectionId}
          onClose={() =>
            updateWindow('datasheet', (win) => ({ ...win, isOpen: false }))
          }
          {...getWindowControlProps('datasheet')}
        />
      )}

      {/* Floating Oscilloscope (unlocked from stage 1-2) */}
      {layout && activeStageId !== '1-1' && (
        <FloatingOscilloscope
          windowState={layout.windows.oscilloscope}
          peekActive={layout.peekActive}
          stageId={activeStageId}
          simStatus={simSnapshot.status}
          frames={scopeFrames}
          cursorSnapshot={cursorSnapshot}
          onSelectSnapshotCycle={handleSelectSnapshotCycle}
          onToggleSnapBottom={() =>
            updateLayout((prev) => toggleOscilloscopeSnapBottom(prev, getViewportSize()))
          }
          onClose={() =>
            updateWindow('oscilloscope', (win) => ({ ...win, isOpen: false }))
          }
          {...getWindowControlProps('oscilloscope')}
        />
      )}

      {/* [2. Build Pipeline] Glass Overlay */}
      {layout && layout.activeMode === 'build_pipeline' && buildPipelineUnlocked && (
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
      {layout && layout.activeMode === 'tech_tree' && (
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
            const imported = await importWorkspaceZip(zipBytes, {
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

      {/* Bottom-Left Launcher Bar */}
      <footer className="cc-launcher-bar" aria-label="Tool Launcher">
        <button
          type="button"
          className={`cc-launcher-btn ${isLauncherWindowActive('mainEditor') ? 'is-active' : ''}`}
          onClick={() => toggleLauncherWindow('mainEditor')}
        >
          Main Editor
        </button>
        <button
          type="button"
          className={`cc-launcher-btn ${isLauncherWindowActive('testbed') ? 'is-active' : ''}`}
          onClick={() => toggleLauncherWindow('testbed')}
        >
          Testbed
        </button>
        {layout?.windows.secondaryEditor.isOpen && (
          <button
            type="button"
            className={`cc-launcher-btn ${
              !layout.windows.secondaryEditor.isMinimized ? 'is-active' : ''
            }`}
            onClick={() =>
              updateWindow('secondaryEditor', (win) => ({
                ...win,
                isOpen: true,
                isMinimized: !win.isMinimized ? win.isOpen : false,
              }))
            }
          >
            Secondary Editor
          </button>
        )}
        {activeStageId === '1-1' ? (
          <button
            type="button"
            className="cc-launcher-btn is-locked"
            disabled
            title="스테이지 1-2에서 해금됩니다"
          >
            🔒 Oscilloscope
          </button>
        ) : (
          <button
            type="button"
            className={`cc-launcher-btn ${
              layout?.windows.oscilloscope.isOpen && !layout.windows.oscilloscope.isMinimized
                ? 'is-active'
                : ''
            }`}
            onClick={() =>
              updateWindow('oscilloscope', (win) => ({
                ...win,
                isOpen: true,
                isMinimized: !win.isMinimized ? win.isOpen : false,
              }))
            }
          >
            Oscilloscope
          </button>
        )}
        <button
          type="button"
          className={`cc-launcher-btn ${isLauncherWindowActive('datasheet') ? 'is-active' : ''}`}
          onClick={toggleDatasheet}
        >
          Datasheet
        </button>
        <button
          type="button"
          className={`cc-launcher-btn ${isLauncherWindowActive('briefing') ? 'is-active' : ''}`}
          onClick={() => toggleLauncherWindow('briefing')}
        >
          Briefing
        </button>
      </footer>
    </div>
  );
}
