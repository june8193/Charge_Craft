// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createDefaultBuildConfiguration } from '../../src/core/build/BuildConfig';
import { STAGE_1_1_STARTER_MAIN_C } from '../../src/core/starter/starterFiles';
import { InMemoryStorage } from '../../src/core/persistence/WorkspacePersistence';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { createWorkspaceService } from '../../src/main/workspaceService';
import type { WorkspaceBridgeApi } from '../../src/main/ipcContract';
import { WorkbenchShell } from '../../src/renderer/workbench/WorkbenchShell';
import {
  GOLDEN_CH2_MAIN_C,
  GOLDEN_CP_ADC_C,
  GOLDEN_CP_ADC_H,
  GOLDEN_TIM0_C,
  GOLDEN_TIM0_H,
} from '../fixtures/ch2GoldenHal';
import { createCh3GoldenProject } from '../fixtures/ch3GoldenFirmware';

async function ensureBriefingOpen(): Promise<void> {
  const btn = await screen.findByTestId('activity-bar-briefing');
  if (!screen.queryByTestId('mission-briefing-panel')) {
    fireEvent.click(btn);
  }
}

function createPersistentRealBridge(storage: InMemoryStorage): WorkspaceBridgeApi {
  const service = createWorkspaceService(storage, new NativeCompilerToolchain());
  return {
    loadWorkspace: (viewport) => service.load(viewport),
    saveWorkspace: (payload) => service.save(payload),
    buildProject: (playerFiles, stageId, buildConfig) =>
      service.build(playerFiles, stageId, buildConfig),
    buildVerify: (playerFiles, stageId, cachedMainObjectBytes, buildConfig) =>
      service.buildVerify(playerFiles, stageId, cachedMainObjectBytes, buildConfig),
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

describe('Stage 1-2 Verify & Clear Loop Integration', () => {
  it('auto-opens DiagnosticsDrawer with failure card + Datasheet deep-link and keeps halted Testbed state when Verify fails', async () => {
    const storage = new InMemoryStorage();
    const bridge = createPersistentRealBridge(storage);
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      layout: { ...initial.layout, activeStageId: '1-2' },
      playerFiles: [{ path: 'src/main.c', content: STAGE_1_1_STARTER_MAIN_C, mtimeSeq: 2 }],
    });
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

    // Deep-link button opens Docs & Help sidebar and editor doc tab
    fireEvent.click(screen.getByTestId('diagnostic-manual-link-0'));
    await waitFor(() => {
      expect(screen.getByTestId('docs-sidebar-pane')).toBeInTheDocument();
      expect(screen.getByTestId('editor-doc-view-primary')).toBeInTheDocument();
    });

    // Stage 1-2 remains uncleared (switch to Briefing view)
    await ensureBriefingOpen();
    expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('ACTIVE');
  });

  it('marks 1-2 cleared in WorkspacePersistence and reflects it in Briefing & Tech Tree after remount when Verify passes', async () => {
    const storage = new InMemoryStorage();
    const bridge = createPersistentRealBridge(storage);

    // Pre-seed golden firmware into persistent workspace
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      layout: { ...initial.layout, activeStageId: '1-2' },
      playerFiles: [{ path: 'src/main.c', content: GOLDEN_1_1_FIRMWARE, mtimeSeq: 2 }],
    });

    const { unmount } = render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('verify-btn')).toBeInTheDocument();
    });

    await ensureBriefingOpen();
    await waitFor(() => {
      expect(screen.getByTestId('mission-briefing-panel')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('verify-btn'));

    await waitFor(
      () => {
        expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('CLEARED');
      },
      { timeout: 5000 },
    );
    await waitFor(async () => {
      const saved = await bridge.loadWorkspace({ width: 1440, height: 900 });
      expect(saved.stageProgress['1-2']?.status).toBe('cleared');
    });

    unmount();

    // Simulate app restart with the same persistent storage
    const restartedBridge = createPersistentRealBridge(storage);
    render(<WorkbenchShell bridge={restartedBridge} />);

    await ensureBriefingOpen();
    await waitFor(() => {
      expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('CLEARED');
    });

    // Open Tech Tree and verify 1-2 badge is cleared
    fireEvent.click(screen.getByText('[3. Tech Tree & Cert]'));
    await waitFor(() => {
      expect(screen.getByTestId('tech-tree-overlay')).toBeInTheDocument();
    });
    expect(screen.getByTestId('tech-node-1-2')).toHaveTextContent('CLEARED');
    expect(screen.getByTestId('tech-node-1-2')).toHaveClass('is-cleared');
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

describe('Stage 1-3 Switching, Stub Copy & Verify Loop Integration', () => {
  it('switches between unlocked 1-2 and 1-3 in Tech Tree without overwriting src/main.c, copies function stub, and persists 1-3 clear + 1-4 unlock', async () => {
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
      layout: { ...initial.layout, activeStageId: '1-2' },
      playerFiles: [{ path: 'src/main.c', content: seedCode, mtimeSeq: 2 }],
      stageProgress: {
        '1-2': { status: 'cleared', clearedAt: '2026-11-24T00:00:00Z' },
      },
    });

    const { unmount } = render(<WorkbenchShell bridge={bridge} />);

    await ensureBriefingOpen();
    await waitFor(() => {
      expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('1-2. 비트와 LED');
    });

    // Open Tech Tree and double-click unlocked 1-3 node
    fireEvent.click(screen.getByText('[3. Tech Tree & Cert]'));
    await waitFor(() => {
      expect(screen.getByTestId('tech-node-1-3')).toHaveTextContent('ACTIVE');
    });
    fireEvent.doubleClick(screen.getByTestId('tech-node-1-3'));

    // Returns to Lab & Code with 1-3 briefing, checklist, and hints
    await waitFor(() => {
      expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('1-3. 접점 읽기');
    });
    expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('gpio_read_aux()');

    // src/main.c must remain completely intact
    const afterSwitch13 = await bridge.loadWorkspace({ width: 1440, height: 900 });
    expect(afterSwitch13.playerFiles.find((f) => f.path === 'src/main.c')?.content).toBe(seedCode);

    // Copy function stub button copies bool gpio_read_aux(void) stub
    fireEvent.click(screen.getByTestId('copy-stub-btn'));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
    });
    expect(writeText.mock.calls[0][0]).toContain('bool gpio_read_aux(void)');

    // Verify failing 1-3 firmware -> halts with Diagnostic card + Datasheet deep-link
    fireEvent.click(screen.getByTestId('verify-btn'));
    await waitFor(
      () => {
        expect(screen.getByTestId('diagnostics-drawer')).toBeInTheDocument();
      },
      { timeout: 5000 },
    );
    expect(screen.getByTestId('diagnostic-card-0')).toHaveTextContent('Verify 실패');
    expect(screen.getByTestId('diagnostic-manual-link-0')).toHaveTextContent('mcu-gpio');

    // Switch back to 1-2 and back to 1-3 -> src/main.c still intact
    fireEvent.click(screen.getByText('[3. Tech Tree & Cert]'));
    await waitFor(() => {
      expect(screen.getByTestId('tech-node-1-2')).toBeInTheDocument();
    });
    fireEvent.doubleClick(screen.getByTestId('tech-node-1-2'));
    await waitFor(() => {
      expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('1-2. 비트와 LED');
    });
    fireEvent.click(screen.getByText('[3. Tech Tree & Cert]'));
    await waitFor(() => {
      expect(screen.getByTestId('tech-node-1-3')).toBeInTheDocument();
    });
    fireEvent.doubleClick(screen.getByTestId('tech-node-1-3'));
    await waitFor(() => {
      expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('1-3. 접점 읽기');
    });
    const afterRoundTrip = await bridge.loadWorkspace({ width: 1440, height: 900 });
    expect(afterRoundTrip.playerFiles.find((f) => f.path === 'src/main.c')?.content).toBe(seedCode);

    // Update src/main.c to golden 1-3 firmware and remount to verify persistence + clear
    unmount();
    await bridge.saveWorkspace({
      ...afterRoundTrip,
      playerFiles: [{ path: 'src/main.c', content: `${customComment}\n${GOLDEN_1_2_FIRMWARE}`, mtimeSeq: 3 }],
    });

    const { unmount: unmount2 } = render(<WorkbenchShell bridge={bridge} />);
    await ensureBriefingOpen();
    await waitFor(() => {
      expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('1-3. 접점 읽기');
    });

    fireEvent.click(screen.getByTestId('verify-btn'));
    await waitFor(
      () => {
        expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('CLEARED');
      },
      { timeout: 5000 },
    );
    await waitFor(async () => {
      const saved = await bridge.loadWorkspace({ width: 1440, height: 900 });
      expect(saved.stageProgress['1-3']?.status).toBe('cleared');
    });

    unmount2();

    // Restart app and confirm 1-3 cleared & 1-4 unlocked in Tech Tree
    const restartedBridge = createPersistentRealBridge(storage);
    render(<WorkbenchShell bridge={restartedBridge} />);

    await ensureBriefingOpen();
    await waitFor(() => {
      expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('1-3. 접점 읽기');
      expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('CLEARED');
    });

    fireEvent.click(screen.getByText('[3. Tech Tree & Cert]'));
    await waitFor(() => {
      expect(screen.getByTestId('tech-tree-overlay')).toBeInTheDocument();
    });
    expect(screen.getByTestId('tech-node-1-3')).toHaveTextContent('CLEARED');
    expect(screen.getByTestId('tech-node-1-3')).toHaveClass('is-cleared');
    expect(screen.getByTestId('tech-node-1-4')).toHaveTextContent('ACTIVE');
    expect(screen.getByTestId('tech-node-1-4')).toHaveClass('is-active');
  });
});

const GOLDEN_1_3_FIRMWARE = `#include <stdbool.h>
#include <stdint.h>
#include <mcu.h>
#include <ch1_contract.h>

void gpio_init_outputs(void) { GPIO->DIR |= 0x7u; }
void gpio_set_status_led(bool on) { GPIO->BSRR = on ? (1u << 1) : (1u << 17); }
void gpio_set_fault_led(bool on) { GPIO->BSRR = on ? (1u << 2) : (1u << 18); }
void gpio_set_contactor_coil(bool on) { GPIO->BSRR = on ? (1u << 0) : (1u << 16); }
bool gpio_read_aux(void) { return (GPIO->IN & (1u << 8)) != 0u; }

void uart0_putc(char c) {
  while ((UART0->SR & 1u) == 0u) {}
  UART0->TXDR = (uint8_t)c;
}

void uart0_puts(const char *s) {
  if (!s) return;
  while (*s) uart0_putc(*s++);
}

void uart0_put_dec(int32_t v) {
  uint32_t mag = v < 0 ? (uint32_t)(-(v + 1)) + 1u : (uint32_t)v;
  if (v < 0) uart0_putc('-');
  char buf[12];
  int i = 0;
  do { buf[i++] = (char)('0' + (mag % 10u)); mag /= 10u; } while (mag > 0u);
  while (i > 0) uart0_putc(buf[--i]);
}

int main(void) {
  uart0_puts("BOOT:");
  uart0_put_dec(-42);
  uart0_putc('\\n');
  while (1) {}
  return 0;
}
`;

describe('Stage 1-4 Serial Monitor Unlock, Persistence & Oscilloscope UART_TX', () => {
  it('permanently unlocks UART0 Serial Monitor on 1-4 clear, persists across remount, and streams Sandbox Run serial output', async () => {
    const storage = new InMemoryStorage();
    const bridge = createPersistentRealBridge(storage);

    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      layout: { ...initial.layout, activeStageId: '1-4' },
      playerFiles: [{ path: 'src/main.c', content: GOLDEN_1_3_FIRMWARE, mtimeSeq: 2 }],
      stageProgress: {
        '1-2': { status: 'cleared', clearedAt: '2026-11-24T00:00:00Z' },
        '1-3': { status: 'cleared', clearedAt: '2026-11-24T00:01:00Z' },
      },
    });

    const { unmount } = render(<WorkbenchShell bridge={bridge} />);

    await ensureBriefingOpen();
    await waitFor(() => {
      expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('1-4. 시리얼 모니터 개통');
    });

    // Open bottom panel and switch to Oscilloscope tab to verify UART_TX channel on 1-4
    fireEvent.click(screen.getByTestId('hud-toggle-bottom'));
    await waitFor(() => {
      expect(screen.getByTestId('drawer-tab-scope')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('drawer-tab-scope'));
    await waitFor(() => {
      expect(screen.getByTestId('oscilloscope-panel')).toBeInTheDocument();
    });
    expect(screen.getByTestId('oscilloscope-panel')).toHaveTextContent('UART_TX');

    // Verify 1-4 passes and unlocks UART0 Serial Monitor
    fireEvent.click(screen.getByTestId('verify-btn'));
    await waitFor(
      () => {
        expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('CLEARED');
      },
      { timeout: 5000 },
    );
    await waitFor(async () => {
      const saved = await bridge.loadWorkspace({ width: 1440, height: 900 });
      expect(saved.stageProgress['1-4']?.status).toBe('cleared');
    });

    unmount();

    // Remount from persistent storage -> UART0 tab remains unlocked even after restart
    const restartedBridge = createPersistentRealBridge(storage);
    render(<WorkbenchShell bridge={restartedBridge} />);

    await ensureBriefingOpen();
    await waitFor(() => {
      expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('CLEARED');
    });

    // Start Sandbox Run, open bottom drawer, and switch to unlocked UART0 tab
    fireEvent.click(screen.getByTestId('sandbox-run-btn'));
    await waitFor(
      () => {
        expect(screen.getByTestId('testbed-status')).toHaveTextContent('RUNNING');
      },
      { timeout: 5000 },
    );

    if (!screen.queryByTestId('bottom-panel')) {
      fireEvent.click(screen.getByTestId('hud-toggle-bottom'));
    }
    await waitFor(() => {
      expect(screen.getByTestId('drawer-tab-uart0')).toBeEnabled();
    });

    fireEvent.click(screen.getByTestId('drawer-tab-uart0'));
    await waitFor(
      () => {
        expect(screen.getByTestId('uart-serial-output')).toHaveTextContent('BOOT:-42');
      },
      { timeout: 5000 },
    );
  });
});

const GOLDEN_1_4_FIRMWARE = `#include <stdbool.h>
#include <stdint.h>
#include <mcu.h>
#include <ch1_contract.h>

void gpio_init_outputs(void) { GPIO->DIR |= 0x7u; }
void gpio_set_status_led(bool on) { GPIO->BSRR = on ? (1u << 1) : (1u << 17); }
void gpio_set_fault_led(bool on) { GPIO->BSRR = on ? (1u << 2) : (1u << 18); }
void gpio_set_contactor_coil(bool on) { GPIO->BSRR = on ? (1u << 0) : (1u << 16); }
bool gpio_read_aux(void) { return (GPIO->IN & (1u << 8)) != 0u; }

void uart0_putc(char c) {
  while ((UART0->SR & 1u) == 0u) {}
  UART0->TXDR = (uint8_t)c;
}
void uart0_puts(const char *s) { if (s) while (*s) uart0_putc(*s++); }
void uart0_put_dec(int32_t v) { (void)v; }

uint16_t adc0_read_raw(uint8_t ch) {
  ADC0->CR = (uint32_t)(ch & 0x0Fu) | (1u << 4);
  while ((ADC0->SR & 1u) == 0u) {}
  return (uint16_t)(ADC0->DR & 0x0FFFu);
}

int32_t adc0_read_cp_mv(void) {
  return ((int32_t)adc0_read_raw(0u) - 2048) * 8;
}

int32_t adc0_read_pp_mv(void) {
  return (int32_t)adc0_read_raw(1u);
}

int main(void) {
  while (1) {
    (void)adc0_read_cp_mv();
    (void)adc0_read_pp_mv();
  }
  return 0;
}
`;

describe('Stage 1-5 Testbed CP/PP Presets, Oscilloscope Analog Channels & Verify E2E', () => {
  it('supports manual CP/PP voltage presets, unlocks CP_VOLT/PP_VOLT scope channels & ADC0 Datasheet, and clears 1-5', async () => {
    const storage = new InMemoryStorage();
    const bridge = createPersistentRealBridge(storage);

    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      layout: { ...initial.layout, activeStageId: '1-5' },
      playerFiles: [{ path: 'src/main.c', content: GOLDEN_1_4_FIRMWARE, mtimeSeq: 2 }],
      stageProgress: {
        '1-2': { status: 'cleared', clearedAt: '2026-11-24T00:00:00Z' },
        '1-3': { status: 'cleared', clearedAt: '2026-11-24T00:01:00Z' },
        '1-4': { status: 'cleared', clearedAt: '2026-11-24T00:02:00Z' },
      },
    });

    render(<WorkbenchShell bridge={bridge} />);

    await ensureBriefingOpen();
    await waitFor(() => {
      expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('1-5. 아날로그 세계');
    });

    // Testbed CP & PP presets
    expect(screen.getByTestId('testbed-cp-readout')).toHaveTextContent('12000 mV');
    fireEvent.click(screen.getByTestId('testbed-cp-preset--12000'));
    await waitFor(() => {
      expect(screen.getByTestId('testbed-cp-readout')).toHaveTextContent('-12000 mV');
    });

    fireEvent.click(screen.getByTestId('testbed-pp-preset-1980'));
    await waitFor(() => {
      expect(screen.getByTestId('testbed-pp-readout')).toHaveTextContent('1980 mV');
    });

    // Oscilloscope shows CP_VOLT and PP_VOLT channels
    fireEvent.click(screen.getByTestId('hud-toggle-bottom'));
    await waitFor(() => {
      expect(screen.getByTestId('drawer-tab-scope')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('drawer-tab-scope'));
    await waitFor(() => {
      expect(screen.getByTestId('oscilloscope-panel')).toBeInTheDocument();
    });
    const scope = screen.getByTestId('oscilloscope-panel');
    expect(scope).toHaveTextContent('CP_VOLT');
    expect(scope).toHaveTextContent('PP_VOLT');
    expect(scope).not.toHaveTextContent('🔒 CP/PP');

    // Docs & Help unlocks ADC0 section as pure static datasheet (no Live values)
    fireEvent.click(screen.getByTestId('activity-bar-docs'));
    await waitFor(() => {
      expect(screen.getByTestId('docs-sidebar-pane')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText(/5\. ADC0/));
    const adc0DocView = await screen.findByTestId('editor-doc-view-primary');
    expect(adc0DocView).toHaveTextContent('0x4000_3000');
    expect(adc0DocView).toHaveTextContent('0x4000_3004');
    expect(adc0DocView).toHaveTextContent('0x4000_3008');
    expect(screen.queryByTestId('ds-live-CR')).not.toBeInTheDocument();
    expect(screen.queryByTestId('ds-live-SR')).not.toBeInTheDocument();
    expect(screen.queryByTestId('ds-live-DR')).not.toBeInTheDocument();
    expect(adc0DocView).not.toHaveTextContent(/Live:/);

    // Verify 1-4 passes
    fireEvent.click(screen.getByTestId('verify-btn'));
    await ensureBriefingOpen();
    await waitFor(
      () => {
        expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('CLEARED');
      },
      { timeout: 5000 },
    );
  });
});

const GOLDEN_CH1_CERT_FIRMWARE = `#include <stdbool.h>
#include <stdint.h>
#include <mcu.h>
#include <ch1_contract.h>

void gpio_init_outputs(void) {
  GPIO->DIR |= (1u << 0) | (1u << 1) | (1u << 2);
}

void gpio_set_status_led(bool on) {
  GPIO->BSRR = on ? (1u << 1) : (1u << (16 + 1));
}

void gpio_set_fault_led(bool on) {
  GPIO->BSRR = on ? (1u << 2) : (1u << (16 + 2));
}

void gpio_set_contactor_coil(bool on) {
  GPIO->BSRR = on ? (1u << 0) : (1u << (16 + 0));
}

bool gpio_read_aux(void) {
  return (GPIO->IN & (1u << 8)) != 0u;
}

void uart0_putc(char c) {
  while ((UART0->SR & 1u) == 0u) {}
  UART0->TXDR = (uint8_t)c;
}

void uart0_puts(const char *s) {
  while (*s != '\\0') {
    uart0_putc(*s++);
  }
}

void uart0_put_dec(int32_t v) {
  char buf[12];
  uint32_t mag;
  int idx = 0;
  if (v == 0) {
    uart0_putc('0');
    return;
  }
  if (v < 0) {
    uart0_putc('-');
    mag = (uint32_t)(-(v + 1)) + 1u;
  } else {
    mag = (uint32_t)v;
  }
  while (mag > 0u) {
    buf[idx++] = (char)('0' + (mag % 10u));
    mag /= 10u;
  }
  while (idx > 0) {
    uart0_putc(buf[--idx]);
  }
}

uint16_t adc0_read_raw(uint8_t ch) {
  ADC0->CR = (uint32_t)(ch & 0x0Fu) | (1u << 4);
  while ((ADC0->SR & 1u) == 0u) {}
  return (uint16_t)(ADC0->DR & 0x0FFFu);
}

int32_t adc0_read_cp_mv(void) {
  return ((int32_t)adc0_read_raw(0u) - 2048) * 8;
}

int32_t adc0_read_pp_mv(void) {
  return (int32_t)adc0_read_raw(1u);
}

bool post_run(void) {
  gpio_set_contactor_coil(false);
  bool aux = gpio_read_aux();
  int32_t cp_mv = adc0_read_cp_mv();
  bool pass = (!aux) && (cp_mv >= 11000 && cp_mv <= 13000);
  if (pass) {
    gpio_set_status_led(true);
    gpio_set_fault_led(false);
    uart0_puts("POST:PASS CP=");
    uart0_put_dec(cp_mv);
    uart0_putc('\\n');
  } else {
    gpio_set_contactor_coil(false);
    gpio_set_status_led(false);
    gpio_set_fault_led(true);
    uart0_puts("POST:FAIL AUX=");
    uart0_put_dec(aux ? 1 : 0);
    uart0_puts(" CP=");
    uart0_put_dec(cp_mv);
    uart0_putc('\\n');
  }
  return pass;
}

int main(void) {
  gpio_init_outputs();
  (void)post_run();
  while (1) {}
  return 0;
}
`;

describe('Ch 1 Certification & Non-Blocking Regression Badge E2E', () => {
  it('completes Ch 1 Certification on ch1-cert Verify, persists it, and activates Tech Tree & HUD cert badges', async () => {
    const storage = new InMemoryStorage();
    const bridge = createPersistentRealBridge(storage);
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...initial,
      layout: { ...initial.layout, activeStageId: 'ch1-cert' },
      stageProgress: {
        '1-2': { status: 'cleared', clearedAt: '2026-11-24T00:00:00Z' },
        '1-3': { status: 'cleared', clearedAt: '2026-11-24T00:01:00Z' },
        '1-4': { status: 'cleared', clearedAt: '2026-11-24T00:02:00Z' },
        '1-5': { status: 'cleared', clearedAt: '2026-11-24T00:03:00Z' },
      },
      playerFiles: [{ path: 'src/main.c', content: GOLDEN_CH1_CERT_FIRMWARE, mtimeSeq: 5 }],
    });

    const { unmount } = render(<WorkbenchShell bridge={bridge} />);

    await ensureBriefingOpen();
    await waitFor(() => {
      expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('Ch 1 Certification');
    });

    fireEvent.click(screen.getByTestId('verify-btn'));

    await waitFor(
      () => {
        expect(screen.getByTestId('hud-ch1-cert-badge')).toBeInTheDocument();
      },
      { timeout: 6000 },
    );

    fireEvent.click(screen.getByText('[3. Tech Tree & Cert]'));
    await waitFor(() => {
      expect(screen.getByTestId('tech-node-ch1-cert')).toHaveTextContent('CERTIFIED');
      expect(screen.getByTestId('snapshot-item-ch1-cert')).toBeInTheDocument();
    });

    unmount();

    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('hud-ch1-cert-badge')).toHaveTextContent('Ch 1 Certified');
    });
  });

  it('auto-rechecks previously cleared Ch 1 stages after Verify, updates non-blocking regression badges in HUD & Tech Tree, and persists', async () => {
    const storage = new InMemoryStorage();
    const bridge = createPersistentRealBridge(storage);
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });

    // 1-2 is valid, but 1-1 gpio_set_status_led regressed (clobbers GPIO_OUT)
    const regressed11Firmware = `${GOLDEN_1_1_FIRMWARE.replace(
      'GPIO_BSRR = on ? (1u << 1) : (1u << (16 + 1));',
      '(*(volatile uint32_t *)0x40001004u) = on ? (1u << 1) : 0u;',
    )}
#define GPIO_IN (*(volatile uint32_t *)0x40001008u)
bool gpio_read_aux(void) {
  return (GPIO_IN & (1u << 8)) != 0u;
}
`;

    await bridge.saveWorkspace({
      ...initial,
      layout: { ...initial.layout, activeStageId: '1-3' },
      stageProgress: {
        '1-2': { status: 'cleared', clearedAt: '2026-11-24T00:00:00Z' },
        '1-3': { status: 'not_started' },
      },
      playerFiles: [{ path: 'src/main.c', content: regressed11Firmware, mtimeSeq: 6 }],
    });

    const { unmount } = render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('verify-btn')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('verify-btn'));

    // 1-3 passes AND non-blocking regression badge warns about 1-2
    await waitFor(
      () => {
        expect(screen.getByTestId('hud-regression-badge')).toHaveTextContent('회귀 경고: 1-2');
      },
      { timeout: 6000 },
    );

    await ensureBriefingOpen();
    expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('CLEARED');

    fireEvent.click(screen.getByText('[3. Tech Tree & Cert]'));
    await waitFor(() => {
      expect(screen.getByTestId('tech-node-1-2')).toHaveTextContent('회귀 경고');
    });
    // Non-blocking: 1-2 remains selectable and 1-4 is unlocked
    expect(screen.getByTestId('tech-node-1-2')).not.toBeDisabled();
    expect(screen.getByTestId('tech-node-1-3')).toHaveTextContent('CLEARED');
    expect(screen.getByTestId('tech-node-1-4')).not.toBeDisabled();

    unmount();

    // Persistence retains needs_reverify after remount
    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('hud-regression-badge')).toHaveTextContent('회귀 경고: 1-2');
    });
  });

  it('injects 2-1/2-2 starter files non-destructively on stage selection and unlocks Build Stage 3 UI on 2-2', async () => {
    const storage = new InMemoryStorage();
    const bridge = createPersistentRealBridge(storage);
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });

    const customMainContent = `${GOLDEN_1_1_FIRMWARE}\n// player-preserved-marker\n`;
    await bridge.saveWorkspace({
      ...initial,
      stageProgress: {
        '1-2': { status: 'cleared', clearedAt: '2026-11-24T00:00:00Z' },
        '1-3': { status: 'cleared', clearedAt: '2026-11-24T00:01:00Z' },
        '1-4': { status: 'cleared', clearedAt: '2026-11-24T00:02:00Z' },
        '1-5': { status: 'cleared', clearedAt: '2026-11-24T00:03:00Z' },
        'ch1-cert': { status: 'cleared', clearedAt: '2026-11-24T00:04:00Z' },
      },
      playerFiles: [{ path: 'src/main.c', content: customMainContent, mtimeSeq: 10 }],
    });

    const { unmount } = render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('verify-btn')).toBeInTheDocument();
    });

    // Build Pipeline locked before 2-2
    expect(screen.getByTestId('hud-mode-build-pipeline')).toBeDisabled();

    // Select 2-1 from Tech Tree -> injects 2-1 starter files without overwriting src/main.c
    fireEvent.click(screen.getByText('[3. Tech Tree & Cert]'));
    await waitFor(() => {
      expect(screen.getByTestId('tech-node-2-1')).not.toBeDisabled();
    });
    fireEvent.doubleClick(screen.getByTestId('tech-node-2-1'));

    await waitFor(() => {
      expect(screen.getByTestId('mission-briefing-panel').textContent).toContain('2-1');
    });
    fireEvent.click(screen.getByTestId('activity-bar-explorer'));

    await waitFor(() => {
      expect(screen.getByTestId('explorer-file-src/prep_lab.c')).toBeInTheDocument();
    });
    expect(screen.getByTestId('explorer-file-include/hal/board_defs.h')).toBeInTheDocument();
    expect(screen.getByTestId('hud-mode-build-pipeline')).toBeDisabled();

    unmount();

    // Now mark 2-1 cleared and remount -> selecting 2-2 unlocks Build Pipeline UI & injects 2-2 files
    const after21 = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      ...after21,
      stageProgress: {
        ...after21.stageProgress,
        '2-1': { status: 'cleared', clearedAt: '2026-11-24T00:05:00Z' },
      },
    });

    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('hud-mode-build-pipeline')).not.toBeDisabled();
    });

    fireEvent.click(screen.getByText('[3. Tech Tree & Cert]'));
    await waitFor(() => {
      expect(screen.getByTestId('tech-node-2-2')).not.toBeDisabled();
    });
    fireEvent.doubleClick(screen.getByTestId('tech-node-2-2'));

    await waitFor(() => {
      expect(screen.getByTestId('mission-briefing-panel').textContent).toContain('2-2');
    });
    fireEvent.click(screen.getByTestId('activity-bar-explorer'));

    await waitFor(() => {
      expect(screen.getByTestId('explorer-file-src/hal_status.c')).toBeInTheDocument();
    });

    // Existing src/main.c is preserved
    fireEvent.click(screen.getByTestId('explorer-file-src/main.c'));
    await waitFor(() => {
      expect(screen.getByTestId('codemirror-editor')).toHaveTextContent('player-preserved-marker');
    });
  });
});

describe('Stage 2-5 Ch 2 Certification & Non-Blocking Regression Badge E2E', () => {
  it('completes Ch 2 Certification on ch2-cert Verify with multi-file HAL firmware (without B1), persists it, and activates Tech Tree & HUD cert badges', async () => {
    const storage = new InMemoryStorage();
    const bridge = createPersistentRealBridge(storage);
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    const playerFiles = [
      { path: 'include/tim0.h', content: GOLDEN_TIM0_H, mtimeSeq: 1 },
      { path: 'src/tim0.c', content: GOLDEN_TIM0_C, mtimeSeq: 2 },
      { path: 'include/cp_adc_sync.h', content: GOLDEN_CP_ADC_H, mtimeSeq: 3 },
      { path: 'src/cp_adc_sync.c', content: GOLDEN_CP_ADC_C, mtimeSeq: 4 },
      { path: 'src/main.c', content: GOLDEN_CH2_MAIN_C, mtimeSeq: 5 },
    ];
    await bridge.saveWorkspace({
      ...initial,
      layout: { ...initial.layout, activeStageId: 'ch2-cert' },
      stageProgress: {
        '1-2': { status: 'cleared', clearedAt: '2026-11-24T00:00:00Z' },
        '1-3': { status: 'cleared', clearedAt: '2026-11-24T00:01:00Z' },
        '1-4': { status: 'cleared', clearedAt: '2026-11-24T00:02:00Z' },
        '1-5': { status: 'cleared', clearedAt: '2026-11-24T00:03:00Z' },
        'ch1-cert': { status: 'cleared', clearedAt: '2026-11-24T00:04:00Z' },
        '2-1': { status: 'cleared', clearedAt: '2026-11-24T00:05:00Z' },
        '2-2': { status: 'cleared', clearedAt: '2026-11-24T00:06:00Z' },
        '2-3': { status: 'cleared', clearedAt: '2026-11-24T00:07:00Z' },
        '2-4': { status: 'cleared', clearedAt: '2026-11-24T00:08:00Z' },
      },
      playerFiles,
      buildConfig: createDefaultBuildConfiguration(playerFiles),
    });

    const { unmount } = render(<WorkbenchShell bridge={bridge} />);

    await ensureBriefingOpen();
    await waitFor(() => {
      expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('2-5. Ch 2 Certification');
    });

    fireEvent.click(screen.getByTestId('verify-btn'));

    await waitFor(
      () => {
        expect(screen.getByTestId('hud-ch2-cert-badge')).toBeInTheDocument();
      },
      { timeout: 6000 },
    );

    fireEvent.click(screen.getByText('[3. Tech Tree & Cert]'));
    await waitFor(() => {
      expect(screen.getByTestId('tech-node-ch2-cert')).toHaveTextContent('CERTIFIED');
    });

    unmount();

    const reloaded = await bridge.loadWorkspace({ width: 1440, height: 900 });
    expect(reloaded.stageProgress['ch2-cert']?.status).toBe('cleared');

    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('hud-ch2-cert-badge')).toHaveTextContent('Ch 2 Certified');
    });
  }, 15_000);

  it('auto-rechecks previously cleared Ch 2 stages after 2-4 Verify, updates non-blocking regression badges in HUD & Tech Tree, and persists', async () => {
    const storage = new InMemoryStorage();
    const bridge = createPersistentRealBridge(storage);
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });

    const regressedTim0C = GOLDEN_TIM0_C.replace('TIM0->PSC = 9u;', 'TIM0->PSC = 0u; /* regressed */');
    const playerFiles = [
      { path: 'include/tim0.h', content: GOLDEN_TIM0_H, mtimeSeq: 1 },
      { path: 'src/tim0.c', content: regressedTim0C, mtimeSeq: 2 },
      { path: 'include/cp_adc_sync.h', content: GOLDEN_CP_ADC_H, mtimeSeq: 3 },
      { path: 'src/cp_adc_sync.c', content: GOLDEN_CP_ADC_C, mtimeSeq: 4 },
      { path: 'src/main.c', content: GOLDEN_CH2_MAIN_C, mtimeSeq: 5 },
    ];

    await bridge.saveWorkspace({
      ...initial,
      layout: { ...initial.layout, activeStageId: '2-4' },
      stageProgress: {
        '1-2': { status: 'cleared', clearedAt: '2026-11-24T00:00:00Z' },
        '1-3': { status: 'cleared', clearedAt: '2026-11-24T00:01:00Z' },
        '1-4': { status: 'cleared', clearedAt: '2026-11-24T00:02:00Z' },
        '1-5': { status: 'cleared', clearedAt: '2026-11-24T00:03:00Z' },
        'ch1-cert': { status: 'cleared', clearedAt: '2026-11-24T00:04:00Z' },
        '2-1': { status: 'cleared', clearedAt: '2026-11-24T00:05:00Z' },
        '2-2': { status: 'cleared', clearedAt: '2026-11-24T00:06:00Z' },
        '2-3': { status: 'cleared', clearedAt: '2026-11-24T00:07:00Z' },
        '2-4': { status: 'not_started' },
      },
      playerFiles,
      buildConfig: createDefaultBuildConfiguration(playerFiles),
    });

    const { unmount } = render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('verify-btn')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('verify-btn'));

    // 2-4 passes AND non-blocking regression badge warns about 2-3
    await waitFor(
      () => {
        expect(screen.getByTestId('hud-regression-badge')).toHaveTextContent('회귀 경고:');
        expect(screen.getByTestId('hud-regression-badge')).toHaveTextContent('2-3');
      },
      { timeout: 6000 },
    );

    await ensureBriefingOpen();
    expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('CLEARED');

    fireEvent.click(screen.getByText('[3. Tech Tree & Cert]'));
    await waitFor(() => {
      expect(screen.getByTestId('tech-node-2-3')).toHaveTextContent('회귀 경고');
    });
    expect(screen.getByTestId('tech-node-2-3')).not.toBeDisabled();
    expect(screen.getByTestId('tech-node-2-4')).toHaveTextContent('CLEARED');
    expect(screen.getByTestId('tech-node-ch2-cert')).not.toBeDisabled();

    unmount();

    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('hud-regression-badge')).toHaveTextContent('회귀 경고:');
      expect(screen.getByTestId('hud-regression-badge')).toHaveTextContent('2-3');
    });
  }, 15_000);
});

function createCh2ClearedStageProgress(
  overrides: Record<string, { status: 'cleared' | 'not_started'; clearedAt?: string }> = {},
) {
  return {
    '1-2': { status: 'cleared' as const, clearedAt: '2026-11-24T00:00:00Z' },
    '1-3': { status: 'cleared' as const, clearedAt: '2026-11-24T00:01:00Z' },
    '1-4': { status: 'cleared' as const, clearedAt: '2026-11-24T00:02:00Z' },
    '1-5': { status: 'cleared' as const, clearedAt: '2026-11-24T00:03:00Z' },
    'ch1-cert': { status: 'cleared' as const, clearedAt: '2026-11-24T00:04:00Z' },
    '2-1': { status: 'cleared' as const, clearedAt: '2026-11-24T00:05:00Z' },
    '2-2': { status: 'cleared' as const, clearedAt: '2026-11-24T00:06:00Z' },
    '2-3': { status: 'cleared' as const, clearedAt: '2026-11-24T00:07:00Z' },
    '2-4': { status: 'cleared' as const, clearedAt: '2026-11-24T00:08:00Z' },
    'ch2-cert': { status: 'cleared' as const, clearedAt: '2026-11-24T00:09:00Z' },
    ...overrides,
  };
}

describe('Stage 3-4 Ch 3 Certification & Non-Blocking Regression Badge E2E', () => {
  it('completes Ch 3 Certification on ch3-cert Verify with unified Makefile SSOT firmware (without B2), unlocks 4-1, persists it, and activates Tech Tree & HUD cert badges', async () => {
    const storage = new InMemoryStorage();
    const bridge = createPersistentRealBridge(storage);
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    const { buildConfig, playerFiles } = createCh3GoldenProject({ checkDiode: 1 });

    await bridge.saveWorkspace({
      ...initial,
      layout: { ...initial.layout, activeStageId: 'ch3-cert' },
      stageProgress: createCh2ClearedStageProgress({
        '3-1': { status: 'cleared', clearedAt: '2026-11-24T00:10:00Z' },
        '3-2': { status: 'cleared', clearedAt: '2026-11-24T00:11:00Z' },
        '3-3': { status: 'cleared', clearedAt: '2026-11-24T00:12:00Z' },
      }),
      playerFiles,
      buildConfig,
    });

    const { unmount } = render(<WorkbenchShell bridge={bridge} />);

    await ensureBriefingOpen();
    await waitFor(() => {
      expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('3-4. Ch 3 Certification');
    });

    fireEvent.click(screen.getByTestId('verify-btn'));

    await waitFor(
      () => {
        expect(screen.getByTestId('hud-ch3-cert-badge')).toBeInTheDocument();
      },
      { timeout: 8000 },
    );
    expect(screen.getByTestId('hud-regression-badge')).toHaveTextContent('Ch 3 회귀: 통과');

    fireEvent.click(screen.getByText('[3. Tech Tree & Cert]'));
    await waitFor(() => {
      expect(screen.getByTestId('tech-node-ch3-cert')).toHaveTextContent('CERTIFIED');
    });
    expect(screen.getByTestId('tech-node-4-1')).toHaveTextContent('ACTIVE');

    unmount();

    const reloaded = await bridge.loadWorkspace({ width: 1440, height: 900 });
    expect(reloaded.stageProgress['ch3-cert']?.status).toBe('cleared');
    expect(reloaded.stageProgress['4-1']?.status).toBe('not_started');

    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('hud-ch3-cert-badge')).toHaveTextContent('Ch 3 Certified');
    });
  }, 20_000);

  it('auto-rechecks previously cleared Ch 3 stages after 3-3 Verify, updates non-blocking regression badges in HUD & Tech Tree, and persists', async () => {
    const storage = new InMemoryStorage();
    const bridge = createPersistentRealBridge(storage);
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    const { buildConfig, playerFiles } = createCh3GoldenProject({ checkDiode: 0 });

    await bridge.saveWorkspace({
      ...initial,
      layout: { ...initial.layout, activeStageId: '3-3' },
      stageProgress: createCh2ClearedStageProgress({
        '3-1': { status: 'cleared', clearedAt: '2026-11-24T00:09:30Z' },
        '3-2': { status: 'cleared', clearedAt: '2026-11-24T00:10:00Z' },
        '3-3': { status: 'not_started' },
      }),
      playerFiles,
      buildConfig,
    });

    const { unmount } = render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('verify-btn')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('verify-btn'));

    // 3-3 passes AND non-blocking regression badge warns about 3-2
    await waitFor(
      () => {
        expect(screen.getByTestId('hud-regression-badge')).toHaveTextContent('회귀 경고:');
        expect(screen.getByTestId('hud-regression-badge')).toHaveTextContent('3-2');
      },
      { timeout: 8000 },
    );

    await ensureBriefingOpen();
    expect(screen.getByTestId('mission-briefing-panel')).toHaveTextContent('CLEARED');

    fireEvent.click(screen.getByText('[3. Tech Tree & Cert]'));
    await waitFor(() => {
      expect(screen.getByTestId('tech-node-3-2')).toHaveTextContent('회귀 경고');
    });
    expect(screen.getByTestId('tech-node-3-2')).not.toBeDisabled();
    expect(screen.getByTestId('tech-node-3-3')).toHaveTextContent('CLEARED');
    expect(screen.getByTestId('tech-node-ch3-cert')).not.toBeDisabled();

    unmount();

    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('hud-regression-badge')).toHaveTextContent('회귀 경고:');
      expect(screen.getByTestId('hud-regression-badge')).toHaveTextContent('3-2');
    });
  }, 20_000);
});
