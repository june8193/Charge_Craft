// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { SimulationSnapshot } from '../../src/core/simulation/SimulationSession';
import { TestbedStage } from '../../src/renderer/workbench/TestbedStage';

function createSnapshot(overrides: Partial<SimulationSnapshot> = {}): SimulationSnapshot {
  return {
    status: 'idle',
    cycleCount: 0,
    elapsedMs: 0,
    pc: 0x08000000,
    location: null,
    sysRstSr: 1,
    sysCycleLo: 0,
    sysCycleHi: 0,
    gpioDir: 0,
    gpioOut: 0,
    gpioIn: 0,
    uart0Sr: 1,
    adc0Cr: 0,
    adc0Sr: 0,
    adc0Dr: 0,
    irqCtrlIer: 0,
    irqCtrlIpr: 0,
    irqCtrlPrio0: 0,
    irqCtrlGie: 0,
    tim0Cr: 0,
    tim0Psc: 0,
    tim0Arr: 0,
    tim0Ccr: 0,
    tim0Sr: 0,
    tim0Ier: 0,
    tim0Cnt: 0,
    cpVoltageMv: 12000,
    ppVoltageMv: 726,
    contactorCoilOn: false,
    statusLedOn: false,
    faultLedOn: false,
    auxInputOn: false,
    diodeShort: false,
    cpGlitchActive: false,
    hardFault: null,
    watchVariables: [],
    ...overrides,
  };
}

function renderTestbed(
  snapshotOverrides: Partial<SimulationSnapshot> = {},
  props: { stageId?: string; speed?: number } = {},
) {
  return render(
    <TestbedStage
      stageId={props.stageId ?? '1-1'}
      snapshot={createSnapshot(snapshotOverrides)}
      speed={props.speed ?? 1}
      isBuilding={false}
      isVerifying={false}
      onRun={vi.fn()}
      onPause={vi.fn()}
      onReset={vi.fn()}
      onVerify={vi.fn()}
      onChangeSpeed={vi.fn()}
      onToggleAux={vi.fn()}
    />,
  );
}

describe('TestbedStage Stage 1-1 PCB Graphic Board', () => {
  it('renders the PCB SVG board above the 4 existing LED/IO cards while preserving card data-testid and data-on', () => {
    const { container } = renderTestbed({
      gpioDir: 0x7,
      gpioOut: 0x2,
      gpioIn: 0x2,
      statusLedOn: true,
      faultLedOn: false,
      contactorCoilOn: false,
      auxInputOn: false,
    });

    const board = screen.getByTestId('testbed-pcb-board');
    expect(board).toBeInTheDocument();
    expect(board.querySelector('svg')).not.toBeNull();

    // Central MCU and 4 hardware parts
    expect(screen.getByTestId('pcb-mcu')).toBeInTheDocument();
    expect(screen.getByTestId('pcb-part-status-led')).toBeInTheDocument();
    expect(screen.getByTestId('pcb-part-fault-led')).toBeInTheDocument();
    expect(screen.getByTestId('pcb-part-contactor-coil')).toBeInTheDocument();
    expect(screen.getByTestId('pcb-part-aux-sw')).toBeInTheDocument();
    expect(screen.getByTestId('pcb-extension-slot')).toBeInTheDocument();

    // Board appears before the 4 LED/IO cards in DOM order
    const ledsSection = container.querySelector('.cc-testbed-leds');
    expect(ledsSection).not.toBeNull();
    const order = board.compareDocumentPosition(ledsSection!);
    expect(order & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // Existing 4 cards preserve data-testid and data-on
    expect(screen.getByTestId('testbed-led-status')).toHaveAttribute('data-on', 'true');
    expect(screen.getByTestId('testbed-led-fault')).toHaveAttribute('data-on', 'false');
    expect(screen.getByTestId('testbed-contactor-coil')).toHaveAttribute('data-on', 'false');
    expect(screen.getByTestId('testbed-aux-indicator')).toHaveAttribute('data-on', 'false');
  });

  it('distinguishes low, driven, and hiz states with directional flow and blocks LED/coil driving in Hi-Z', () => {
    // Pin 1: DIR=1, OUT=1 -> driven (MCU -> STATUS LED)
    // Pin 2: DIR=0, OUT=1 -> hiz (Hi-Z warning, FAULT LED NOT lit)
    // Pin 0: DIR=1, OUT=0 -> low (COIL OPEN)
    // Pin 8: IN=1 -> driven (AUX SW -> MCU)
    renderTestbed({
      gpioDir: 0b0011, // Pin 0 and Pin 1 configured as output; Pin 2 is input (DIR=0)
      gpioOut: 0b0110, // Pin 1 = 1, Pin 2 = 1, Pin 0 = 0
      gpioIn: (1 << 8) | 0b0010,
      statusLedOn: true,
      faultLedOn: false,
      contactorCoilOn: false,
      auxInputOn: true,
    });

    // Pin 1 driven, MCU -> part
    expect(screen.getByTestId('pcb-trace-pin-1')).toHaveAttribute('data-signal-state', 'driven');
    expect(screen.getByTestId('pcb-trace-pin-1')).toHaveAttribute('data-flow-direction', 'mcu-to-part');
    expect(screen.getByTestId('pcb-flow-pin-1')).toHaveAttribute('data-active', 'true');
    expect(screen.getByTestId('pcb-part-status-led')).toHaveAttribute('data-lit', 'true');

    // Pin 2 Hi-Z warning, LED not driven
    expect(screen.getByTestId('pcb-trace-pin-2')).toHaveAttribute('data-signal-state', 'hiz');
    expect(screen.getByTestId('pcb-flow-pin-2')).toHaveAttribute('data-active', 'false');
    expect(screen.getByTestId('pcb-hiz-pin-2')).toBeInTheDocument();
    expect(screen.getByTestId('pcb-part-fault-led')).toHaveAttribute('data-lit', 'false');

    // Pin 0 low, coil OPEN
    expect(screen.getByTestId('pcb-trace-pin-0')).toHaveAttribute('data-signal-state', 'low');
    expect(screen.getByTestId('pcb-part-contactor-coil')).toHaveAttribute('data-contact-state', 'open');

    // Pin 8 driven, AUX SW -> MCU
    expect(screen.getByTestId('pcb-trace-pin-8')).toHaveAttribute('data-signal-state', 'driven');
    expect(screen.getByTestId('pcb-trace-pin-8')).toHaveAttribute('data-flow-direction', 'part-to-mcu');
    expect(screen.getByTestId('pcb-flow-pin-8')).toHaveAttribute('data-active', 'true');
    expect(screen.getByTestId('pcb-part-aux-sw')).toHaveAttribute('data-active', 'true');
  });

  it('triggers a single-shot pulse on output pin LOW->HIGH transition and updates LED glow and coil CLOSED state', () => {
    const { rerender } = renderTestbed({
      status: 'running',
      gpioDir: 0x7,
      gpioOut: 0x0,
      gpioIn: 0x0,
    });

    const pulsePin0 = screen.getByTestId('pcb-pulse-pin-0');
    const pulsePin1 = screen.getByTestId('pcb-pulse-pin-1');
    expect(pulsePin0).toHaveAttribute('data-pulse-active', 'false');
    expect(pulsePin1).toHaveAttribute('data-pulse-active', 'false');
    expect(screen.getByTestId('pcb-part-contactor-coil')).toHaveAttribute('data-contact-state', 'open');

    // Transition Pin 0 & Pin 1 from LOW -> HIGH (driven)
    rerender(
      <TestbedStage
        stageId="1-1"
        snapshot={createSnapshot({
          status: 'running',
          gpioDir: 0x7,
          gpioOut: 0x3,
          gpioIn: 0x3,
          contactorCoilOn: true,
          statusLedOn: true,
        })}
        speed={1}
        isBuilding={false}
        isVerifying={false}
        onRun={vi.fn()}
        onPause={vi.fn()}
        onReset={vi.fn()}
        onVerify={vi.fn()}
        onChangeSpeed={vi.fn()}
        onToggleAux={vi.fn()}
      />,
    );

    expect(screen.getByTestId('pcb-pulse-pin-0')).toHaveAttribute('data-pulse-active', 'true');
    expect(screen.getByTestId('pcb-pulse-pin-0')).toHaveAttribute('data-pulse-seq', '1');
    expect(screen.getByTestId('pcb-pulse-pin-1')).toHaveAttribute('data-pulse-active', 'true');
    expect(screen.getByTestId('pcb-pulse-pin-1')).toHaveAttribute('data-pulse-seq', '1');
    expect(screen.getByTestId('pcb-pulse-pin-2')).toHaveAttribute('data-pulse-active', 'false');
    expect(screen.getByTestId('pcb-part-status-led')).toHaveAttribute('data-lit', 'true');
    expect(screen.getByTestId('pcb-part-contactor-coil')).toHaveAttribute('data-contact-state', 'closed');
  });

  it('uses responsive SVG aspect-preserving attributes, >=12px labels, and an extension slot for 240px-520px sidebars', () => {
    renderTestbed();

    const board = screen.getByTestId('testbed-pcb-board');
    const svg = board.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute('viewBox', '0 0 360 288');
    expect(svg).toHaveAttribute('preserveAspectRatio', 'xMidYMid meet');
    expect(svg).toHaveAttribute('width', '100%');

    const textElements = Array.from(svg!.querySelectorAll('text'));
    expect(textElements.length).toBeGreaterThan(0);
    for (const el of textElements) {
      const size = Number(el.getAttribute('font-size'));
      expect(size).toBeGreaterThanOrEqual(12);
    }

    expect(screen.getByTestId('pcb-extension-slot')).toHaveAttribute('data-modules', 'gpio');
  });
});
