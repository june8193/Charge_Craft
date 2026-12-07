// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';
import { WorkbenchShell } from '../../src/renderer/workbench/WorkbenchShell';

describe('BuildPipelineOverlay Read-Only Inspector in Build Stage 4', () => {
  it('locks bidirectional toggles, shows Makefile SSOT badge, and displays Rebuilt -> Cached badges in stage 3-1', async () => {
    const bridge = createInMemoryWorkspaceBridge(new NativeCompilerToolchain());
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      layout: {
        ...initial.layout,
        activeStageId: '3-1',
      },
    });

    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('hud-mode-build-pipeline')).not.toBeDisabled();
    });

    fireEvent.click(screen.getByTestId('hud-mode-build-pipeline'));
    await waitFor(() => {
      expect(screen.getByTestId('build-pipeline-overlay')).toBeInTheDocument();
    });

    // SSOT badge is visible and all configuration controls are read-only (disabled)
    expect(screen.getByTestId('pipeline-ssot-badge')).toBeInTheDocument();
    expect(screen.getByTestId('toggle-compile-src/main.c')).toBeDisabled();
    expect(screen.getByTestId('toggle-flag-wall')).toBeDisabled();
    expect(screen.getByTestId('toggle-flag-o2')).toBeDisabled();
    expect(screen.getByTestId('toggle-flag-fpu')).toBeDisabled();
    expect(screen.getByTestId('toggle-flag-double-promotion')).toBeDisabled();
    expect(screen.getByTestId('add-include-input')).toBeDisabled();
    expect(screen.getByTestId('add-include-btn')).toBeDisabled();
    expect(screen.getByTestId('add-define-input')).toBeDisabled();
    expect(screen.getByTestId('add-define-btn')).toBeDisabled();
    expect(screen.getByTestId('toggle-link-build/src/main.o')).toBeDisabled();

    // Active Makefile SSOT is shown
    const makefileText = screen.getByTestId('build-makefile-preview').textContent ?? '';
    expect(makefileText).toContain('Build Stage 4 SSOT');

    // First build -> Rebuilt
    fireEvent.click(screen.getByTestId('pipeline-build-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('target-status-build/src/main.o')).toHaveTextContent('Rebuilt');
    });
    expect(screen.getByTestId('target-status-elf')).toHaveTextContent('Rebuilt');

    // Second build with no edits -> Cached
    fireEvent.click(screen.getByTestId('pipeline-build-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('target-status-build/src/main.o')).toHaveTextContent('Cached');
    });
    expect(screen.getByTestId('target-status-elf')).toHaveTextContent('Cached');

    // Inspect .o symbols and .elf memory map
    fireEvent.click(screen.getByTestId('artifact-node-o-build/src/main.o'));
    expect(screen.getByTestId('artifact-inspector-o').textContent).toContain('main');
    fireEvent.click(screen.getByTestId('artifact-node-elf'));
    expect(screen.getByTestId('artifact-inspector-elf').textContent).toContain('.text');
  });

  it('preserves editable BuildConfiguration and Read-Only Makefile Preview before stage 3-1', async () => {
    const bridge = createInMemoryWorkspaceBridge(new NativeCompilerToolchain());
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      layout: {
        ...initial.layout,
        activeStageId: '2-4',
      },
    });

    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('hud-mode-build-pipeline')).not.toBeDisabled();
    });

    fireEvent.click(screen.getByTestId('hud-mode-build-pipeline'));
    await waitFor(() => {
      expect(screen.getByTestId('build-pipeline-overlay')).toBeInTheDocument();
    });

    expect(screen.queryByTestId('pipeline-ssot-badge')).not.toBeInTheDocument();
    expect(screen.getByTestId('toggle-compile-src/main.c')).not.toBeDisabled();
    expect(screen.getByTestId('toggle-flag-wall')).not.toBeDisabled();
    expect(screen.getByTestId('build-makefile-preview').textContent).toContain(
      'read-only Makefile preview (Build Stage 3)',
    );
  });

  it('reflects -march=rv32imf and -Wdouble-promotion declared in Makefile as read-only checked states in Ch 3+', async () => {
    const bridge = createInMemoryWorkspaceBridge(new NativeCompilerToolchain());
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    const fpuMakefile = [
      'CC := clang',
      'LD := ld.lld',
      'CFLAGS := --target=riscv32-unknown-elf -march=rv32imf -mabi=ilp32 -ffreestanding -nostdlib -g -O2 -Wall -Wdouble-promotion -Iinclude',
      'SRCS := src/main.c',
      'OBJS := build/src/main.o',
      'TARGET := build/firmware.elf',
      'all: $(TARGET)',
      '$(TARGET): $(OBJS)',
      '\t$(LD) -T system/linker.ld build/crt0.o $(OBJS) -o $@',
      'build/%.o: %.c',
      '\t$(CC) $(CFLAGS) -c $< -o $@',
    ].join('\n');

    await bridge.saveWorkspace({
      ...initial,
      playerFiles: [
        ...initial.playerFiles.filter((f) => f.path !== 'Makefile'),
        { path: 'Makefile', content: fpuMakefile, mtimeSeq: 99 },
      ],
      layout: {
        ...initial.layout,
        activeStageId: '3-1',
      },
    });

    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('hud-mode-build-pipeline')).not.toBeDisabled();
    });
    fireEvent.click(screen.getByTestId('hud-mode-build-pipeline'));
    await waitFor(() => {
      expect(screen.getByTestId('build-pipeline-overlay')).toBeInTheDocument();
    });

    const fpuToggle = screen.getByTestId('toggle-flag-fpu') as HTMLInputElement;
    const dblPromToggle = screen.getByTestId('toggle-flag-double-promotion') as HTMLInputElement;
    const o2Toggle = screen.getByTestId('toggle-flag-o2') as HTMLInputElement;
    const wallToggle = screen.getByTestId('toggle-flag-wall') as HTMLInputElement;
    expect(fpuToggle).toBeDisabled();
    expect(fpuToggle.checked).toBe(true);
    expect(dblPromToggle).toBeDisabled();
    expect(dblPromToggle.checked).toBe(true);
    expect(o2Toggle.checked).toBe(true);
    expect(wallToggle.checked).toBe(true);
  });
});
