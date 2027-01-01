// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { SimulationSnapshot } from '../../src/core/simulation/SimulationSession';
import { TestbedStage } from '../../src/renderer/workbench/TestbedStage';

function createSnapshot(overrides: Partial<SimulationSnapshot> = {}): SimulationSnapshot {
  return {
    status: 'running',
    cycleCount: 1000,
    elapsedMs: 0.1,
    pc: 0x08000000,
    location: null,
    sysRstSr: 1,
    sysCycleLo: 1000,
    sysCycleHi: 0,
    gpioDir: 0x7,
    gpioOut: 0x2,
    gpioIn: 0x2,
    uart0Sr: 1,
    adc0Cr: 0,
    adc0Sr: 0,
    adc0Dr: 0,
    irqCtrlIer: 0,
    irqCtrlIpr: 0,
    irqCtrlPrio0: 0,
    irqCtrlGie: 0,
    tim0Cr: 0x3,
    tim0Psc: 9,
    tim0Arr: 1000,
    tim0Ccr: 500,
    tim0Sr: 0,
    tim0Ier: 0,
    tim0Cnt: 0,
    cpVoltageMv: 9000,
    ppVoltageMv: 726,
    contactorCoilOn: false,
    statusLedOn: true,
    faultLedOn: false,
    auxInputOn: false,
    diodeShort: false,
    cpGlitchActive: false,
    hardFault: null,
    watchVariables: [],
    ...overrides,
  };
}

describe('TestbedStage SECC SLAC & Crosstalk Injection Controls (M7-03)', () => {
  it('hides SECC SLAC panel in 6-2 and renders SLAC status + crosstalk/timeout fault controls in 6-3+', () => {
    const onApplyStimulus = vi.fn();

    const { rerender } = render(
      <TestbedStage
        stageId="6-2"
        snapshot={createSnapshot()}
        speed={1}
        isBuilding={false}
        isVerifying={false}
        onRun={vi.fn()}
        onPause={vi.fn()}
        onReset={vi.fn()}
        onVerify={vi.fn()}
        onChangeSpeed={vi.fn()}
        onToggleAux={vi.fn()}
        onApplyStimulus={onApplyStimulus}
      />,
    );
    expect(screen.queryByTestId('testbed-secc-slac-panel')).toBeNull();

    rerender(
      <TestbedStage
        stageId="6-3"
        snapshot={createSnapshot({
          seccSlacState: {
            phase: 'MATCHED',
            linkUp: true,
            soundsReceived: 10,
            matchCount: 1,
            uniqueRunIdCount: 1,
            lastRunIdHex: '1122334455667788',
            faults: {
              crosstalkEnabled: false,
              dropParmCnfOnce: false,
              dropAttenIndOnce: false,
            },
          },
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
        onApplyStimulus={onApplyStimulus}
      />,
    );

    expect(screen.getByTestId('testbed-secc-slac-panel')).toBeTruthy();
    expect(screen.getByTestId('testbed-slac-phase').textContent).toContain('MATCHED');
    expect(screen.getByTestId('testbed-slac-link').textContent).toContain('LINK_UP');

    fireEvent.click(screen.getByTestId('testbed-slac-fault-crosstalk'));
    expect(onApplyStimulus).toHaveBeenCalledWith({ seccSlacFaults: { crosstalkEnabled: true } });

    fireEvent.click(screen.getByTestId('testbed-slac-fault-drop-parm'));
    expect(onApplyStimulus).toHaveBeenCalledWith({ seccSlacFaults: { dropParmCnfOnce: true } });

    fireEvent.click(screen.getByTestId('testbed-slac-fault-drop-atten'));
    expect(onApplyStimulus).toHaveBeenCalledWith({ seccSlacFaults: { dropAttenIndOnce: true } });
  });
});
