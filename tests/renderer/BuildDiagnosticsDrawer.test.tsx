// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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
      expect(screen.getByTestId('build-button')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('build-button'));

    await waitFor(() => {
      expect(screen.getByTestId('build-memory-usage')).toHaveTextContent('512 B');
      expect(screen.getByTestId('build-memory-usage')).toHaveTextContent('64 B');
    });

    // Open .i preview
    fireEvent.click(screen.getByRole('button', { name: /\.i Preview/i }));
    expect(screen.getByTestId('preprocessed-preview')).toHaveTextContent(
      'typedef unsigned int uint32_t;',
    );
  });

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
      expect(screen.getByTestId('build-button')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('build-button'));

    await waitFor(() => {
      expect(screen.getByTestId('diagnostics-drawer')).toBeInTheDocument();
    });

    // Tabs: Auto-Error / Diag, Raw Log, locked UART0
    expect(screen.getByRole('button', { name: /Auto-Error \/ Diag/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Raw Log/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /UART0/i })).toBeDisabled();

    // Diagnostic card details
    const card = screen.getByTestId('diagnostic-card-0');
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
  });
});
