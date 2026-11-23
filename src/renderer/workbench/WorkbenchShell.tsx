import { useCallback, useEffect, useRef, useState } from 'react';
import type { BuildDiagnostic } from '../../core/build/DiagnosticsParser';
import type { MemoryUsageSummary } from '../../core/build/ElfParser';
import {
  clampWorkbenchLayout,
  toggleMainEditorSnapLeft,
  type FloatingWindowState,
  type StageProgressEntry,
  type ViewportSize,
  type WorkbenchLayout,
} from '../../core/persistence/WorkspacePersistence';
import type { PlayerFileRecord } from '../../core/vfs/WorkspaceVfs';
import type {
  WorkspaceBridgeApi,
  WorkspaceSavePayload,
} from '../../main/ipcContract';
import type { EditorJumpLocation } from './CodeMirrorEditor';
import type { DrawerTab } from './DiagnosticsDrawer';
import { FloatingEditor } from './FloatingEditor';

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
  const [datasheetNotice, setDatasheetNotice] = useState(false);

  const [isBuilding, setIsBuilding] = useState(false);
  const [memoryUsage, setMemoryUsage] = useState<MemoryUsageSummary | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('diag');
  const [diagnostics, setDiagnostics] = useState<BuildDiagnostic[]>([]);
  const [rawLog, setRawLog] = useState('');
  const [preprocessedSource, setPreprocessedSource] = useState<string | null>(null);
  const [jumpToLocation, setJumpToLocation] = useState<EditorJumpLocation | null>(null);

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  const updateMainEditor = useCallback(
    (updater: (prev: FloatingWindowState) => FloatingWindowState, immediate = true) => {
      updateLayout(
        (prev) => ({
          ...prev,
          windows: {
            ...prev.windows,
            mainEditor: updater(prev.windows.mainEditor),
          },
        }),
        immediate,
      );
    },
    [updateLayout],
  );

  const handleCodeChange = useCallback(
    (nextCode: string) => {
      if (!layout) {
        return;
      }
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

  const handleBuild = useCallback(async () => {
    setIsBuilding(true);
    try {
      const result = await bridge.buildProject(playerFiles);
      setRawLog(result.rawLog);
      if (result.ok) {
        setMemoryUsage(result.elf.memoryUsage);
        setPreprocessedSource(result.preprocessedSource);
        setDiagnostics([]);
        setDrawerOpen(false);
      } else {
        setMemoryUsage(null);
        setPreprocessedSource(null);
        setDiagnostics(result.diagnostics);
        setDrawerTab('diag');
        setDrawerOpen(true);
      }
    } finally {
      setIsBuilding(false);
    }
  }, [bridge, playerFiles]);

  const handleSelectDiagnostic = useCallback(
    (diag: BuildDiagnostic) => {
      if (diag.file && layout && diag.file === layout.activeFilePath && diag.line) {
        setJumpToLocation((prev) => ({
          line: diag.line!,
          column: diag.column,
          seq: (prev?.seq ?? 0) + 1,
        }));
      } else if (diag.line) {
        setJumpToLocation((prev) => ({
          line: diag.line!,
          column: diag.column,
          seq: (prev?.seq ?? 0) + 1,
        }));
      }
    },
    [layout],
  );

  return (
    <div className="cc-workbench-root">
      {/* 100% Fullscreen Testbed Background Stage */}
      <main className="cc-testbed-stage" data-testid="testbed-stage">
        <div className="cc-testbed-board">
          <div className="cc-testbed-header">
            <span className="cc-badge">TESTBED // STAGE 1-1</span>
            <span>EVSE Virtual MCU Bench (RV32IM · 10 MHz)</span>
          </div>
          <div className="cc-testbed-leds">
            <div className="cc-led-card">
              <span className="cc-led-dot is-off" />
              <span>STATUS LED (Pin 1)</span>
            </div>
            <div className="cc-led-card">
              <span className="cc-led-dot is-off" />
              <span>FAULT LED (Pin 2)</span>
            </div>
            <div className="cc-led-card">
              <span className="cc-led-dot is-off" />
              <span>CONTACTOR COIL (Pin 0)</span>
            </div>
          </div>
        </div>
      </main>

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
          drawerOpen={drawerOpen}
          drawerTab={drawerTab}
          diagnostics={diagnostics}
          rawLog={rawLog}
          preprocessedSource={preprocessedSource}
          jumpToLocation={jumpToLocation}
          onCodeChange={handleCodeChange}
          onBuild={() => void handleBuild()}
          onSelectDrawerTab={setDrawerTab}
          onTogglePreprocessedPreview={() => {
            setDrawerTab('preprocessed');
            setDrawerOpen(true);
          }}
          onCloseDrawer={() => setDrawerOpen(false)}
          onSelectDiagnostic={handleSelectDiagnostic}
          onMoveWindow={(nextX, nextY) =>
            updateMainEditor(
              (win) => ({ ...win, x: nextX, y: nextY, isSnappedLeft: false }),
              false,
            )
          }
          onToggleSnapLeft={() =>
            updateLayout((prev) => toggleMainEditorSnapLeft(prev, getViewportSize()))
          }
          onMinimize={() =>
            updateMainEditor((win) => ({ ...win, isMinimized: true }))
          }
          onToggleFolderTree={() =>
            updateLayout((prev) => ({
              ...prev,
              folderTreeExpanded: !prev.folderTreeExpanded,
            }))
          }
          onFocusWindow={() =>
            updateMainEditor((win) => ({ ...win, zIndex: 20 }), false)
          }
        />
      )}

      {datasheetNotice && (
        <div className="cc-toast" role="status">
          Reference Manual (Datasheet) 창은 다음 수직 슬라이스에서 연결됩니다.
        </div>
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
            updateMainEditor((win) => ({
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
          className="cc-launcher-btn"
          onClick={() => setDatasheetNotice((prev) => !prev)}
        >
          Datasheet
        </button>
      </footer>
    </div>
  );
}
