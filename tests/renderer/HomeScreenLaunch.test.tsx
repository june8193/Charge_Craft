// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '../../src/renderer/App';
import { createDefaultDockedWorkbenchLayout } from '../../src/core/persistence/DockedWorkbenchLayout';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';
import type { AppUpdateStatus, WorkspaceBridgeApi } from '../../src/main/ipcContract';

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

    // Home screen A-2 content
    const home = screen.getByTestId('home-screen');
    expect(home).toHaveTextContent('⚡ RV32IM • IEC 61851-1 EVSE');
    expect(home).toHaveTextContent('CHARGE CRAFT');

    const continueBtn = screen.getByTestId('home-continue-btn');
    expect(continueBtn).toBeDisabled();
    expect(continueBtn).toHaveTextContent(/저장된 진행 기록이 없습니다/);

    const newGameBtn = screen.getByTestId('home-new-game-btn');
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
    expect(continueBtn).toHaveTextContent(/▶ 이어하기/);
    expect(continueBtn).toHaveTextContent(/2-1/);
    expect(screen.getByTestId('home-continue-cert')).toHaveTextContent('Ch 1 Certified');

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

  it('opens simple confirm modal when saved workspace exists, cancels cleanly via button or Escape, resets atomically on confirm, and persists across remount', async () => {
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
    const saveSpy = vi.spyOn(bridge, 'saveWorkspace');
    window.chargeCraftApi = bridge;

    const { unmount } = render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('home-screen')).toBeInTheDocument();
    });

    // 1. Click New Game -> simple confirm modal opens
    fireEvent.click(screen.getByTestId('home-new-game-btn'));
    const modal = screen.getByTestId('home-new-game-confirm-modal');
    expect(modal).toBeInTheDocument();

    // 2. Click 취소 -> modal closes, nothing changes
    fireEvent.click(screen.getByTestId('home-new-game-cancel-btn'));
    expect(screen.queryByTestId('home-new-game-confirm-modal')).not.toBeInTheDocument();
    expect(resetSpy).not.toHaveBeenCalled();
    expect(saveSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId('home-continue-btn')).toHaveTextContent(/2-1/);
    expect(screen.getByTestId('home-continue-cert')).toHaveTextContent('Ch 1 Certified');

    // 3. Re-open modal and press Escape -> modal closes, nothing changes
    fireEvent.click(screen.getByTestId('home-new-game-btn'));
    expect(screen.getByTestId('home-new-game-confirm-modal')).toBeInTheDocument();
    fireEvent.keyDown(screen.getByTestId('home-new-game-confirm-modal'), { key: 'Escape' });
    expect(screen.queryByTestId('home-new-game-confirm-modal')).not.toBeInTheDocument();
    expect(resetSpy).not.toHaveBeenCalled();

    const untouched = await bridge.loadWorkspace(viewport);
    expect(untouched.playerFiles.some((f) => f.path === 'src/custom_driver.c')).toBe(true);
    expect(untouched.stageProgress['ch1-cert']?.status).toBe('cleared');
    expect(untouched.milestoneSnapshots?.['ch1-cert']).toBeDefined();

    // 4. Re-open modal and click 초기화 후 새로 시작 -> resets and enters Tech Tree (0-1, 0 / N Cleared)
    fireEvent.click(screen.getByTestId('home-new-game-btn'));
    fireEvent.click(screen.getByTestId('home-new-game-confirm-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('tech-tree-overlay')).toBeInTheDocument();
    });
    expect(resetSpy).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('home-new-game-confirm-modal')).not.toBeInTheDocument();
    expect(screen.getByTestId('tech-node-inspector')).toHaveTextContent(/0-1/);
    expect(screen.getByTestId('tech-node-inspector')).toHaveTextContent(/첫 LED 켜기/);
    expect(screen.getByTestId('tech-tree-overlay')).toHaveTextContent(/0 \/ \d+ Cleared/);

    // 5. Enter Stage 0-1 Lab & Code -> starter code restored, custom file gone, Stage 0-1 Spotlight starts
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

    // 6. Remount App with same bridge -> stays reset at Stage 0-1 (no old save resurrection)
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
});
