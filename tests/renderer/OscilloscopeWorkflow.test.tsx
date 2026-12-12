// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import { createDefaultDockedWorkbenchLayout } from '../../src/core/persistence/WorkspacePersistence';
import { SYSTEM_OVERLAY_FILES } from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import type { WorkspaceBridgeApi } from '../../src/main/ipcContract';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';
import { WorkbenchShell } from '../../src/renderer/workbench/WorkbenchShell';

if (typeof window.PointerEvent === 'undefined') {
  class PolyfillPointerEvent extends MouseEvent {
    readonly pointerId: number;
    constructor(type: string, params: PointerEventInit = {}) {
      super(type, params);
      this.pointerId = params.pointerId ?? 0;
    }
  }
  window.PointerEvent = PolyfillPointerEvent as unknown as typeof PointerEvent;
}

function createScopeTestBridge(initialCode: string): WorkspaceBridgeApi {
  const base = createInMemoryWorkspaceBridge();
  const buildEngine = new BuildEngine(new NativeCompilerToolchain());

  return {
    async loadWorkspace(viewport) {
      const snap = await base.loadWorkspace(viewport);
      const layout = createDefaultDockedWorkbenchLayout(viewport);
      layout.activeStageId = '1-3';
      return {
        ...snap,
        layout,
        playerFiles: [{ path: 'src/main.c', content: initialCode, mtimeSeq: 1 }],
      };
    },
    saveWorkspace: (payload) => base.saveWorkspace(payload),
    buildProject(playerFiles) {
      const vfs = new WorkspaceVfs({
        overlayFiles: SYSTEM_OVERLAY_FILES,
        playerFiles,
      });
      return buildEngine.build(vfs);
    },
    buildVerify(playerFiles, stageId, cachedMainObjectBytes) {
      const vfs = new WorkspaceVfs({
        overlayFiles: SYSTEM_OVERLAY_FILES,
        playerFiles,
      });
      return buildEngine.buildVerify(vfs, stageId, cachedMainObjectBytes);
    },
  };
}

describe('Bottom Panel Oscilloscope, Split Watch & Read-Only Snapshot Cursor (Renderer)', () => {
  afterEach(() => {
    cleanup();
  });

  it('unlocks Oscilloscope on stage 1-3, splits Oscilloscope + Watch & MMIO with ratio sash, and syncs past snapshot cursor without mutating live head on resume', async () => {
    const code = [
      '#include <stdint.h>',
      '#define GPIO_DIR (*(volatile uint32_t *)0x40001000u)',
      '#define GPIO_OUT (*(volatile uint32_t *)0x40001004u)',
      'volatile uint32_t g_phase = 1u;',
      'int main(void) {',
      '  GPIO_DIR = 0x7u;',
      '  GPIO_OUT = 0x2u;', // line 7: STATUS_LED ON, g_phase=1
      '  for (volatile int i = 0; i < 30; i++) {}',
      '  g_phase = 2u;',
      '  GPIO_OUT = 0x4u;', // line 10: FAULT_LED ON, g_phase=2
      '  while (1) {}',     // line 11: breakpoint
      '}',
    ].join('\n');

    const bridge = createScopeTestBridge(code);
    render(<WorkbenchShell bridge={bridge} />);

    // Open bottom panel and verify Oscilloscope tab is unlocked on stage 1-3
    const bottomToggle = await screen.findByTestId('hud-toggle-bottom');
    fireEvent.click(bottomToggle);

    const scopeTab = await screen.findByTestId('drawer-tab-scope');
    expect(scopeTab).not.toBeDisabled();
    fireEvent.click(scopeTab);

    const scopePanel = await screen.findByTestId('oscilloscope-panel');
    expect(scopePanel).toBeInTheDocument();
    expect(scopePanel).toHaveTextContent('CONTACTOR_COIL');
    expect(scopePanel).toHaveTextContent('STATUS_LED');
    expect(scopePanel).toHaveTextContent('FAULT_LED');
    expect(scopePanel).toHaveTextContent('CONTACTOR_AUX');

    // Toggle left/right split (Oscilloscope + Watch & MMIO) and adjust split ratio
    const splitWatchBtn = screen.getByTestId('bottom-panel-split-watch-btn');
    expect(splitWatchBtn).not.toBeDisabled();
    fireEvent.click(splitWatchBtn);

    const splitContainer = await screen.findByTestId('bottom-panel-split-container');
    expect(splitContainer).toContainElement(screen.getByTestId('oscilloscope-panel'));
    expect(splitContainer).toContainElement(screen.getByTestId('debug-watch-panel'));

    const splitLeft = screen.getByTestId('bottom-panel-split-left');
    expect(splitLeft).toHaveStyle({ width: '50%' });

    Object.defineProperty(splitContainer, 'getBoundingClientRect', {
      value: () => ({ left: 0, top: 0, width: 1000, height: 240, right: 1000, bottom: 240 }),
    });
    const splitSash = screen.getByTestId('bottom-panel-split-sash');
    fireEvent.pointerDown(splitSash, { pointerId: 10, clientX: 500 });
    fireEvent.pointerMove(splitSash, { pointerId: 10, clientX: 600 });
    fireEvent.pointerUp(splitSash, { pointerId: 10, clientX: 600 });
    expect(splitLeft).toHaveStyle({ width: '60%' });

    fireEvent.doubleClick(splitSash);
    expect(splitLeft).toHaveStyle({ width: '50%' });

    // Set breakpoint on line 11 via F9
    const editorHost = await screen.findByTestId('codemirror-editor');
    const cmContent = editorHost.querySelector('.cm-content')!;
    const targetOffset = code.indexOf('while (1) {}');
    for (let i = 0; i < targetOffset; i++) {
      fireEvent.keyDown(cmContent, { key: 'ArrowRight' });
    }
    fireEvent.keyDown(cmContent, { key: 'F9' });
    await waitFor(() => {
      expect(editorHost.getAttribute('data-breakpoints')).toContain('11');
    });

    // Run Sandbox -> pauses at line 11 with g_phase=2, GPIO_OUT=0x4
    fireEvent.click(screen.getByTestId('sandbox-run-btn'));
    await waitFor(
      () => {
        expect(screen.getByTestId('testbed-status')).toHaveTextContent('PAUSED');
        expect(editorHost.getAttribute('data-execution-line')).toBe('11');
      },
      { timeout: 5000 },
    );
    expect(screen.getByTestId('watch-var-g_phase')).toHaveTextContent('2');
    expect(screen.getByTestId('mmio-reg-GPIO_OUT')).toHaveTextContent('0x00000004');

    // Click on the left quarter of the Oscilloscope canvas to inspect past snapshot
    const canvas = screen.getByTestId('oscilloscope-canvas');
    Object.defineProperty(canvas, 'getBoundingClientRect', {
      value: () => ({ left: 0, top: 0, width: 400, height: 120, right: 400, bottom: 120 }),
    });
    fireEvent.click(canvas, { clientX: 60, clientY: 40 });

    // Read-only snapshot cursor activates and shows earlier state (g_phase=1, GPIO_OUT=0x2)
    await waitFor(() => {
      expect(screen.getByTestId('snapshot-cursor-banner')).toBeInTheDocument();
      expect(screen.getByTestId('watch-var-g_phase')).toHaveTextContent('1');
      expect(screen.getByTestId('mmio-reg-GPIO_OUT')).toHaveTextContent('0x00000002');
      expect(screen.getByTestId('mmio-reg-GPIO_OUT')).toHaveTextContent('P1[1]=1');
      expect(screen.getByTestId('mmio-reg-UART0_SR')).toBeInTheDocument();
      expect(screen.getByTestId('mmio-reg-ADC0_CR')).toBeInTheDocument();
      expect(screen.getByTestId('mmio-reg-TIM0_CNT')).toBeInTheDocument();
      expect(screen.getByTestId('mmio-reg-EXTI_CR')).toBeInTheDocument();
      expect(screen.getByTestId('mmio-reg-WDT_RLR')).toBeInTheDocument();
      expect(editorHost.getAttribute('data-execution-line')).toBe('7');
    });

    // Stepping instruction resumes from live head (g_phase=2, line 11), NOT from past cursor
    fireEvent.click(screen.getByTestId('debug-step-inst-btn'));
    await waitFor(() => {
      expect(screen.queryByTestId('snapshot-cursor-banner')).not.toBeInTheDocument();
      expect(screen.getByTestId('watch-var-g_phase')).toHaveTextContent('2');
      expect(screen.getByTestId('mmio-reg-GPIO_OUT')).toHaveTextContent('0x00000004');
      expect(editorHost.getAttribute('data-execution-line')).toBe('11');
    });
  }, 15_000);

  it('keeps Oscilloscope, UART_TX, ADC0 channels, and UART0 monitor unlocked when revisiting stage 0-1 after clearing 1-5', async () => {
    const base = createInMemoryWorkspaceBridge();
    const bridge: WorkspaceBridgeApi = {
      ...base,
      async loadWorkspace(viewport) {
        const snap = await base.loadWorkspace(viewport);
        const layout = createDefaultDockedWorkbenchLayout(viewport);
        layout.activeStageId = '0-1';
        return {
          ...snap,
          layout,
          stageProgress: {
            '0-1': { status: 'cleared' },
            '1-5': { status: 'cleared' },
          },
        };
      },
    };

    render(<WorkbenchShell bridge={bridge} />);

    fireEvent.click(await screen.findByTestId('hud-toggle-bottom'));

    const scopeTab = await screen.findByTestId('drawer-tab-scope');
    const uartTab = await screen.findByTestId('drawer-tab-uart0');
    expect(scopeTab).not.toBeDisabled();
    expect(uartTab).not.toBeDisabled();

    fireEvent.click(scopeTab);

    const scopePanel = await screen.findByTestId('oscilloscope-panel');
    expect(scopePanel).toHaveTextContent('UART_TX');
    expect(scopePanel).toHaveTextContent('CP_VOLT');
    expect(scopePanel).toHaveTextContent('PP_VOLT');
  });
});
