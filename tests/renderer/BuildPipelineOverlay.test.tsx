// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createDefaultBuildConfiguration, type BuildConfiguration } from '../../src/core/build/BuildConfig';
import type { BuildSuccessResult } from '../../src/core/build/BuildEngine';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';
import { BuildPipelineOverlay } from '../../src/renderer/workbench/BuildPipelineOverlay';
import { WorkbenchShell } from '../../src/renderer/workbench/WorkbenchShell';
import { expectAccessibleResponsiveTable } from './tableA11yAssertions';

function createMockBuildSuccess(): BuildSuccessResult {
  return {
    ok: true,
    preprocessedSource: 'int hal_add(int a, int b);\nint main(void) { return 0; }\n',
    preprocessedByFile: {
      'src/main.c': '/* preprocessed main */\nint hal_add(int a, int b);\nint main(void) { return 0; }\n',
      'src/hal.c': '/* preprocessed hal */\nstatic int helper(void) { return 1; }\nint hal_add(int a, int b) { return a + b + helper(); }\n',
    },
    objectSymbolsByPath: {
      'build/src/main.o': [
        { name: 'main', kind: 'T', size: 32, address: 0, type: 2, bind: 1, shndx: 1 },
        { name: 'hal_add', kind: 'U', size: 0, address: 0, type: 0, bind: 1, shndx: 0 },
      ],
      'build/src/hal.o': [
        { name: 'hal_add', kind: 'T', size: 24, address: 0, type: 2, bind: 1, shndx: 1 },
        { name: 'helper', kind: 't', size: 12, address: 0x18, type: 2, bind: 0, shndx: 1 },
      ],
    },
    elfBytes: new Uint8Array([0x7f, 0x45, 0x4c, 0x46]),
    elf: {
      entryPoint: 0x08000000,
      segments: [],
      sections: [],
      symbols: [],
      lineTable: [],
      memoryUsage: {
        flashUsedBytes: 1024,
        flashTotalBytes: 256 * 1024,
        sramUsedBytes: 128,
        sramTotalBytes: 64 * 1024,
      },
    },
    memoryMap: {
      sections: [
        { name: '.text', region: 'flash', addr: 0x08000000, size: 900 },
        { name: '.rodata', region: 'flash', addr: 0x08000384, size: 124 },
        { name: '.data', region: 'sram', addr: 0x20000000, size: 32 },
        { name: '.bss', region: 'sram', addr: 0x20000020, size: 96 },
      ],
      flashUsedBytes: 1024,
      flashTotalBytes: 256 * 1024,
      sramUsedBytes: 128,
      sramTotalBytes: 64 * 1024,
    },
    makefilePreview: '# preview\n',
    rawLog: '',
  };
}

describe('BuildPipelineOverlay & HUD Mode Switch', () => {
  it('locks [2. Build Pipeline] before stage 2-2 and unlocks it when entering 2-2', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const { unmount } = render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('hud-mode-build-pipeline')).toBeInTheDocument();
    });
    const lockedBtn = screen.getByTestId('hud-mode-build-pipeline');
    expect(lockedBtn).toBeDisabled();
    expect(lockedBtn).toHaveClass('is-locked');
    expect(lockedBtn.querySelector('svg[data-icon="lock"][aria-hidden="true"]')).not.toBeNull();
    expect(lockedBtn.textContent).not.toContain('🔒');

    unmount();

    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      layout: {
        ...initial.layout,
        activeStageId: '2-2',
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
  });

  it('toggles compile sources, -I/-D/-Wall/-O2 flags, link targets, and updates read-only Makefile preview', () => {
    const onChange = vi.fn();
    let currentConfig: BuildConfiguration = {
      ...createDefaultBuildConfiguration([{ path: 'src/main.c' }, { path: 'src/hal.c' }]),
    };
    const handleChange = (next: BuildConfiguration) => {
      currentConfig = next;
      onChange(next);
      rerender(
        <BuildPipelineOverlay
          availableSources={['src/main.c', 'src/hal.c']}
          buildConfig={currentConfig}
          lastBuild={createMockBuildSuccess()}
          isBuilding={false}
          o2Unlocked={true}
          onChangeBuildConfig={handleChange}
          onBuild={vi.fn()}
          onReturnToLab={vi.fn()}
        />,
      );
    };

    const { rerender } = render(
      <BuildPipelineOverlay
        availableSources={['src/main.c', 'src/hal.c']}
        buildConfig={currentConfig}
        lastBuild={createMockBuildSuccess()}
        isBuilding={false}
        o2Unlocked={true}
        onChangeBuildConfig={handleChange}
        onBuild={vi.fn()}
        onReturnToLab={vi.fn()}
      />,
    );

    // Toggle -Wall, -O2, -march=rv32imf, and -Wdouble-promotion
    fireEvent.click(screen.getByTestId('toggle-flag-wall'));
    fireEvent.click(screen.getByTestId('toggle-flag-o2'));
    fireEvent.click(screen.getByTestId('toggle-flag-fpu'));
    fireEvent.click(screen.getByTestId('toggle-flag-double-promotion'));

    // Add -I include/hal
    fireEvent.change(screen.getByTestId('add-include-input'), {
      target: { value: 'include/hal' },
    });
    fireEvent.click(screen.getByTestId('add-include-btn'));

    // Add -D USE_HAL=1
    fireEvent.change(screen.getByTestId('add-define-input'), {
      target: { value: 'USE_HAL=1' },
    });
    fireEvent.click(screen.getByTestId('add-define-btn'));

    // Untoggle link target build/src/hal.o
    fireEvent.click(screen.getByTestId('toggle-link-build/src/hal.o'));

    // Untoggle compile source src/hal.c
    fireEvent.click(screen.getByTestId('toggle-compile-src/hal.c'));

    const preview = screen.getByTestId('build-makefile-preview').textContent ?? '';
    expect(preview).toContain('-Wall');
    expect(preview).toContain('-O2');
    expect(preview).toContain('-march=rv32imf');
    expect(preview).toContain('-Wdouble-promotion');
    expect(preview).toContain('-Iinclude/hal');
    expect(preview).toContain('-DUSE_HAL=1');
    expect(preview).not.toContain('build/src/hal.o');
    expect(preview).not.toContain('src/hal.c');
    expect(onChange).toHaveBeenCalled();
  });

  it('opens .i preprocessed text, .o T/U/t symbol table, and .elf memory map inspectors on node click', () => {
    render(
      <BuildPipelineOverlay
        availableSources={['src/main.c', 'src/hal.c']}
        buildConfig={createDefaultBuildConfiguration([{ path: 'src/main.c' }, { path: 'src/hal.c' }])}
        lastBuild={createMockBuildSuccess()}
        isBuilding={false}
        o2Unlocked={true}
        onChangeBuildConfig={vi.fn()}
        onBuild={vi.fn()}
        onReturnToLab={vi.fn()}
      />,
    );

    // Click .i node for src/hal.c
    fireEvent.click(screen.getByTestId('artifact-node-i-src/hal.c'));
    expect(screen.getByTestId('artifact-inspector-i').textContent).toContain('/* preprocessed hal */');

    // Click .o node for build/src/hal.o
    fireEvent.click(screen.getByTestId('artifact-node-o-build/src/hal.o'));
    const oInspector = screen.getByTestId('artifact-inspector-o');
    expect(oInspector.textContent).toContain('hal_add');
    expect(oInspector.textContent).toContain('T');
    expect(oInspector.textContent).toContain('helper');
    expect(oInspector.textContent).toContain('t');

    // Click .o node for build/src/main.o to verify U symbol
    fireEvent.click(screen.getByTestId('artifact-node-o-build/src/main.o'));
    expect(screen.getByTestId('artifact-inspector-o').textContent).toContain('U');

    // Click .elf node
    fireEvent.click(screen.getByTestId('artifact-node-elf'));
    const elfInspector = screen.getByTestId('artifact-inspector-elf');
    expect(elfInspector.textContent).toContain('.text');
    expect(elfInspector.textContent).toContain('900');
    expect(elfInspector.textContent).toContain('.rodata');
    expect(elfInspector.textContent).toContain('.data');
    expect(elfInspector.textContent).toContain('.bss');
    expect(elfInspector.textContent).toContain('1024');
    expect(elfInspector.textContent).toContain('128');
  });

  it('displays Soft-Float badges for Soft-Float runtime helper symbols in .o Symbol Table', () => {
    const mockWithSoftFloat = createMockBuildSuccess();
    mockWithSoftFloat.objectSymbolsByPath['build/src/main.o'] = [
      { name: 'main', kind: 'T', size: 32, address: 0, type: 2, bind: 1, shndx: 1 },
      { name: '__mulsf3', kind: 'U', size: 0, address: 0, type: 0, bind: 1, shndx: 0 },
      { name: '__muldf3', kind: 'U', size: 0, address: 0, type: 0, bind: 1, shndx: 0 },
    ];
    render(
      <BuildPipelineOverlay
        availableSources={['src/main.c', 'src/hal.c']}
        buildConfig={createDefaultBuildConfiguration([{ path: 'src/main.c' }, { path: 'src/hal.c' }])}
        lastBuild={mockWithSoftFloat}
        isBuilding={false}
        o2Unlocked={true}
        onChangeBuildConfig={vi.fn()}
        onBuild={vi.fn()}
        onReturnToLab={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByTestId('artifact-node-o-build/src/main.o'));
    expect(screen.getByTestId('soft-float-badge-__mulsf3')).toHaveTextContent('Soft-Float');
    expect(screen.getByTestId('soft-float-badge-__muldf3')).toHaveTextContent('Soft-Float');
    expect(screen.queryByTestId('soft-float-badge-main')).not.toBeInTheDocument();
  });

  it('provides semantic caption, th[scope="col"], and keyboard-scrollable labelled region wrappers for .o symbol and .elf memory map tables', () => {
    render(
      <BuildPipelineOverlay
        availableSources={['src/main.c', 'src/hal.c']}
        buildConfig={createDefaultBuildConfiguration([{ path: 'src/main.c' }, { path: 'src/hal.c' }])}
        lastBuild={createMockBuildSuccess()}
        isBuilding={false}
        o2Unlocked={true}
        onChangeBuildConfig={vi.fn()}
        onBuild={vi.fn()}
        onReturnToLab={vi.fn()}
      />,
    );

    // .o Symbol Table
    fireEvent.click(screen.getByTestId('artifact-node-o-build/src/main.o'));
    const oTable = screen.getByTestId('artifact-inspector-o').querySelector('table')!;
    expectAccessibleResponsiveTable(oTable, 3, { captionIncludes: 'build/src/main.o' });

    // .elf Memory Map Table
    fireEvent.click(screen.getByTestId('artifact-node-elf'));
    const elfTable = screen.getByTestId('artifact-inspector-elf').querySelector('table')!;
    expectAccessibleResponsiveTable(elfTable, 4);
  });
});
