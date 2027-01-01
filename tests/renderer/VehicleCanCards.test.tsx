// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { CanFrameLogEntry, SimulationSnapshot } from '../../src/core/simulation/SimulationSession';
import { DiagnosticsDrawer } from '../../src/renderer/workbench/DiagnosticsDrawer';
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

  it('renders E2E fault injection toggles in Stage 4-3 and invokes onApplyStimulus', () => {
    const onApplyStimulus = vi.fn();
    render(
      <TestbedStage
        stageId="4-3"
        snapshot={createSnapshot({
          vehicleCanState: {
            vcu: { gearPos: 0, chargePermission: true, vehicleSpeed01Kph: 0 },
            bms: {
              packVoltage01V: 3600,
              packCurrent01A: 0,
              targetVoltage01V: 4000,
              maxChargeCurrent01A: 320,
              dcRelayState: 0,
              bmsFault: false,
            },
            obc: { obcState: 1, acPresentCurrent01A: 0, obcTempC: 25 },
            evccObcCmd: null,
            evccBmsCmd: null,
            e2eFaults: { corruptCrc: false, freezeAc: true, dropFrames: false },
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

    const crcBtn = screen.getByTestId('testbed-e2e-crc-toggle');
    const acBtn = screen.getByTestId('testbed-e2e-ac-freeze-toggle');
    const dropBtn = screen.getByTestId('testbed-e2e-drop-toggle');
    expect(acBtn.getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(crcBtn);
    expect(onApplyStimulus).toHaveBeenCalledWith({ vehicleCanE2eFaults: { corruptCrc: true } });
    fireEvent.click(acBtn);
    expect(onApplyStimulus).toHaveBeenCalledWith({ vehicleCanE2eFaults: { freezeAc: false } });
    fireEvent.click(dropBtn);
    expect(onApplyStimulus).toHaveBeenCalledWith({ vehicleCanE2eFaults: { dropFrames: true } });
  });

  it('displays CRC OK/FAIL, AC (Δ), and TIMEOUT badges in CAN-FD / E2E Monitor tab', () => {
    const frames: CanFrameLogEntry[] = [
      {
        seq: 1,
        cycle: 200_000,
        timestampMs: 20,
        direction: 'RX',
        id: 0x110,
        dlc: 9,
        byteLength: 12,
        fdf: true,
        brs: true,
        payloadHex: '12 34 01 04 00 00 00 00 00 00 00 00',
        dataBytes: [0x12, 0x34, 0x01, 0x04, 0, 0, 0, 0, 0, 0, 0, 0],
        e2e: {
          crcOk: true,
          crcExpected: 0x3412,
          crcActual: 0x3412,
          aliveCounter: 1,
          deltaAc: 1,
          timedOut: false,
        },
      },
      {
        seq: 2,
        cycle: 1_500_000,
        timestampMs: 150,
        direction: 'RX',
        id: 0x110,
        dlc: 9,
        byteLength: 12,
        fdf: true,
        brs: true,
        payloadHex: 'FF FF 01 04 00 00 00 00 00 00 00 00',
        dataBytes: [0xff, 0xff, 0x01, 0x04, 0, 0, 0, 0, 0, 0, 0, 0],
        e2e: {
          crcOk: false,
          crcExpected: 0x3412,
          crcActual: 0xffff,
          aliveCounter: 1,
          deltaAc: 0,
          timedOut: true,
        },
      },
    ];

    render(
      <DiagnosticsDrawer
        isOpen
        canMonitorUnlocked
        activeTab="canfd"
        onSelectTab={vi.fn()}
        onClose={vi.fn()}
        onSelectDiagnostic={vi.fn()}
        diagnostics={[]}
        rawLog=""
        preprocessedSource={null}
        vehicleCanState={{
          vcu: { gearPos: 0, chargePermission: true, vehicleSpeed01Kph: 0 },
          bms: {
            packVoltage01V: 3600,
            packCurrent01A: 0,
            targetVoltage01V: 4000,
            maxChargeCurrent01A: 320,
            dcRelayState: 0,
            bmsFault: false,
          },
          obc: { obcState: 1, acPresentCurrent01A: 0, obcTempC: 25 },
          evccObcCmd: null,
          evccBmsCmd: null,
          e2eTimedOutIds: [0x110],
        }}
        canFrames={frames}
      />,
    );

    const monitor = screen.getByTestId('canfd-monitor');
    expect(monitor.textContent).toContain('CRC OK');
    expect(monitor.textContent).toContain('CRC FAIL');
    expect(monitor.textContent).toContain('AC 1');
    expect(monitor.textContent).toContain('Δ=1');
    expect(monitor.textContent).toContain('Δ=0');
    expect(monitor.textContent).toContain('TIMEOUT');
  });
});
