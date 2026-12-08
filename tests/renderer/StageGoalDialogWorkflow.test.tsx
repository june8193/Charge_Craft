// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  InMemoryStorage,
  type StageProgressEntry,
} from '../../src/core/persistence/WorkspacePersistence';
import { STAGE_1_1_BIT_UTILS_H } from '../../src/core/starter/starterFiles';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { createInMemoryWorkspaceBridge, createWorkspaceService } from '../../src/main/workspaceService';
import type { WorkspaceBridgeApi, WorkspaceSnapshotDto } from '../../src/main/ipcContract';
import type { DockedWorkbenchLayout } from '../../src/core/persistence/DockedWorkbenchLayout';
import { WorkbenchShell } from '../../src/renderer/workbench/WorkbenchShell';

function createPersistentBridge(storage: InMemoryStorage): WorkspaceBridgeApi {
  const service = createWorkspaceService(storage, new NativeCompilerToolchain());
  return {
    loadWorkspace: (viewport) => service.load(viewport),
    saveWorkspace: (payload) => service.save(payload),
    buildProject: (playerFiles, stageId, buildConfig) =>
      service.build(playerFiles, stageId, buildConfig),
    buildVerify: (playerFiles, stageId, cachedMainObjectBytes, buildConfig) =>
      service.buildVerify(playerFiles, stageId, cachedMainObjectBytes, buildConfig),
  };
}

async function setupWorkspaceBridge(options: {
  activeStageId: string;
  activeMode?: DockedWorkbenchLayout['activeMode'];
  stageProgress?: Record<string, StageProgressEntry>;
  playerFiles?: WorkspaceSnapshotDto['playerFiles'];
  wrapBridge?: (base: WorkspaceBridgeApi) => WorkspaceBridgeApi;
}): Promise<WorkspaceBridgeApi> {
  const storage = new InMemoryStorage();
  const baseBridge = createPersistentBridge(storage);
  const bridge = options.wrapBridge ? options.wrapBridge(baseBridge) : baseBridge;
  const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
  await bridge.saveWorkspace({
    ...initial,
    layout: {
      ...initial.layout,
      activeStageId: options.activeStageId,
      ...(options.activeMode ? { activeMode: options.activeMode } : {}),
    },
    ...(options.stageProgress
      ? { stageProgress: { ...initial.stageProgress, ...options.stageProgress } }
      : {}),
    ...(options.playerFiles ? { playerFiles: options.playerFiles } : {}),
  });
  return bridge;
}

const GOLDEN_0_1_FIRMWARE = `#include <stdint.h>
#define GPIO_DIR (*(volatile uint32_t *)0x40001000u)
#define GPIO_OUT (*(volatile uint32_t *)0x40001004u)
void tutorial_turn_on_status_led(void) {
  GPIO_DIR |= (1u << 1);
  GPIO_OUT |= (1u << 1);
}
int main(void) {
  tutorial_turn_on_status_led();
  while (1) {}
  return 0;
}
`;

const GOLDEN_1_2_FIRMWARE = `#include <stdint.h>
#include <stdbool.h>
#define GPIO_DIR (*(volatile uint32_t *)0x40001000u)
#define GPIO_OUT (*(volatile uint32_t *)0x40001004u)
#define GPIO_IN (*(volatile uint32_t *)0x40001008u)
void gpio_init_outputs(void) { GPIO_DIR |= (1u << 0) | (1u << 1) | (1u << 2); }
static void gpio_write_pin(uint32_t pin, bool on) {
  if (on) { GPIO_OUT |= (1u << pin); } else { GPIO_OUT &= ~(1u << pin); }
}
void gpio_set_status_led(bool on) { gpio_write_pin(1u, on); }
void gpio_set_fault_led(bool on) { gpio_write_pin(2u, on); }
void gpio_set_contactor_coil(bool on) { gpio_write_pin(0u, on); }
bool gpio_read_aux(void) { return (GPIO_IN & (1u << 8)) != 0u; }
int main(void) {
  gpio_init_outputs();
  while (1) { gpio_set_status_led(true); }
  return 0;
}
`;

describe('WorkbenchShell StageGoalDialog Workflow Integration', () => {
  it('opens StageGoalDialog when entering 1-1 from Tech Tree (uncleared and cleared re-entry) and closes on CTA', async () => {
    const bridge = await setupWorkspaceBridge({
      activeStageId: '0-1',
      activeMode: 'tech_tree',
      stageProgress: {
        '0-1': { status: 'cleared', clearedAt: '2026-12-08T00:00:00Z' },
      },
    });

    const firstRender = render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('tech-node-1-1')).toBeInTheDocument();
    });

    // Uncleared 1-1 entry via Tech Tree inspector
    fireEvent.click(screen.getByTestId('tech-node-1-1'));
    fireEvent.click(screen.getByTestId('tech-inspector-go-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('stage-goal-dialog')).toBeInTheDocument();
    });
    expect(screen.getByTestId('stage-goal-dialog')).toHaveTextContent('Stage 1-1 · CH 1');
    expect(screen.queryByTestId('stage-goal-dialog-cleared-badge')).not.toBeInTheDocument();
    expect(screen.getByTestId('stage-goal-dialog-cta-btn')).toHaveTextContent('미션 시작하기 →');

    // Close via CTA
    fireEvent.click(screen.getByTestId('stage-goal-dialog-cta-btn'));
    expect(screen.queryByTestId('stage-goal-dialog')).not.toBeInTheDocument();
    firstRender.unmount();

    // Mark 1-1 cleared and re-enter 1-1 via Tech Tree double-click
    const bridge2 = await setupWorkspaceBridge({
      activeStageId: '0-1',
      activeMode: 'tech_tree',
      stageProgress: {
        '0-1': { status: 'cleared', clearedAt: '2026-12-08T00:00:00Z' },
        '1-1': { status: 'cleared', clearedAt: '2026-12-08T00:01:00Z' },
      },
    });

    render(<WorkbenchShell bridge={bridge2} />);

    await waitFor(() => {
      expect(screen.getByTestId('tech-node-1-1')).toBeInTheDocument();
    });
    fireEvent.doubleClick(screen.getByTestId('tech-node-1-1'));

    await waitFor(() => {
      expect(screen.getByTestId('stage-goal-dialog')).toBeInTheDocument();
    });
    expect(screen.getByTestId('stage-goal-dialog-cleared-badge')).toHaveTextContent('CLEARED');
    expect(screen.getByTestId('stage-goal-dialog-cta-btn')).toHaveTextContent('확인');
  });

  it('does not open StageGoalDialog when entering 0-1 and keeps SpotlightOverlay active', async () => {
    const bridge = await setupWorkspaceBridge({
      activeStageId: '0-1',
      activeMode: 'tech_tree',
    });

    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('tech-node-0-1')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('tech-node-0-1'));
    fireEvent.click(screen.getByTestId('tech-inspector-go-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('spotlight-overlay')).toBeInTheDocument();
    });
    expect(screen.queryByTestId('stage-goal-dialog')).not.toBeInTheDocument();
  });

  it('closes StageGoalDialog on non-lab mode switch and does not reopen when returning to Lab & Code on the same stage', async () => {
    const bridge = await setupWorkspaceBridge({
      activeStageId: '2-2',
      activeMode: 'tech_tree',
      stageProgress: {
        '0-1': { status: 'cleared', clearedAt: '2026-12-08T00:00:00Z' },
        '1-1': { status: 'cleared', clearedAt: '2026-12-08T00:01:00Z' },
        '1-2': { status: 'cleared', clearedAt: '2026-12-08T00:02:00Z' },
        '1-3': { status: 'cleared', clearedAt: '2026-12-08T00:03:00Z' },
        '1-4': { status: 'cleared', clearedAt: '2026-12-08T00:04:00Z' },
        '1-5': { status: 'cleared', clearedAt: '2026-12-08T00:05:00Z' },
        'ch1-cert': { status: 'cleared', clearedAt: '2026-12-08T00:06:00Z' },
        '2-1': { status: 'cleared', clearedAt: '2026-12-08T00:07:00Z' },
      },
    });

    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('tech-node-2-2')).toBeInTheDocument();
    });

    // Enter 2-2 -> StageGoalDialog opens
    fireEvent.click(screen.getByTestId('tech-node-2-2'));
    fireEvent.click(screen.getByTestId('tech-inspector-go-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('stage-goal-dialog')).toBeInTheDocument();
    });

    // Switch to Build Pipeline while dialog is open -> dialog closes and stays closed on return to Lab & Code
    fireEvent.click(screen.getByTestId('hud-mode-build-pipeline'));
    expect(screen.queryByTestId('stage-goal-dialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Lab & Code$/i }));
    expect(screen.queryByTestId('stage-goal-dialog')).not.toBeInTheDocument();

    // Switch to Tech Tree & Cert and return to Lab & Code without selecting a stage -> dialog stays closed
    fireEvent.click(screen.getByRole('button', { name: /Tech Tree & Cert/i }));
    await waitFor(() => {
      expect(screen.getByTestId('tech-tree-overlay')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Lab & Code로 돌아가기/i }));
    expect(screen.queryByTestId('stage-goal-dialog')).not.toBeInTheDocument();
  });

  it('opens StageGoalDialog for target stage from VerifyClearModal and inline VerifyFeedbackCard next-stage CTAs', async () => {
    // 1) VerifyClearModal next-stage CTA
    const bridge1 = await setupWorkspaceBridge({
      activeStageId: '0-1',
      playerFiles: [{ path: 'src/main.c', content: GOLDEN_0_1_FIRMWARE, mtimeSeq: 2 }],
    });

    const view1 = render(<WorkbenchShell bridge={bridge1} />);
    await waitFor(() => {
      expect(screen.getByTestId('verify-btn')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('verify-btn'));
    await waitFor(
      () => {
        expect(screen.getByTestId('verify-clear-modal')).toBeInTheDocument();
      },
      { timeout: 10000 },
    );
    expect(screen.queryByTestId('stage-goal-dialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('verify-clear-modal-next-stage-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('stage-goal-dialog')).toBeInTheDocument();
    });
    expect(screen.getByTestId('stage-goal-dialog')).toHaveTextContent('Stage 1-1 · CH 1');
    expect(screen.queryByTestId('verify-clear-modal')).not.toBeInTheDocument();
    view1.unmount();

    // 2) Inline VerifyFeedbackCard next-stage CTA (after dismissing VerifyClearModal)
    const bridge2 = await setupWorkspaceBridge({
      activeStageId: '0-1',
      playerFiles: [{ path: 'src/main.c', content: GOLDEN_0_1_FIRMWARE, mtimeSeq: 2 }],
    });

    render(<WorkbenchShell bridge={bridge2} />);
    await waitFor(() => {
      expect(screen.getByTestId('verify-btn')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('verify-btn'));
    await waitFor(
      () => {
        expect(screen.getByTestId('verify-clear-modal')).toBeInTheDocument();
      },
      { timeout: 10000 },
    );

    fireEvent.click(screen.getByTestId('verify-clear-modal-keep-coding-btn'));
    expect(screen.queryByTestId('verify-clear-modal')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('verify-feedback-next-stage-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('stage-goal-dialog')).toBeInTheDocument();
    });
    expect(screen.getByTestId('stage-goal-dialog')).toHaveTextContent('Stage 1-1 · CH 1');
  }, 20000);

  it('opens StageGoalDialog for regressed stage from VerifyRegressionBanner CTA', async () => {
    let resolveRecheck!: () => void;
    const recheckGate = new Promise<void>((resolve) => {
      resolveRecheck = resolve;
    });
    let recheck11Started = false;

    const bridge = await setupWorkspaceBridge({
      activeStageId: '1-2',
      playerFiles: [
        { path: 'include/bit_utils.h', content: STAGE_1_1_BIT_UTILS_H, mtimeSeq: 2 },
        { path: 'src/main.c', content: GOLDEN_1_2_FIRMWARE, mtimeSeq: 2 },
      ],
      stageProgress: {
        '0-1': { status: 'cleared', clearedAt: '2026-12-08T00:00:00Z' },
        '1-1': { status: 'cleared', clearedAt: '2026-12-08T00:01:00Z' },
      },
      wrapBridge: (baseBridge) => ({
        ...baseBridge,
        buildVerify: async (playerFiles, stageId, cachedMainObjectBytes, buildConfig) => {
          if (stageId === '1-1' && recheck11Started) {
            await recheckGate;
            return {
              ok: false,
              failedStage: 'compile',
              rawLog: 'simulated regression on 1-1',
              diagnostics: [],
            };
          }
          const res = await baseBridge.buildVerify(
            playerFiles,
            stageId,
            cachedMainObjectBytes,
            buildConfig,
          );
          if (stageId === '1-2') {
            recheck11Started = true;
          }
          return res;
        },
      }),
    });

    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('verify-btn')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('verify-btn'));
    await waitFor(
      () => {
        expect(screen.getByTestId('verify-clear-modal')).toBeInTheDocument();
      },
      { timeout: 10000 },
    );

    await act(async () => {
      resolveRecheck();
    });

    await waitFor(() => {
      expect(screen.getByTestId('verify-clear-modal-regression-stage-1-1')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('verify-clear-modal-regression-stage-1-1'));
    await waitFor(() => {
      expect(screen.getByTestId('stage-goal-dialog')).toBeInTheDocument();
    });
    expect(screen.getByTestId('stage-goal-dialog')).toHaveTextContent('Stage 1-1 · CH 1');
  }, 20000);

  it('closes open StageGoalDialog when returning to home screen and keeps it closed after resuming', async () => {
    const bridge = await setupWorkspaceBridge({
      activeStageId: '0-1',
      activeMode: 'tech_tree',
      stageProgress: {
        '0-1': { status: 'cleared', clearedAt: '2026-12-08T00:00:00Z' },
      },
    });

    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('tech-node-1-1')).toBeInTheDocument();
    });

    // Open StageGoalDialog on 1-1
    fireEvent.click(screen.getByTestId('tech-node-1-1'));
    fireEvent.click(screen.getByTestId('tech-inspector-go-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('stage-goal-dialog')).toBeInTheDocument();
    });

    // Return to home via File > 홈 화면으로
    fireEvent.click(screen.getByTestId('titlebar-menu-file'));
    fireEvent.click(screen.getByTestId('titlebar-menuitem-return-to-home'));

    await waitFor(() => {
      expect(screen.getByTestId('home-screen')).toBeInTheDocument();
    });
    expect(screen.queryByTestId('stage-goal-dialog')).not.toBeInTheDocument();

    // Resume via Tech Tree -> Lab & Code without selecting a new stage -> dialog stays closed
    fireEvent.click(screen.getByTestId('home-continue-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('tech-tree-overlay')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Lab & Code로 돌아가기/i }));
    expect(screen.queryByTestId('stage-goal-dialog')).not.toBeInTheDocument();
  });

  it('closes StageGoalDialog when switching saves via SaveManagerModal', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const first = await bridge.createSave!({ name: 'Campaign A', viewport: { width: 1440, height: 900 } });
    await bridge.saveWorkspace({
      ...first,
      layout: { ...first.layout, activeStageId: '0-1', activeMode: 'tech_tree' },
      stageProgress: {
        ...first.stageProgress,
        '0-1': { status: 'cleared', clearedAt: '2026-12-08T00:00:00Z' },
      },
    });
    const second = await bridge.createSave!({ name: 'Campaign B', viewport: { width: 1440, height: 900 } });

    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('tech-node-0-1')).toBeInTheDocument();
    });

    // Return to home and load Campaign A (where 0-1 is cleared so 1-1 is playable)
    fireEvent.click(screen.getByTestId('tech-return-home-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('home-save-manager-btn')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('home-save-manager-btn'));
    fireEvent.click(screen.getByTestId(`save-load-btn-${first.activeSaveId}`));

    await waitFor(() => {
      expect(screen.getByTestId('tech-node-1-1')).toBeInTheDocument();
    });

    // Open StageGoalDialog on 1-1 in Campaign A
    fireEvent.click(screen.getByTestId('tech-node-1-1'));
    fireEvent.click(screen.getByTestId('tech-inspector-go-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('stage-goal-dialog')).toBeInTheDocument();
    });

    // Return to home and switch to Campaign B -> StageGoalDialog is closed
    fireEvent.click(screen.getByTestId('titlebar-menu-file'));
    fireEvent.click(screen.getByTestId('titlebar-menuitem-return-to-home'));
    await waitFor(() => {
      expect(screen.getByTestId('home-save-manager-btn')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('home-save-manager-btn'));
    fireEvent.click(screen.getByTestId(`save-load-btn-${second.activeSaveId}`));

    await waitFor(() => {
      expect(screen.getByTestId('tech-tree-overlay')).toBeInTheDocument();
    });
    expect(screen.queryByTestId('stage-goal-dialog')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Lab & Code로 돌아가기/i }));
    expect(screen.queryByTestId('stage-goal-dialog')).not.toBeInTheDocument();
  }, 15000);
});
