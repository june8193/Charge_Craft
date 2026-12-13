// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { PlayerFileRecord } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';
import { WorkbenchShell } from '../../src/renderer/workbench/WorkbenchShell';

async function openBuildPipelineAtStage(
  activeStageId: string,
  transformFiles?: (files: readonly PlayerFileRecord[]) => PlayerFileRecord[],
): Promise<void> {
  const bridge = createInMemoryWorkspaceBridge(new NativeCompilerToolchain());
  const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
  await bridge.saveWorkspace({
    ...initial,
    playerFiles: transformFiles ? transformFiles(initial.playerFiles) : initial.playerFiles,
    layout: {
      ...initial.layout,
      activeStageId,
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
  expect(screen.getByTestId('build-pipeline-overlay').closest('.cc-docked-body')).not.toBeNull();
}

describe('BuildPipelineOverlay Read-Only Inspector in Build Stage 4', () => {
  it('locks bidirectional toggles, shows Makefile SSOT badge, and displays Rebuilt -> Cached badges in stage 3-1', async () => {
    await openBuildPipelineAtStage('3-1');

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
    await openBuildPipelineAtStage('2-4');

    expect(screen.queryByTestId('pipeline-ssot-badge')).not.toBeInTheDocument();
    expect(screen.getByTestId('toggle-compile-src/main.c')).not.toBeDisabled();
    expect(screen.getByTestId('toggle-flag-wall')).not.toBeDisabled();
    expect(screen.getByTestId('build-makefile-preview').textContent).toContain(
      'read-only Makefile preview (Build Stage 3)',
    );
  });

  it('reflects -march=rv32imf and -Wdouble-promotion declared in Makefile as read-only checked states in Ch 3+', async () => {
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

    await openBuildPipelineAtStage('3-1', (files) => [
      ...files.filter((f) => f.path !== 'Makefile'),
      { path: 'Makefile', content: fpuMakefile, mtimeSeq: 99 },
    ]);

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

  it('displays custom Makefile .o paths, Rebuilt -> Cached badges, .o T/U/t symbols, .i, and .elf memory map', async () => {
    const customMakefile = [
      'CC := clang',
      'LD := ld.lld',
      'CFLAGS := --target=riscv32-unknown-elf -march=rv32im -mabi=ilp32 -ffreestanding -nostdlib -g -O0 -Wall -Iinclude',
      'OBJS := build/src/main.o build/custom/hal.o',
      'TARGET := build/firmware.elf',
      'all: $(TARGET)',
      '$(TARGET): $(OBJS)',
      '\t$(LD) -T system/linker.ld build/crt0.o $(OBJS) -o $@',
      'build/src/main.o: src/main.c',
      '\t$(CC) $(CFLAGS) -c $< -o $@',
      'build/custom/hal.o: src/hal.c',
      '\t$(CC) $(CFLAGS) -c $< -o $@',
    ].join('\n');

    await openBuildPipelineAtStage('3-1', (files) => [
      ...files.filter((f) => f.path !== 'Makefile' && f.path !== 'src/main.c'),
      {
        path: 'src/main.c',
        content: 'extern int hal_add(int a, int b);\nint main(void) { return hal_add(1, 2); }\n',
        mtimeSeq: 50,
      },
      {
        path: 'src/hal.c',
        content: 'static int hal_helper(int v) { return v + 1; }\nint hal_add(int a, int b) { return hal_helper(a) + b; }\n',
        mtimeSeq: 50,
      },
      { path: 'Makefile', content: customMakefile, mtimeSeq: 51 },
    ]);

    // First build -> Rebuilt for both custom and standard .o targets
    fireEvent.click(screen.getByTestId('pipeline-build-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('target-status-build/custom/hal.o')).toHaveTextContent('Rebuilt');
    });
    expect(screen.getByTestId('target-status-build/src/main.o')).toHaveTextContent('Rebuilt');
    expect(screen.getByTestId('target-status-elf')).toHaveTextContent('Rebuilt');

    // Second build -> Cached
    fireEvent.click(screen.getByTestId('pipeline-build-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('target-status-build/custom/hal.o')).toHaveTextContent('Cached');
    });
    expect(screen.getByTestId('target-status-build/src/main.o')).toHaveTextContent('Cached');
    expect(screen.getByTestId('target-status-elf')).toHaveTextContent('Cached');

    // Inspect custom .o T/t symbols and main.o U/T symbols
    fireEvent.click(screen.getByTestId('artifact-node-o-build/custom/hal.o'));
    const halInspector = screen.getByTestId('artifact-inspector-o').textContent ?? '';
    expect(halInspector).toContain('hal_add');
    expect(halInspector).toContain('T');
    expect(halInspector).toContain('hal_helper');
    expect(halInspector).toContain('t');

    fireEvent.click(screen.getByTestId('artifact-node-o-build/src/main.o'));
    const mainInspector = screen.getByTestId('artifact-inspector-o').textContent ?? '';
    expect(mainInspector).toContain('main');
    expect(mainInspector).toContain('hal_add');
    expect(mainInspector).toContain('U');

    // Inspect .i and .elf memory map
    fireEvent.click(screen.getByTestId('artifact-node-i-src/hal.c'));
    expect(screen.getByTestId('artifact-inspector-i').textContent).toContain('hal_add');
    fireEvent.click(screen.getByTestId('artifact-node-elf'));
    expect(screen.getByTestId('artifact-inspector-elf').textContent).toContain('.text');
  });
});
