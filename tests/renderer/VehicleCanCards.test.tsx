// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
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

describe('TestbedStage VCU / BMS / OBC Live Status Cards (M6-04)', () => {
  it('hides VCU/BMS/OBC status cards before Stage 4-1', () => {
    render(
      <TestbedStage
        stageId="ch3-cert"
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
      />,
    );

    expect(screen.queryByTestId('testbed-vehicle-can-cards')).toBeNull();
  });

  it('renders VCU, BMS, and OBC live status cards in Stage 4-2+', () => {
    render(
      <TestbedStage
        stageId="4-2"
        snapshot={createSnapshot({
          vehicleCanState: {
            vcu: {
              gearPos: 0, // P
              chargePermission: true,
              vehicleSpeed01Kph: 0,
            },
            bms: {
              packVoltage01V: 3925, // 392.5 V
              packCurrent01A: -125, // -12.5 A
              targetVoltage01V: 4000,
              maxChargeCurrent01A: 320, // 32.0 A
              dcRelayState: 1, // CLOSED
              bmsFault: false,
            },
            obc: {
              obcState: 2, // CHARGING
              acPresentCurrent01A: 160, // 16.0 A
              obcTempC: 42,
            },
            evccObcCmd: null,
            evccBmsCmd: null,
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
      />,
    );

    expect(screen.getByTestId('testbed-vehicle-can-cards')).toBeTruthy();
    expect(screen.getByTestId('testbed-vcu-gear').textContent).toContain('P');
    expect(screen.getByTestId('testbed-vcu-permit').textContent).toContain('YES');
    expect(screen.getByTestId('testbed-bms-pack').textContent).toContain('392.5V');
    expect(screen.getByTestId('testbed-bms-pack').textContent).toContain('-12.5A');
    expect(screen.getByTestId('testbed-bms-limit').textContent).toContain('32.0A');
    expect(screen.getByTestId('testbed-bms-relay').textContent).toContain('CLOSED');
    expect(screen.getByTestId('testbed-obc-state').textContent).toContain('CHARGING');
    expect(screen.getByTestId('testbed-obc-current').textContent).toContain('16.0A');
    expect(screen.getByTestId('testbed-obc-temp').textContent).toContain('42°C');
  });
});
