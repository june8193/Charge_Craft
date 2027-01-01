// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { DiagnosticsDrawer } from '../../src/renderer/workbench/DiagnosticsDrawer';
import type { CanFrameLogEntry } from '../../src/core/simulation/SimulationSession';

const SAMPLE_FRAMES: CanFrameLogEntry[] = [
  {
    seq: 1,
    cycle: 20_000,
    timestampMs: 2.0,
    direction: 'RX',
    id: 0x110,
    dlc: 9,
    byteLength: 12,
    fdf: true,
    brs: true,
    payloadHex: 'A5 01 10 20 30 40 50 60 70 80 90 A0',
    dataBytes: [0xa5, 0x01, 0x10, 0x20, 0x30, 0x40, 0x50, 0x60, 0x70, 0x80, 0x90, 0xa0],
  },
  {
    seq: 2,
    cycle: 25_000,
    timestampMs: 2.5,
    direction: 'TX',
    id: 0x210,
    dlc: 9,
    byteLength: 12,
    fdf: true,
    brs: true,
    payloadHex: 'A5 01 10 20 30 40 50 60 70 80 90 A0',
    dataBytes: [0xa5, 0x01, 0x10, 0x20, 0x30, 0x40, 0x50, 0x60, 0x70, 0x80, 0x90, 0xa0],
  },
];

describe('DiagnosticsDrawer CAN-FD / E2E Monitor Tab (M6-03)', () => {
  it('locks CAN-FD / E2E tab before Stage 4-1', () => {
    render(
      <DiagnosticsDrawer
        isOpen={true}
        activeTab="diag"
        onSelectTab={vi.fn()}
        onClose={vi.fn()}
        diagnostics={[]}
        rawLog=""
        preprocessedSource={null}
        scopeUnlocked={true}
        uartMonitorUnlocked={true}
        canMonitorUnlocked={false}
        onSelectDiagnostic={vi.fn()}
      />,
    );

    const canTab = screen.getByTestId('drawer-tab-canfd') as HTMLButtonElement;
    expect(canTab.disabled).toBe(false);
    expect(canTab).toHaveAttribute('aria-disabled', 'true');
    expect(canTab.textContent).toContain('CAN-FD / E2E');
  });

  it('renders timestamp, direction, CAN ID, DLC, FDF/BRS flags, and raw hex payload when unlocked', () => {
    const onClear = vi.fn();
    render(
      <DiagnosticsDrawer
        isOpen={true}
        activeTab="canfd"
        onSelectTab={vi.fn()}
        onClose={vi.fn()}
        diagnostics={[]}
        rawLog=""
        preprocessedSource={null}
        scopeUnlocked={true}
        uartMonitorUnlocked={true}
        canMonitorUnlocked={true}
        canFrames={SAMPLE_FRAMES}
        onClearCanFrames={onClear}
        onSelectDiagnostic={vi.fn()}
      />,
    );

    const monitor = screen.getByTestId('canfd-monitor');
    expect(monitor).toBeTruthy();
    const table = screen.getByTestId('canfd-frame-table');
    expect(table.textContent).toContain('2.00');
    expect(table.textContent).toContain('RX');
    expect(table.textContent).toContain('0x110');
    expect(table.textContent).toContain('9 (12B)');
    expect(table.textContent).toContain('FDF');
    expect(table.textContent).toContain('BRS');
    expect(table.textContent).toContain('A5 01 10 20 30 40 50 60 70 80 90 A0');
    expect(table.textContent).toContain('TX');
    expect(table.textContent).toContain('0x210');

    fireEvent.click(screen.getByTestId('canfd-clear-btn'));
    expect(onClear).toHaveBeenCalledTimes(1);
  });
});
