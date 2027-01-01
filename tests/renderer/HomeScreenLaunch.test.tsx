// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { EditorView } from '@codemirror/view';
import { App } from '../../src/renderer/App';
import { createDefaultDockedWorkbenchLayout } from '../../src/core/persistence/DockedWorkbenchLayout';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';
import type { AppUpdateStatus, WorkspaceBridgeApi } from '../../src/main/ipcContract';
import { SimulationClient } from '../../src/renderer/simulation/SimulationClient';

describe('Home Screen (A-2) Launch & New Game Flow', () => {
  const originalLocation = window.location;
  const originalScrollTo = HTMLElement.prototype.scrollTo;

  beforeEach(() => {
    window.chargeCraftApi = undefined;
  });

  afterEach(() => {
    cleanup();
    window.chargeCraftApi = undefined;
    HTMLElement.prototype.scrollTo = originalScrollTo;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation,
    });
  });

  it('launches App on A-2 Home Screen without Top HUD or Status Bar when no save exists, and keeps aux window routing', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const quitSpy = vi.fn(async () => undefined);
    bridge.quitApp = quitSpy;
    window.chargeCraftApi = bridge;

    const { unmount } = render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('home-screen')).toBeInTheDocument();
    });

    // No Top HUD or Status Bar on home screen
    expect(document.querySelector('.cc-top-hud')).not.toBeInTheDocument();
    expect(screen.queryByTestId('workbench-status-bar')).not.toBeInTheDocument();

    // TitleBar menus on home screen: File > 종료 only, Help > 업데이트 확인… / 버전 정보 (no Docs & Help)
    expect(screen.getByTestId('titlebar')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('titlebar-menu-file'));
    const fileDropdown = screen.getByTestId('titlebar-dropdown-file');
    expect(within(fileDropdown).getByText('종료')).toBeInTheDocument();
    expect(within(fileDropdown).queryByText('홈 화면으로')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('titlebar-menu-help'));
    const helpDropdown = screen.getByTestId('titlebar-dropdown-help');
    expect(within(helpDropdown).getByText(/업데이트 확인/)).toBeInTheDocument();
    expect(within(helpDropdown).getByText('버전 정보')).toBeInTheDocument();
    expect(within(helpDropdown).queryByText('Docs & Help')).not.toBeInTheDocument();

    // Home screen D2 content
    const home = screen.getByTestId('home-screen');
    expect(home.querySelector('.cc-home-badge [data-icon="bolt"]')).toBeInTheDocument();
    expect(home).toHaveTextContent('RV32IM • IEC 61851-1 EVSE');
    expect(home).not.toHaveTextContent('⚡');
    expect(home).toHaveTextContent('CHARGE CRAFT');

    const continueBtn = screen.getByTestId('home-continue-btn');
    expect(continueBtn).toBeDisabled();
    expect(continueBtn).toHaveTextContent(/저장된 진행 기록이 없습니다/);
    expect(within(continueBtn).queryByRole('progressbar')).not.toBeInTheDocument();

    const secondaryActions = screen.getByTestId('home-secondary-actions');
    const newGameBtn = screen.getByTestId('home-new-game-btn');
    const quitBtn = screen.getByTestId('home-quit-btn');
    expect(secondaryActions).toContainElement(newGameBtn);
    expect(secondaryActions).toContainElement(quitBtn);
    expect(newGameBtn).toBeEnabled();
    expect(newGameBtn).toHaveClass('is-primary');

    // Quit from Home button & TitleBar File > 종료
    fireEvent.click(screen.getByTestId('home-quit-btn'));
    expect(quitSpy).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('titlebar-menu-file'));
    fireEvent.click(screen.getByTestId('titlebar-menuitem-quit'));
    expect(quitSpy).toHaveBeenCalledTimes(2);

    unmount();

    // Auxiliary window URL still routes directly to AuxiliaryWindowView
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        ...originalLocation,
        search: `?auxWindowId=aux-1&auxTarget=${encodeURIComponent(JSON.stringify({ kind: 'scope' }))}`,
      },
    });
    render(<App />);
    expect(screen.getByTestId('auxiliary-window-view')).toBeInTheDocument();
    expect(screen.queryByTestId('home-screen')).not.toBeInTheDocument();
  });

  it('starts new campaign immediately without modal when no save exists, enters Tech Tree (0-1), and opens Stage 0-1 Spotlight on enter', async () => {
    const bridge: WorkspaceBridgeApi = createInMemoryWorkspaceBridge();
    const saveSpy = vi.spyOn(bridge, 'saveWorkspace');
    window.chargeCraftApi = bridge;

    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('home-screen')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('home-new-game-btn'));

    // No confirmation modal should appear
    expect(screen.queryByTestId('home-new-game-confirm-modal')).not.toBeInTheDocument();

    // Saves initial campaign and enters Tech Tree with 0-1 selected
    await waitFor(() => {
      expect(screen.getByTestId('tech-tree-overlay')).toBeInTheDocument();
    });
    expect(saveSpy).toHaveBeenCalled();
    const lastSaveCall = saveSpy.mock.calls[saveSpy.mock.calls.length - 1]?.[0];
    expect(lastSaveCall?.layout.activeStageId).toBe('0-1');
    expect(lastSaveCall?.layout.activeMode).toBe('tech_tree');

    const inspector = screen.getByTestId('tech-node-inspector');
    expect(inspector).toHaveTextContent(/0-1/);

    // Enter Stage 0-1 Lab & Code -> Spotlight welcome orientation card starts
    fireEvent.click(screen.getByTestId('tech-inspector-go-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('spotlight-overlay')).toBeInTheDocument();
    });
    expect(screen.getByTestId('spotlight-overlay')).toHaveAttribute('data-phase', 'welcome');
  });

  it('shows Continue as primary CTA with stage and latest Chapter Certification when save exists, preserves code, and auto-scrolls Tech Tree', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const viewport = { width: 1280, height: 720 };
    const initial = await bridge.loadWorkspace(viewport);
    const savedLayout = {
      ...createDefaultDockedWorkbenchLayout(viewport),
      activeStageId: '2-1',
      activeMode: 'lab' as const,
    };
    const customCode = '// saved player firmware\nint main(void) { return 7; }\n';
    await bridge.saveWorkspace({
      playerFiles: [
        ...initial.playerFiles.filter((f) => f.path !== 'src/main.c'),
        { path: 'src/main.c', content: customCode, mtimeSeq: 5 },
      ],
      layout: savedLayout,
      stageProgress: {
        '0-1': { status: 'cleared', verifiedScenarioRev: 1 },
        '1-1': { status: 'cleared', verifiedScenarioRev: 1 },
        '1-2': { status: 'cleared', verifiedScenarioRev: 1 },
        '1-3': { status: 'cleared', verifiedScenarioRev: 1 },
        '1-4': { status: 'cleared', verifiedScenarioRev: 1 },
        'ch1-cert': { status: 'cleared', verifiedScenarioRev: 1 },
      },
      buildConfig: initial.buildConfig,
    });

    const scrollToSpy = vi.fn();
    HTMLElement.prototype.scrollTo = scrollToSpy;
    window.chargeCraftApi = bridge;

    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('home-screen')).toBeInTheDocument();
    });

    const continueBtn = screen.getByTestId('home-continue-btn');
    expect(continueBtn).toBeEnabled();
    expect(continueBtn).toHaveClass('is-primary');
    expect(continueBtn).toHaveTextContent(/이어하기/);
    expect(continueBtn).toHaveTextContent(/2-1/);
    expect(screen.getByTestId('home-continue-cert')).toHaveTextContent('Ch 1 Certified');
    const progressBar = within(continueBtn).getByRole('progressbar');
    expect(progressBar).toHaveAttribute('aria-valuemin', '0');
    expect(progressBar).toHaveAttribute('aria-valuenow', '6');

    const newGameBtn = screen.getByTestId('home-new-game-btn');
    expect(newGameBtn).not.toHaveClass('is-primary');

    // Click Continue -> enters Tech Tree with 2-1 selected & auto-scrolled
    fireEvent.click(continueBtn);

    await waitFor(() => {
      expect(screen.getByTestId('tech-tree-overlay')).toBeInTheDocument();
    });

    expect(screen.getByTestId('tech-node-inspector')).toHaveTextContent(/2-1/);
    expect(scrollToSpy).toHaveBeenCalled();

    // Enter Stage 2-1 Lab & Code -> preserved custom code, no Stage 0-1 spotlight
    fireEvent.click(screen.getByTestId('tech-inspector-go-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('codemirror-editor')).toBeInTheDocument();
    });
    expect(screen.getByTestId('codemirror-editor').textContent).toContain('saved player firmware');
    expect(screen.queryByTestId('spotlight-overlay')).not.toBeInTheDocument();
  });

  it('renders conditional UpdateBanner on Home Screen', async () => {
    const baseBridge = createInMemoryWorkspaceBridge();
    let updateListener: ((status: AppUpdateStatus) => void) | null = null;
    const bridge: WorkspaceBridgeApi = {
      ...baseBridge,
      getUpdateStatus: async () => ({ state: 'downloaded', version: '2.5.0', source: 'auto' }),
      onUpdateStatus: (listener) => {
        updateListener = listener;
        return () => {
          updateListener = null;
        };
      },
    };
    window.chargeCraftApi = bridge;

    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('home-screen')).toBeInTheDocument();
      expect(screen.getByTestId('update-banner')).toBeInTheDocument();
    });
    expect(screen.getByTestId('update-banner')).toHaveTextContent(/2\.5\.0/);
    expect(updateListener).not.toBeNull();
  });

  it('opens new save modal when saved workspace exists, cancels cleanly via button or Escape, creates non-destructive save on confirm, and persists across remount', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const viewport = { width: 1280, height: 720 };
    const initial = await bridge.loadWorkspace(viewport);
    const starterMainContent =
      initial.playerFiles.find((f) => f.path === 'src/main.c')?.content ?? '';
    const customCode = '// saved player firmware\nint main(void) { return 7; }\n';

    await bridge.saveWorkspace({
      playerFiles: [
        ...initial.playerFiles.filter((f) => f.path !== 'src/main.c'),
        { path: 'src/main.c', content: customCode, mtimeSeq: 5 },
        { path: 'src/custom_driver.c', content: 'void custom_driver(void) {}\n', mtimeSeq: 6 },
      ],
      layout: {
        ...createDefaultDockedWorkbenchLayout(viewport),
        activeStageId: '2-1',
        activeMode: 'lab',
      },
      stageProgress: {
        '0-1': { status: 'cleared', verifiedScenarioRev: 1 },
        '1-1': { status: 'cleared', verifiedScenarioRev: 1 },
        '1-2': { status: 'cleared', verifiedScenarioRev: 1 },
        '1-3': { status: 'cleared', verifiedScenarioRev: 1 },
        '1-4': { status: 'cleared', verifiedScenarioRev: 1 },
        'ch1-cert': { status: 'cleared', verifiedScenarioRev: 1 },
      },
      milestoneSnapshots: {
        'ch1-cert': {
          certId: 'ch1-cert',
          capturedAt: '2026-01-01T00:00:00.000Z',
          files: [{ path: 'src/main.c', content: customCode, mtimeSeq: 5 }],
        },
      },
      buildConfig: {
        ...initial.buildConfig!,
        optLevel: '-O2',
        wall: true,
      },
    });

    const resetSpy = vi.spyOn(bridge, 'resetWorkspace');
    const createSpy = vi.spyOn(bridge, 'createSave');
    window.chargeCraftApi = bridge;

    const { unmount } = render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('home-screen')).toBeInTheDocument();
    });

    // 1. Click New Game -> new save name native <dialog> opens
    fireEvent.click(screen.getByTestId('home-new-game-btn'));
    const modal = screen.getByTestId('home-new-save-modal');
    expect(modal.tagName).toBe('DIALOG');
    expect(modal).not.toHaveAttribute('role');
    expect(modal).not.toHaveAttribute('aria-modal');
    expect(modal).toHaveAccessibleName('새 세이브 시작');
    expect(modal).toBeInTheDocument();

    // 2. Click 취소 -> modal closes, nothing changes
    fireEvent.click(screen.getByTestId('home-new-save-cancel-btn'));
    expect(screen.queryByTestId('home-new-save-modal')).not.toBeInTheDocument();
    expect(resetSpy).not.toHaveBeenCalled();
    expect(createSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId('home-continue-btn')).toHaveTextContent(/2-1/);
    expect(screen.getByTestId('home-continue-cert')).toHaveTextContent('Ch 1 Certified');

    // 3. Re-open modal and trigger native dialog cancel (Escape) -> modal closes, nothing changes
    fireEvent.click(screen.getByTestId('home-new-game-btn'));
    const reopenedModal = screen.getByTestId('home-new-save-modal');
    expect(reopenedModal).toBeInTheDocument();
    fireEvent(reopenedModal, new Event('cancel', { cancelable: true }));
    expect(screen.queryByTestId('home-new-save-modal')).not.toBeInTheDocument();
    expect(resetSpy).not.toHaveBeenCalled();

    const untouched = await bridge.loadWorkspace(viewport);
    expect(untouched.playerFiles.some((f) => f.path === 'src/custom_driver.c')).toBe(true);
    expect(untouched.stageProgress['ch1-cert']?.status).toBe('cleared');
    expect(untouched.milestoneSnapshots?.['ch1-cert']).toBeDefined();

    // 4. Re-open modal and click 새 세이브로 시작 -> creates new save and enters Tech Tree (0-1, 0 / N Cleared)
    fireEvent.click(screen.getByTestId('home-new-game-btn'));
    fireEvent.click(screen.getByTestId('home-new-save-confirm-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('tech-tree-overlay')).toBeInTheDocument();
    });
    expect(resetSpy).not.toHaveBeenCalled();
    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('home-new-save-modal')).not.toBeInTheDocument();
    expect(screen.getByTestId('tech-node-inspector')).toHaveTextContent(/0-1/);
    expect(screen.getByTestId('tech-node-inspector')).toHaveTextContent(/첫 LED 켜기/);
    expect(screen.getByTestId('tech-tree-overlay')).toHaveTextContent(/0 \/ \d+ Cleared/);

    // 5. Enter Stage 0-1 Lab & Code -> starter code restored, custom file not in new save, Stage 0-1 Spotlight starts
    fireEvent.click(screen.getByTestId('tech-inspector-go-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('codemirror-editor')).toBeInTheDocument();
      expect(screen.getByTestId('spotlight-overlay')).toBeInTheDocument();
    });
    expect(screen.getByTestId('spotlight-overlay')).toHaveAttribute('data-phase', 'welcome');
    expect(screen.getByTestId('codemirror-editor').textContent).not.toContain('saved player firmware');
    expect(screen.getByTestId('codemirror-editor').textContent).toContain(
      starterMainContent.trim().split('\n')[0] ?? '',
    );

    unmount();

    // 6. Remount App with same bridge -> continues on newly created save at Stage 0-1
    render(<App />);
    await waitFor(() => {
      expect(screen.getByTestId('home-screen')).toBeInTheDocument();
    });
    const remountContinue = screen.getByTestId('home-continue-btn');
    expect(remountContinue).toBeEnabled();
    expect(remountContinue).toHaveTextContent(/Stage 0-1/);
    expect(remountContinue).toHaveTextContent(/0\/\d+ Cleared/);
    expect(screen.queryByTestId('home-continue-cert')).not.toBeInTheDocument();
  });

  it('provides File > 홈 화면으로 and Tech Tree [← 홈 화면] in-game without adding a Top HUD home button', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    window.chargeCraftApi = bridge;

    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('home-screen')).toBeInTheDocument();
    });

    // Enter Tech Tree via New Game
    fireEvent.click(screen.getByTestId('home-new-game-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('tech-tree-overlay')).toBeInTheDocument();
    });

    // Top HUD has only the 3 mode tabs and no home button
    const hudModes = document.querySelector('.cc-hud-modes');
    expect(hudModes).toBeInTheDocument();
    expect(hudModes?.querySelectorAll('button')).toHaveLength(3);
    expect(within(hudModes as HTMLElement).queryByText(/홈 화면/)).not.toBeInTheDocument();

    // Tech Tree header has [← 홈 화면] button and clicking it returns to HomeScreen
    const techHomeBtn = screen.getByTestId('tech-return-home-btn');
    expect(techHomeBtn).toHaveTextContent('← 홈 화면');
    fireEvent.click(techHomeBtn);

    await waitFor(() => {
      expect(screen.getByTestId('home-screen')).toBeInTheDocument();
    });

    // Home screen File menu does NOT show 홈 화면으로
    fireEvent.click(screen.getByTestId('titlebar-menu-file'));
    expect(
      within(screen.getByTestId('titlebar-dropdown-file')).queryByText('홈 화면으로'),
    ).not.toBeInTheDocument();

    // Continue back to Tech Tree -> enter Lab & Code
    fireEvent.click(screen.getByTestId('home-continue-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('tech-tree-overlay')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('tech-inspector-go-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('codemirror-editor')).toBeInTheDocument();
    });

    // In-game File menu shows 홈 화면으로 at top above separator and 종료
    fireEvent.click(screen.getByTestId('titlebar-menu-file'));
    const fileDropdown = screen.getByTestId('titlebar-dropdown-file');
    const items = Array.from(fileDropdown.children);
    expect(items[0]).toHaveTextContent('홈 화면으로');
    expect(items[1]).toHaveAttribute('role', 'separator');
    expect(items[2]).toHaveTextContent('종료');

    fireEvent.click(screen.getByTestId('titlebar-menuitem-return-to-home'));
    await waitFor(() => {
      expect(screen.getByTestId('home-screen')).toBeInTheDocument();
    });
  });

  it('flushes pending debounced save, stops running simulation, closes auxiliary windows, and updates Continue summary on return to home', async () => {
    const bridge = createInMemoryWorkspaceBridge(new NativeCompilerToolchain());
    const viewport = { width: 1280, height: 800 };
    const initial = await bridge.loadWorkspace(viewport);

    const runningFirmware = `#include <stdint.h>
#define GPIO_DIR  (*(volatile uint32_t *)0x40001000u)
#define GPIO_BSRR (*(volatile uint32_t *)0x4000100Cu)

int main(void) {
  GPIO_DIR = 0x7u;
  GPIO_BSRR = (1u << 1);
  while (1) {}
  return 0;
}
`;
    const editedFirmware = runningFirmware.replace('GPIO_BSRR = (1u << 1);', 'GPIO_BSRR = (1u << 1); // edited');

    await bridge.saveWorkspace({
      playerFiles: [
        { path: 'src/main.c', content: runningFirmware, mtimeSeq: 2 },
        { path: 'include/hal_led.h', content: '#pragma once\n', mtimeSeq: 2 },
      ],
      layout: {
        ...createDefaultDockedWorkbenchLayout(viewport),
        activeStageId: '1-3',
        activeMode: 'lab',
        bottomPanel: {
          ...createDefaultDockedWorkbenchLayout(viewport).bottomPanel,
          isOpen: true,
          activeTab: 'scope',
        },
        editor: {
          ...createDefaultDockedWorkbenchLayout(viewport).editor,
          primaryPane: {
            tabs: [
              { kind: 'file', path: 'src/main.c' },
              { kind: 'file', path: 'include/hal_led.h' },
            ],
            activeTabIndex: 0,
          },
        },
      },
      stageProgress: {
        '0-1': { status: 'cleared', verifiedScenarioRev: 1 },
        '1-1': { status: 'cleared', verifiedScenarioRev: 1 },
        '1-2': { status: 'cleared', verifiedScenarioRev: 1 },
        '1-3': { status: 'cleared', verifiedScenarioRev: 1 },
        '1-4': { status: 'cleared', verifiedScenarioRev: 1 },
        'ch1-cert': { status: 'cleared', verifiedScenarioRev: 1 },
      },
      milestoneSnapshots: {},
      buildConfig: initial.buildConfig,
    });

    const resetSimSpy = vi.spyOn(SimulationClient.prototype, 'reset');
    const closeAllAuxSpy = vi.spyOn(bridge, 'closeAllAuxiliaryWindows' as keyof WorkspaceBridgeApi);
    window.chargeCraftApi = bridge;

    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('home-screen')).toBeInTheDocument();
    });

    // Enter via Continue -> Tech Tree -> Lab & Code
    fireEvent.click(screen.getByTestId('home-continue-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('tech-tree-overlay')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('tech-inspector-go-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('codemirror-editor')).toBeInTheDocument();
      expect(screen.getByTestId('sandbox-run-btn')).toBeInTheDocument();
    });

    // 1. Start simulation
    fireEvent.click(screen.getByTestId('sandbox-run-btn'));
    await waitFor(
      () => {
        expect(screen.getByTestId('testbed-led-status')).toHaveAttribute('data-on', 'true');
      },
      { timeout: 4000 },
    );

    // 2. Pop out secondary editor tab & Oscilloscope into auxiliary windows
    const secondTab = await screen.findByTestId('editor-tab-primary-1');
    fireEvent.contextMenu(secondTab);
    fireEvent.click(screen.getByTestId('tab-context-popout'));
    await waitFor(() => {
      expect(screen.queryByTestId('editor-tab-primary-1')).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('popout-scope-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('scope-popped-out-placeholder')).toBeInTheDocument();
    });

    // 3. Edit code in src/main.c (triggers 150ms debounced save & dirtyPaths)
    const saveSpy = vi.spyOn(bridge, 'saveWorkspace');
    const cmContent = screen.getByTestId('codemirror-editor').querySelector('.cm-content')!;
    const view = EditorView.findFromDOM(cmContent as HTMLElement)!;
    act(() => {
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: editedFirmware },
      });
    });

    // Dirty indicator is visible while debounce timer is pending
    expect(screen.getByTestId('editor-tab-primary-0')).toHaveTextContent('●');

    // 4. Immediately click File > 홈 화면으로 before debounce timer fires
    fireEvent.click(screen.getByTestId('titlebar-menu-file'));
    fireEvent.click(screen.getByTestId('titlebar-menuitem-return-to-home'));

    await waitFor(() => {
      expect(screen.getByTestId('home-screen')).toBeInTheDocument();
    });

    // Verify immediate flush save, sim stop, aux close, and latest Continue summary
    expect(saveSpy).toHaveBeenCalled();
    expect(resetSimSpy).toHaveBeenCalled();
    expect(closeAllAuxSpy).toHaveBeenCalledTimes(1);

    const persisted = await bridge.loadWorkspace(viewport);
    expect(persisted.playerFiles.find((f) => f.path === 'src/main.c')?.content).toBe(editedFirmware);
    expect(
      persisted.layout.editor.primaryPane.tabs.some(
        (t) => t.kind === 'file' && t.path === 'include/hal_led.h',
      ),
    ).toBe(true);

    const continueBtn = screen.getByTestId('home-continue-btn');
    expect(continueBtn).toHaveTextContent(/Stage 1-3/);
    expect(screen.getByTestId('home-continue-cert')).toHaveTextContent('Ch 1 Certified');

    // 5. Re-enter via Continue -> Lab & Code: saved code & restored tab present, no dirty ●
    fireEvent.click(continueBtn);
    await waitFor(() => {
      expect(screen.getByTestId('tech-tree-overlay')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('tech-inspector-go-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('codemirror-editor')).toBeInTheDocument();
    });
    expect(screen.getByTestId('editor-tab-primary-0')).not.toHaveTextContent('●');
    expect(screen.getByTestId('editor-tab-primary-1')).toHaveTextContent('include/hal_led.h');
    fireEvent.click(screen.getByTestId('editor-tab-primary-0'));
    expect(screen.getByTestId('codemirror-editor').textContent).toContain('// edited');
    expect(screen.getByTestId('workbench-status-bar')).not.toHaveTextContent('MCU: RUNNING');
    expect(screen.getByTestId('testbed-led-status')).toHaveAttribute('data-on', 'false');
  }, 15000);
});
