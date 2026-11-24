import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BuildDiagnostic } from '../../core/build/DiagnosticsParser';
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
import { buildLiveMmioRegisterMap } from '../../core/simulation/MmioBitfields';
import {
  clampWorkbenchLayout,
  toggleMainEditorSnapLeft,
  withFocusedWindow,
  type FloatingWindowState,
  type StageProgressEntry,
  type ViewportSize,
  type WorkbenchLayout,
  type WorkbenchWindowId,
} from '../../core/persistence/WorkspacePersistence';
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
import { MissionBriefingPanel } from './MissionBriefingPanel';
import { TechTreeOverlay } from './TechTreeOverlay';
import { TestbedStage } from './TestbedStage';
import { useDatasheetNavigation } from './useDatasheetNavigation';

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
  contactorCoilOn: false,
  statusLedOn: false,
  faultLedOn: false,
  auxInputOn: false,
  hardFault: null,
  watchVariables: [],
};

interface WorkbenchShellProps {
  bridge: WorkspaceBridgeApi;
}

function getViewportSize(): ViewportSize {
  return {
    width: window.innerWidth || 1440,
    height: window.innerHeight || 900,
  };
}

export function WorkbenchShell({ bridge }: WorkbenchShellProps) {
  const [playerFiles, setPlayerFiles] = useState<PlayerFileRecord[]>([]);
  const [layout, setLayout] = useState<WorkbenchLayout | null>(null);
  const [stageProgress, setStageProgress] = useState<Record<string, StageProgressEntry>>({});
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
  const [jumpToLocation, setJumpToLocation] = useState<EditorJumpLocation | null>(null);
  const [simSnapshot, setSimSnapshot] = useState<SimulationSnapshot>(INITIAL_SIM_SNAPSHOT);
  const [simSpeed, setSimSpeed] = useState(1);
  const [breakpoints, setBreakpoints] = useState<SourceBreakpoint[]>([]);
  const breakpointsRef = useRef<SourceBreakpoint[]>([]);
  breakpointsRef.current = breakpoints;

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const simClientRef = useRef<SimulationClient | null>(null);
  const elfDirtyRef = useRef(true);
  const cachedMainObjectRef = useRef<Uint8Array | null>(null);
  const lastFaultCycleRef = useRef<number | null>(null);
  const latestWorkspaceRef = useRef<{
    playerFiles: PlayerFileRecord[];
    layout: WorkbenchLayout | null;
    stageProgress: Record<string, StageProgressEntry>;
  }>({ playerFiles: [], layout: null, stageProgress: {} });

  latestWorkspaceRef.current = { playerFiles, layout, stageProgress };

  if (simClientRef.current === null) {
    simClientRef.current = new SimulationClient();
  }

  useEffect(() => {
    const client = simClientRef.current!;
    const unsubscribe = client.subscribe((snapshot) => {
      setSimSnapshot(snapshot);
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
    const unsubVerify = client.subscribeVerify((result) => {
      setIsVerifying(false);
      setSimSnapshot(result.snapshot);
      if (result.passed) {
        setDiagnostics([]);
        setDrawerOpen(false);
        const latest = latestWorkspaceRef.current;
        const nextProgress: Record<string, StageProgressEntry> = {
          ...latest.stageProgress,
          [result.stageId]: {
            status: 'cleared',
            clearedAt: new Date().toISOString(),
          },
        };
        const updatedTree = registry.getTechTree(nextProgress);
        for (const chapter of updatedTree.chapters) {
          for (const node of chapter.nodes) {
            if (node.status === 'active' && !nextProgress[node.id]) {
              nextProgress[node.id] = { status: 'not_started' };
            }
          }
        }
        setStageProgress(nextProgress);
        if (latest.layout) {
          void bridge.saveWorkspace({
            playerFiles: latest.playerFiles,
            layout: latest.layout,
            stageProgress: nextProgress,
          });
        }
        return;
      }

      if (result.failureDiagnostic) {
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
    });

    return () => {
      unsubscribe();
      unsubVerify();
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
      setPlayerFiles(snapshot.playerFiles);
      setLayout(snapshot.layout);
      setStageProgress(snapshot.stageProgress);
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
        schedulePersist({ playerFiles, layout: clamped, stageProgress });
        return clamped;
      });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [playerFiles, schedulePersist, stageProgress]);

  const updateLayout = useCallback(
    (updater: (prev: WorkbenchLayout) => WorkbenchLayout, immediate = true) => {
      setLayout((prev) => {
        if (!prev) {
          return prev;
        }
        const next = clampWorkbenchLayout(updater(prev), getViewportSize());
        const payload: WorkspaceSavePayload = { playerFiles, layout: next, stageProgress };
        if (immediate) {
          persistNow(payload);
        } else {
          schedulePersist(payload);
        }
        return next;
      });
    },
    [persistNow, playerFiles, schedulePersist, stageProgress],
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

  const {
    manualTab,
    manualSectionId,
    setManualSectionId,
    selectManualTab,
    openManualSection,
    toggleDatasheet,
  } = useDatasheetNavigation(registry, updateLayout);

  const handleCodeChange = useCallback(
    (nextCode: string) => {
      if (!layout) {
        return;
      }
      elfDirtyRef.current = true;
      cachedMainObjectRef.current = null;
      const targetPath = layout.activeFilePath;
      setPlayerFiles((prev) => {
        const exists = prev.some((f) => f.path === targetPath);
        const nextFiles = exists
          ? prev.map((f) => (f.path === targetPath ? { ...f, content: nextCode } : f))
          : [...prev, { path: targetPath, content: nextCode, mtimeSeq: 1 }];
        schedulePersist({ playerFiles: nextFiles, layout, stageProgress });
        return nextFiles;
      });
    },
    [layout, schedulePersist, stageProgress],
  );

  const activeFile = layout
    ? playerFiles.find((f) => f.path === layout.activeFilePath)
    : undefined;

  const handleBuild = useCallback(async (): Promise<boolean> => {
    setIsBuilding(true);
    try {
      const result = await bridge.buildProject(playerFiles);
      setRawLog(result.rawLog);
      if (result.ok) {
        setMemoryUsage(result.elf.memoryUsage);
        setPreprocessedSource(result.preprocessedSource);
        setDiagnostics([]);
        setDrawerOpen(false);
        elfDirtyRef.current = false;
        cachedMainObjectRef.current = result.objectBytes;
        lastFaultCycleRef.current = null;
        simClientRef.current?.loadElf(result.elf);
        simClientRef.current?.setBreakpoints(breakpointsRef.current);
        return true;
      }
      cachedMainObjectRef.current = null;
      setMemoryUsage(null);
      setPreprocessedSource(null);
      setDiagnostics(result.diagnostics);
      setDrawerTab('diag');
      setDrawerOpen(true);
      return false;
    } finally {
      setIsBuilding(false);
    }
  }, [bridge, playerFiles]);

  const handleSandboxRun = useCallback(async () => {
    if (elfDirtyRef.current || simSnapshot.status === 'idle') {
      const built = await handleBuild();
      if (!built) {
        return;
      }
    } else if (simSnapshot.status === 'fault' || simSnapshot.status === 'halted') {
      lastFaultCycleRef.current = null;
      simClientRef.current?.reset();
    }
    simClientRef.current?.run();
  }, [handleBuild, simSnapshot.status]);

  const handleSandboxPause = useCallback(() => {
    simClientRef.current?.pause();
  }, []);

  const handleSandboxReset = useCallback(() => {
    lastFaultCycleRef.current = null;
    simClientRef.current?.reset();
  }, []);

  const handleVerify = useCallback(async () => {
    setIsVerifying(true);
    try {
      const result = await bridge.buildVerify(
        playerFiles,
        activeStageId,
        cachedMainObjectRef.current ?? undefined,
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
  }, [activeStageId, bridge, playerFiles]);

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
    simClientRef.current?.run();
  }, []);

  const handleDebugStepOver = useCallback(() => {
    simClientRef.current?.stepOver();
  }, []);

  const handleDebugStepInto = useCallback(() => {
    simClientRef.current?.stepInto();
  }, []);

  const handleDebugStepInstruction = useCallback(() => {
    simClientRef.current?.stepInstruction();
  }, []);

  const activeFileBreakpoints = useMemo(
    () => breakpoints.filter((bp) => bp.file === activeFilePath).map((bp) => bp.line),
    [activeFilePath, breakpoints],
  );

  const executionLine = useMemo(() => {
    if (simSnapshot.status !== 'paused' && simSnapshot.status !== 'fault') {
      return null;
    }
    if (!simSnapshot.location) {
      return null;
    }
    return debugPathsMatch(simSnapshot.location.file, activeFilePath)
      ? simSnapshot.location.line
      : null;
  }, [activeFilePath, simSnapshot.location, simSnapshot.status]);

  const liveRegisters = useMemo(
    () => buildLiveMmioRegisterMap(simSnapshot),
    [simSnapshot],
  );

  const handleSelectDiagnostic = useCallback((diag: BuildDiagnostic) => {
    if (diag.line) {
      setJumpToLocation((prev) => ({
        line: diag.line!,
        column: diag.column,
        seq: (prev?.seq ?? 0) + 1,
      }));
    }
  }, []);

  const handleSelectStage = useCallback(
    (stageId: string) => {
      const nextStage = registry.getStage(stageId);
      if (!nextStage) {
        return;
      }
      setManualSectionId(nextStage.defaultManualSectionId ?? 'mcu-gpio');
      updateLayout((prev) => ({
        ...prev,
        activeStageId: stageId,
        activeMode: 'lab',
      }));
    },
    [registry, setManualSectionId, updateLayout],
  );

  const activeStage = registry.getStage(activeStageId) ?? registry.getStage(DEFAULT_STAGE_ID);
  const techTree = useMemo(
    () => registry.getTechTree(stageProgress),
    [registry, stageProgress],
  );

  return (
    <div className="cc-workbench-root">
      {/* 100% Fullscreen Testbed Background Stage */}
      <TestbedStage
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
            className="cc-hud-btn is-locked"
            disabled
            title="Ch 3에서 해금됩니다"
          >
            [🔒 2. Build Pipeline]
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
          activeFilePath={layout.activeFilePath}
          code={activeFile?.content ?? ''}
          isBuilding={isBuilding}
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
              watchPanelSlot={<DebugWatchPanel snapshot={simSnapshot} />}
              onSelectTab={setDrawerTab}
              onClose={() => setDrawerOpen(false)}
              onSelectDiagnostic={handleSelectDiagnostic}
              onOpenManualSection={openManualSection}
            />
          }
          onCodeChange={handleCodeChange}
          onBuild={() => void handleBuild()}
          onTogglePreprocessedPreview={() => {
            setDrawerTab('preprocessed');
            setDrawerOpen(true);
          }}
          onMoveWindow={(nextX, nextY) =>
            updateWindow(
              'mainEditor',
              (win) => ({ ...win, x: nextX, y: nextY, isSnappedLeft: false }),
              false,
            )
          }
          onToggleSnapLeft={() =>
            updateLayout((prev) => toggleMainEditorSnapLeft(prev, getViewportSize()))
          }
          onMinimize={() =>
            updateWindow('mainEditor', (win) => ({ ...win, isMinimized: true }))
          }
          onToggleFolderTree={() =>
            updateLayout((prev) => ({
              ...prev,
              folderTreeExpanded: !prev.folderTreeExpanded,
            }))
          }
          onFocusWindow={() => focusWindow('mainEditor')}
        />
      )}

      {/* Active Stage Mission Briefing & 3-Tier Hints */}
      {layout && layout.activeMode === 'lab' && activeStage && (
        <MissionBriefingPanel
          key={activeStage.id}
          stage={activeStage}
          isCleared={stageProgress[activeStageId]?.status === 'cleared'}
          onOpenManualSection={openManualSection}
        />
      )}

      {/* Floating Reference Manual (Datasheet) */}
      {layout && (
        <FloatingDatasheet
          registry={registry}
          windowState={layout.windows.datasheet}
          peekActive={layout.peekActive}
          activeTab={manualTab}
          activeSectionId={manualSectionId}
          liveRegisters={liveRegisters}
          onSelectTab={selectManualTab}
          onSelectSection={setManualSectionId}
          onMoveWindow={(nextX, nextY) =>
            updateWindow('datasheet', (win) => ({ ...win, x: nextX, y: nextY }), false)
          }
          onClose={() =>
            updateWindow('datasheet', (win) => ({ ...win, isOpen: false }))
          }
          onFocusWindow={() => focusWindow('datasheet')}
        />
      )}

      {/* [3. Tech Tree & Cert] 5-Chapter Overview */}
      {layout && layout.activeMode === 'tech_tree' && (
        <TechTreeOverlay
          tree={techTree}
          activeStageId={activeStageId}
          playableStageIds={playableStageIds}
          onSelectStage={handleSelectStage}
          onReturnToLab={() => updateLayout((prev) => ({ ...prev, activeMode: 'lab' }))}
        />
      )}

      {/* Bottom-Left Launcher Bar */}
      <footer className="cc-launcher-bar" aria-label="Tool Launcher">
        <button
          type="button"
          className={`cc-launcher-btn ${
            layout?.windows.mainEditor.isOpen && !layout.windows.mainEditor.isMinimized
              ? 'is-active'
              : ''
          }`}
          onClick={() =>
            updateWindow('mainEditor', (win) => ({
              ...win,
              isOpen: true,
              isMinimized: !win.isMinimized ? win.isOpen : false,
            }))
          }
        >
          Main Editor
        </button>
        <button
          type="button"
          className="cc-launcher-btn is-locked"
          disabled
          title="M2(1-3)에서 해금됩니다"
        >
          🔒 Oscilloscope
        </button>
        <button
          type="button"
          className={`cc-launcher-btn ${
            layout?.windows.datasheet.isOpen && !layout.windows.datasheet.isMinimized
              ? 'is-active'
              : ''
          }`}
          onClick={toggleDatasheet}
        >
          Datasheet
        </button>
      </footer>
    </div>
  );
}
