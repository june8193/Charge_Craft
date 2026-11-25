// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import { SYSTEM_OVERLAY_FILES } from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import type { WorkspaceBridgeApi } from '../../src/main/ipcContract';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';
import { WorkbenchShell } from '../../src/renderer/workbench/WorkbenchShell';

function createDebuggerTestBridge(initialCode: string): WorkspaceBridgeApi {
  const base = createInMemoryWorkspaceBridge();
  const buildEngine = new BuildEngine(new NativeCompilerToolchain());

  return {
    async loadWorkspace(viewport) {
      const snap = await base.loadWorkspace(viewport);
      return {
        ...snap,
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

describe('Step Debugger, Gutter Breakpoints, MMIO Bitfields & Global Watch (Renderer)', () => {
  it('toggles gutter breakpoint, pauses on hit, steps with 4 controls, and updates MMIO bitfields & global watch', async () => {
    const code = [
      '#include <stdint.h>',
      '#define GPIO_DIR (*(volatile uint32_t *)0x40001000u)',
      '#define GPIO_OUT (*(volatile uint32_t *)0x40001004u)',
      'volatile uint32_t g_count = 10u;',
      'volatile uint8_t g_buf[6] = {1, 2, 3, 4, 5, 6};',
      '__attribute__((noinline)) void set_led(uint32_t v) {', // line 6
      '  GPIO_OUT = v;',                                        // line 7
      '}',                                                        // line 8
      'int main(void) {',
      '  GPIO_DIR = 0x7u;', // line 10
      '  g_count = 42u;',   // line 11
      '  set_led(0x2u);',   // line 12
      '  g_buf[0] = 0x99u;', // line 13
      '  while (1) {}',     // line 14
      '}',
    ].join('\n');

    const bridge = createDebuggerTestBridge(code);
    render(<WorkbenchShell bridge={bridge} />);

    const editorHost = await screen.findByTestId('codemirror-editor');
    expect(editorHost).toBeInTheDocument();

    // Wait for CodeMirror gutter to render and toggle breakpoint on line 1 via gutter click
    await waitFor(() => {
      expect(
        editorHost.querySelectorAll('.cm-breakpoint-gutter .cm-gutterElement').length,
      ).toBeGreaterThanOrEqual(2);
    });
    const gutterElements = editorHost.querySelectorAll('.cm-breakpoint-gutter .cm-gutterElement');
    fireEvent.mouseDown(gutterElements[1]);
    await waitFor(() => {
      expect(editorHost.getAttribute('data-breakpoints')).toBe('1');
    });
    fireEvent.mouseDown(gutterElements[1]);
    await waitFor(() => {
      expect(editorHost.getAttribute('data-breakpoints')).toBe('');
    });

    // Move cursor to line 11 via ArrowRight (geometry-independent in JSDOM) and toggle breakpoint via F9
    const cmContent = editorHost.querySelector('.cm-content')!;
    const targetOffset = code.indexOf('g_count = 42u;');
    for (let i = 0; i < targetOffset; i++) {
      fireEvent.keyDown(cmContent, { key: 'ArrowRight' });
    }
    fireEvent.keyDown(cmContent, { key: 'F9' });

    await waitFor(() => {
      expect(editorHost.getAttribute('data-breakpoints')).toContain('11');
    });

    // Run Sandbox -> should build, run, and pause at line 11
    fireEvent.click(screen.getByTestId('sandbox-run-btn'));

    await waitFor(
      () => {
        expect(screen.getByTestId('testbed-status')).toHaveTextContent('PAUSED');
        expect(editorHost.getAttribute('data-execution-line')).toBe('11');
      },
      { timeout: 5000 },
    );

    // Step Over line 11 -> lands on line 12, g_count becomes 42
    fireEvent.click(screen.getByTestId('debug-step-over-btn'));
    await waitFor(() => {
      expect(editorHost.getAttribute('data-execution-line')).toBe('12');
    });

    // Step Into line 12 -> enters set_led (line 6 or 7)
    fireEvent.click(screen.getByTestId('debug-step-into-btn'));
    await waitFor(() => {
      const execLine = Number(editorHost.getAttribute('data-execution-line'));
      expect(execLine).toBeGreaterThanOrEqual(6);
      expect(execLine).toBeLessThanOrEqual(7);
    });

    // Instruction Step (1 cycle)
    const clockBefore = screen.getByTestId('testbed-clock').textContent;
    fireEvent.click(screen.getByTestId('debug-step-inst-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('testbed-clock').textContent).not.toBe(clockBefore);
    });

    // Global watch shows g_count = 42 and supports uint / int / hex toggle + g_buf byte dump
    const watchRow = screen.getByTestId('watch-var-g_count');
    expect(watchRow).toHaveTextContent('42');
    fireEvent.click(screen.getByTestId('watch-format-g_count'));
    fireEvent.click(screen.getByTestId('watch-format-g_count'));
    expect(watchRow).toHaveTextContent('0x0000002a');

    expect(screen.getByTestId('watch-var-g_buf')).toHaveTextContent('01 02 03 04 05 06');

    // MMIO bitfield live highlight in Watch panel
    expect(screen.getByTestId('mmio-reg-GPIO_DIR')).toHaveTextContent('0x00000007');
    expect(screen.getByTestId('mmio-reg-IRQ_CTRL_IER')).toBeInTheDocument();
    expect(screen.getByTestId('mmio-reg-IRQ_CTRL_IPR')).toBeInTheDocument();
    expect(screen.getByTestId('mmio-reg-IRQ_CTRL_PRIO0')).toBeInTheDocument();
    expect(screen.getByTestId('mmio-reg-IRQ_CTRL_GIE')).toBeInTheDocument();

    // Open Docs & Help and verify live GPIO_DIR bitfield highlight
    fireEvent.click(screen.getByRole('button', { name: 'Docs & Help' }));
    const gpioSectionBtn = await screen.findByRole('button', { name: /3\. GPIO/i });
    fireEvent.click(gpioSectionBtn);
    await waitFor(() => {
      const activeBitfields = document.querySelectorAll('[data-bitfield-active="true"]');
      expect(activeBitfields.length).toBeGreaterThan(0);
    });
  }, 15_000);
});
