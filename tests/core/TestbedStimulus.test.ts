import { describe, expect, it } from 'vitest';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import { resolveStageTestbedPreset } from '../../src/core/simulation/TestbedStimulus';

describe('TestbedStimulusPatch & Stage Testbed Presets', () => {
  it('resolves stage testbed presets for pre-EVCC, EVCC inlet, CAN-FD, SLAC, SDP, and V2G/DC stages', () => {
    expect(resolveStageTestbedPreset('1-1')).toEqual({
      evccInletMode: false,
      cpMv: 12000,
      evseCpDutyPermille: null,
      vehicleCanBusEnabled: false,
      seccSlacEnabled: false,
      seccSdpEnabled: false,
      seccV2gEnabled: false,
    });

    expect(resolveStageTestbedPreset('3-2')).toEqual({
      evccInletMode: true,
      cpMv: 9000,
      evseCpDutyPermille: 533,
      vehicleCanBusEnabled: false,
      seccSlacEnabled: false,
      seccSdpEnabled: false,
      seccV2gEnabled: false,
    });

    expect(resolveStageTestbedPreset('4-1')).toEqual({
      evccInletMode: true,
      cpMv: 9000,
      evseCpDutyPermille: 533,
      vehicleCanBusEnabled: true,
      seccSlacEnabled: false,
      seccSdpEnabled: false,
      seccV2gEnabled: false,
    });

    expect(resolveStageTestbedPreset('6-3')).toEqual({
      evccInletMode: true,
      cpMv: 9000,
      evseCpDutyPermille: 533,
      vehicleCanBusEnabled: true,
      seccSlacEnabled: true,
      seccSdpEnabled: false,
      seccV2gEnabled: false,
    });

    expect(resolveStageTestbedPreset('7-1')).toEqual({
      evccInletMode: true,
      cpMv: 9000,
      evseCpDutyPermille: 533,
      vehicleCanBusEnabled: true,
      seccSlacEnabled: true,
      seccSdpEnabled: true,
      seccV2gEnabled: false,
    });

    expect(resolveStageTestbedPreset('8-1')).toEqual({
      evccInletMode: true,
      cpMv: 9000,
      evseCpDutyPermille: 533,
      vehicleCanBusEnabled: true,
      seccSlacEnabled: true,
      seccSdpEnabled: true,
      seccV2gEnabled: true,
    });
  });

  it('respects stageProgress when resolving stage testbed presets', () => {
    expect(resolveStageTestbedPreset('1-1', { '4-1': { status: 'cleared' } })).toEqual({
      evccInletMode: false,
      cpMv: 12000,
      evseCpDutyPermille: null,
      vehicleCanBusEnabled: true,
      seccSlacEnabled: false,
      seccSdpEnabled: false,
      seccV2gEnabled: false,
    });
  });

  it('applies physical, fault, and protocol stimulus patches atomically in dependency order via SimulationSession.applyTestbedStimulus', () => {
    const session = new SimulationSession();
    // In non-EVCC mode, manual auxOn directly drives Pin 8 external input.
    session.applyTestbedStimulus({ auxOn: true });
    expect(session.getSnapshot().auxInputOn).toBe(true);

    session.applyTestbedStimulus({
      evccInletMode: true,
      evState: 'B',
      cpMv: 3000, // evState takes precedence over cpMv
      ppState: '32A',
      ppMv: 1050, // ppState takes precedence over ppMv
      diodeShort: true,
      rcdTrip: true,
      relayWelded: true,
      evseCpDutyPermille: 50,
      inletLockStall: true,
      currentMa: 40_000,
      tempC: 95,
      glitch: { mv: 0, durationCycles: 500 },
      vehicleCanBusEnabled: true,
      vcuStatusPatch: { gearPos: 3, chargePermission: false },
      bmsStatusPatch: { packVoltage01V: 4100 },
      vehicleCanE2eFaults: { corruptCrc: true, freezeAc: true },
      seccSlacEnabled: true,
      seccSlacFaults: { crosstalkEnabled: true, dropParmCnfOnce: true },
      seccSdpEnabled: true,
      seccSdpFaults: { dropSdpResOnce: true },
      seccV2gEnabled: true,
      seccV2gFaults: { responseDelayMs: 2500, insulationFault: true },
    });

    const snap = session.getSnapshot();
    expect(snap.evccInletMode).toBe(true);
    expect(snap.evCpVoltageMv).toBe(9000);
    expect(snap.ppVoltageMv).toBe(726);
    expect(snap.auxInputOn).toBe(false); // overridden by EVCC inlet lock state (unlocked/stalled)
    expect(snap.diodeShort).toBe(true);
    expect(snap.rcdTripped).toBe(true);
    expect(snap.relayWelded).toBe(true);
    expect(snap.evseCpPwmDutyPermille).toBe(50);
    expect(snap.inletLockStalled).toBe(true);
    expect(snap.currentMa).toBe(40_000);
    expect(snap.tempC).toBe(95);
    expect(snap.cpGlitchActive).toBe(true);
    expect(snap.vehicleCanState?.vcu.gearPos).toBe(3);
    expect(snap.vehicleCanState?.vcu.chargePermission).toBe(false);
    expect(snap.vehicleCanState?.bms.packVoltage01V).toBe(4100);
    expect(snap.vehicleCanState?.e2eFaults?.corruptCrc).toBe(true);
    expect(snap.vehicleCanState?.e2eFaults?.freezeAc).toBe(true);
    expect(snap.seccSlacState?.faults.crosstalkEnabled).toBe(true);
    expect(snap.seccSlacState?.faults.dropParmCnfOnce).toBe(true);
    expect(snap.seccSdpState?.faults.dropSdpResOnce).toBe(true);
    expect(snap.seccV2gState?.faults.responseDelayMs).toBe(2500);
    expect(snap.seccV2gState?.faults.insulationFault).toBe(true);
  });

  it('applies stage presets through SimulationSession.applyStagePreset and resets CP/PWM and disabled protocol models', () => {
    const session = new SimulationSession();
    session.applyStagePreset('8-1');
    let snap = session.getSnapshot();
    expect(snap.evccInletMode).toBe(true);
    expect(snap.evCpVoltageMv).toBe(9000);
    expect(snap.evseCpPwmDutyPermille).toBe(533);
    expect(snap.vehicleCanState).toBeDefined();
    expect(snap.seccSlacState).toBeDefined();
    expect(snap.seccSdpState).toBeDefined();
    expect(snap.seccV2gState).toBeDefined();

    session.applyStagePreset('1-1');
    snap = session.getSnapshot();
    expect(snap.evccInletMode).toBe(false);
    expect(snap.evCpVoltageMv).toBe(12000);
    expect(snap.evseCpPwmDutyPermille).toBeNull();
    expect(snap.vehicleCanState).toBeUndefined();
    expect(snap.seccSlacState).toBeUndefined();
    expect(snap.seccSdpState).toBeUndefined();
    expect(snap.seccV2gState).toBeUndefined();
  });
});
