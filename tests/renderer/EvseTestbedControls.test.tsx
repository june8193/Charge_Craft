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

describe('TestbedStage EVSE CP/PP & Fault Injection Controls', () => {
  it('displays decoded CP/PP state badges, +3V/Invalid presets, D1 diode short toggle, and CP glitch button in Ch 3+', () => {
    const onSetCpVoltage = vi.fn();
    const onSetPpVoltage = vi.fn();
    const onSetDiodeShort = vi.fn();
    const onInjectCpGlitch = vi.fn();

    render(
      <TestbedStage
        stageId="3-2"
        snapshot={createSnapshot({
          cpVoltageMv: -12000,
          evCpVoltageMv: 9000,
          ppVoltageMv: 726,
          diodeShort: false,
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
        onSetCpVoltage={onSetCpVoltage}
        onSetPpVoltage={onSetPpVoltage}
        onSetDiodeShort={onSetDiodeShort}
        onInjectCpGlitch={onInjectCpGlitch}
      />,
    );

    expect(screen.getByTestId('testbed-cp-state-badge')).toHaveTextContent('State B (+9V)');
    expect(screen.getByTestId('testbed-cp-duty-badge')).toHaveTextContent('PWM 50.0%');
    expect(screen.getByTestId('testbed-pp-state-badge')).toHaveTextContent('32A (0.73V)');

    fireEvent.click(screen.getByTestId('testbed-cp-preset-3000'));
    expect(onSetCpVoltage).toHaveBeenCalledWith(3000);

    fireEvent.click(screen.getByTestId('testbed-pp-preset-1050'));
    expect(onSetPpVoltage).toHaveBeenCalledWith(1050);

    const diodeBtn = screen.getByTestId('testbed-diode-short-toggle');
    expect(diodeBtn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(diodeBtn);
    expect(onSetDiodeShort).toHaveBeenCalledWith(true);

    fireEvent.click(screen.getByTestId('testbed-cp-glitch-btn'));
    expect(onInjectCpGlitch).toHaveBeenCalledWith(0, 500);
  });

  it('provides RCD trip, relay weld, overcurrent, and over-temperature fault injection controls and invokes callbacks', () => {
    const onSetRcdTrip = vi.fn();
    const onSetRelayWelded = vi.fn();
    const onSetCurrentMa = vi.fn();
    const onSetTempC = vi.fn();

    render(
      <TestbedStage
        stageId="4-2"
        snapshot={createSnapshot({
          rcdTripped: false,
          relayWelded: false,
          currentMa: 0,
          tempC: 25,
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
        onSetRcdTrip={onSetRcdTrip}
        onSetRelayWelded={onSetRelayWelded}
        onSetCurrentMa={onSetCurrentMa}
        onSetTempC={onSetTempC}
      />,
    );

    const rcdBtn = screen.getByTestId('testbed-rcd-trip-toggle');
    expect(rcdBtn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(rcdBtn);
    expect(onSetRcdTrip).toHaveBeenCalledWith(true);

    const weldBtn = screen.getByTestId('testbed-relay-weld-toggle');
    expect(weldBtn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(weldBtn);
    expect(onSetRelayWelded).toHaveBeenCalledWith(true);

    const overcurrentBtn = screen.getByTestId('testbed-overcurrent-toggle');
    expect(overcurrentBtn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(overcurrentBtn);
    expect(onSetCurrentMa).toHaveBeenCalledWith(40000);

    const overtempBtn = screen.getByTestId('testbed-overtemp-toggle');
    expect(overtempBtn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(overtempBtn);
    expect(onSetTempC).toHaveBeenCalledWith(95);
  });

  it('displays EVCC inlet lock status, S2 switch state, PP/PD presets, and inlet lock stall fault toggle', () => {
    const onSetInletLockStall = vi.fn();
    const onSetEvseCpPwmDuty = vi.fn();

    render(
      <TestbedStage
        stageId="3-3"
        snapshot={createSnapshot({
          evccInletMode: true,
          evseCpPwmDutyPermille: 533,
          s2SwitchOn: true,
          inletLockCmdOn: true,
          inletLocked: true,
          inletLockStalled: false,
          ppVoltageMv: 726,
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
        onSetInletLockStall={onSetInletLockStall}
        onSetEvseCpPwmDuty={onSetEvseCpPwmDuty}
      />,
    );

    expect(screen.getByTestId('testbed-inlet-lock-badge')).toHaveTextContent('INLET: LOCKED');
    expect(screen.getByTestId('testbed-s2-state-badge')).toHaveTextContent('S2: CLOSED (C)');
    expect(screen.getByTestId('testbed-pp-preset-726')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('testbed-cp-pwm-preset-50'));
    expect(onSetEvseCpPwmDuty).toHaveBeenCalledWith(50);

    const stallBtn = screen.getByTestId('testbed-inlet-stall-toggle');
    expect(stallBtn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(stallBtn);
    expect(onSetInletLockStall).toHaveBeenCalledWith(true);
  });
});
