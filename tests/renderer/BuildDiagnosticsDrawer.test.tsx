// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { WorkbenchShell } from '../../src/renderer/workbench/WorkbenchShell';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';
import type { BuildResult } from '../../src/core/build/BuildEngine';

describe('Editor Build & Dual-View Diagnostics Drawer', () => {
  it('displays Flash/SRAM usage and .i preview when build succeeds', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const successResult: BuildResult = {
      ok: true,
      preprocessedSource: 'typedef unsigned int uint32_t;\nint main(void) { return 0; }\n',
      preprocessedByFile: {
        'src/main.c': 'typedef unsigned int uint32_t;\nint main(void) { return 0; }\n',
      },
      objectBytes: new Uint8Array([1, 2, 3]),
      objectSymbolsByPath: { 'build/src/main.o': [] },
      elfBytes: new Uint8Array([0x7f, 0x45, 0x4c, 0x46]),
      elf: {
        entryPoint: 0x08000000,
        segments: [],
        sections: [],
        symbols: [],
        lineTable: [],
        memoryUsage: {
          flashUsedBytes: 512,
          flashTotalBytes: 256 * 1024,
          sramUsedBytes: 64,
          sramTotalBytes: 64 * 1024,
        },
      },
      memoryMap: {
        sections: [
          { name: '.text', region: 'flash', addr: 0x08000000, size: 512 },
          { name: '.rodata', region: 'flash', addr: 0, size: 0 },
          { name: '.data', region: 'sram', addr: 0x20000000, size: 64 },
          { name: '.bss', region: 'sram', addr: 0, size: 0 },
        ],
        flashUsedBytes: 512,
        flashTotalBytes: 256 * 1024,
        sramUsedBytes: 64,
        sramTotalBytes: 64 * 1024,
      },
      makefilePreview: '# preview\n',
      rawLog: '',
    };
    vi.spyOn(bridge, 'buildProject').mockResolvedValue(successResult);

    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('sandbox-run-btn')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('sandbox-run-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('status-bar-memory')).toHaveTextContent('512 B');
      expect(screen.getByTestId('status-bar-memory')).toHaveTextContent('64 B');
    });

    // Open .i preview in DiagnosticsDrawer
    await waitFor(() => {
      if (!screen.queryByTestId('bottom-panel')) {
        fireEvent.click(screen.getByTestId('hud-toggle-bottom'));
      }
      expect(screen.getByTestId('diagnostics-drawer')).toBeInTheDocument();
    });
    const drawer = screen.getByTestId('diagnostics-drawer');
    fireEvent.click(within(drawer).getByRole('button', { name: /\.i Preview/i }));
    expect(screen.getByTestId('preprocessed-preview')).toHaveTextContent(
      'typedef unsigned int uint32_t;',
    );
  }, 15000);

  it('auto-opens dual-view diagnostics drawer on build failure and jumps to file:line on card click', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const failResult: BuildResult = {
      ok: false,
      failedStage: 'compile',
      rawLog: 'src/main.c:12:5: error: expected \';\' after expression',
      diagnostics: [
        {
          stage: 'compile',
          stageLabel: '컴파일',
          severity: 'error',
          message: "expected ';' after expression",
          explanation: '문장 끝에 세미콜론(;)이 빠졌습니다.',
          file: 'src/main.c',
          line: 12,
          column: 5,
          manualSectionId: 'c-syntax',
        },
      ],
    };
    vi.spyOn(bridge, 'buildProject').mockResolvedValue(failResult);

    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('sandbox-run-btn')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('sandbox-run-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('diagnostics-drawer')).toBeInTheDocument();
    });

    // Tabs: Auto-Error / Diag, Raw Log, locked UART0
    expect(screen.getByRole('button', { name: /Auto-Error \/ Diag/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Raw Log/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /UART0/i })).toBeDisabled();

    // Diagnostic card details
    const card = await screen.findByTestId('diagnostic-card-0');
    expect(card).toHaveTextContent('컴파일');
    expect(card).toHaveTextContent('src/main.c:12:5');
    expect(card).toHaveTextContent('세미콜론');
    expect(card).toHaveTextContent('c-syntax');

    // Click card -> jumps CodeMirror cursor to line 12
    fireEvent.click(card);
    await waitFor(() => {
      expect(screen.getByTestId('codemirror-editor')).toHaveAttribute('data-cursor-line', '12');
    });

    // Switch to Raw Log
    fireEvent.click(screen.getByRole('button', { name: /Raw Log/i }));
    expect(screen.getByTestId('diagnostics-raw-log')).toHaveTextContent(
      "src/main.c:12:5: error: expected ';' after expression",
    );
  }, 15000);

  it('supports inline concept highlights, hover tooltip, click popover, and deep-links inside Auto-Error / Diag cards', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const failResult: BuildResult = {
      ok: false,
      failedStage: 'compile',
      rawLog: 'src/main.c:9:1: error: MMIO HardFault',
      diagnostics: [
        {
          stage: 'compile',
          stageLabel: '컴파일',
          severity: 'error',
          message: 'MMIO 포인터에 volatile 누락 — MMIO 주소 접근 시 HardFault 위험 (`mcu.h` 참고, ISR 제외)',
          explanation: 'HardFault 예외를 피하려면 volatile 포인터로 MMIO 영역에 접근하세요.',
          file: 'src/main.c',
          line: 9,
          column: 1,
          manualSectionId: 'mcu-memory-map',
        },
      ],
    };
    vi.spyOn(bridge, 'buildProject').mockResolvedValue(failResult);

    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('sandbox-run-btn')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('sandbox-run-btn'));
    const diagCard = await screen.findByTestId('diagnostic-card-0');
    const msgEl = diagCard.querySelector('.cc-diag-msg')!;
    const explainEl = diagCard.querySelector('.cc-diag-explain')!;

    // First-occurrence-only per paragraph/message for unlocked terms; locked term (ISR) is not highlighted
    expect(msgEl.querySelectorAll('[data-concept-id="concept-mmio"]')).toHaveLength(1);
    expect(msgEl.querySelectorAll('[data-concept-id="concept-volatile"]')).toHaveLength(1);
    expect(msgEl.querySelectorAll('[data-concept-id="concept-hardfault"]')).toHaveLength(1);
    expect(msgEl.querySelectorAll('[data-concept-id="concept-mcu-h"]')).toHaveLength(1);
    expect(msgEl.querySelector('[data-concept-id="concept-interrupt-isr"]')).toBeNull();
    expect(explainEl.querySelectorAll('[data-concept-id="concept-hardfault"]')).toHaveLength(1);

    const hardFaultTerm = msgEl.querySelector<HTMLButtonElement>('[data-concept-id="concept-hardfault"]')!;

    // Hover tooltip
    fireEvent.mouseEnter(hardFaultTerm);
    const tooltip = await screen.findByTestId('inline-concept-tooltip');
    expect(tooltip).toHaveTextContent('HardFault');
    fireEvent.mouseLeave(hardFaultTerm);
    expect(screen.queryByTestId('inline-concept-tooltip')).not.toBeInTheDocument();

    // Click popover without triggering card cursor navigation
    fireEvent.click(hardFaultTerm);
    const popover = await screen.findByTestId('inline-concept-popover');
    expect(popover).toHaveTextContent('HardFault');
    expect(popover).toHaveTextContent('쉬운 비유');
    expect(screen.getByTestId('codemirror-editor')).not.toHaveAttribute('data-cursor-line', '9');

    // Deep-link: Concepts & Help에서 자세히 보기
    fireEvent.click(within(popover).getByRole('button', { name: /Concepts & Help에서 자세히 보기/i }));
    expect(screen.queryByTestId('inline-concept-popover')).not.toBeInTheDocument();
    expect(await screen.findByTestId('docs-sidebar-pane')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Concepts & Help' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('concept-detail-card')).toHaveTextContent('HardFault');

    // Deep-link: 관련 기술 문서 →
    fireEvent.click(hardFaultTerm);
    const popover2 = await screen.findByTestId('inline-concept-popover');
    fireEvent.click(within(popover2).getByRole('button', { name: /관련 기술 문서/i }));
    expect(screen.queryByTestId('inline-concept-popover')).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Virtual MCU Datasheet' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { name: /1\. 메모리 맵/i })).toBeInTheDocument();
  });
});
