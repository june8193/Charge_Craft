// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import { SYSTEM_OVERLAY_FILES } from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';
import type { WorkspaceBridgeApi } from '../../src/main/ipcContract';
import { WorkbenchShell } from '../../src/renderer/workbench/WorkbenchShell';

function createRealBuildBridge(initialMainC: string): WorkspaceBridgeApi {
  const base = createInMemoryWorkspaceBridge();
  const engine = new BuildEngine(new NativeCompilerToolchain());

  return {
    async loadWorkspace(viewport) {
      const snap = await base.loadWorkspace(viewport);
      return {
        ...snap,
        playerFiles: [
          { path: 'src/main.c', content: initialMainC, mtimeSeq: 1 },
        ],
      };
    },
    saveWorkspace: (payload) => base.saveWorkspace(payload),
    buildProject(playerFiles) {
      const vfs = new WorkspaceVfs({
        overlayFiles: SYSTEM_OVERLAY_FILES,
        playerFiles,
      });
      return engine.build(vfs);
    },
    buildVerify(playerFiles, stageId, cachedMainObjectBytes) {
      const vfs = new WorkspaceVfs({
        overlayFiles: SYSTEM_OVERLAY_FILES,
        playerFiles,
      });
      return engine.buildVerify(vfs, stageId, cachedMainObjectBytes);
    },
  };
}

describe('Sandbox Run & Live Testbed Integration', () => {
  it('runs real C while(1) firmware in Sandbox, updates 10MHz clock, LEDs, Aux->Contactor lockstep, Pause and Reset', async () => {
    const firmware = `#include <stdint.h>
#define GPIO_DIR  (*(volatile uint32_t *)0x40001000u)
#define GPIO_IN   (*(volatile uint32_t *)0x40001008u)
#define GPIO_BSRR (*(volatile uint32_t *)0x4000100Cu)

int main(void) {
  GPIO_DIR = 0x7u;
  GPIO_BSRR = (1u << 1); // STATUS_LED ON
  while (1) {
    if ((GPIO_IN >> 8) & 1u) {
      GPIO_BSRR = (1u << 0); // CONTACTOR_COIL ON
    } else {
      GPIO_BSRR = (1u << (16 + 0));
    }
  }
  return 0;
}
`;
    const bridge = createRealBuildBridge(firmware);
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('sandbox-run-btn')).toBeInTheDocument();
    });

    // Click Sandbox Run -> builds & starts simulation
    fireEvent.click(screen.getByTestId('sandbox-run-btn'));

    await waitFor(
      () => {
        expect(screen.getByTestId('testbed-led-status')).toHaveAttribute('data-on', 'true');
      },
      { timeout: 4000 },
    );
    expect(screen.getByTestId('testbed-contactor-coil')).toHaveAttribute('data-on', 'false');
    expect(screen.getByTestId('testbed-clock')).toHaveTextContent('10 MHz');

    // Toggle Aux switch -> Contactor Coil turns ON
    fireEvent.click(screen.getByTestId('testbed-aux-toggle'));
    await waitFor(
      () => {
        expect(screen.getByTestId('testbed-contactor-coil')).toHaveAttribute('data-on', 'true');
      },
      { timeout: 2000 },
    );

    // Pause and Reset
    fireEvent.click(screen.getByTestId('sandbox-pause-btn'));
    fireEvent.click(screen.getByTestId('sandbox-reset-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('testbed-clock')).toHaveTextContent('0.00 ms');
      expect(screen.getByTestId('testbed-led-status')).toHaveAttribute('data-on', 'false');
    });
  });

  it('auto-opens DiagnosticsDrawer and jumps to offending line when HardFault occurs', async () => {
    const faultyFirmware = `#include <stdint.h>
int main(void) {
  volatile uint32_t *bad = (volatile uint32_t *)0x00000100u;
  *bad = 42u;
  return 0;
}
`;
    const bridge = createRealBuildBridge(faultyFirmware);
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('sandbox-run-btn')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('sandbox-run-btn'));

    await waitFor(
      () => {
        expect(screen.getByTestId('diagnostics-drawer')).toBeInTheDocument();
      },
      { timeout: 4000 },
    );

    const card = screen.getByTestId('diagnostic-card-0');
    expect(card).toHaveTextContent('HardFault');
    expect(card).toHaveTextContent('src/main.c:4');
    await waitFor(() => {
      expect(screen.getByTestId('codemirror-editor')).toHaveAttribute('data-cursor-line', '4');
    });
    expect(screen.getByTestId('pcb-mcu')).toHaveAttribute('data-mcu-state', 'fault');
    expect(screen.getByTestId('pcb-mcu-fault-badge')).toBeInTheDocument();
  });

  it('synchronizes PCB graphic board, direct AUX SW click -> Contactor Coil lockstep, Pause/Reset, and 4 cards with real C firmware', async () => {
    const firmware = `#include <stdint.h>
#define GPIO_DIR  (*(volatile uint32_t *)0x40001000u)
#define GPIO_IN   (*(volatile uint32_t *)0x40001008u)
#define GPIO_BSRR (*(volatile uint32_t *)0x4000100Cu)

int main(void) {
  GPIO_DIR = 0x3u; // Pin 0 (Coil) and Pin 1 (Status LED) outputs; Pin 2 left Hi-Z
  GPIO_BSRR = (1u << 1) | (1u << 2); // Pin 1 driven ON, Pin 2 Hi-Z warning
  while (1) {
    if ((GPIO_IN >> 8) & 1u) {
      GPIO_BSRR = (1u << 0);
    } else {
      GPIO_BSRR = (1u << (16 + 0));
    }
  }
  return 0;
}
`;
    const bridge = createRealBuildBridge(firmware);
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('sandbox-run-btn')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('sandbox-run-btn'));

    await waitFor(
      () => {
        expect(screen.getByTestId('testbed-led-status')).toHaveAttribute('data-on', 'true');
        expect(screen.getByTestId('pcb-part-status-led')).toHaveAttribute('data-lit', 'true');
      },
      { timeout: 4000 },
    );

    // Pin 1 driven, Pin 2 Hi-Z (blocked), Pin 0 low (OPEN) matching the 4 cards
    expect(screen.getByTestId('pcb-trace-pin-1')).toHaveAttribute('data-signal-state', 'driven');
    expect(screen.getByTestId('pcb-flow-pin-1')).toHaveAttribute('data-active', 'true');
    expect(screen.getByTestId('pcb-trace-pin-2')).toHaveAttribute('data-signal-state', 'hiz');
    expect(screen.getByTestId('pcb-hiz-pin-2')).toBeInTheDocument();
    expect(screen.getByTestId('pcb-part-fault-led')).toHaveAttribute('data-lit', 'false');
    expect(screen.getByTestId('testbed-led-fault')).toHaveAttribute('data-on', 'false');
    expect(screen.getByTestId('pcb-part-contactor-coil')).toHaveAttribute('data-contact-state', 'open');
    expect(screen.getByTestId('testbed-contactor-coil')).toHaveAttribute('data-on', 'false');

    // Click AUX SW (Pin 8) directly on the PCB board -> Contactor Coil closes in lockstep
    fireEvent.click(screen.getByTestId('pcb-part-aux-sw'));
    await waitFor(
      () => {
        expect(screen.getByTestId('pcb-part-aux-sw')).toHaveAttribute('data-active', 'true');
        expect(screen.getByTestId('testbed-aux-indicator')).toHaveAttribute('data-on', 'true');
        expect(screen.getByTestId('pcb-part-contactor-coil')).toHaveAttribute('data-contact-state', 'closed');
        expect(screen.getByTestId('testbed-contactor-coil')).toHaveAttribute('data-on', 'true');
      },
      { timeout: 2000 },
    );
    expect(screen.getByTestId('pcb-trace-pin-8')).toHaveAttribute('data-signal-state', 'driven');
    expect(screen.getByTestId('pcb-trace-pin-0')).toHaveAttribute('data-signal-state', 'driven');

    // Click AUX SW directly again -> Contactor Coil opens in lockstep
    fireEvent.click(screen.getByTestId('pcb-part-aux-sw'));
    await waitFor(
      () => {
        expect(screen.getByTestId('pcb-part-aux-sw')).toHaveAttribute('data-active', 'false');
        expect(screen.getByTestId('testbed-aux-indicator')).toHaveAttribute('data-on', 'false');
        expect(screen.getByTestId('pcb-part-contactor-coil')).toHaveAttribute('data-contact-state', 'open');
        expect(screen.getByTestId('testbed-contactor-coil')).toHaveAttribute('data-on', 'false');
      },
      { timeout: 2000 },
    );

    // Pause freezes continuous trace flow
    fireEvent.click(screen.getByTestId('sandbox-pause-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('pcb-mcu')).toHaveAttribute('data-mcu-state', 'paused');
      expect(screen.getByTestId('pcb-flow-pin-1')).toHaveAttribute('data-flow-paused', 'true');
    });

    // Reset returns PCB board and 4 cards to reset (paused at entryPoint, 0.00 ms) and off
    fireEvent.click(screen.getByTestId('sandbox-reset-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('testbed-clock')).toHaveTextContent('0.00 ms');
      expect(screen.getByTestId('pcb-mcu')).toHaveAttribute('data-mcu-state', 'paused');
      expect(screen.getByTestId('pcb-part-status-led')).toHaveAttribute('data-lit', 'false');
      expect(screen.getByTestId('testbed-led-status')).toHaveAttribute('data-on', 'false');
      expect(screen.getByTestId('pcb-part-contactor-coil')).toHaveAttribute('data-contact-state', 'open');
      expect(screen.getByTestId('testbed-contactor-coil')).toHaveAttribute('data-on', 'false');
    });
  });
});
