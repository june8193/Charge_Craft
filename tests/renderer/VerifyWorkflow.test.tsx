// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { InMemoryStorage } from '../../src/core/persistence/WorkspacePersistence';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { createWorkspaceService } from '../../src/main/workspaceService';
import type { WorkspaceBridgeApi } from '../../src/main/ipcContract';
import { WorkbenchShell } from '../../src/renderer/workbench/WorkbenchShell';

function createPersistentRealBridge(storage: InMemoryStorage): WorkspaceBridgeApi {
  const service = createWorkspaceService(storage, new NativeCompilerToolchain());
  return {
    loadWorkspace: (viewport) => service.load(viewport),
    saveWorkspace: (payload) => service.save(payload),
    buildProject: (playerFiles) => service.build(playerFiles),
    buildVerify: (playerFiles, stageId, cachedMainObjectBytes) =>
      service.buildVerify(playerFiles, stageId, cachedMainObjectBytes),
  };
}

const GOLDEN_1_1_FIRMWARE = `#include <stdint.h>
#include <stdbool.h>

#define GPIO_DIR  (*(volatile uint32_t *)0x40001000u)
#define GPIO_BSRR (*(volatile uint32_t *)0x4000100Cu)

void gpio_init_outputs(void) {
  GPIO_DIR |= 0x7u;
}

void gpio_set_status_led(bool on) {
  GPIO_BSRR = on ? (1u << 1) : (1u << (16 + 1));
}

void gpio_set_fault_led(bool on) {
  GPIO_BSRR = on ? (1u << 2) : (1u << (16 + 2));
}

void gpio_set_contactor_coil(bool on) {
  GPIO_BSRR = on ? (1u << 0) : (1u << (16 + 0));
}

int main(void) {
  gpio_init_outputs();
  while (1) {
    gpio_set_status_led(true);
  }
  return 0;
}
`;

describe('Stage 1-1 Verify & Clear Loop Integration', () => {
  it('auto-opens DiagnosticsDrawer with failure card + Datasheet deep-link and keeps halted Testbed state when Verify fails', async () => {
    const storage = new InMemoryStorage();
    const bridge = createPersistentRealBridge(storage);
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('verify-btn')).toBeInTheDocument();
    });

    // Starter firmware has empty TODO stubs -> fails at Scenario 1 (DIR)
    fireEvent.click(screen.getByTestId('verify-btn'));

    await waitFor(
      () => {
        expect(screen.getByTestId('diagnostics-drawer')).toBeInTheDocument();
      },
      { timeout: 5000 },
    );

    expect(screen.getByTestId('diagnostic-card-0')).toHaveTextContent('Verify 실패');
    expect(screen.getByTestId('testbed-status')).toHaveTextContent('HALTED');

    // Deep-link button opens Datasheet
    fireEvent.click(screen.getByTestId('diagnostic-manual-link-0'));
    await waitFor(() => {
      expect(screen.getByTestId('floating-datasheet')).toBeInTheDocument();
    });

    // Stage 1-1 remains uncleared
    expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('ACTIVE');
  });

  it('marks 1-1 cleared in WorkspacePersistence and reflects it in Briefing & Tech Tree after remount when Verify passes', async () => {
    const storage = new InMemoryStorage();
    const bridge = createPersistentRealBridge(storage);

    // Pre-seed golden firmware into persistent workspace
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      playerFiles: [{ path: 'src/main.c', content: GOLDEN_1_1_FIRMWARE, mtimeSeq: 2 }],
    });

    const { unmount } = render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('verify-btn')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('verify-btn'));

    await waitFor(
      () => {
        expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('CLEARED');
      },
      { timeout: 5000 },
    );

    unmount();

    // Simulate app restart with the same persistent storage
    const restartedBridge = createPersistentRealBridge(storage);
    render(<WorkbenchShell bridge={restartedBridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('CLEARED');
    });

    // Open Tech Tree and verify 1-1 badge is cleared
    fireEvent.click(screen.getByText('[3. Tech Tree & Cert]'));
    await waitFor(() => {
      expect(screen.getByTestId('tech-tree-overlay')).toBeInTheDocument();
    });
    expect(screen.getByTestId('tech-node-1-1')).toHaveTextContent('CLEARED');
    expect(screen.getByTestId('tech-node-1-1')).toHaveClass('is-cleared');
  });
});
