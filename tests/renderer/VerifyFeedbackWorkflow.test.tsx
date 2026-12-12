// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { EditorView } from '@codemirror/view';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { InMemoryStorage } from '../../src/core/persistence/WorkspacePersistence';
import {
  STAGE_1_1_BIT_UTILS_H,
  STAGE_1_1_DEMO_MAIN_C,
} from '../../src/core/starter/starterFiles';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { createWorkspaceService } from '../../src/main/workspaceService';
import type { WorkspaceBridgeApi } from '../../src/main/ipcContract';
import { WorkbenchShell } from '../../src/renderer/workbench/WorkbenchShell';

function createPersistentRealBridge(storage: InMemoryStorage): WorkspaceBridgeApi {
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

const GOLDEN_0_1_FIRMWARE = `#include <stdint.h>

#define GPIO_DIR (*(volatile uint32_t *)0x40001000u)
#define GPIO_OUT (*(volatile uint32_t *)0x40001004u)

void tutorial_turn_on_status_led(void) {
  GPIO_DIR |= (1u << 1);
  GPIO_OUT |= (1u << 1);
}

int main(void) {
  tutorial_turn_on_status_led();
  while (1) {
  }
  return 0;
}
`;

const BROKEN_SYNTAX_FIRMWARE = `int main(void) {
  return 0 // missing semicolon
}
`;

const GOLDEN_BIT_UTILS_H = `#ifndef BIT_UTILS_H
#define BIT_UTILS_H

#include <stdint.h>
#include <stdbool.h>

static inline void reg_set_bit(volatile uint32_t *reg, uint8_t bit) {
  *reg |= (1u << bit);
}

static inline void reg_clear_bit(volatile uint32_t *reg, uint8_t bit) {
  *reg &= ~(1u << bit);
}

static inline void reg_write_bit(volatile uint32_t *reg, uint8_t bit, bool value) {
  if (value) {
    reg_set_bit(reg, bit);
  } else {
    reg_clear_bit(reg, bit);
  }
}

static inline bool reg_read_bit(const volatile uint32_t *reg, uint8_t bit) {
  return ((*reg >> bit) & 1u) != 0u;
}

#endif
`;

const GOLDEN_1_1_FIRMWARE = `#include <stdint.h>
#include <stdbool.h>

#define GPIO_DIR (*(volatile uint32_t *)0x40001000u)
#define GPIO_OUT (*(volatile uint32_t *)0x40001004u)

void gpio_init_outputs(void) {
  GPIO_DIR |= (1u << 0) | (1u << 1) | (1u << 2);
}

static void gpio_write_pin(uint32_t pin, bool on) {
  if (on) {
    GPIO_OUT |= (1u << pin);
  } else {
    GPIO_OUT &= ~(1u << pin);
  }
}

void gpio_set_status_led(bool on) { gpio_write_pin(1u, on); }
void gpio_set_fault_led(bool on) { gpio_write_pin(2u, on); }
void gpio_set_contactor_coil(bool on) { gpio_write_pin(0u, on); }

int main(void) {
  gpio_init_outputs();
  while (1) {
    gpio_set_status_led(true);
  }
  return 0;
}
`;

const GOLDEN_1_2_FIRMWARE = `${GOLDEN_1_1_FIRMWARE}
#define GPIO_IN (*(volatile uint32_t *)0x40001008u)

bool gpio_read_aux(void) {
  return (GPIO_IN & (1u << 8)) != 0u;
}
`;

describe('WorkbenchShell Verify Feedback Inline Card Integration', () => {
  it('shows PASS inline card on 0-1 Verify pass, marks stale on code edit, navigates to 1-1 and resets card', async () => {
    const storage = new InMemoryStorage();
    const bridge = createPersistentRealBridge(storage);
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      layout: { ...initial.layout, activeStageId: '0-1' },
      playerFiles: [{ path: 'src/main.c', content: GOLDEN_0_1_FIRMWARE, mtimeSeq: 2 }],
    });

    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('verify-btn')).toBeInTheDocument();
    });

    expect(screen.queryByTestId('testbed-verify-feedback-card')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('verify-btn'));

    expect(screen.getByTestId('testbed-verify-feedback-card')).toHaveTextContent('BUILDING');
    expect(screen.getByTestId('sandbox-run-btn')).toBeDisabled();

    await waitFor(
      () => {
        expect(screen.getByTestId('testbed-verify-feedback-card')).toHaveTextContent('PASS');
      },
      { timeout: 10000 },
    );

    const card = screen.getByTestId('testbed-verify-feedback-card');
    expect(card).toHaveTextContent('PASS');
    expect(card).toHaveTextContent('2/2 통과');
    expect(screen.getByTestId('verify-feedback-scenario-1')).toHaveTextContent('✓');
    expect(screen.getByTestId('verify-feedback-scenario-2')).toHaveTextContent('✓');
    expect(screen.getByTestId('verify-feedback-next-stage-btn')).toHaveTextContent('1-1');
    expect(screen.getByTestId('verify-feedback-tech-tree-btn')).toBeInTheDocument();
    expect(screen.queryByTestId('verify-feedback-stale-badge')).not.toBeInTheDocument();

    // Editing code keeps the inline card visible and shows stale badge
    const cmContent = screen.getByTestId('codemirror-editor').querySelector('.cm-content');
    const view = EditorView.findFromDOM(cmContent as HTMLElement)!;
    act(() => {
      view.dispatch({
        changes: { from: 0, insert: '// edited after verify\n' },
      });
    });

    await waitFor(() => {
      expect(screen.getByTestId('verify-feedback-stale-badge')).toHaveTextContent(
        '코드 수정됨 · 재검증 필요',
      );
    });

    // Clicking next stage CTA switches to 1-1 and resets the inline card
    fireEvent.click(screen.getByTestId('verify-feedback-next-stage-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('testbed-stage')).toHaveTextContent('TESTBED // STAGE 1-1');
    });
    expect(screen.queryByTestId('testbed-verify-feedback-card')).not.toBeInTheDocument();
  });

  it('shows FAIL inline card without modal and opens DiagnosticsDrawer on 1-1 scenario failure', async () => {
    const storage = new InMemoryStorage();
    const bridge = createPersistentRealBridge(storage);
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      layout: { ...initial.layout, activeStageId: '1-1' },
      playerFiles: [
        { path: 'include/bit_utils.h', content: STAGE_1_1_BIT_UTILS_H, mtimeSeq: 2 },
        { path: 'src/main.c', content: STAGE_1_1_DEMO_MAIN_C, mtimeSeq: 2 },
      ],
    });
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('verify-btn')).toBeInTheDocument();
    });

    // Starter 1-1 firmware has empty TODO stubs -> fails Scenario 1
    fireEvent.click(screen.getByTestId('verify-btn'));

    await waitFor(
      () => {
        expect(screen.getByTestId('testbed-verify-feedback-card')).toHaveTextContent('FAIL');
        expect(screen.getByTestId('diagnostics-drawer')).toBeInTheDocument();
      },
      { timeout: 10000 },
    );

    const card = screen.getByTestId('testbed-verify-feedback-card');
    expect(card).toHaveTextContent('FAIL');
    expect(card).toHaveTextContent(/\d+\/\d+ 통과/);
    expect(screen.getByTestId('verify-feedback-scenario-1')).toHaveTextContent('✕');
    expect(screen.getByTestId('verify-feedback-diag-btn')).toHaveTextContent('진단 보기');
    expect(screen.queryByTestId('verify-clear-modal')).not.toBeInTheDocument();
  });

  it('shows BUILD ERROR inline card and opens DiagnosticsDrawer on compile error', async () => {
    const storage = new InMemoryStorage();
    const bridge = createPersistentRealBridge(storage);
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      layout: { ...initial.layout, activeStageId: '1-1' },
      playerFiles: [{ path: 'src/main.c', content: BROKEN_SYNTAX_FIRMWARE, mtimeSeq: 2 }],
    });

    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('verify-btn')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('verify-btn'));

    await waitFor(
      () => {
        expect(screen.getByTestId('testbed-verify-feedback-card')).toHaveTextContent('BUILD ERROR');
        expect(screen.getByTestId('diagnostics-drawer')).toBeInTheDocument();
      },
      { timeout: 10000 },
    );

    const card = screen.getByTestId('testbed-verify-feedback-card');
    expect(card).toHaveTextContent('BUILD ERROR');
    expect(screen.getByTestId('verify-feedback-build-error-summary')).not.toBeEmptyDOMElement();
    expect(screen.getByTestId('verify-feedback-diag-btn')).toHaveTextContent('진단 패널 보기');
    expect(screen.queryByTestId('verify-clear-modal')).not.toBeInTheDocument();
  });

  it('opens clear modal on 0-1 PASS and re-PASS, dismisses while keeping inline card, and opens TechTreeOverlay', async () => {
    const storage = new InMemoryStorage();
    const bridge = createPersistentRealBridge(storage);
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      layout: { ...initial.layout, activeStageId: '0-1' },
      playerFiles: [{ path: 'src/main.c', content: GOLDEN_0_1_FIRMWARE, mtimeSeq: 2 }],
    });

    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('verify-btn')).toBeInTheDocument();
    });

    // First PASS opens centered clear modal
    fireEvent.click(screen.getByTestId('verify-btn'));
    await waitFor(
      () => {
        expect(screen.getByTestId('verify-clear-modal')).toBeInTheDocument();
      },
      { timeout: 10000 },
    );

    const modal = screen.getByTestId('verify-clear-modal');
    expect(modal).toHaveTextContent('PASS');
    expect(modal).toHaveTextContent('2/2 통과');
    expect(modal).toHaveTextContent('0-1');
    expect(screen.getByTestId('verify-clear-modal-next-stage-btn')).toBeInTheDocument();

    // Dismiss via "계속 코드 보기" -> modal closes, inline PASS card remains
    fireEvent.click(screen.getByTestId('verify-clear-modal-keep-coding-btn'));
    expect(screen.queryByTestId('verify-clear-modal')).not.toBeInTheDocument();
    expect(screen.getByTestId('testbed-verify-feedback-card')).toHaveTextContent('PASS');

    // Re-PASS on already-cleared stage opens clear modal again
    fireEvent.click(screen.getByTestId('verify-btn'));
    await waitFor(
      () => {
        expect(screen.getByTestId('verify-clear-modal')).toBeInTheDocument();
      },
      { timeout: 10000 },
    );

    // Dismiss via Escape -> modal closes, inline card remains
    await act(async () => {});
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('verify-clear-modal')).not.toBeInTheDocument();
    expect(screen.getByTestId('testbed-verify-feedback-card')).toHaveTextContent('PASS');

    // Re-PASS and click "테크 트리 보기" -> closes modal and opens TechTreeOverlay
    fireEvent.click(screen.getByTestId('verify-btn'));
    await waitFor(
      () => {
        expect(screen.getByTestId('verify-clear-modal')).toBeInTheDocument();
      },
      { timeout: 10000 },
    );
    fireEvent.click(screen.getByTestId('verify-clear-modal-tech-tree-btn'));
    expect(screen.queryByTestId('verify-clear-modal')).not.toBeInTheDocument();
    expect(screen.getByTestId('tech-tree-overlay')).toBeInTheDocument();
  });

  it('opens clear modal on 1-1 PASS and navigates to 1-2 via next stage CTA', async () => {
    const storage = new InMemoryStorage();
    const bridge = createPersistentRealBridge(storage);
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      layout: { ...initial.layout, activeStageId: '1-1' },
      playerFiles: [
        { path: 'include/bit_utils.h', content: GOLDEN_BIT_UTILS_H, mtimeSeq: 2 },
        { path: 'src/main.c', content: STAGE_1_1_DEMO_MAIN_C, mtimeSeq: 2 },
      ],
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

    const modal = screen.getByTestId('verify-clear-modal');
    expect(modal).toHaveTextContent('PASS');
    expect(modal).toHaveTextContent('1-2');

    fireEvent.click(screen.getByTestId('verify-clear-modal-next-stage-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('testbed-stage')).toHaveTextContent('TESTBED // STAGE 1-2');
    });
    expect(screen.queryByTestId('verify-clear-modal')).not.toBeInTheDocument();
    expect(screen.queryByTestId('testbed-verify-feedback-card')).not.toBeInTheDocument();
  });

  it('merges background needs_reverify into clear modal and inline PASS card in real time and navigates to regressed stage', async () => {
    const storage = new InMemoryStorage();
    const baseBridge = createPersistentRealBridge(storage);
    let resolveRecheck!: () => void;
    const recheckGate = new Promise<void>((resolve) => {
      resolveRecheck = resolve;
    });

    const bridge: WorkspaceBridgeApi = {
      ...baseBridge,
      buildVerify: async (playerFiles, stageId, cachedMainObjectBytes, buildConfig) => {
        if (stageId === '1-1') {
          await recheckGate;
          return {
            ok: false,
            failedStage: 'compile',
            rawLog: 'simulated regression on 1-1',
            diagnostics: [],
          };
        }
        return baseBridge.buildVerify(playerFiles, stageId, cachedMainObjectBytes, buildConfig);
      },
    };

    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      layout: { ...initial.layout, activeStageId: '1-2' },
      playerFiles: [
        { path: 'include/bit_utils.h', content: GOLDEN_BIT_UTILS_H, mtimeSeq: 2 },
        { path: 'src/main.c', content: GOLDEN_1_2_FIRMWARE, mtimeSeq: 2 },
      ],
      stageProgress: {
        '0-1': { status: 'cleared', clearedAt: '2026-12-01T00:00:00Z' },
        '1-1': { status: 'cleared', clearedAt: '2026-12-01T00:00:00Z' },
      },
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

    // Before background recheck finishes, no regression banner is shown
    expect(screen.queryByTestId('verify-clear-modal-regression-banner')).not.toBeInTheDocument();
    expect(screen.queryByTestId('verify-feedback-regression-banner')).not.toBeInTheDocument();

    // Release delayed background recheck which marks 1-1 as needs_reverify
    await act(async () => {
      resolveRecheck();
    });

    await waitFor(() => {
      expect(screen.getByTestId('verify-clear-modal-regression-banner')).toHaveTextContent('1-1');
      expect(screen.getByTestId('verify-feedback-regression-banner')).toHaveTextContent('1-1');
    });

    // Clicking regressed stage button in modal navigates directly to 1-1
    fireEvent.click(screen.getByTestId('verify-clear-modal-regression-stage-1-1'));
    await waitFor(() => {
      expect(screen.getByTestId('testbed-stage')).toHaveTextContent('TESTBED // STAGE 1-1');
    });
    expect(screen.queryByTestId('verify-clear-modal')).not.toBeInTheDocument();
    expect(screen.queryByTestId('testbed-verify-feedback-card')).not.toBeInTheDocument();
  });

  it('does not show regression banner on clean PASS and does not pollute new stage if background recheck finishes after stage switch', async () => {
    const storage = new InMemoryStorage();
    const baseBridge = createPersistentRealBridge(storage);
    let resolveDelayedRecheck!: () => void;
    const delayedRecheckGate = new Promise<void>((resolve) => {
      resolveDelayedRecheck = resolve;
    });
    let shouldDelayRecheck = false;

    const bridge: WorkspaceBridgeApi = {
      ...baseBridge,
      buildVerify: async (playerFiles, stageId, cachedMainObjectBytes, buildConfig) => {
        if (stageId === '1-1' && shouldDelayRecheck) {
          await delayedRecheckGate;
          return {
            ok: false,
            failedStage: 'compile',
            rawLog: 'late regression on 1-1',
            diagnostics: [],
          };
        }
        return baseBridge.buildVerify(playerFiles, stageId, cachedMainObjectBytes, buildConfig);
      },
    };

    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      layout: { ...initial.layout, activeStageId: '1-2' },
      playerFiles: [
        { path: 'include/bit_utils.h', content: GOLDEN_BIT_UTILS_H, mtimeSeq: 2 },
        { path: 'src/main.c', content: GOLDEN_1_2_FIRMWARE, mtimeSeq: 2 },
      ],
      stageProgress: {
        '0-1': { status: 'cleared', clearedAt: '2026-12-01T00:00:00Z' },
        '1-1': { status: 'cleared', clearedAt: '2026-12-01T00:00:00Z' },
      },
    });

    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('verify-btn')).toBeInTheDocument();
    });

    // 1) Clean PASS where 1-1 recheck succeeds -> no regression banner
    fireEvent.click(screen.getByTestId('verify-btn'));
    await waitFor(
      () => {
        expect(screen.getByTestId('verify-clear-modal')).toBeInTheDocument();
      },
      { timeout: 10000 },
    );
    await act(async () => {
      await new Promise((r) => setTimeout(r, 200));
    });
    expect(screen.queryByTestId('verify-clear-modal-regression-banner')).not.toBeInTheDocument();
    expect(screen.queryByTestId('verify-feedback-regression-banner')).not.toBeInTheDocument();

    // 2) Re-run Verify on 1-2 with delayed failing recheck, switch to 1-3 before recheck completes
    shouldDelayRecheck = true;
    fireEvent.click(screen.getByTestId('verify-clear-modal-keep-coding-btn'));
    fireEvent.click(screen.getByTestId('verify-btn'));
    await waitFor(
      () => {
        expect(screen.getByTestId('verify-clear-modal')).toBeInTheDocument();
      },
      { timeout: 10000 },
    );

    fireEvent.click(screen.getByTestId('verify-clear-modal-next-stage-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('testbed-stage')).toHaveTextContent('TESTBED // STAGE 1-3');
    });

    // Now resolve the stale 1-2 background recheck -> must NOT pollute 1-3
    await act(async () => {
      resolveDelayedRecheck();
    });

    expect(screen.queryByTestId('verify-clear-modal')).not.toBeInTheDocument();
    expect(screen.queryByTestId('testbed-verify-feedback-card')).not.toBeInTheDocument();
    expect(screen.queryByTestId('verify-feedback-regression-banner')).not.toBeInTheDocument();
  });

  it('streams verifyRunId-scoped build progress into the build row and Verify button, ignores mismatched IDs, and shows failedStage on build error', async () => {
    const storage = new InMemoryStorage();
    const baseBridge = createPersistentRealBridge(storage);
    const progressListeners = new Set<(ev: { verifyRunId: string; stageId: string; phase: 'makefile' | 'compile' | 'link' }) => void>();
    let capturedRunId: string | undefined;
    let releaseBuild!: () => void;
    let holdFirstBuild = true;

    const bridge: WorkspaceBridgeApi = {
      ...baseBridge,
      onBuildVerifyProgress: (listener) => {
        progressListeners.add(listener);
        return () => progressListeners.delete(listener);
      },
      buildVerify: async (playerFiles, stageId, cachedMainObjectBytes, buildConfig, options) => {
        if (holdFirstBuild) {
          holdFirstBuild = false;
          capturedRunId = options?.verifyRunId;
          await new Promise<void>((resolve) => {
            releaseBuild = resolve;
          });
          return {
            ok: false,
            failedStage: 'link',
            rawLog: 'ld.lld: error: undefined symbol: missing_fn',
            diagnostics: [
              {
                stage: 'link',
                stageLabel: 'Linker',
                severity: 'error',
                message: 'undefined symbol: missing_fn',
                explanation: 'missing_fn symbol missing',
                file: 'src/main.c',
                line: 1,
                column: 1,
                manualSectionId: 'linker-symbols',
              },
            ],
          };
        }
        return baseBridge.buildVerify(playerFiles, stageId, cachedMainObjectBytes, buildConfig, options);
      },
    };

    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      layout: { ...initial.layout, activeStageId: '0-1' },
      playerFiles: [{ path: 'src/main.c', content: GOLDEN_0_1_FIRMWARE, mtimeSeq: 2 }],
    });

    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('verify-btn')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('verify-btn'));

    await waitFor(() => {
      expect(capturedRunId).toBeDefined();
      expect(screen.getByTestId('testbed-verify-feedback-card')).toBeInTheDocument();
    });

    expect(screen.getByTestId('verify-feedback-build-row')).toHaveTextContent('1/2 컴파일 (.c → .o)…');
    expect(screen.getByTestId('verify-btn')).toHaveTextContent('Compiling…');

    // Mismatched verifyRunId must be ignored
    act(() => {
      for (const listener of progressListeners) {
        listener({ verifyRunId: 'stale-other-run', stageId: '0-1', phase: 'link' });
      }
    });
    expect(screen.getByTestId('verify-feedback-build-row')).toHaveTextContent('1/2 컴파일 (.c → .o)…');
    expect(screen.getByTestId('verify-btn')).toHaveTextContent('Compiling…');

    // Matching verifyRunId updates build row and Verify button
    act(() => {
      for (const listener of progressListeners) {
        listener({ verifyRunId: capturedRunId!, stageId: '0-1', phase: 'link' });
      }
    });
    expect(screen.getByTestId('verify-feedback-build-row')).toHaveTextContent('2/2 링크 (ld.lld)…');
    expect(screen.getByTestId('verify-btn')).toHaveTextContent('Linking ELF…');

    // Finish first build with link failure
    await act(async () => {
      releaseBuild();
    });

    await waitFor(() => {
      expect(screen.getByTestId('testbed-verify-feedback-card').querySelector('.cc-verify-status')).toHaveTextContent(
        'BUILD ERROR',
      );
    });
    expect(screen.getByTestId('verify-feedback-build-row')).toHaveTextContent('ld.lld 링크 실패');
    expect(screen.getByTestId('verify-feedback-build-error-summary')).toHaveTextContent(
      'undefined symbol: missing_fn',
    );

    // Re-run Verify with real build succeeding -> build row shows elapsed ms
    fireEvent.click(screen.getByTestId('verify-btn'));
    await waitFor(
      () => {
        expect(screen.getByTestId('verify-clear-modal')).toBeInTheDocument();
      },
      { timeout: 10000 },
    );
    expect(screen.getByTestId('verify-feedback-build-row')).toHaveTextContent(/완료 \(\d+ ms\)/);
  });

  it('does not pass verifyRunId during background cumulative regression rechecks and isolates active PASS card', async () => {
    const storage = new InMemoryStorage();
    const baseBridge = createPersistentRealBridge(storage);
    const buildVerifyCalls: Array<{ stageId: string; verifyRunId?: string }> = [];
    const progressListeners = new Set<(ev: { verifyRunId: string; stageId: string; phase: 'makefile' | 'compile' | 'link' }) => void>();

    const bridge: WorkspaceBridgeApi = {
      ...baseBridge,
      onBuildVerifyProgress: (listener) => {
        progressListeners.add(listener);
        return () => progressListeners.delete(listener);
      },
      buildVerify: async (playerFiles, stageId, cachedMainObjectBytes, buildConfig, options) => {
        buildVerifyCalls.push({ stageId, verifyRunId: options?.verifyRunId });
        return baseBridge.buildVerify(playerFiles, stageId, cachedMainObjectBytes, buildConfig, options);
      },
    };

    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      layout: { ...initial.layout, activeStageId: '1-2' },
      playerFiles: [
        { path: 'include/bit_utils.h', content: GOLDEN_BIT_UTILS_H, mtimeSeq: 2 },
        { path: 'src/main.c', content: GOLDEN_1_2_FIRMWARE, mtimeSeq: 2 },
      ],
      stageProgress: {
        '0-1': { status: 'cleared', clearedAt: '2026-12-01T00:00:00Z' },
        '1-1': { status: 'cleared', clearedAt: '2026-12-01T00:00:00Z' },
      },
    });

    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('verify-btn')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('verify-btn'));

    await waitFor(
      () => {
        expect(screen.getByTestId('verify-clear-modal')).toBeInTheDocument();
        expect(buildVerifyCalls.some((c) => c.stageId === '1-1')).toBe(true);
      },
      { timeout: 10000 },
    );

    const activeCall = buildVerifyCalls.find((c) => c.stageId === '1-2');
    const recheckCall = buildVerifyCalls.find((c) => c.stageId === '1-1');
    expect(activeCall?.verifyRunId).toEqual(expect.any(String));
    expect(recheckCall?.verifyRunId).toBeUndefined();

    // Even if a stray progress event fires after completion, active PASS card stays intact
    act(() => {
      for (const listener of progressListeners) {
        listener({ verifyRunId: activeCall!.verifyRunId!, stageId: '1-1', phase: 'compile' });
      }
    });

    expect(screen.getByTestId('testbed-verify-feedback-card').querySelector('.cc-verify-status')).toHaveTextContent(
      'PASS',
    );
    expect(screen.getByTestId('verify-feedback-build-row')).toHaveTextContent(/완료 \(\d+ ms\)/);
  });

  it('plays back scenarios sequentially with live PCB/LED/clock snapshots and opens VerifyClearModal after 350ms delay on PASS', async () => {
    const storage = new InMemoryStorage();
    const bridge = createPersistentRealBridge(storage);
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      layout: { ...initial.layout, activeStageId: '0-1' },
      playerFiles: [{ path: 'src/main.c', content: GOLDEN_0_1_FIRMWARE, mtimeSeq: 2 }],
    });

    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('verify-btn')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('verify-btn'));

    // First scenario starts running in TESTING phase before final PASS
    await waitFor(
      () => {
        const card = screen.getByTestId('testbed-verify-feedback-card');
        expect(card).toHaveTextContent('TESTING');
        expect(screen.getByTestId('verify-feedback-scenario-1')).toHaveTextContent('▸');
        expect(screen.getByTestId('verify-feedback-scenario-2')).toHaveTextContent('○');
      },
      { timeout: 10000, interval: 10 },
    );
    expect(screen.queryByTestId('verify-clear-modal')).not.toBeInTheDocument();

    // Scenario 1 passes while Scenario 2 is running -> Scenario 1 snapshot reflected on LED and clock
    await waitFor(
      () => {
        expect(screen.getByTestId('verify-feedback-scenario-1')).toHaveTextContent('✓');
        expect(screen.getByTestId('verify-feedback-scenario-2')).toHaveTextContent('▸');
      },
      { timeout: 10000, interval: 10 },
    );
    expect(screen.getByTestId('testbed-led-status')).toHaveAttribute('data-on', 'true');
    expect(screen.getByTestId('testbed-clock')).not.toHaveTextContent('(0 cyc)');
    expect(screen.queryByTestId('verify-clear-modal')).not.toBeInTheDocument();

    // Both scenarios complete -> PASS inline card updates live LED/clock, modal still delayed 350ms
    await waitFor(
      () => {
        expect(screen.getByTestId('testbed-verify-feedback-card')).toHaveTextContent('PASS');
      },
      { timeout: 10000, interval: 10 },
    );
    expect(screen.getByTestId('testbed-led-status')).toHaveAttribute('data-on', 'true');
    expect(screen.getByTestId('testbed-clock')).not.toHaveTextContent('(0 cyc)');
    expect(screen.queryByTestId('verify-clear-modal')).not.toBeInTheDocument();

    // After ~350ms confirmation beat, VerifyClearModal opens
    await waitFor(
      () => {
        expect(screen.getByTestId('verify-clear-modal')).toBeInTheDocument();
      },
      { timeout: 5000, interval: 20 },
    );
  });

  it('cancels pending playback and modal timers on sandbox reset, stage switch, and unmount', async () => {
    const storage = new InMemoryStorage();
    const bridge = createPersistentRealBridge(storage);
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      layout: { ...initial.layout, activeStageId: '0-1' },
      playerFiles: [{ path: 'src/main.c', content: GOLDEN_0_1_FIRMWARE, mtimeSeq: 2 }],
    });

    const { unmount } = render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('verify-btn')).toBeInTheDocument();
    });

    // 1) Sandbox Reset during 350ms modal delay cancels VerifyClearModal opening
    fireEvent.click(screen.getByTestId('verify-btn'));
    await waitFor(
      () => {
        expect(screen.getByTestId('testbed-verify-feedback-card')).toHaveTextContent('PASS');
      },
      { timeout: 10000, interval: 10 },
    );
    expect(screen.queryByTestId('verify-clear-modal')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('sandbox-reset-btn'));
    expect(screen.getByTestId('sandbox-run-btn')).not.toBeDisabled();

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 450));
    });
    expect(screen.queryByTestId('verify-clear-modal')).not.toBeInTheDocument();

    // 2) Re-Verify during 350ms modal delay cancels old modal timer and runs new verification cleanly
    fireEvent.click(screen.getByTestId('verify-btn'));
    await waitFor(
      () => {
        expect(screen.getByTestId('testbed-verify-feedback-card')).toHaveTextContent('PASS');
      },
      { timeout: 10000, interval: 10 },
    );
    expect(screen.queryByTestId('verify-clear-modal')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('verify-btn'));
    expect(screen.getByTestId('testbed-verify-feedback-card')).toHaveTextContent('BUILDING');
    expect(screen.queryByTestId('verify-clear-modal')).not.toBeInTheDocument();
    await waitFor(
      () => {
        expect(screen.getByTestId('verify-clear-modal')).toBeInTheDocument();
      },
      { timeout: 10000, interval: 20 },
    );
    fireEvent.click(screen.getByTestId('verify-clear-modal-keep-coding-btn'));
    expect(screen.queryByTestId('verify-clear-modal')).not.toBeInTheDocument();

    // 3) Stage switch during 350ms modal delay cancels VerifyClearModal opening
    fireEvent.click(screen.getByTestId('verify-btn'));
    await waitFor(
      () => {
        expect(screen.getByTestId('testbed-verify-feedback-card')).toHaveTextContent('PASS');
      },
      { timeout: 10000, interval: 10 },
    );
    expect(screen.queryByTestId('verify-clear-modal')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('verify-feedback-next-stage-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('testbed-stage')).toHaveTextContent('STAGE 1-1');
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 450));
    });
    expect(screen.queryByTestId('verify-clear-modal')).not.toBeInTheDocument();
    expect(screen.queryByTestId('testbed-verify-feedback-card')).not.toBeInTheDocument();

    // 4) Unmount during active playback does not throw or leak
    fireEvent.click(screen.getByTestId('verify-btn'));
    unmount();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
  });
});
