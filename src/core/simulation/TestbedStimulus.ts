import {
  getStageCapabilities,
  getStagePolicy,
} from '../curriculum/stagePolicyCatalog';
import { DEFAULT_CP_VOLTAGE_MV } from './MemoryMap';
import {
  getEvCpVoltageMv,
  type EvCpState,
  type PpCableState,
} from './EvseTestbedModel';
import type { SeccSdpFaultConfig } from './SeccSdpModel';
import type { SeccSlacFaultConfig } from './SeccSlacModel';
import type { SeccV2gFaultConfig } from './SeccV2gModel';
import type {
  BmsStatusSignals,
  VcuStatusSignals,
  VehicleCanE2eFaultConfig,
} from './VehicleCanBusModel';

export type StageProgressMap = Record<string, { status?: string }>;

export interface TestbedStimulusPatch {
  evState?: EvCpState;
  cpMv?: number;
  ppState?: PpCableState;
  ppMv?: number;
  auxOn?: boolean;
  diodeShort?: boolean;
  rcdTrip?: boolean;
  relayWelded?: boolean;
  evccInletMode?: boolean;
  evseCpDutyPermille?: number | null;
  inletLockStall?: boolean;
  currentMa?: number;
  tempC?: number;
  glitch?: {
    mv: number;
    durationCycles: number;
  };
  canBusOff?: boolean;
  vehicleCanBusEnabled?: boolean;
  vcuStatusPatch?: Partial<VcuStatusSignals>;
  bmsStatusPatch?: Partial<BmsStatusSignals>;
  vehicleCanE2eFaults?: VehicleCanE2eFaultConfig;
  seccSlacEnabled?: boolean;
  seccSlacFaults?: Partial<SeccSlacFaultConfig>;
  seccSdpEnabled?: boolean;
  seccSdpFaults?: Partial<SeccSdpFaultConfig>;
  seccV2gEnabled?: boolean;
  seccV2gFaults?: Partial<SeccV2gFaultConfig>;
}

const EVCC_INLET_MIN_STAGE_ID = '3-2';
const EVCC_DEFAULT_CP_PWM_DUTY_PERMILLE = 533;

/**
 * Resolves the initial Testbed stimulus preset for a curriculum stage from
 * centralized stage policy and capabilities.
 */
export function resolveStageTestbedPreset(
  stageId: string,
  stageProgress?: StageProgressMap,
): TestbedStimulusPatch {
  const isEvccInletStage =
    getStagePolicy(stageId).rank >= getStagePolicy(EVCC_INLET_MIN_STAGE_ID).rank;
  const capabilities = getStageCapabilities({
    activeStageId: stageId,
    stageProgress,
  });

  return {
    evccInletMode: isEvccInletStage,
    cpMv: isEvccInletStage ? getEvCpVoltageMv('B') : DEFAULT_CP_VOLTAGE_MV,
    evseCpDutyPermille: isEvccInletStage ? EVCC_DEFAULT_CP_PWM_DUTY_PERMILLE : null,
    vehicleCanBusEnabled: capabilities.canMonitorUnlocked,
    seccSlacEnabled: capabilities.seccSlacControlsUnlocked,
    seccSdpEnabled: capabilities.seccSdpEnabled,
    seccV2gEnabled: capabilities.seccV2gControlsUnlocked,
  };
}
