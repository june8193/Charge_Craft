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
import { DebugWatchPanel } from '../../src/renderer/workbench/DebugWatchPanel';
import type { SimulationSnapshot } from '../../src/core/simulation/SimulationSession';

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

    // MMIO bitfield live highlight in Watch panel: generic GPIO pin labels & all 8 peripherals
    const gpioDirCard = screen.getByTestId('mmio-reg-GPIO_DIR');
    expect(gpioDirCard).toHaveTextContent('0x00000007');
    expect(gpioDirCard).toHaveTextContent('P8[8]=0');
    expect(gpioDirCard).toHaveTextContent('P2[2]=1');
    expect(gpioDirCard).toHaveTextContent('P1[1]=1');
    expect(gpioDirCard).toHaveTextContent('P0[0]=1');
    expect(gpioDirCard).not.toHaveTextContent(/COIL|STATUS|FAULT|AUX/);

    const gpioOutCard = screen.getByTestId('mmio-reg-GPIO_OUT');
    expect(gpioOutCard).toHaveTextContent('P2[2]=0');
    expect(gpioOutCard).toHaveTextContent('P1[1]=0');
    expect(gpioOutCard).toHaveTextContent('P0[0]=0');
    expect(gpioOutCard).not.toHaveTextContent(/COIL|STATUS|FAULT/);

    const gpioInCard = screen.getByTestId('mmio-reg-GPIO_IN');
    expect(gpioInCard).toHaveTextContent('P8[8]=0');
    expect(gpioInCard).toHaveTextContent('P2[2]=0');
    expect(gpioInCard).toHaveTextContent('P1[1]=0');
    expect(gpioInCard).toHaveTextContent('P0[0]=0');
    expect(gpioInCard).not.toHaveTextContent(/AUX|OUT_ECHO/);

    expect(screen.getByTestId('mmio-reg-SYS_RST_SR')).toBeInTheDocument();
    expect(screen.getByTestId('mmio-reg-SYS_CYCLE_LO')).toBeInTheDocument();
    expect(screen.getByTestId('mmio-reg-UART0_SR')).toHaveTextContent('TX_READY[0]=1');
    expect(screen.getByTestId('mmio-reg-ADC0_CR')).toBeInTheDocument();
    expect(screen.getByTestId('mmio-reg-ADC0_SR')).toBeInTheDocument();
    expect(screen.getByTestId('mmio-reg-ADC0_DR')).toBeInTheDocument();
    expect(screen.getByTestId('mmio-reg-TIM0_CR')).toBeInTheDocument();
    expect(screen.getByTestId('mmio-reg-TIM0_PSC')).toBeInTheDocument();
    expect(screen.getByTestId('mmio-reg-TIM0_ARR')).toHaveTextContent('0x000003e8');
    expect(screen.getByTestId('mmio-reg-TIM0_CCR')).toHaveTextContent('0x000001f4');
    expect(screen.getByTestId('mmio-reg-TIM0_SR')).toBeInTheDocument();
    expect(screen.getByTestId('mmio-reg-TIM0_IER')).toBeInTheDocument();
    expect(screen.getByTestId('mmio-reg-TIM0_CNT')).toBeInTheDocument();
    expect(screen.getByTestId('mmio-reg-IRQ_CTRL_IER')).toBeInTheDocument();
    expect(screen.getByTestId('mmio-reg-IRQ_CTRL_IPR')).toBeInTheDocument();
    expect(screen.getByTestId('mmio-reg-IRQ_CTRL_PRIO0')).toBeInTheDocument();
    expect(screen.getByTestId('mmio-reg-IRQ_CTRL_GIE')).toBeInTheDocument();
    expect(screen.getByTestId('mmio-reg-EXTI_CR')).toBeInTheDocument();
    expect(screen.getByTestId('mmio-reg-EXTI_SR')).toBeInTheDocument();
    expect(screen.getByTestId('mmio-reg-EXTI_IER')).toBeInTheDocument();
    expect(screen.getByTestId('mmio-reg-WDT_PR')).toBeInTheDocument();
    expect(screen.getByTestId('mmio-reg-WDT_RLR')).toHaveTextContent('0x00000fff');
    expect(screen.getByTestId('mmio-reg-WDT_SR')).toBeInTheDocument();

    // Open Docs & Help and verify GPIO datasheet remains purely static (no Live badge, column, or row highlight)
    fireEvent.click(screen.getByRole('button', { name: 'Docs & Help' }));
    const gpioSectionBtn = await screen.findByRole('button', { name: /3\. GPIO/i });
    fireEvent.click(gpioSectionBtn);
    const gpioDocView = await screen.findByTestId('editor-doc-view-primary');
    expect(gpioDocView).toHaveTextContent('0x4000_1000');
    expect(screen.queryByTestId('ds-live-DIR')).not.toBeInTheDocument();
    expect(gpioDocView).not.toHaveTextContent(/Live:/);
    expect(gpioDocView.querySelector('[data-bitfield-active], .is-bitfield-active')).toBeNull();
  }, 15_000);

  it('cycles 4-byte scalars through float and 8-byte scalars through double in DebugWatchPanel', () => {
    const f32Buf = new ArrayBuffer(4);
    new DataView(f32Buf).setFloat32(0, 0.85, true);
    const f64Buf = new ArrayBuffer(8);
    new DataView(f64Buf).setFloat64(0, 3.141592653589793, true);

    const snapshot: SimulationSnapshot = {
      status: 'paused',
      cycleCount: 10,
      elapsedMs: 0.001,
      pc: 0,
      location: { file: 'src/main.c', line: 5, column: 1 },
      sysRstSr: 1,
      sysCycleLo: 10,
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
      ppVoltageMv: 4500,
      contactorCoilOn: false,
      statusLedOn: false,
      faultLedOn: false,
      auxInputOn: false,
      diodeShort: false,
      cpGlitchActive: false,
      hardFault: null,
      watchVariables: [
        { name: 'g_flt', address: 0x20000000, size: 4, rawBytes: [...new Uint8Array(f32Buf)], isScalar: true },
        { name: 'g_dbl', address: 0x20000008, size: 8, rawBytes: [...new Uint8Array(f64Buf)], isScalar: true },
        { name: 'g_byte', address: 0x20000010, size: 1, rawBytes: [42], isScalar: true },
      ],
    };

    render(<DebugWatchPanel snapshot={snapshot} />);

    // 4-byte: uint -> int -> hex -> float -> uint
    const fltBtn = screen.getByTestId('watch-format-g_flt');
    expect(fltBtn).toHaveTextContent('uint');
    fireEvent.click(fltBtn);
    expect(fltBtn).toHaveTextContent('int');
    fireEvent.click(fltBtn);
    expect(fltBtn).toHaveTextContent('hex');
    fireEvent.click(fltBtn);
    expect(fltBtn).toHaveTextContent('float');
    expect(screen.getByTestId('watch-var-g_flt')).toHaveTextContent('0.85');
    fireEvent.click(fltBtn);
    expect(fltBtn).toHaveTextContent('uint');

    // 8-byte: uint -> int -> hex -> double -> uint
    const dblBtn = screen.getByTestId('watch-format-g_dbl');
    expect(dblBtn).toHaveTextContent('uint');
    fireEvent.click(dblBtn);
    fireEvent.click(dblBtn);
    fireEvent.click(dblBtn);
    expect(dblBtn).toHaveTextContent('double');
    expect(screen.getByTestId('watch-var-g_dbl')).toHaveTextContent('3.141592653589793');
    fireEvent.click(dblBtn);
    expect(dblBtn).toHaveTextContent('uint');

    // 1-byte: uint -> int -> hex -> uint (no float/double)
    const byteBtn = screen.getByTestId('watch-format-g_byte');
    fireEvent.click(byteBtn);
    fireEvent.click(byteBtn);
    fireEvent.click(byteBtn);
    expect(byteBtn).toHaveTextContent('uint');
  });
});
