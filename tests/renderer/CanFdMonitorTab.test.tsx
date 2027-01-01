// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { DiagnosticsDrawer } from '../../src/renderer/workbench/DiagnosticsDrawer';
import type { CanFrameLogEntry } from '../../src/core/simulation/SimulationSession';
import { expectAccessibleResponsiveTable } from './tableA11yAssertions';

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

  it('provides semantic caption, th[scope="col"], and keyboard-scrollable labelled region wrapper', () => {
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
        onSelectDiagnostic={vi.fn()}
      />,
    );

    const table = screen.getByTestId('canfd-frame-table') as HTMLTableElement;
    expectAccessibleResponsiveTable(table, 7);
  });

  it('defers only off-screen diagnostic cards (idx >= 10) with cc-offscreen-deferred', () => {
    const diagnostics = Array.from({ length: 12 }, (_, idx) => ({
      stage: 'compile' as const,
      stageLabel: '컴파일',
      severity: 'error' as const,
      message: `error #${idx}`,
      explanation: `explain #${idx}`,
      file: 'src/main.c',
      line: idx + 1,
      column: 1,
      manualSectionId: 'mcu-gpio',
    }));
    render(
      <DiagnosticsDrawer
        isOpen={true}
        activeTab="diag"
        onSelectTab={vi.fn()}
        onClose={vi.fn()}
        diagnostics={diagnostics}
        rawLog=""
        preprocessedSource={null}
        scopeUnlocked={true}
        uartMonitorUnlocked={true}
        canMonitorUnlocked={true}
        onSelectDiagnostic={vi.fn()}
      />,
    );

    expect(screen.getByTestId('diagnostic-card-0')).not.toHaveClass('cc-offscreen-deferred');
    expect(screen.getByTestId('diagnostic-card-9')).not.toHaveClass('cc-offscreen-deferred');
    expect(screen.getByTestId('diagnostic-card-10')).toHaveClass('cc-offscreen-deferred');
    expect(screen.getByTestId('diagnostic-card-11')).toHaveClass('cc-offscreen-deferred');
  });
});
