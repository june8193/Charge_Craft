// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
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

const GOLDEN_1_2_FIRMWARE = `${GOLDEN_1_1_FIRMWARE}
#define GPIO_IN (*(volatile uint32_t *)0x40001008u)

bool gpio_read_aux(void) {
  return (GPIO_IN & (1u << 8)) != 0u;
}
`;

const FAILING_1_2_FIRMWARE = `${GOLDEN_1_1_FIRMWARE}
bool gpio_read_aux(void) {
  return false;
}
`;

describe('Stage 1-2 Switching, Stub Copy & Verify Loop Integration', () => {
  it('switches between unlocked 1-1 and 1-2 in Tech Tree without overwriting src/main.c, copies function stub, and persists 1-2 clear + 1-3 unlock', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const storage = new InMemoryStorage();
    const bridge = createPersistentRealBridge(storage);

    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    const customComment = '// PLAYER_CUSTOM_COMMENT_MUST_SURVIVE';
    const seedCode = `${customComment}\n${FAILING_1_2_FIRMWARE}`;
    await bridge.saveWorkspace({
      ...initial,
      playerFiles: [{ path: 'src/main.c', content: seedCode, mtimeSeq: 2 }],
      stageProgress: {
        '1-1': { status: 'cleared', clearedAt: '2026-11-24T00:00:00Z' },
      },
    });

    const { unmount } = render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('1-1. 비트와 LED');
    });

    // Open Tech Tree and click unlocked 1-2 node
    fireEvent.click(screen.getByText('[3. Tech Tree & Cert]'));
    await waitFor(() => {
      expect(screen.getByTestId('tech-node-1-2')).toHaveTextContent('ACTIVE');
    });
    fireEvent.click(screen.getByTestId('tech-node-1-2'));

    // Returns to Lab & Code with 1-2 briefing, checklist, and hints
    await waitFor(() => {
      expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('1-2. 접점 읽기');
    });
    expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('gpio_read_aux()');

    // src/main.c must remain completely intact
    const afterSwitch12 = await bridge.loadWorkspace({ width: 1440, height: 900 });
    expect(afterSwitch12.playerFiles.find((f) => f.path === 'src/main.c')?.content).toBe(seedCode);

    // Copy function stub button copies bool gpio_read_aux(void) stub
    fireEvent.click(screen.getByTestId('copy-stub-btn'));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
    });
    expect(writeText.mock.calls[0][0]).toContain('bool gpio_read_aux(void)');

    // Verify failing 1-2 firmware -> halts with Diagnostic card + Datasheet deep-link
    fireEvent.click(screen.getByTestId('verify-btn'));
    await waitFor(
      () => {
        expect(screen.getByTestId('diagnostics-drawer')).toBeInTheDocument();
      },
      { timeout: 5000 },
    );
    expect(screen.getByTestId('diagnostic-card-0')).toHaveTextContent('Verify 실패');
    expect(screen.getByTestId('diagnostic-manual-link-0')).toHaveTextContent('mcu-gpio');

    // Switch back to 1-1 and back to 1-2 -> src/main.c still intact
    fireEvent.click(screen.getByText('[3. Tech Tree & Cert]'));
    await waitFor(() => {
      expect(screen.getByTestId('tech-node-1-1')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('tech-node-1-1'));
    await waitFor(() => {
      expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('1-1. 비트와 LED');
    });
    fireEvent.click(screen.getByText('[3. Tech Tree & Cert]'));
    await waitFor(() => {
      expect(screen.getByTestId('tech-node-1-2')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('tech-node-1-2'));
    await waitFor(() => {
      expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('1-2. 접점 읽기');
    });
    const afterRoundTrip = await bridge.loadWorkspace({ width: 1440, height: 900 });
    expect(afterRoundTrip.playerFiles.find((f) => f.path === 'src/main.c')?.content).toBe(seedCode);

    // Update src/main.c to golden 1-2 firmware and remount to verify persistence + clear
    unmount();
    await bridge.saveWorkspace({
      ...afterRoundTrip,
      playerFiles: [{ path: 'src/main.c', content: `${customComment}\n${GOLDEN_1_2_FIRMWARE}`, mtimeSeq: 3 }],
    });

    const { unmount: unmount2 } = render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('1-2. 접점 읽기');
    });

    fireEvent.click(screen.getByTestId('verify-btn'));
    await waitFor(
      () => {
        expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('CLEARED');
      },
      { timeout: 5000 },
    );

    unmount2();

    // Restart app and confirm 1-2 cleared & 1-3 unlocked in Tech Tree
    const restartedBridge = createPersistentRealBridge(storage);
    render(<WorkbenchShell bridge={restartedBridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('1-2. 접점 읽기');
      expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('CLEARED');
    });

    fireEvent.click(screen.getByText('[3. Tech Tree & Cert]'));
    await waitFor(() => {
      expect(screen.getByTestId('tech-tree-overlay')).toBeInTheDocument();
    });
    expect(screen.getByTestId('tech-node-1-2')).toHaveTextContent('CLEARED');
    expect(screen.getByTestId('tech-node-1-2')).toHaveClass('is-cleared');
    expect(screen.getByTestId('tech-node-1-3')).toHaveTextContent('ACTIVE');
    expect(screen.getByTestId('tech-node-1-3')).toHaveClass('is-active');
  });
});
