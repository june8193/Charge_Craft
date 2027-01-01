import type { CanFdFrame } from '../Peripherals';
import type { SeccSdpFaultConfig } from '../SeccSdpModel';
import type { SeccSlacFaultConfig } from '../SeccSlacModel';
import type { SeccV2gFaultConfig } from '../SeccV2gModel';
import {
  type BmsDcRelayState,
  encodeBmsStatusFrame,
  encodeVcuStatusFrame,
  getVehicleCanDataId,
  stampE2eProfile5Frame,
} from '../VehicleCanBusModel';
import type { PhysicalPinObservation, PhysicalPinScenario, PhysicalPinStep } from './types';

export function stampDbcRxFrame(frame: CanFdFrame, aliveCounter: number): CanFdFrame {
  const dataId = getVehicleCanDataId(frame.id) ?? 0;
  return stampE2eProfile5Frame(frame, aliveCounter, dataId);
}

export function makeEvccVcuBmsFrames(
  ac: number,
  opts: {
    gearPos?: 0 | 1 | 2 | 3;
    chargePermission?: boolean;
    maxChargeCurrent01A?: number;
    dcRelayState?: 0 | 1 | 2;
    bmsFault?: boolean;
  } = {},
): CanFdFrame[] {
  return [
    stampDbcRxFrame(
      encodeVcuStatusFrame({
        gearPos: opts.gearPos ?? 0,
        chargePermission: opts.chargePermission ?? true,
        vehicleSpeed01Kph: 0,
      }),
      ac,
    ),
    stampDbcRxFrame(
      encodeBmsStatusFrame({
        packVoltage01V: 3800,
        packCurrent01A: 0,
        targetVoltage01V: 4000,
        maxChargeCurrent01A: opts.maxChargeCurrent01A ?? 320,
        dcRelayState: opts.dcRelayState ?? 1,
        bmsFault: opts.bmsFault ?? false,
      }),
      ac,
    ),
  ];
}

export function makeEvccArmStep(
  opts: {
    ac?: number;
    maxChargeCurrent01A?: number;
    inletLockStall?: boolean;
    observe?: PhysicalPinObservation;
  } = {},
): PhysicalPinStep {
  return {
    inputs: {
      powerReset: true,
      evccInletMode: true,
      evState: 'B',
      evseCpDutyPermille: 533,
      ppState: '32A',
      tempC: 30,
      diodeShort: false,
      inletLockStall: opts.inletLockStall ?? false,
      canRxFrames: makeEvccVcuBmsFrames(opts.ac ?? 0, {
        gearPos: 0,
        chargePermission: true,
        maxChargeCurrent01A: opts.maxChargeCurrent01A ?? 320,
      }),
    },
    runCycles: opts.inletLockStall ? 600_000 : 350_000,
    observe: opts.observe ?? { s2SwitchOn: true, faultLedOn: false },
  };
}

export function makeCh6AcNonRegressionScenario(id: number, manualSectionId: string): PhysicalPinScenario {
  return {
    id,
    name: 'CP 25% 전환 시 AC 완속 충전 비회귀',
    summary:
      'SLAC Initiator 추가 이후에도 CP 25% AC 완속 충전 시퀀스(S2 ON, 인렛 잠금, OBC 0x210)가 정상 동작해야 합니다.',
    manualSectionId,
    steps: [
      {
        inputs: {
          powerReset: true,
          seccSlacEnabled: true,
          evccInletMode: true,
          evState: 'B',
          evseCpDutyPermille: 250,
          ppState: '32A',
          tempC: 30,
          diodeShort: false,
          inletLockStall: false,
          canRxFrames: makeEvccVcuBmsFrames(0),
        },
        runCycles: 350_000,
        observe: {
          s2SwitchOn: true,
          inletLocked: true,
          faultLedOn: false,
          plcLinkUp: false,
          canTxContains: [{ id: 0x210, dlc: 9 }],
        },
      },
    ],
  };
}

export function makeCh7V2gScenario(params: {
  id: number;
  name: string;
  summary: string;
  manualSectionId: string;
  runCycles: number;
  vehicleCanBusEnabled?: boolean;
  dcRelayState?: BmsDcRelayState;
  seccSlacFaults?: Partial<SeccSlacFaultConfig>;
  seccSdpFaults?: Partial<SeccSdpFaultConfig>;
  seccV2gFaults?: Partial<SeccV2gFaultConfig>;
  observe: PhysicalPinObservation;
}): PhysicalPinScenario {
  return {
    id: params.id,
    name: params.name,
    summary: params.summary,
    manualSectionId: params.manualSectionId,
    steps: [
      {
        inputs: {
          powerReset: true,
          seccSlacEnabled: true,
          ...(params.seccSlacFaults ? { seccSlacFaults: params.seccSlacFaults } : {}),
          seccSdpEnabled: true,
          ...(params.seccSdpFaults ? { seccSdpFaults: params.seccSdpFaults } : {}),
          seccV2gEnabled: true,
          ...(params.seccV2gFaults ? { seccV2gFaults: params.seccV2gFaults } : {}),
          ...(params.vehicleCanBusEnabled
            ? {
                vehicleCanBusEnabled: true,
                bmsStatusPatch: { dcRelayState: params.dcRelayState ?? 0 },
              }
            : {
                canRxFrames: makeEvccVcuBmsFrames(0),
              }),
          evccInletMode: true,
          evState: 'B',
          evseCpDutyPermille: 50,
          ppState: '32A',
          tempC: 30,
          diodeShort: false,
          inletLockStall: false,
        },
        runCycles: params.runCycles,
        observe: params.observe,
      },
    ],
  };
}
