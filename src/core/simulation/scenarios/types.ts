import type { TestbedStimulusPatch } from '../TestbedStimulus';
import type { SeccIsolationStatusLabel, SeccV2gPhase } from '../SeccV2gModel';
import type { BmsDcRelayState } from '../VehicleCanBusModel';

export interface HarnessScenarioMeta {
  id: number;
  name: string;
  summary: string;
  manualSectionId: string;
}

export interface PhysicalPinInputState extends TestbedStimulusPatch {
  powerReset?: boolean;
  cpuHang?: boolean;
  canRxFrames?: readonly {
    id: number;
    dlc: number;
    fdf?: boolean;
    brs?: boolean;
    data: readonly number[] | Uint8Array;
  }[];
  plcRxFrames?: readonly {
    data: readonly number[] | Uint8Array;
  }[];
  strictAlignment?: boolean;
}

export interface PhysicalPinTim0Expectation {
  pwmEnabled?: boolean;
  allowInputCapture?: boolean;
  dcLow?: boolean;
  frequencyHz?: { target: number; toleranceHz: number };
  dutyPercent?: { target: number; tolerancePercent: number };
}

export interface PhysicalPinObservation {
  contactorCoilOn?: boolean;
  contactorClosed?: boolean;
  s2SwitchOn?: boolean;
  inletLockCmdOn?: boolean;
  inletLocked?: boolean;
  statusLedOn?: boolean;
  faultLedOn?: boolean;
  wdtEnabled?: boolean;
  tim0?: PhysicalPinTim0Expectation;
  canTxExactCount?: number;
  canTxContains?: readonly {
    id: number;
    dlc: number;
    fdf?: boolean;
    brs?: boolean;
    dataPrefix?: readonly number[];
    dataSlice?: { offset: number; bytes: readonly number[] };
    e2eOk?: boolean;
  }[];
  plcTxExactCount?: number;
  plcTxContains?: readonly {
    length?: number;
    minLength?: number;
    maxLength?: number;
    etherType?: number;
    dataSlice?: { offset: number; bytes: readonly number[] };
    dataSlices?: readonly { offset: number; bytes: readonly number[] }[];
  }[];
  plcLinkUp?: boolean;
  seccSlacMinMatchCount?: number;
  seccSlacMinUniqueRunIdCount?: number;
  plcTcpPeerIp?: readonly number[];
  plcTcpPeerPort?: number;
  seccSdpMinResponseCount?: number;
  seccV2gChargeParamsReady?: boolean;
  seccV2gCableCheckFinished?: boolean;
  seccV2gDcBusVoltageV?: number;
  seccV2gDcBusCurrentA?: number;
  seccV2gPrematureDcRelayClose?: boolean;
  seccV2gHotRelayOpen?: boolean;
  seccV2gPrematureInletUnlock?: boolean;
  bmsDcRelayState?: BmsDcRelayState;
  seccV2gIsolationStatus?: SeccIsolationStatusLabel;
  seccV2gPhase?: SeccV2gPhase;
  seccV2gTcpClosedCleanly?: boolean;
  seccV2gMinRequestCount?: number;
}

export interface PhysicalPinStep {
  inputs?: PhysicalPinInputState;
  runCycles: number;
  /** Optional trailing window (in cycles) over which `observe` must hold continuously. */
  observeWindowCycles?: number;
  observe?: PhysicalPinObservation;
}

export interface PhysicalPinScenario {
  id: number;
  name: string;
  summary: string;
  manualSectionId: string;
  initialInputs?: PhysicalPinInputState;
  steps: readonly PhysicalPinStep[];
}
