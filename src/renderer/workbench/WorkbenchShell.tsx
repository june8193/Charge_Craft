import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BuildDiagnostic } from '../../core/build/DiagnosticsParser';
import type { MemoryUsageSummary } from '../../core/build/ElfParser';
import {
  CurriculumRegistry,
  DEFAULT_STAGE_ID,
} from '../../core/curriculum/CurriculumRegistry';
import type { SimulationSnapshot } from '../../core/simulation/SimulationSession';
import {
  clampWorkbenchLayout,
  toggleMainEditorSnapLeft,
  toggleWindowMaximize,
  withFocusedWindow,
  type FloatingWindowState,
  type StageProgressEntry,
  type WindowBounds,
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
import { FloatingDatasheet } from './FloatingDatasheet';
import { FloatingEditor } from './FloatingEditor';
import { MissionBriefingPanel } from './MissionBriefingPanel';
import { TechTreeOverlay } from './TechTreeOverlay';
import { TestbedStage } from './TestbedStage';
import { useDatasheetNavigation } from './useDatasheetNavigation';
import { getViewportSize } from './useWindowResize';

const INITIAL_SIM_SNAPSHOT: SimulationSnapshot = {
  status: 'idle',
  cycleCount: 0,
  elapsedMs: 0,
  gpioDir: 0,
  gpioOut: 0,
  gpioIn: 0,
  contactorCoilOn: false,
  statusLedOn: false,
  faultLedOn: false,
  auxInputOn: false,
  hardFault: null,
};

interface WorkbenchShellProps {
  bridge: WorkspaceBridgeApi;
}

export function WorkbenchShell({ bridge }: WorkbenchShellProps) {
  const [playerFiles, setPlayerFiles] = useState<PlayerFileRecord[]>([]);
  const [layout, setLayout] = useState<WorkbenchLayout | null>(null);
  const [stageProgress, setStageProgress] = useState<Record<string, StageProgressEntry>>({});
  const registry = useMemo(() => new CurriculumRegistry(), []);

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

  const getWindowControlProps = useCallback(
    (windowKey: WorkbenchWindowId) => {
      const applyWindowBounds = (patch: Partial<WindowBounds>) =>
        updateWindow(
          windowKey,
          (win) => ({
            ...win,
            ...patch,
            isSnappedLeft: false,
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
        DEFAULT_STAGE_ID,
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
      simClientRef.current?.verifyElf(result.elf, DEFAULT_STAGE_ID);
    } catch (err) {
      setIsVerifying(false);
      throw err;
    }
  }, [bridge, playerFiles]);

  const handleChangeSpeed = useCallback((nextSpeed: number) => {
    setSimSpeed(nextSpeed);
    simClientRef.current?.setSpeed(nextSpeed);
  }, []);

  const handleToggleAux = useCallback(() => {
    simClientRef.current?.setAuxInput(!simSnapshot.auxInputOn);
  }, [simSnapshot.auxInputOn]);

  const handleSelectDiagnostic = useCallback((diag: BuildDiagnostic) => {
    if (diag.line) {
      setJumpToLocation((prev) => ({
        line: diag.line!,
        column: diag.column,
        seq: (prev?.seq ?? 0) + 1,
      }));
    }
  }, []);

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

  const activeStage = registry.getStage(DEFAULT_STAGE_ID);
  const techTree = useMemo(
    () => registry.getTechTree(stageProgress),
    [registry, stageProgress],
  );

  return (
    <div className="cc-workbench-root">
      {/* 100% Fullscreen Testbed Background Stage + Floating Testbed Window */}
      <TestbedStage
        windowState={layout?.windows.testbed ?? null}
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
          diagnosticsDrawerSlot={
            <DiagnosticsDrawer
              isOpen={drawerOpen}
              activeTab={drawerTab}
              diagnostics={diagnostics}
              rawLog={rawLog}
              preprocessedSource={preprocessedSource}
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
          onToggleSnapLeft={() =>
            updateLayout((prev) => toggleMainEditorSnapLeft(prev, getViewportSize()))
          }
          onToggleFolderTree={() =>
            updateLayout((prev) => ({
              ...prev,
              folderTreeExpanded: !prev.folderTreeExpanded,
            }))
          }
          {...getWindowControlProps('mainEditor')}
        />
      )}

      {/* Stage 1-1 Mission Briefing & 3-Tier Hints */}
      {layout && layout.activeMode === 'lab' && activeStage && (
        <MissionBriefingPanel
          stage={activeStage}
          isCleared={stageProgress[DEFAULT_STAGE_ID]?.status === 'cleared'}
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
          onSelectTab={selectManualTab}
          onSelectSection={setManualSectionId}
          onClose={() =>
            updateWindow('datasheet', (win) => ({ ...win, isOpen: false }))
          }
          {...getWindowControlProps('datasheet')}
        />
      )}

      {/* [3. Tech Tree & Cert] 5-Chapter Overview */}
      {layout && layout.activeMode === 'tech_tree' && (
        <TechTreeOverlay
          tree={techTree}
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
          className={`cc-launcher-btn ${isLauncherWindowActive('datasheet') ? 'is-active' : ''}`}
          onClick={toggleDatasheet}
        >
          Datasheet
        </button>
      </footer>
    </div>
  );
}
