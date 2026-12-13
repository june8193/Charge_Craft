import { normalizeStageId } from '../curriculum/curriculumData';
import type { BuildDiagnostic } from '../build/DiagnosticsParser';
import type { EvCpState, PpCableState } from './EvseTestbedModel';
import {
  CPU_CLOCK_HZ,
  PLC0_SR_LINK_UP,
  TIM0_CR_DC_LOW,
  TIM0_CR_EN,
  TIM0_CR_PWM_EN,
  WDT_SR_EN,
} from './MemoryMap';
import { type CanFdFrame } from './Peripherals';
import type { SeccSlacFaultConfig } from './SeccSlacModel';
import {
  SECC_PRIMARY_IPV6,
  SECC_PRIMARY_TCP_PORT,
  type SeccSdpFaultConfig,
} from './SeccSdpModel';
import {
  type SeccIsolationStatusLabel,
  type SeccV2gFaultConfig,
  type SeccV2gPhase,
} from './SeccV2gModel';
import { SimulationSession, type SimulationSnapshot } from './SimulationSession';
import {
  type BmsDcRelayState,
  type BmsStatusSignals,
  corruptOneBitE2eFrame,
  encodeBmsStatusFrame,
  encodeObcStatusFrame,
  encodeVcuStatusFrame,
  getVehicleCanDataId,
  stampE2eProfile5Frame,
  type VehicleCanE2eFaultConfig,
  type VcuStatusSignals,
} from './VehicleCanBusModel';
import {
  buildVerificationScenarioResults,
  type VerificationResult,
} from './VerificationRunner';

export interface PhysicalPinInputState {
  powerReset?: boolean;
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
  cpuHang?: boolean;
  glitch?: {
    mv: number;
    durationCycles: number;
  };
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

const DEFAULT_CH3_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  {
    id: 1,
    name: 'TIM0 1 kHz CP PWM 및 State C 충전 허가',
    summary: '정식 ELF가 TIM0 1 kHz PWM을 출력하고 State C (+6V) 및 유효 PP에서 CONTACTOR_COIL을 켜야 합니다.',
    manualSectionId: 'mcu-tim0',
    steps: [
      {
        inputs: { evState: 'C', ppState: '32A' },
        runCycles: 20_000,
        observe: {
          contactorCoilOn: true,
          faultLedOn: false,
          tim0: {
            pwmEnabled: true,
            frequencyHz: { target: 1000, toleranceHz: 25 },
          },
        },
      },
    ],
  },
  {
    id: 2,
    name: 'State E / 비규격 +3V 결함 차단',
    summary: '비규격 +3V 또는 State E(0V) 입력 시 CONTACTOR_COIL을 차단하고 FAULT_LED를 점등해야 합니다.',
    manualSectionId: 'iec-cp-pp',
    steps: [
      {
        inputs: { evState: 'E', ppState: '32A' },
        runCycles: 20_000,
        observe: {
          contactorCoilOn: false,
          faultLedOn: true,
        },
      },
    ],
  },
];

const STAGE_3_1_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  {
    id: 1,
    name: 'TIM0 1 kHz PWM (make_lab.h) 및 STATUS_LED 점등',
    summary: '정식 ELF가 make_lab.h 설정(500‰) 등 정상 듀티(45~55%)의 TIM0 1 kHz PWM과 STATUS_LED를 출력해야 합니다.',
    manualSectionId: 'c-make-ssot',
    steps: [
      {
        inputs: { evState: 'B', ppState: '32A' },
        runCycles: 20_000,
        observe: {
          statusLedOn: true,
          faultLedOn: false,
          tim0: {
            pwmEnabled: true,
            allowInputCapture: true,
            frequencyHz: { target: 1000, toleranceHz: 25 },
            dutyPercent: { target: 50, tolerancePercent: 5 },
          },
        },
      },
    ],
  },
];

const STAGE_B2_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  {
    id: 1,
    name: '64KB SRAM 이내 링크 및 TIM0 1 kHz PWM · STATUS_LED 정상 동작',
    summary: '최적화된 정식 ELF가 64KB SRAM 이내로 링크되고 TIM0 1 kHz PWM 및 STATUS_LED를 정상 구동해야 합니다.',
    manualSectionId: 'c-sram-overflow',
    steps: [
      {
        inputs: { evState: 'B', ppState: '32A' },
        runCycles: 20_000,
        observe: {
          statusLedOn: true,
          faultLedOn: false,
          tim0: {
            pwmEnabled: true,
            frequencyHz: { target: 1000, toleranceHz: 25 },
          },
        },
      },
    ],
  },
];

const STAGE_3_2_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  {
    id: 1,
    name: 'CP 1 kHz PWM 듀티 측정(16%/25%/53.3%) & S2_SWITCH State B↔C 제어',
    summary: 'State A(+12V)에서는 S2 OFF, State B(+9V) 16%/25%/53.3% PWM 감지 시 S2_SWITCH ON(State C +6V 전환)을 검증합니다.',
    manualSectionId: 'iec-cp-states',
    steps: [
      {
        inputs: { evccInletMode: true, evState: 'A', evseCpDutyPermille: null, ppState: '32A', diodeShort: false },
        runCycles: 30_000,
        observe: {
          s2SwitchOn: false,
          faultLedOn: false,
        },
      },
      {
        inputs: { evccInletMode: true, evState: 'B', evseCpDutyPermille: 160, ppState: '32A', diodeShort: false },
        runCycles: 250_000,
        observe: {
          s2SwitchOn: true,
          faultLedOn: false,
        },
      },
      {
        inputs: { evccInletMode: true, evState: 'B', evseCpDutyPermille: 250, ppState: '32A', diodeShort: false },
        runCycles: 50_000,
        observe: {
          s2SwitchOn: true,
          faultLedOn: false,
        },
      },
      {
        inputs: { evccInletMode: true, evState: 'B', evseCpDutyPermille: 533, ppState: '32A', diodeShort: false },
        runCycles: 50_000,
        observe: {
          s2SwitchOn: true,
          faultLedOn: false,
        },
      },
    ],
  },
  {
    id: 2,
    name: 'CP 5% HLC 듀티 식별 (AC S2 비투입 대기)',
    summary: '충전기 CP PWM 5%(50‰) 인가 시 ISO 15118 HLC 요청으로 식별해 S2_SWITCH를 닫지 않고 대기해야 합니다.',
    manualSectionId: 'iec-cp-states',
    steps: [
      {
        inputs: { evccInletMode: true, evState: 'B', evseCpDutyPermille: 50, ppState: '32A', diodeShort: false },
        runCycles: 50_000,
        observeWindowCycles: 20_000,
        observe: {
          s2SwitchOn: false,
          faultLedOn: false,
          statusLedOn: true,
        },
      },
    ],
  },
  {
    id: 3,
    name: '200 µs CP 스파이크 글리치 디바운싱 (S2 유지)',
    summary: '충전 중 200 µs(2,000 cycles) 단기 CP 스파이크 글리치 인가 시 디바운싱으로 오트립 없이 S2_SWITCH를 유지해야 합니다.',
    manualSectionId: 'iec-cp-states',
    steps: [
      {
        inputs: { evccInletMode: true, evState: 'B', evseCpDutyPermille: 533, ppState: '32A', diodeShort: false },
        runCycles: 40_000,
        observe: {
          s2SwitchOn: true,
          faultLedOn: false,
        },
      },
      {
        inputs: {
          evccInletMode: true,
          evState: 'B',
          evseCpDutyPermille: 533,
          ppState: '32A',
          glitch: { mv: 0, durationCycles: 2_000 },
        },
        runCycles: 20_000,
        observeWindowCycles: 20_000,
        observe: {
          s2SwitchOn: true,
          faultLedOn: false,
        },
      },
    ],
  },
  {
    id: 4,
    name: 'D1 다이오드 단락 · State E(0V) · State F(-12V) · 비규격 +3V 차단',
    summary: 'D1 단락, State E/F 또는 비규격 +3V 인가 시 S2_SWITCH를 차단하고 FAULT_LED를 점등해야 합니다.',
    manualSectionId: 'iec-cp-states',
    steps: [
      {
        inputs: { evccInletMode: true, evState: 'B', evseCpDutyPermille: 533, ppState: '32A', diodeShort: true },
        runCycles: 60_000,
        observe: {
          s2SwitchOn: false,
          faultLedOn: true,
        },
      },
      {
        inputs: { evccInletMode: true, evState: 'invalid_3v', evseCpDutyPermille: null, ppState: '32A', diodeShort: false },
        runCycles: 60_000,
        observe: {
          s2SwitchOn: false,
          faultLedOn: true,
        },
      },
      {
        inputs: { evccInletMode: true, evState: 'E', evseCpDutyPermille: null, ppState: '32A', diodeShort: false },
        runCycles: 60_000,
        observe: {
          s2SwitchOn: false,
          faultLedOn: true,
        },
      },
      {
        inputs: { evccInletMode: true, evState: 'F', evseCpDutyPermille: null, ppState: '32A', diodeShort: false },
        runCycles: 60_000,
        observe: {
          s2SwitchOn: false,
          faultLedOn: true,
        },
      },
    ],
  },
];

const STAGE_3_3_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  {
    id: 1,
    name: 'PP/PD 케이블 감지(13A/32A) 및 인렛 잠금(INLET_LOCK_CMD → FB)',
    summary: '유효 PP 케이블(32A/13A) 체결 시 INLET_LOCK_CMD(Pin 3)를 구동하고 ~20 ms 후 INLET_LOCK_FB(Pin 8) 체결을 확인해야 합니다.',
    manualSectionId: 'iec-pp-table',
    steps: [
      {
        inputs: { evccInletMode: true, evState: 'A', evseCpDutyPermille: null, ppState: 'open', inletLockStall: false },
        runCycles: 40_000,
        observe: {
          inletLockCmdOn: false,
          inletLocked: false,
          faultLedOn: false,
        },
      },
      {
        inputs: { evccInletMode: true, evState: 'B', evseCpDutyPermille: 533, ppState: '32A', inletLockStall: false },
        runCycles: 300_000,
        observe: {
          inletLockCmdOn: true,
          inletLocked: true,
          faultLedOn: false,
        },
      },
      {
        inputs: { evccInletMode: true, evState: 'B', evseCpDutyPermille: 217, ppState: '13A', inletLockStall: false },
        runCycles: 100_000,
        observe: {
          inletLockCmdOn: true,
          inletLocked: true,
          faultLedOn: false,
        },
      },
    ],
  },
  {
    id: 2,
    name: 'PP 단선(Open) 및 비규격 저항(Invalid) 시 인렛 잠금 거부',
    summary: 'PP Open(3.3V) 또는 Invalid(1.05V) 입력 시 INLET_LOCK_CMD를 차단(Invalid 시 FAULT_LED 점등)해야 합니다.',
    manualSectionId: 'iec-pp-table',
    steps: [
      {
        inputs: { evccInletMode: true, evState: 'B', evseCpDutyPermille: 533, ppState: 'open', inletLockStall: false },
        runCycles: 250_000,
        observe: {
          inletLockCmdOn: false,
          inletLocked: false,
        },
      },
      {
        inputs: { evccInletMode: true, evState: 'B', evseCpDutyPermille: 533, ppState: 'invalid', inletLockStall: false },
        runCycles: 60_000,
        observe: {
          inletLockCmdOn: false,
          inletLocked: false,
          faultLedOn: true,
        },
      },
    ],
  },
  {
    id: 3,
    name: '인렛 잠금 구속(Stall) 타임아웃 시 S2 차단 및 FAULT_LED 점등',
    summary: '잠금 구속 결함으로 INLET_LOCK_FB=0이 40 ms 이상 지속되면 S2_SWITCH를 차단하고 FAULT_LED를 점등해야 합니다.',
    manualSectionId: 'iec-pp-table',
    steps: [
      {
        inputs: { evccInletMode: true, evState: 'B', evseCpDutyPermille: 533, ppState: '32A', inletLockStall: true },
        runCycles: 600_000,
        observe: {
          inletLocked: false,
          s2SwitchOn: false,
          faultLedOn: true,
        },
      },
    ],
  },
];

const STAGE_3_4_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  {
    id: 1,
    name: 'EVCC CP 듀티(16%/25%/53.3%) · PP(13A/32A) · 인렛 잠금 후 S2_SWITCH ON',
    summary: '단일 코드베이스로 유효 PP 케이블 감지, 인렛 잠금(INLET_LOCK_FB=1) 확인 및 16%/25%/53.3% CP PWM에 따른 S2_SWITCH 투입을 통과해야 합니다.',
    manualSectionId: 'iec-pp-table',
    steps: [
      {
        inputs: { evccInletMode: true, evState: 'A', evseCpDutyPermille: null, ppState: 'open', diodeShort: false, inletLockStall: false },
        runCycles: 40_000,
        observe: { s2SwitchOn: false, inletLockCmdOn: false, faultLedOn: false },
      },
      {
        inputs: { evccInletMode: true, evState: 'B', evseCpDutyPermille: 160, ppState: '13A', diodeShort: false, inletLockStall: false },
        runCycles: 300_000,
        observe: { inletLockCmdOn: true, inletLocked: true, s2SwitchOn: true, faultLedOn: false },
      },
      {
        inputs: { evccInletMode: true, evState: 'B', evseCpDutyPermille: 250, ppState: '32A', diodeShort: false, inletLockStall: false },
        runCycles: 60_000,
        observe: { inletLocked: true, s2SwitchOn: true, faultLedOn: false },
      },
      {
        inputs: { evccInletMode: true, evState: 'B', evseCpDutyPermille: 533, ppState: '63A', diodeShort: false, inletLockStall: false },
        runCycles: 60_000,
        observe: { inletLocked: true, s2SwitchOn: true, faultLedOn: false },
      },
    ],
  },
  {
    id: 2,
    name: 'CP 5% HLC 식별 및 200 µs 스파이크 글리치 디바운싱',
    summary: '5% HLC 듀티에서는 S2 비투입 대기하고, 53.3% 충전 중 200 µs CP 글리치는 디바운싱으로 S2_SWITCH를 유지해야 합니다.',
    manualSectionId: 'iec-cp-states',
    steps: [
      {
        inputs: { evccInletMode: true, evState: 'B', evseCpDutyPermille: 50, ppState: '32A', diodeShort: false, inletLockStall: false },
        runCycles: 300_000,
        observe: { inletLocked: true, s2SwitchOn: false, faultLedOn: false },
      },
      {
        inputs: { evccInletMode: true, evState: 'B', evseCpDutyPermille: 533, ppState: '32A', diodeShort: false, inletLockStall: false },
        runCycles: 60_000,
        observe: { s2SwitchOn: true, faultLedOn: false },
      },
      {
        inputs: {
          evccInletMode: true,
          evState: 'B',
          evseCpDutyPermille: 533,
          ppState: '32A',
          glitch: { mv: 0, durationCycles: 2_000 },
        },
        runCycles: 20_000,
        observeWindowCycles: 20_000,
        observe: { s2SwitchOn: true, faultLedOn: false },
      },
    ],
  },
  {
    id: 3,
    name: '인렛 잠금 구속(Stall) 타임아웃 시 S2 차단',
    summary: '인렛 잠금 구속 결함으로 INLET_LOCK_FB=0이 40 ms 이상 지속되면 S2_SWITCH를 차단하고 FAULT_LED를 점등해야 합니다.',
    manualSectionId: 'iec-pp-table',
    steps: [
      {
        inputs: { evccInletMode: true, evState: 'B', evseCpDutyPermille: 533, ppState: '32A', diodeShort: false, inletLockStall: true },
        runCycles: 600_000,
        observe: { inletLocked: false, s2SwitchOn: false, faultLedOn: true },
      },
    ],
  },
  {
    id: 4,
    name: 'D1 다이오드 단락 · State E/F/+3V · PP Invalid 결함 차단',
    summary: 'D1 단락, State E/F, 비규격 +3V 또는 PP Invalid 인가 시 S2_SWITCH OFF 및 FAULT_LED ON으로 차단해야 합니다.',
    manualSectionId: 'iec-cp-states',
    steps: [
      {
        inputs: { evccInletMode: true, evState: 'B', evseCpDutyPermille: 533, ppState: '32A', diodeShort: true, inletLockStall: false },
        runCycles: 300_000,
        observe: { s2SwitchOn: false, faultLedOn: true },
      },
      {
        inputs: { evccInletMode: true, evState: 'invalid_3v', evseCpDutyPermille: null, ppState: '32A', diodeShort: false },
        runCycles: 60_000,
        observe: { s2SwitchOn: false, faultLedOn: true },
      },
      {
        inputs: { evccInletMode: true, evState: 'F', evseCpDutyPermille: null, ppState: '32A', diodeShort: false },
        runCycles: 60_000,
        observe: { s2SwitchOn: false, faultLedOn: true },
      },
      {
        inputs: { evccInletMode: true, evState: 'B', evseCpDutyPermille: 533, ppState: 'invalid', diodeShort: false },
        runCycles: 60_000,
        observe: { s2SwitchOn: false, faultLedOn: true },
      },
    ],
  },
];

const STAGE_4_1_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  {
    id: 1,
    name: 'CAN0 Heartbeat 수신(0x110, 12B) 및 CAN-FD 응답(0x210, FDF|BRS)',
    summary: 'CAN0를 초기화하고 0x110(DLC 9 / 12B) 수신 시 0x210(DLC 9, FDF|BRS)으로 페이로드를 응답 송신하며 STATUS_LED를 점등해야 합니다.',
    manualSectionId: 'mcu-can0',
    steps: [
      {
        inputs: { powerReset: true },
        runCycles: 20_000,
      },
      {
        inputs: {
          canRxFrames: [
            {
              id: 0x110,
              dlc: 9,
              fdf: true,
              brs: true,
              data: [0xa5, 0x01, 0x10, 0x20, 0x30, 0x40, 0x50, 0x60, 0x70, 0x80, 0x90, 0xa0],
            },
          ],
        },
        runCycles: 20_000,
        observe: {
          statusLedOn: true,
          faultLedOn: false,
          canTxExactCount: 1,
          canTxContains: [
            {
              id: 0x210,
              dlc: 9,
              fdf: true,
              brs: true,
              dataPrefix: [0xa5, 0x01],
            },
          ],
        },
      },
    ],
  },
  {
    id: 2,
    name: '4뱅크 ID 마스크 필터 — 비매칭 ID 폭주(0x300..0x309) 차단',
    summary: '비매칭 ID 프레임 10개가 연속 유입되어도 필터로 차단해 무시하고, 유효 ID(0x110) 1건에 대해서만 0x210 응답을 송신해야 합니다.',
    manualSectionId: 'mcu-can0',
    steps: [
      {
        inputs: { powerReset: true },
        runCycles: 20_000,
      },
      {
        inputs: {
          canRxFrames: [
            { id: 0x300, dlc: 8, fdf: true, brs: true, data: [0xff, 0, 0, 0, 0, 0, 0, 0] },
            { id: 0x301, dlc: 8, fdf: true, brs: true, data: [0xff, 0, 0, 0, 0, 0, 0, 0] },
            { id: 0x302, dlc: 8, fdf: true, brs: true, data: [0xff, 0, 0, 0, 0, 0, 0, 0] },
            { id: 0x303, dlc: 8, fdf: true, brs: true, data: [0xff, 0, 0, 0, 0, 0, 0, 0] },
            { id: 0x304, dlc: 8, fdf: true, brs: true, data: [0xff, 0, 0, 0, 0, 0, 0, 0] },
            { id: 0x305, dlc: 8, fdf: true, brs: true, data: [0xff, 0, 0, 0, 0, 0, 0, 0] },
            { id: 0x306, dlc: 8, fdf: true, brs: true, data: [0xff, 0, 0, 0, 0, 0, 0, 0] },
            { id: 0x307, dlc: 8, fdf: true, brs: true, data: [0xff, 0, 0, 0, 0, 0, 0, 0] },
            { id: 0x308, dlc: 8, fdf: true, brs: true, data: [0xff, 0, 0, 0, 0, 0, 0, 0] },
            { id: 0x309, dlc: 8, fdf: true, brs: true, data: [0xff, 0, 0, 0, 0, 0, 0, 0] },
            {
              id: 0x110,
              dlc: 9,
              fdf: true,
              brs: true,
              data: [0x55, 0x02, 0x11, 0x22, 0, 0, 0, 0, 0, 0, 0, 0],
            },
          ],
        },
        runCycles: 30_000,
        observe: {
          statusLedOn: true,
          faultLedOn: false,
          canTxExactCount: 1,
          canTxContains: [
            {
              id: 0x210,
              dlc: 9,
              fdf: true,
              brs: true,
              dataPrefix: [0x55, 0x02],
            },
          ],
        },
      },
    ],
  },
  {
    id: 3,
    name: 'TX FIFO Full 백프레셔 대기 및 Bus-Off(SR.BUS_OFF) 결함 감지',
    summary: '6연속 버스트 수신 시 TX FIFO Full(4/4) 상태에서 누락 없이 6개 0x210 응답을 송신하고, Bus-Off 진입 시 FAULT_LED를 점등해야 합니다.',
    manualSectionId: 'mcu-can0',
    steps: [
      {
        inputs: { powerReset: true },
        runCycles: 20_000,
      },
      {
        inputs: {
          canRxFrames: [
            { id: 0x110, dlc: 8, fdf: true, brs: true, data: [1, 0, 0, 0, 0, 0, 0, 0] },
            { id: 0x110, dlc: 8, fdf: true, brs: true, data: [2, 0, 0, 0, 0, 0, 0, 0] },
            { id: 0x110, dlc: 8, fdf: true, brs: true, data: [3, 0, 0, 0, 0, 0, 0, 0] },
            { id: 0x110, dlc: 8, fdf: true, brs: true, data: [4, 0, 0, 0, 0, 0, 0, 0] },
            { id: 0x110, dlc: 8, fdf: true, brs: true, data: [5, 0, 0, 0, 0, 0, 0, 0] },
            { id: 0x110, dlc: 8, fdf: true, brs: true, data: [6, 0, 0, 0, 0, 0, 0, 0] },
          ],
        },
        runCycles: 20_000,
        observe: {
          statusLedOn: true,
          faultLedOn: false,
          canTxExactCount: 6,
        },
      },
      {
        inputs: { canBusOff: true },
        runCycles: 20_000,
        observe: {
          faultLedOn: true,
          statusLedOn: false,
        },
      },
    ],
  },
];

function stampDbcRxFrame(frame: CanFdFrame, aliveCounter: number): CanFdFrame {
  const dataId = getVehicleCanDataId(frame.id) ?? 0;
  return stampE2eProfile5Frame(frame, aliveCounter, dataId);
}

const STAGE_4_2_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  {
    id: 1,
    name: '0x110/0x120 Intel LE & Motorola BE 혼합 디코딩 → 0x220 EVCC_BMS_Cmd 송신',
    summary:
      '0x110(VCU_Status)과 0x120(BMS_Status) 수신 후 TargetVoltage(BE 0x0FA0), MaxChargeCurrent(LE 0x00A0), PackVoltage(LE 0x0F55)를 Byte[3..] 오프셋으로 패킹해 0x220을 송신해야 합니다.',
    manualSectionId: 'can-dbc-matrix',
    steps: [
      {
        inputs: { powerReset: true },
        runCycles: 20_000,
      },
      {
        inputs: {
          canRxFrames: [
            stampDbcRxFrame(
              encodeVcuStatusFrame({
                gearPos: 0,
                chargePermission: true,
                vehicleSpeed01Kph: 0,
              }),
              0,
            ),
            stampDbcRxFrame(
              encodeBmsStatusFrame({
                packVoltage01V: 3925, // 0x0F55 LE
                packCurrent01A: -150, // -15.0 A
                targetVoltage01V: 4000, // 0x0FA0 BE
                maxChargeCurrent01A: 160, // 0x00A0 LE
                dcRelayState: 1,
                bmsFault: false,
              }),
              0,
            ),
          ],
        },
        runCycles: 30_000,
        observe: {
          statusLedOn: true,
          faultLedOn: false,
          canTxContains: [
            {
              id: 0x220,
              dlc: 9,
              fdf: true,
              brs: true,
              // Byte[3]=0x05 (ChargeMode=1|DcRelayReq=1), Byte[4..5]=0x0F,0xA0 (BE), Byte[6..7]=0xA0,0x00 (LE), Byte[8..9]=0x55,0x0F (LE)
              dataSlice: { offset: 3, bytes: [0x05, 0x0f, 0xa0, 0xa0, 0x00, 0x55, 0x0f] },
            },
          ],
        },
      },
    ],
  },
  {
    id: 2,
    name: 'Factor/Offset 스케일링 및 EVCC 32.0 A(320) 상한 클램핑',
    summary:
      'BMS MaxChargeCurrent_01A가 EVCC 정격(32.0 A = 320)을 초과(60.0 A = 600)하면 320(0x0140 LE)으로 클램핑해 0x210 EVCC_OBC_Cmd 및 0x220 EVCC_BMS_Cmd를 송신해야 합니다.',
    manualSectionId: 'can-dbc-matrix',
    steps: [
      {
        inputs: { powerReset: true },
        runCycles: 20_000,
      },
      {
        inputs: {
          canRxFrames: [
            stampDbcRxFrame(
              encodeVcuStatusFrame({
                gearPos: 0,
                chargePermission: true,
                vehicleSpeed01Kph: 0,
              }),
              0,
            ),
            stampDbcRxFrame(
              encodeBmsStatusFrame({
                packVoltage01V: 3800,
                packCurrent01A: 0,
                targetVoltage01V: 4000,
                maxChargeCurrent01A: 600, // exceeds 320 -> clamp to 320 (0x0140 LE)
                dcRelayState: 0,
                bmsFault: false,
              }),
              0,
            ),
            stampDbcRxFrame(
              encodeObcStatusFrame({
                obcState: 1,
                acPresentCurrent01A: 0,
                obcTempC: 25,
              }),
              0,
            ),
          ],
        },
        runCycles: 30_000,
        observe: {
          statusLedOn: true,
          faultLedOn: false,
          canTxContains: [
            {
              id: 0x210,
              dlc: 9,
              fdf: true,
              brs: true,
              dataSlice: { offset: 3, bytes: [0x01, 0x40, 0x01] },
            },
            {
              id: 0x220,
              dlc: 9,
              fdf: true,
              brs: true,
              dataSlice: { offset: 6, bytes: [0x40, 0x01] },
            },
          ],
        },
      },
    ],
  },
  {
    id: 3,
    name: '0x130 OBC_Status 음수 오프셋(-40 °C) 경계 및 >85 °C 과온도 차단',
    summary:
      'raw=0(-40 °C)은 정상 저온으로 ObcEnable=1을 유지하고, raw=135(+95 °C)은 과온도(>85 °C)로 판정해 ObcEnable=0 및 FAULT_LED 점등으로 차단해야 합니다.',
    manualSectionId: 'can-dbc-matrix',
    steps: [
      {
        inputs: { powerReset: true },
        runCycles: 20_000,
      },
      {
        inputs: {
          canRxFrames: [
            stampDbcRxFrame(encodeVcuStatusFrame({ gearPos: 0, chargePermission: true, vehicleSpeed01Kph: 0 }), 0),
            stampDbcRxFrame(
              encodeBmsStatusFrame({
                packVoltage01V: 3700,
                packCurrent01A: 0,
                targetVoltage01V: 4000,
                maxChargeCurrent01A: 250,
                dcRelayState: 1,
                bmsFault: false,
              }),
              0,
            ),
            stampDbcRxFrame(
              encodeObcStatusFrame({
                obcState: 1,
                acPresentCurrent01A: 0,
                obcTempC: -40, // raw=0, valid cold boundary
              }),
              0,
            ),
          ],
        },
        runCycles: 30_000,
        observe: {
          statusLedOn: true,
          faultLedOn: false,
          canTxContains: [
            {
              id: 0x210,
              dlc: 9,
              fdf: true,
              brs: true,
              dataSlice: { offset: 3, bytes: [0x01, 0xfa, 0x00] },
            },
          ],
        },
      },
      {
        inputs: {
          canRxFrames: [
            stampDbcRxFrame(
              encodeObcStatusFrame({
                obcState: 2,
                acPresentCurrent01A: 250,
                obcTempC: 60, // raw=100, still <= 85 C (catches missing -40 offset!)
              }),
              1,
            ),
          ],
        },
        runCycles: 30_000,
        observe: {
          statusLedOn: true,
          faultLedOn: false,
          canTxContains: [
            {
              id: 0x210,
              dlc: 9,
              fdf: true,
              brs: true,
              dataSlice: { offset: 3, bytes: [0x01, 0xfa, 0x00] },
            },
          ],
        },
      },
      {
        inputs: {
          canRxFrames: [
            stampDbcRxFrame(
              encodeObcStatusFrame({
                obcState: 2,
                acPresentCurrent01A: 250,
                obcTempC: 95, // raw=135 > 85 C -> fault!
              }),
              2,
            ),
          ],
        },
        runCycles: 30_000,
        observe: {
          statusLedOn: false,
          faultLedOn: true,
          canTxContains: [
            {
              id: 0x210,
              dlc: 9,
              fdf: true,
              brs: true,
              dataSlice: { offset: 3, bytes: [0x00, 0x00, 0x00] },
            },
          ],
        },
      },
    ],
  },
];

const STAGE_B4_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = STAGE_4_2_PHYSICAL_SCENARIOS.map(
  (scenario, idx) => ({
    ...scenario,
    id: idx + 1,
    manualSectionId: 'c-packed-unaligned-guide',
    steps: scenario.steps.map((step, sIdx) =>
      sIdx === 0
        ? {
            ...step,
            inputs: {
              ...step.inputs,
              strictAlignment: true,
            },
          }
        : step,
    ),
  }),
);

const STAGE_4_3_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  {
    id: 1,
    name: '8-bit Alive Counter 0→255→0 래핑 및 암묵적 Data ID CRC-16(0x1021 LE) 송수신',
    summary:
      '0x110/0x120의 AC가 254→255→0으로 순환할 때 ΔAC == 1로 정상 수용하고, 송신(0x210/0x220) 프레임에 유효한 E2E Profile 5 CRC-16 LE를 서명해야 합니다.',
    manualSectionId: 'e2e-profile-5',
    steps: [
      {
        inputs: { powerReset: true },
        runCycles: 20_000,
      },
      {
        inputs: {
          canRxFrames: [
            stampDbcRxFrame(encodeVcuStatusFrame({ gearPos: 0, chargePermission: true, vehicleSpeed01Kph: 0 }), 254),
            stampDbcRxFrame(
              encodeBmsStatusFrame({
                packVoltage01V: 3800,
                packCurrent01A: 0,
                targetVoltage01V: 4000,
                maxChargeCurrent01A: 240,
                dcRelayState: 1,
                bmsFault: false,
              }),
              254,
            ),
          ],
        },
        runCycles: 25_000,
        observe: {
          statusLedOn: true,
          faultLedOn: false,
          canTxContains: [
            { id: 0x210, dlc: 9, fdf: true, brs: true, e2eOk: true, dataSlice: { offset: 3, bytes: [0x01, 0xf0, 0x00] } },
          ],
        },
      },
      {
        inputs: {
          canRxFrames: [
            stampDbcRxFrame(encodeVcuStatusFrame({ gearPos: 0, chargePermission: true, vehicleSpeed01Kph: 0 }), 255),
            stampDbcRxFrame(
              encodeBmsStatusFrame({
                packVoltage01V: 3800,
                packCurrent01A: 0,
                targetVoltage01V: 4000,
                maxChargeCurrent01A: 240,
                dcRelayState: 1,
                bmsFault: false,
              }),
              255,
            ),
          ],
        },
        runCycles: 25_000,
        observe: { statusLedOn: true, faultLedOn: false },
      },
      {
        inputs: {
          canRxFrames: [
            stampDbcRxFrame(encodeVcuStatusFrame({ gearPos: 0, chargePermission: true, vehicleSpeed01Kph: 0 }), 0),
            stampDbcRxFrame(
              encodeBmsStatusFrame({
                packVoltage01V: 3800,
                packCurrent01A: 0,
                targetVoltage01V: 4000,
                maxChargeCurrent01A: 240,
                dcRelayState: 1,
                bmsFault: false,
              }),
              0,
            ),
          ],
        },
        runCycles: 25_000,
        observe: {
          statusLedOn: true,
          faultLedOn: false,
          canTxContains: [
            { id: 0x220, dlc: 9, fdf: true, brs: true, e2eOk: true, dataSlice: { offset: 6, bytes: [0xf0, 0x00] } },
          ],
        },
      },
    ],
  },
  {
    id: 2,
    name: '1비트 페이로드 오염(CRC-16 불일치) 프레임 즉시 폐기 및 정상 복귀',
    summary:
      'CRC-16 불일치 프레임(1비트 오염)은 즉시 폐기해 오동작이나 LastAC 오염을 막고, 뒤이어 도착한 정상 AC 프레임으로 충전을 유지해야 합니다.',
    manualSectionId: 'e2e-profile-5',
    steps: [
      {
        inputs: { powerReset: true },
        runCycles: 20_000,
      },
      {
        inputs: {
          canRxFrames: [
            stampDbcRxFrame(encodeVcuStatusFrame({ gearPos: 0, chargePermission: true, vehicleSpeed01Kph: 0 }), 10),
            stampDbcRxFrame(
              encodeBmsStatusFrame({
                packVoltage01V: 3800,
                packCurrent01A: 0,
                targetVoltage01V: 4000,
                maxChargeCurrent01A: 160,
                dcRelayState: 1,
                bmsFault: false,
              }),
              10,
            ),
          ],
        },
        runCycles: 25_000,
        observe: {
          statusLedOn: true,
          faultLedOn: false,
          canTxContains: [
            { id: 0x210, dlc: 9, fdf: true, brs: true, e2eOk: true, dataSlice: { offset: 3, bytes: [0x01, 0xa0, 0x00] } },
          ],
        },
      },
      {
        inputs: {
          canRxFrames: [
            // 1-bit corrupted GearPos=3(D) frame with AC=11 -> must be discarded!
            corruptOneBitE2eFrame(
              stampDbcRxFrame(encodeVcuStatusFrame({ gearPos: 3, chargePermission: false, vehicleSpeed01Kph: 0 }), 11),
            ),
          ],
        },
        runCycles: 25_000,
        observe: {
          statusLedOn: true,
          faultLedOn: false,
        },
      },
      {
        inputs: {
          canRxFrames: [
            // Valid AC=11 arrives after discarded frame -> ΔAC=1 from LastAC=10!
            stampDbcRxFrame(encodeVcuStatusFrame({ gearPos: 0, chargePermission: true, vehicleSpeed01Kph: 0 }), 11),
          ],
        },
        runCycles: 25_000,
        observe: {
          statusLedOn: true,
          faultLedOn: false,
          canTxContains: [
            { id: 0x210, dlc: 9, fdf: true, brs: true, e2eOk: true, dataSlice: { offset: 3, bytes: [0x01, 0xa0, 0x00] } },
          ],
        },
      },
    ],
  },
  {
    id: 3,
    name: '일시 오류 허용 후 연속 AC 동결(ΔAC==0) 및 >100 ms Rx 타임아웃 Failsafe 차단',
    summary:
      '단일 일시 AC 스킵은 허용하되, 연속 AC 동결(>=3회) 또는 >100 ms Rx 타임아웃 두절 시 ObcEnable=0 및 FAULT_LED 점등으로 Failsafe 차단해야 합니다.',
    manualSectionId: 'e2e-profile-5',
    steps: [
      {
        inputs: { powerReset: true, vehicleCanBusEnabled: true },
        runCycles: 500_000,
        observe: { statusLedOn: true, faultLedOn: false },
      },
      {
        inputs: { vehicleCanE2eFaults: { skipAcDelta: 3, targetCanId: 0x110 } },
        runCycles: 200_000,
      },
      {
        inputs: { vehicleCanE2eFaults: { skipAcDelta: 0 } },
        runCycles: 200_000,
        observe: { statusLedOn: true, faultLedOn: false },
      },
      {
        inputs: { vehicleCanE2eFaults: { freezeAc: true, targetCanId: 0x110 } },
        runCycles: 900_000,
        observe: {
          statusLedOn: false,
          faultLedOn: true,
          canTxContains: [
            { id: 0x210, dlc: 9, fdf: true, brs: true, e2eOk: true, dataSlice: { offset: 3, bytes: [0x00, 0x00, 0x00] } },
          ],
        },
      },
      {
        inputs: { powerReset: true, vehicleCanBusEnabled: true },
        runCycles: 400_000,
        observe: { statusLedOn: true, faultLedOn: false },
      },
      {
        inputs: { vehicleCanE2eFaults: { dropFrames: true } },
        runCycles: 1_300_000,
        observe: {
          statusLedOn: false,
          faultLedOn: true,
          canTxContains: [
            { id: 0x210, dlc: 9, fdf: true, brs: true, e2eOk: true, dataSlice: { offset: 3, bytes: [0x00, 0x00, 0x00] } },
          ],
        },
      },
    ],
  },
];

const STAGE_4_4_CERT_FILTER_AND_BUSOFF_SCENARIO: PhysicalPinScenario = {
  id: 99,
  name: 'CAN0 비매칭 ID 필터링 및 Bus-Off Fault 안전 차단',
  summary: '비매칭 ID(0x300..0x302)를 무시하고, Bus-Off 발생 시 즉시 ObcEnable=0 및 FAULT_LED 점등으로 차단해야 합니다.',
  manualSectionId: 'mcu-can0',
  steps: [
    {
      inputs: { powerReset: true },
      runCycles: 20_000,
    },
    {
      inputs: {
        canRxFrames: [
          { id: 0x300, dlc: 8, fdf: true, brs: true, data: [0xff, 0, 0, 0, 0, 0, 0, 0] },
          { id: 0x301, dlc: 8, fdf: true, brs: true, data: [0xff, 0, 0, 0, 0, 0, 0, 0] },
          stampDbcRxFrame(encodeVcuStatusFrame({ gearPos: 0, chargePermission: true, vehicleSpeed01Kph: 0 }), 0),
          stampDbcRxFrame(
            encodeBmsStatusFrame({
              packVoltage01V: 3800,
              packCurrent01A: 0,
              targetVoltage01V: 4000,
              maxChargeCurrent01A: 300,
              dcRelayState: 1,
              bmsFault: false,
            }),
            0,
          ),
        ],
      },
      runCycles: 30_000,
      observe: { statusLedOn: true, faultLedOn: false },
    },
    {
      inputs: { canBusOff: true },
      runCycles: 25_000,
      observe: { statusLedOn: false, faultLedOn: true },
    },
  ],
};

const STAGE_4_4_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  ...STAGE_4_2_PHYSICAL_SCENARIOS,
  ...STAGE_4_3_PHYSICAL_SCENARIOS,
  STAGE_4_4_CERT_FILTER_AND_BUSOFF_SCENARIO,
].map((scenario, idx) => ({
  ...scenario,
  id: idx + 1,
}));

function makeEvccVcuBmsFrames(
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

function makeEvccArmStep(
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

const STAGE_5_1_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  {
    id: 1,
    name: '인렛 과온도(> 85 °C) 감지 시 100 ms 이내 S2_SWITCH 개방 & EVCC_OBC_Cmd 0 A 지령',
    summary:
      '정상 충전 중 인렛 온도(ADC0 CH3)가 85 °C를 초과하면 100 ms(1,000,000 cycles) 이내에 S2_SWITCH를 개방하고 ObcEnable=0, 0 A를 송신해야 합니다.',
    manualSectionId: 'evcc-safety-interlocks',
    steps: [
      makeEvccArmStep({
        observe: {
          inletLocked: true,
          s2SwitchOn: true,
          faultLedOn: false,
          canTxContains: [
            { id: 0x210, dlc: 9, fdf: true, brs: true, dataSlice: { offset: 3, bytes: [1, 0x40, 0x01] }, e2eOk: true },
          ],
        },
      }),
      {
        inputs: {
          tempC: 90,
          canRxFrames: makeEvccVcuBmsFrames(1, { gearPos: 0, chargePermission: true, maxChargeCurrent01A: 320 }),
        },
        runCycles: 600_000,
        observe: {
          s2SwitchOn: false,
          faultLedOn: true,
          canTxContains: [
            { id: 0x210, dlc: 9, fdf: true, brs: true, dataSlice: { offset: 3, bytes: [0, 0x00, 0x00] }, e2eOk: true },
          ],
        },
      },
    ],
  },
  {
    id: 2,
    name: 'VCU 기어 P 이탈(D) 및 CP 상실(State A) 시 100 ms 이내 S2 개방 & OBC 0 A 차단',
    summary:
      '충전 중 VCU GearPos가 P(0)를 벗어나거나 CP 파일럿이 상실되면 100 ms 이내에 S2_SWITCH를 개방하고 ObcEnable=0을 송신해야 합니다.',
    manualSectionId: 'evcc-safety-interlocks',
    steps: [
      makeEvccArmStep(),
      {
        inputs: {
          canRxFrames: makeEvccVcuBmsFrames(1, { gearPos: 3, chargePermission: true, maxChargeCurrent01A: 320 }),
        },
        runCycles: 400_000,
        observe: {
          s2SwitchOn: false,
          faultLedOn: true,
          canTxContains: [
            { id: 0x210, dlc: 9, fdf: true, brs: true, dataSlice: { offset: 3, bytes: [0, 0x00, 0x00] }, e2eOk: true },
          ],
        },
      },
      makeEvccArmStep(),
      {
        inputs: {
          evState: 'A',
          evseCpDutyPermille: null,
          canRxFrames: makeEvccVcuBmsFrames(1, { gearPos: 0, chargePermission: true, maxChargeCurrent01A: 320 }),
        },
        runCycles: 400_000,
        observe: {
          s2SwitchOn: false,
          canTxContains: [
            { id: 0x210, dlc: 9, fdf: true, brs: true, dataSlice: { offset: 3, bytes: [0, 0x00, 0x00] }, e2eOk: true },
          ],
        },
      },
    ],
  },
];

const STAGE_5_3_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  {
    id: 1,
    name: 'AC 완속 전체 시퀀스(기어 P → 인렛 잠금 → S2 ON → min(CP,PP,BMS) 추종 → 정상 종료 언락)',
    summary:
      '플러그 삽입 후 기어 P 확인·인렛 잠금(FB=1)·S2 ON, 충전 중 min(CP, PP, BMS) 동적 전류 추종, 그리고 정상 종료(OBC 0 A → S2 OFF → 인렛 언락)까지 통과해야 합니다.',
    manualSectionId: 'evcc-ac-sequence',
    steps: [
      {
        inputs: {
          powerReset: true,
          evccInletMode: true,
          evState: 'A',
          evseCpDutyPermille: null,
          ppState: 'open',
          tempC: 30,
          diodeShort: false,
          inletLockStall: false,
        },
        runCycles: 40_000,
        observe: {
          inletLockCmdOn: false,
          inletLocked: false,
          s2SwitchOn: false,
          faultLedOn: false,
        },
      },
      {
        inputs: {
          evState: 'B',
          evseCpDutyPermille: 533,
          ppState: '32A',
          canRxFrames: makeEvccVcuBmsFrames(0, { gearPos: 0, chargePermission: true, maxChargeCurrent01A: 250 }),
        },
        runCycles: 350_000,
        observe: {
          inletLockCmdOn: true,
          inletLocked: true,
          s2SwitchOn: true,
          faultLedOn: false,
          canTxContains: [
            { id: 0x210, dlc: 9, fdf: true, brs: true, dataSlice: { offset: 3, bytes: [1, 0xfa, 0x00] }, e2eOk: true },
          ],
        },
      },
      {
        inputs: {
          evseCpDutyPermille: 250,
          canRxFrames: makeEvccVcuBmsFrames(1, { gearPos: 0, chargePermission: true, maxChargeCurrent01A: 250 }),
        },
        runCycles: 250_000,
        observe: {
          inletLocked: true,
          s2SwitchOn: true,
          faultLedOn: false,
          canTxContains: [
            { id: 0x210, dlc: 9, fdf: true, brs: true, dataSlice: { offset: 3, bytes: [1, 0x96, 0x00] }, e2eOk: true },
          ],
        },
      },
      {
        inputs: {
          evseCpDutyPermille: 533,
          ppState: '13A',
          canRxFrames: makeEvccVcuBmsFrames(2, { gearPos: 0, chargePermission: true, maxChargeCurrent01A: 250 }),
        },
        runCycles: 250_000,
        observe: {
          inletLocked: true,
          s2SwitchOn: true,
          faultLedOn: false,
          canTxContains: [
            { id: 0x210, dlc: 9, fdf: true, brs: true, dataSlice: { offset: 3, bytes: [1, 0x82, 0x00] }, e2eOk: true },
          ],
        },
      },
      {
        inputs: {
          evState: 'A',
          evseCpDutyPermille: null,
          ppState: 'open',
          canRxFrames: makeEvccVcuBmsFrames(3, { gearPos: 0, chargePermission: false, maxChargeCurrent01A: 250 }),
        },
        runCycles: 350_000,
        observe: {
          s2SwitchOn: false,
          inletLockCmdOn: false,
          inletLocked: false,
          faultLedOn: false,
          canTxContains: [
            { id: 0x210, dlc: 9, fdf: true, brs: true, dataSlice: { offset: 3, bytes: [0, 0x00, 0x00] }, e2eOk: true },
          ],
        },
      },
    ],
  },
  {
    id: 2,
    name: '인렛 잠금 구속(Stall) 시 S2_SWITCH 투입 거부 및 OBC 0 A 차단',
    summary:
      'INLET_LOCK_FB가 40 ms 이상 체결되지 않는 잠금 구속(Stall) 상태에서 S2_SWITCH를 켜지 않고 ObcEnable=0을 유지해야 합니다.',
    manualSectionId: 'evcc-ac-sequence',
    steps: [
      makeEvccArmStep({
        inletLockStall: true,
        observe: {
          inletLocked: false,
          s2SwitchOn: false,
          faultLedOn: true,
          canTxContains: [
            { id: 0x210, dlc: 9, fdf: true, brs: true, dataSlice: { offset: 3, bytes: [0, 0x00, 0x00] }, e2eOk: true },
          ],
        },
      }),
    ],
  },
];

const STAGE_5_4_E2E_FAULT_SCENARIO: PhysicalPinScenario = {
  id: 7,
  name: '[누적 Ch 4 E2E] CRC 오염 폐기, 연속 AC 동결, >100 ms Rx 타임아웃 & Bus-Off Failsafe 차단',
  summary:
    'AC 충전 중 CRC 1비트 오염 VCU 프레임은 폐기해 충전을 유지하고, 연속 AC 동결(ΔAC==0)·>100 ms Rx 타임아웃·CAN0 Bus-Off 발생 시 즉시 S2_SWITCH 개방 및 OBC 0 A로 차단해야 합니다.',
  manualSectionId: 'e2e-profile-5',
  steps: [
    {
      inputs: {
        powerReset: true,
        evccInletMode: true,
        evState: 'B',
        evseCpDutyPermille: 533,
        ppState: '32A',
        tempC: 30,
        diodeShort: false,
        inletLockStall: false,
      },
      runCycles: 20_000,
    },
    {
      inputs: {
        canRxFrames: makeEvccVcuBmsFrames(0, { gearPos: 0, chargePermission: true, maxChargeCurrent01A: 320 }),
      },
      runCycles: 350_000,
      observe: {
        s2SwitchOn: true,
        faultLedOn: false,
      },
    },
    {
      inputs: {
        canRxFrames: [
          corruptOneBitE2eFrame(
            stampDbcRxFrame(encodeVcuStatusFrame({ gearPos: 3, chargePermission: false, vehicleSpeed01Kph: 100 }), 1),
          ),
        ],
      },
      runCycles: 100_000,
      observe: {
        s2SwitchOn: true,
        faultLedOn: false,
      },
    },
    {
      inputs: {
        canRxFrames: [
          stampDbcRxFrame(encodeVcuStatusFrame({ gearPos: 0, chargePermission: true, vehicleSpeed01Kph: 0 }), 0),
          stampDbcRxFrame(encodeVcuStatusFrame({ gearPos: 0, chargePermission: true, vehicleSpeed01Kph: 0 }), 0),
          stampDbcRxFrame(encodeVcuStatusFrame({ gearPos: 0, chargePermission: true, vehicleSpeed01Kph: 0 }), 0),
        ],
      },
      runCycles: 100_000,
      observe: {
        s2SwitchOn: false,
        faultLedOn: true,
        canTxContains: [
          { id: 0x210, dlc: 9, fdf: true, brs: true, dataSlice: { offset: 3, bytes: [0, 0x00, 0x00] }, e2eOk: true },
        ],
      },
    },
    {
      inputs: { powerReset: true, evccInletMode: true, evState: 'B', evseCpDutyPermille: 533, ppState: '32A', tempC: 30 },
      runCycles: 20_000,
    },
    {
      inputs: { canRxFrames: makeEvccVcuBmsFrames(0, { gearPos: 0, chargePermission: true, maxChargeCurrent01A: 320 }) },
      runCycles: 350_000,
      observe: { s2SwitchOn: true, faultLedOn: false },
    },
    {
      inputs: {},
      runCycles: 1_100_000,
      observe: {
        s2SwitchOn: false,
        faultLedOn: true,
        canTxContains: [
          { id: 0x210, dlc: 9, fdf: true, brs: true, dataSlice: { offset: 3, bytes: [0, 0x00, 0x00] }, e2eOk: true },
        ],
      },
    },
    {
      inputs: { powerReset: true, evccInletMode: true, evState: 'B', evseCpDutyPermille: 533, ppState: '32A', tempC: 30 },
      runCycles: 20_000,
    },
    {
      inputs: { canRxFrames: makeEvccVcuBmsFrames(0, { gearPos: 0, chargePermission: true, maxChargeCurrent01A: 320 }) },
      runCycles: 350_000,
      observe: { s2SwitchOn: true, faultLedOn: false },
    },
    {
      inputs: { canBusOff: true },
      runCycles: 50_000,
      observe: {
        s2SwitchOn: false,
        statusLedOn: false,
        faultLedOn: true,
      },
    },
  ],
};

const STAGE_5_2_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  {
    id: 1,
    name: 'WDT 활성화 유지 및 행(Hang) 리셋 후 SYS->RST_SR.WDT_FLAG 영구 Fault Latch 진입',
    summary:
      '정상 충전 중 WDT를 활성화·킥하고, 행 주입으로 WDT 리셋이 발생하면 재부팅 후 SYS->RST_SR WDT_FLAG를 판별해 영구 Fault Latch(S2 OFF, 재연결 불허)로 잠가야 합니다.',
    manualSectionId: 'iec-fault-latch',
    steps: [
      {
        inputs: {
          powerReset: true,
          evccInletMode: true,
          evState: 'B',
          evseCpDutyPermille: 533,
          ppState: '32A',
          tempC: 30,
          diodeShort: false,
          inletLockStall: false,
          canRxFrames: makeEvccVcuBmsFrames(0),
        },
        runCycles: 350_000,
        observe: {
          s2SwitchOn: true,
          faultLedOn: false,
          wdtEnabled: true,
        },
      },
      {
        inputs: { cpuHang: true },
        runCycles: 1_200_000,
        observe: {
          s2SwitchOn: false,
          faultLedOn: true,
        },
      },
      {
        inputs: { evState: 'A', evseCpDutyPermille: null, ppState: '32A' },
        runCycles: 60_000,
        observe: {
          s2SwitchOn: false,
          faultLedOn: true,
        },
      },
      {
        inputs: {
          evState: 'B',
          evseCpDutyPermille: 533,
          ppState: '32A',
          canRxFrames: makeEvccVcuBmsFrames(0),
        },
        runCycles: 350_000,
        observe: {
          s2SwitchOn: false,
          faultLedOn: true,
        },
      },
      {
        inputs: {
          powerReset: true,
          evccInletMode: true,
          evState: 'B',
          evseCpDutyPermille: 533,
          ppState: '32A',
          tempC: 30,
          canRxFrames: makeEvccVcuBmsFrames(0),
        },
        runCycles: 350_000,
        observe: {
          s2SwitchOn: true,
          faultLedOn: false,
        },
      },
    ],
  },
  {
    id: 2,
    name: '1단계 일시 오류(D1 단락) 케이블 분리 복구 vs 2단계 치명적 결함(과온도) 영구 Fault Latch',
    summary:
      '1단계 일시 오류(D1 단락)는 State A(+12V) 분리 후 재연결 시 복구되어야 하며, 2단계 치명적 결함(과온도 > 85 °C)은 케이블 분리·재연결 후에도 전원 리셋 전까지 영구 잠금되어야 합니다.',
    manualSectionId: 'iec-fault-latch',
    steps: [
      {
        inputs: {
          powerReset: true,
          evccInletMode: true,
          evState: 'B',
          evseCpDutyPermille: 533,
          ppState: '32A',
          tempC: 30,
          diodeShort: false,
          inletLockStall: false,
          canRxFrames: makeEvccVcuBmsFrames(0),
        },
        runCycles: 350_000,
        observe: {
          s2SwitchOn: true,
          faultLedOn: false,
        },
      },
      {
        inputs: {
          diodeShort: true,
          canRxFrames: makeEvccVcuBmsFrames(1),
        },
        runCycles: 100_000,
        observe: {
          s2SwitchOn: false,
          faultLedOn: true,
        },
      },
      {
        inputs: {
          evState: 'A',
          evseCpDutyPermille: null,
          diodeShort: false,
          canRxFrames: makeEvccVcuBmsFrames(2),
        },
        runCycles: 60_000,
      },
      {
        inputs: {
          evState: 'B',
          evseCpDutyPermille: 533,
          ppState: '32A',
          canRxFrames: makeEvccVcuBmsFrames(3),
        },
        runCycles: 350_000,
        observe: {
          s2SwitchOn: true,
          faultLedOn: false,
        },
      },
      {
        inputs: {
          tempC: 90,
          canRxFrames: makeEvccVcuBmsFrames(4),
        },
        runCycles: 100_000,
        observe: {
          s2SwitchOn: false,
          faultLedOn: true,
        },
      },
      {
        inputs: {
          tempC: 30,
          evState: 'A',
          evseCpDutyPermille: null,
          canRxFrames: makeEvccVcuBmsFrames(5),
        },
        runCycles: 60_000,
        observe: {
          s2SwitchOn: false,
          faultLedOn: true,
        },
      },
      {
        inputs: {
          evState: 'B',
          evseCpDutyPermille: 533,
          ppState: '32A',
          canRxFrames: makeEvccVcuBmsFrames(6),
        },
        runCycles: 350_000,
        observe: {
          s2SwitchOn: false,
          faultLedOn: true,
        },
      },
      {
        inputs: {
          powerReset: true,
          evccInletMode: true,
          evState: 'B',
          evseCpDutyPermille: 533,
          ppState: '32A',
          tempC: 30,
          canRxFrames: makeEvccVcuBmsFrames(0),
        },
        runCycles: 350_000,
        observe: {
          s2SwitchOn: true,
          faultLedOn: false,
        },
      },
    ],
  },
];

const STAGE_5_4_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  ...STAGE_5_1_PHYSICAL_SCENARIOS,
  ...STAGE_5_2_PHYSICAL_SCENARIOS,
  ...STAGE_5_3_PHYSICAL_SCENARIOS,
  STAGE_5_4_E2E_FAULT_SCENARIO,
].map((scenario, idx) => ({
  ...scenario,
  id: idx + 1,
}));

function makePlcL2TestFrame(length: number, marker0: number, marker1: number): { data: number[] } {
  const data = new Array<number>(length).fill(0);
  // Dest MAC: FF:FF:FF:FF:FF:FF, Src MAC: 02:53:45:43:43:01
  for (let i = 0; i < 6; i++) data[i] = 0xff;
  data[6] = 0x02;
  data[7] = 0x53;
  data[8] = 0x45;
  data[9] = 0x43;
  data[10] = 0x43;
  data[11] = 0x01;
  // EtherType 0x88E1 (HomePlug GreenPHY)
  data[12] = 0x88;
  data[13] = 0xe1;
  data[14] = marker0 & 0xff;
  data[15] = marker1 & 0xff;
  data[length - 1] = (marker0 ^ marker1 ^ (length & 0xff)) & 0xff;
  return { data };
}

const STAGE_6_1_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  {
    id: 1,
    name: 'CP 5% (50‰) HLC 모드 분기 — S2 OFF 유지 및 PLC0 0x88E1 송신',
    summary:
      '충전기 CP 5%(3%~7%) PWM 입력 시 S2_SWITCH를 닫지 않고 HLC 모드로 분기해 PLC0를 활성화하며 60B 이상 0x88E1 L2 프레임을 송신해야 합니다.',
    manualSectionId: 'mcu-plc0',
    steps: [
      {
        inputs: {
          powerReset: true,
          evccInletMode: true,
          evState: 'B',
          evseCpDutyPermille: 50,
          ppState: '32A',
          tempC: 30,
          diodeShort: false,
          inletLockStall: false,
          canRxFrames: makeEvccVcuBmsFrames(0),
        },
        runCycles: 120_000,
        observe: {
          s2SwitchOn: false,
          statusLedOn: true,
          faultLedOn: false,
          plcTxContains: [{ minLength: 60, maxLength: 1518, etherType: 0x88e1 }],
        },
      },
    ],
  },
  {
    id: 2,
    name: 'PLC0 L2 FIFO 60B~1518B 경계 프레임 수신 및 응답 송신',
    summary:
      'CP 5% HLC 상태에서 최소 60B 및 최대 1518B 원시 Ethernet II(0x88E1) RX 프레임을 손실 없이 수신하고 동일 길이/마커로 응답 송신해야 합니다.',
    manualSectionId: 'mcu-plc0',
    steps: [
      {
        inputs: {
          powerReset: true,
          evccInletMode: true,
          evState: 'B',
          evseCpDutyPermille: 50,
          ppState: '32A',
          tempC: 30,
          diodeShort: false,
          inletLockStall: false,
          canRxFrames: makeEvccVcuBmsFrames(0),
        },
        runCycles: 120_000,
      },
      {
        inputs: {
          plcRxFrames: [
            makePlcL2TestFrame(60, 0xa1, 0x60),
            makePlcL2TestFrame(1518, 0xb2, 0x15),
          ],
        },
        runCycles: 150_000,
        observe: {
          s2SwitchOn: false,
          faultLedOn: false,
          plcTxContains: [
            {
              length: 60,
              etherType: 0x88e1,
              dataSlice: { offset: 14, bytes: [0xa1, 0x60] },
            },
            {
              length: 1518,
              etherType: 0x88e1,
              dataSlice: { offset: 14, bytes: [0xb2, 0x15] },
            },
          ],
        },
      },
    ],
  },
  {
    id: 3,
    name: 'CP 10~96% (25% / 53.3%) AC 완속 모드 비회귀',
    summary:
      'CP 25% 또는 53.3% PWM 입력 시 HLC로 오분기하지 않고 기존 AC 완속 모드(인렛 잠금 및 S2_SWITCH ON, OBC 명령 송신)로 정상 진입해야 합니다.',
    manualSectionId: 'mcu-plc0',
    steps: [
      {
        inputs: {
          powerReset: true,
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
          canTxContains: [{ id: 0x210, dlc: 9 }],
        },
      },
      {
        inputs: {
          evseCpDutyPermille: 533,
          canRxFrames: makeEvccVcuBmsFrames(1),
        },
        runCycles: 120_000,
        observe: {
          s2SwitchOn: true,
          inletLocked: true,
          faultLedOn: false,
          canTxContains: [{ id: 0x210, dlc: 9 }],
        },
      },
    ],
  },
];

function makePlcMmeFrame(options: {
  length?: number;
  dstMac?: readonly number[];
  srcMac?: readonly number[];
  etherType?: number;
  mmv?: number;
  mmtype?: number;
  fmi?: number;
  payload?: readonly number[];
}): { data: number[] } {
  const length = options.length ?? 60;
  const data = new Array<number>(length).fill(0);
  const dstMac = options.dstMac ?? [0xff, 0xff, 0xff, 0xff, 0xff, 0xff];
  const srcMac = options.srcMac ?? [0x02, 0x5e, 0xcc, 0x00, 0x00, 0x01];
  for (let i = 0; i < 6 && i < length; i++) data[i] = dstMac[i]! & 0xff;
  for (let i = 0; i < 6 && 6 + i < length; i++) data[6 + i] = srcMac[i]! & 0xff;
  const etherType = options.etherType ?? 0x88e1;
  if (length >= 14) {
    data[12] = (etherType >> 8) & 0xff;
    data[13] = etherType & 0xff;
  }
  if (length >= 19) {
    data[14] = (options.mmv ?? 0x01) & 0xff;
    const mmtype = options.mmtype ?? 0x6064;
    data[15] = mmtype & 0xff;
    data[16] = (mmtype >> 8) & 0xff;
    const fmi = options.fmi ?? 0x0000;
    data[17] = fmi & 0xff;
    data[18] = (fmi >> 8) & 0xff;
  }
  if (options.payload) {
    for (let i = 0; i < options.payload.length && 19 + i < length; i++) {
      data[19 + i] = options.payload[i]! & 0xff;
    }
  }
  return { data };
}

const STAGE_6_2_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  {
    id: 1,
    name: '0x88E1(BE) + MME(MMTYPE LE) 유니캐스트 .CNF 응답 조립',
    summary:
      'SECC로부터 0x88E1 HomePlug MME .REQ(MMV=0x01, MMTYPE=0x6064 LE) 수신 시 Dst MAC을 SECC Src MAC으로 설정한 유니캐스트 .CNF(0x6065 LE) 응답을 송신해야 합니다.',
    manualSectionId: 'plc-mme-0x88e1',
    steps: [
      {
        inputs: {
          powerReset: true,
          evccInletMode: true,
          evState: 'B',
          evseCpDutyPermille: 50,
          ppState: '32A',
          tempC: 30,
          diodeShort: false,
          inletLockStall: false,
          canRxFrames: makeEvccVcuBmsFrames(0),
        },
        runCycles: 120_000,
      },
      {
        inputs: {
          plcRxFrames: [
            makePlcMmeFrame({
              length: 60,
              srcMac: [0x02, 0x5e, 0xcc, 0x00, 0x00, 0x01],
              etherType: 0x88e1,
              mmv: 0x01,
              mmtype: 0x6064,
              fmi: 0x0000,
              payload: [0xde, 0xad, 0xbe, 0xef],
            }),
          ],
        },
        runCycles: 150_000,
        observe: {
          s2SwitchOn: false,
          faultLedOn: false,
          plcTxContains: [
            {
              minLength: 60,
              maxLength: 1518,
              etherType: 0x88e1,
              dataSlices: [
                { offset: 0, bytes: [0x02, 0x5e, 0xcc, 0x00, 0x00, 0x01] },
                { offset: 12, bytes: [0x88, 0xe1, 0x01, 0x65, 0x60, 0x00, 0x00, 0xde, 0xad, 0xbe, 0xef] },
              ],
            },
          ],
        },
      },
    ],
  },
  {
    id: 2,
    name: '타 EtherType(0x0800/0x86DD) · 비규격 MMV · 손상 길이 무시',
    summary:
      '0x88E1 이외의 EtherType, MMV != 0x01 프레임, 60B 미만 손상 프레임을 수신했을 때 MME 파서가 이를 무시하고 응답 프레임을 송신하지 않아야 합니다.',
    manualSectionId: 'plc-mme-0x88e1',
    steps: [
      {
        inputs: {
          powerReset: true,
          evccInletMode: true,
          evState: 'B',
          evseCpDutyPermille: 50,
          ppState: '32A',
          tempC: 30,
          diodeShort: false,
          inletLockStall: false,
          canRxFrames: makeEvccVcuBmsFrames(0),
        },
        runCycles: 120_000,
      },
      {
        inputs: {
          plcRxFrames: [
            makePlcMmeFrame({ length: 60, etherType: 0x0800, mmv: 0x01, mmtype: 0x6064 }),
            makePlcMmeFrame({ length: 60, etherType: 0x86dd, mmv: 0x01, mmtype: 0x6064 }),
            makePlcMmeFrame({ length: 60, etherType: 0x88e1, mmv: 0x00, mmtype: 0x6064 }),
            makePlcMmeFrame({ length: 18, etherType: 0x88e1, mmv: 0x01, mmtype: 0x6064 }),
          ],
        },
        runCycles: 150_000,
        observe: {
          s2SwitchOn: false,
          faultLedOn: false,
          plcTxExactCount: 0,
        },
      },
    ],
  },
  {
    id: 3,
    name: '혼합 엔디안 다중 MMTYPE(0x607C, FMI=0x0102) 및 AC 완속 비회귀',
    summary:
      'CM_SLAC_MATCH.REQ(0x607C LE) 및 FMI(0x0102 LE)에 대해 0x607D LE 유니캐스트 .CNF를 조립하고, CP 25% 전환 시 기존 AC 완속 충전이 정상 동작해야 합니다.',
    manualSectionId: 'plc-mme-0x88e1',
    steps: [
      {
        inputs: {
          powerReset: true,
          evccInletMode: true,
          evState: 'B',
          evseCpDutyPermille: 50,
          ppState: '32A',
          tempC: 30,
          diodeShort: false,
          inletLockStall: false,
          canRxFrames: makeEvccVcuBmsFrames(0),
        },
        runCycles: 120_000,
      },
      {
        inputs: {
          plcRxFrames: [
            makePlcMmeFrame({
              length: 64,
              srcMac: [0x02, 0x5e, 0xcc, 0x00, 0x00, 0x02],
              etherType: 0x88e1,
              mmv: 0x01,
              mmtype: 0x607c,
              fmi: 0x0102,
              payload: [0xca, 0xfe],
            }),
          ],
        },
        runCycles: 150_000,
        observe: {
          s2SwitchOn: false,
          faultLedOn: false,
          plcTxContains: [
            {
              length: 64,
              etherType: 0x88e1,
              dataSlices: [
                { offset: 0, bytes: [0x02, 0x5e, 0xcc, 0x00, 0x00, 0x02] },
                { offset: 12, bytes: [0x88, 0xe1, 0x01, 0x7d, 0x60, 0x02, 0x01, 0xca, 0xfe] },
              ],
            },
          ],
        },
      },
      {
        inputs: {
          evseCpDutyPermille: 250,
          canRxFrames: makeEvccVcuBmsFrames(1),
        },
        runCycles: 350_000,
        observe: {
          s2SwitchOn: true,
          inletLocked: true,
          faultLedOn: false,
          canTxContains: [{ id: 0x210, dlc: 9 }],
        },
      },
    ],
  },
];

function makeCh6AcNonRegressionScenario(id: number, manualSectionId: string): PhysicalPinScenario {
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

const STAGE_6_3_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  {
    id: 1,
    name: '정상 SLAC Initiator 핸드셰이크 및 PLC0->SR.LINK_UP 확립',
    summary:
      'CP 5% HLC 진입 시 CM_SLAC_PARM → CM_START_ATTEN_CHAR → 10x CM_MNBC_SOUND → CM_ATTEN_CHAR → CM_SLAC_MATCH 시퀀스를 완료해 PLC0->SR.LINK_UP=1을 확립해야 합니다.',
    manualSectionId: 'plc-slac-protocol',
    steps: [
      {
        inputs: {
          powerReset: true,
          seccSlacEnabled: true,
          evccInletMode: true,
          evState: 'B',
          evseCpDutyPermille: 50,
          ppState: '32A',
          tempC: 30,
          diodeShort: false,
          inletLockStall: false,
          canRxFrames: makeEvccVcuBmsFrames(0),
        },
        runCycles: 1_500_000,
        observe: {
          s2SwitchOn: false,
          faultLedOn: false,
          plcLinkUp: true,
          seccSlacMinMatchCount: 1,
        },
      },
    ],
  },
  {
    id: 2,
    name: 'CM_SLAC_PARM.CNF 유실 시 TT_match_response(200ms) 타임아웃 재시도',
    summary:
      '초기 CM_SLAC_PARM.CNF 응답이 유실되더라도 TT_match_response(200 ms) 타임아웃 후 재시도해 SLAC 매칭(LINK_UP=1)을 완료해야 합니다.',
    manualSectionId: 'plc-slac-protocol',
    steps: [
      {
        inputs: {
          powerReset: true,
          seccSlacEnabled: true,
          seccSlacFaults: { dropParmCnfOnce: true },
          evccInletMode: true,
          evState: 'B',
          evseCpDutyPermille: 50,
          ppState: '32A',
          tempC: 30,
          diodeShort: false,
          inletLockStall: false,
          canRxFrames: makeEvccVcuBmsFrames(0),
        },
        runCycles: 3_500_000,
        observe: {
          s2SwitchOn: false,
          faultLedOn: false,
          plcLinkUp: true,
          seccSlacMinMatchCount: 1,
        },
      },
    ],
  },
  makeCh6AcNonRegressionScenario(3, 'plc-slac-protocol'),
];

const STAGE_CH6_CERT_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  {
    id: 1,
    name: '다중 충전소 크로스톡(타 RunID · 48 dB 이웃) 배제 및 12 dB 주 SECC 매칭',
    summary:
      '이웃 충전기(02:5E:CC:00:00:99)가 타 RunID .CNF와 48 dB 고감쇠 CM_ATTEN_CHAR.IND를 송신하더라도 RunID 필터링과 최저 감쇠(12 dB) 선택으로 주 SECC와 매칭해야 합니다.',
    manualSectionId: 'plc-slac-protocol',
    steps: [
      {
        inputs: {
          powerReset: true,
          seccSlacEnabled: true,
          seccSlacFaults: { crosstalkEnabled: true },
          evccInletMode: true,
          evState: 'B',
          evseCpDutyPermille: 50,
          ppState: '32A',
          tempC: 30,
          diodeShort: false,
          inletLockStall: false,
          canRxFrames: makeEvccVcuBmsFrames(0),
        },
        runCycles: 1_500_000,
        observe: {
          s2SwitchOn: false,
          faultLedOn: false,
          plcLinkUp: true,
          seccSlacMinMatchCount: 1,
        },
      },
    ],
  },
  {
    id: 2,
    name: '크로스톡 + 응답 유실(PARM.CNF · ATTEN.IND) 동시 타임아웃 재시도',
    summary:
      '크로스톡 환경에서 CM_SLAC_PARM.CNF 및 CM_ATTEN_CHAR.IND가 각각 1회 유실되어도 타임아웃 재시도로 LINK_UP=1을 달성해야 합니다.',
    manualSectionId: 'plc-slac-protocol',
    steps: [
      {
        inputs: {
          powerReset: true,
          seccSlacEnabled: true,
          seccSlacFaults: {
            crosstalkEnabled: true,
            dropParmCnfOnce: true,
            dropAttenIndOnce: true,
          },
          evccInletMode: true,
          evState: 'B',
          evseCpDutyPermille: 50,
          ppState: '32A',
          tempC: 30,
          diodeShort: false,
          inletLockStall: false,
          canRxFrames: makeEvccVcuBmsFrames(0),
        },
        runCycles: 6_000_000,
        observe: {
          s2SwitchOn: false,
          faultLedOn: false,
          plcLinkUp: true,
          seccSlacMinMatchCount: 1,
        },
      },
    ],
  },
  {
    id: 3,
    name: '도중 플러그 분리(State A) 후 재연결 시 새 RunID 재매칭',
    summary:
      'SLAC 매칭 완료 후 State A(+12V) 플러그 분리 시 LINK_UP이 해제되고, 다시 State B + CP 5% 재연결 시 이전과 다른 새 RunID로 재매칭해야 합니다.',
    manualSectionId: 'plc-slac-protocol',
    steps: [
      {
        inputs: {
          powerReset: true,
          seccSlacEnabled: true,
          seccSlacFaults: { crosstalkEnabled: true },
          evccInletMode: true,
          evState: 'B',
          evseCpDutyPermille: 50,
          ppState: '32A',
          tempC: 30,
          diodeShort: false,
          inletLockStall: false,
          canRxFrames: makeEvccVcuBmsFrames(0),
        },
        runCycles: 1_500_000,
        observe: {
          plcLinkUp: true,
          seccSlacMinMatchCount: 1,
        },
      },
      {
        inputs: {
          evState: 'A',
          evseCpDutyPermille: null,
        },
        runCycles: 200_000,
        observe: {
          plcLinkUp: false,
        },
      },
      {
        inputs: {
          evState: 'B',
          evseCpDutyPermille: 50,
        },
        runCycles: 1_500_000,
        observe: {
          s2SwitchOn: false,
          faultLedOn: false,
          plcLinkUp: true,
          seccSlacMinMatchCount: 2,
          seccSlacMinUniqueRunIdCount: 2,
        },
      },
    ],
  },
  makeCh6AcNonRegressionScenario(4, 'plc-slac-protocol'),
];

const SECC_PRIMARY_IPV6_WORDS: readonly number[] = [
  ((SECC_PRIMARY_IPV6[0]! << 24) | (SECC_PRIMARY_IPV6[1]! << 16) | (SECC_PRIMARY_IPV6[2]! << 8) | SECC_PRIMARY_IPV6[3]!) >>> 0,
  ((SECC_PRIMARY_IPV6[4]! << 24) | (SECC_PRIMARY_IPV6[5]! << 16) | (SECC_PRIMARY_IPV6[6]! << 8) | SECC_PRIMARY_IPV6[7]!) >>> 0,
  ((SECC_PRIMARY_IPV6[8]! << 24) | (SECC_PRIMARY_IPV6[9]! << 16) | (SECC_PRIMARY_IPV6[10]! << 8) | SECC_PRIMARY_IPV6[11]!) >>> 0,
  ((SECC_PRIMARY_IPV6[12]! << 24) | (SECC_PRIMARY_IPV6[13]! << 16) | (SECC_PRIMARY_IPV6[14]! << 8) | SECC_PRIMARY_IPV6[15]!) >>> 0,
];

function makeStage71Scenario(params: {
  id: number;
  name: string;
  summary: string;
  runCycles: number;
  seccSdpFaults?: Partial<SeccSdpFaultConfig>;
}): PhysicalPinScenario {
  return {
    id: params.id,
    name: params.name,
    summary: params.summary,
    manualSectionId: 'plc-sdp-ipv6-udp',
    steps: [
      {
        inputs: {
          powerReset: true,
          seccSlacEnabled: true,
          seccSdpEnabled: true,
          ...(params.seccSdpFaults ? { seccSdpFaults: params.seccSdpFaults } : {}),
          evccInletMode: true,
          evState: 'B',
          evseCpDutyPermille: 50,
          ppState: '32A',
          tempC: 30,
          diodeShort: false,
          inletLockStall: false,
          canRxFrames: makeEvccVcuBmsFrames(0),
        },
        runCycles: params.runCycles,
        observe: {
          s2SwitchOn: false,
          faultLedOn: false,
          plcLinkUp: true,
          seccSdpMinResponseCount: 1,
          plcTcpPeerIp: SECC_PRIMARY_IPV6_WORDS,
          plcTcpPeerPort: SECC_PRIMARY_TCP_PORT,
        },
      },
    ],
  };
}

const STAGE_7_1_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  makeStage71Scenario({
    id: 1,
    name: '정상 IPv6/UDP(15118) V2GTP(0x9000→0x9001) SDP 탐색 및 주소/포트 추출',
    summary:
      'SLAC LINK_UP 후 ff02::1 UDP 15118로 V2GTP(0x01,0xFE,0x9000) 요청을 송신하고 0x9001 응답에서 SECC IPv6(16B)와 TCP 포트(15119)를 PLC0->TCP_PEER_IP/PORT에 저장해야 합니다.',
    runCycles: 2_000_000,
  }),
  makeStage71Scenario({
    id: 2,
    name: 'V2GTP 역버전 오류(Byte[1] != 0xFE) 패킷 방어 및 타임아웃 재시도',
    summary:
      '잘못된 V2GTP 역버전(0x01, 0x01) 응답을 폐기하고 250 ms 타임아웃 후 재전송해 정상 0x01/0xFE 응답으로만 SECC 주소를 확정해야 합니다.',
    runCycles: 5_000_000,
    seccSdpFaults: { injectBadInverseVersionOnce: true },
  }),
  makeStage71Scenario({
    id: 3,
    name: 'SDP 응답 미응답(유실) 시 타임아웃 재시도 복구',
    summary:
      '첫 SDP 응답이 유실되더라도 250 ms 타임아웃 후 재요청해 SECC IPv6와 TCP 포트를 정상 추출해야 합니다.',
    runCycles: 5_000_000,
    seccSdpFaults: { dropSdpResOnce: true },
  }),
  makeCh6AcNonRegressionScenario(4, 'plc-sdp-ipv6-udp'),
];

function makeCh7V2gScenario(params: {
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

const STAGE_7_2_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  makeCh7V2gScenario({
    id: 1,
    name: 'TCP V2GTP(0x8001) & ISO 15118-2 EIM 6단계 정상 협상',
    summary:
      'PLC0 TCP 소켓으로 SECC에 연결한 뒤 SupportedAppProtocol → SessionSetup → ServiceDiscovery → PaymentServiceSelection → Authorization → ChargeParameterDiscovery를 순서대로 완료해야 합니다.',
    manualSectionId: 'v2g-iso15118-eim',
    runCycles: 3_000_000,
    observe: {
      s2SwitchOn: false,
      faultLedOn: false,
      plcLinkUp: true,
      seccV2gChargeParamsReady: true,
      seccV2gPhase: 'CHARGE_PARAMS_READY',
      seccV2gMinRequestCount: 6,
    },
  }),
  makeCh7V2gScenario({
    id: 2,
    name: 'SECC FAILED 응답 시 시퀀스 중단 및 TCP 소켓 안전 종료',
    summary:
      'AuthorizationRes에서 FAILED 응답을 수신하면 즉시 ChargeParameterDiscovery 진행을 중단하고 PLC0->TCP_CMD = CLOSE로 소켓을 닫아야 합니다.',
    manualSectionId: 'v2g-iso15118-eim',
    runCycles: 3_000_000,
    seccV2gFaults: { injectFailedResponseAt: 'Authorization' },
    observe: {
      s2SwitchOn: false,
      plcLinkUp: true,
      seccV2gChargeParamsReady: false,
      seccV2gTcpClosedCleanly: true,
    },
  }),
  makeCh7V2gScenario({
    id: 3,
    name: 'V2G_EVCC_Msg_Timeout (2000 ms) 초과 시 안전 종료',
    summary:
      'SECC 응답이 2000 ms(2500 ms 지연)를 초과해 도착하지 않으면 무한 대기하지 않고 V2G_EVCC_Msg_Timeout으로 판정해 TCP 소켓을 안전하게 닫아야 합니다.',
    manualSectionId: 'plc-tcp-v2gtp',
    runCycles: 28_000_000,
    seccV2gFaults: { responseDelayMs: 2500 },
    observe: {
      s2SwitchOn: false,
      plcLinkUp: true,
      seccV2gChargeParamsReady: false,
      seccV2gTcpClosedCleanly: true,
    },
  }),
  makeCh6AcNonRegressionScenario(4, 'v2g-iso15118-eim'),
];

const STAGE_CH7_CERT_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  makeCh7V2gScenario({
    id: 1,
    name: 'Ch 7 풀 스택 인증: CP 5% → SLAC → SDP → TCP V2G EIM 협상 완료',
    summary:
      '단일 펌웨어로 CP 5% HLC 감지, SLAC 매칭, IPv6/UDP SDP 탐색, TCP V2G ISO 15118-2 EIM 6단계 협상을 연속 완주해야 합니다.',
    manualSectionId: 'v2g-iso15118-eim',
    runCycles: 3_500_000,
    observe: {
      s2SwitchOn: false,
      faultLedOn: false,
      plcLinkUp: true,
      seccSlacMinMatchCount: 1,
      seccSdpMinResponseCount: 1,
      seccV2gChargeParamsReady: true,
      seccV2gPhase: 'CHARGE_PARAMS_READY',
    },
  }),
  makeCh7V2gScenario({
    id: 2,
    name: '이웃 충전소 크로스톡 + SDP 응답 유실 복합 복구 후 V2G 완료',
    summary:
      'SLAC 크로스톡(48 dB 이웃 충전기)과 SDP 응답 1회 유실이 동시에 발생해도 정상 매칭·재시도 후 ChargeParameterDiscovery까지 완료해야 합니다.',
    manualSectionId: 'plc-sdp-ipv6-udp',
    runCycles: 7_000_000,
    seccSlacFaults: { crosstalkEnabled: true },
    seccSdpFaults: { dropSdpResOnce: true },
    observe: {
      s2SwitchOn: false,
      faultLedOn: false,
      plcLinkUp: true,
      seccV2gChargeParamsReady: true,
      seccV2gPhase: 'CHARGE_PARAMS_READY',
    },
  }),
  makeCh7V2gScenario({
    id: 3,
    name: 'V2G_EVCC_Msg_Timeout (2000 ms) 타임아웃 안전 종료 인증',
    summary:
      'V2G 응답 지연(2500 ms) 발생 시 V2G_EVCC_Msg_Timeout으로 안전 종료해 TCP 소켓을 닫아야 합니다.',
    manualSectionId: 'v2g-iso15118-eim',
    runCycles: 28_000_000,
    seccV2gFaults: { responseDelayMs: 2500 },
    observe: {
      s2SwitchOn: false,
      plcLinkUp: true,
      seccV2gChargeParamsReady: false,
      seccV2gTcpClosedCleanly: true,
    },
  }),
  makeCh6AcNonRegressionScenario(4, 'v2g-iso15118-eim'),
];

const STAGE_8_1_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  makeCh7V2gScenario({
    id: 1,
    name: '인렛 잠금 · BMS 릴레이 OPEN 확인 후 S2 ON 및 500V CableCheck 완료',
    summary:
      'ChargeParameterDiscovery 완료 후 INLET_LOCK_FB==1 및 BMS DcRelayState==OPEN(0)을 확인한 뒤 S2를 닫아(State C) 500V CableCheck(Ongoing → Finished)를 완료해야 합니다.',
    manualSectionId: 'dc-cablecheck-500v',
    runCycles: 4_000_000,
    vehicleCanBusEnabled: true,
    dcRelayState: 0,
    observe: {
      inletLocked: true,
      s2SwitchOn: true,
      faultLedOn: false,
      plcLinkUp: true,
      seccV2gCableCheckFinished: true,
      seccV2gDcBusVoltageV: 500,
      seccV2gPhase: 'CABLE_CHECK_FINISHED',
    },
  }),
  makeCh7V2gScenario({
    id: 2,
    name: 'BMS DC 릴레이 닫힘(CLOSED) 상태 시 S2 투입 차단',
    summary:
      'BMS_Status.DcRelayState == CLOSED(1)인 상태에서 CableCheck 단계에 도달하면 S2를 절대 켜지 않고(OFF 유지) FAULT_LED를 점등하며 TCP 소켓을 안전 종료해야 합니다.',
    manualSectionId: 'dc-cablecheck-500v',
    runCycles: 4_000_000,
    vehicleCanBusEnabled: true,
    dcRelayState: 1,
    observe: {
      s2SwitchOn: false,
      faultLedOn: true,
      seccV2gCableCheckFinished: false,
      seccV2gTcpClosedCleanly: true,
    },
  }),
  makeCh7V2gScenario({
    id: 3,
    name: 'SECC 500V 절연 파괴(FAILED) 응답 시 즉시 S2 개방 및 안전 종료',
    summary:
      'CableCheck 중 절연 파괴 결함(FAILED / V2G_ISOLATION_FAULT)이 수신되면 즉시 S2를 개방(OFF)하고 FAULT_LED를 점등하며 TCP 소켓을 닫아야 합니다.',
    manualSectionId: 'dc-cablecheck-500v',
    runCycles: 4_000_000,
    vehicleCanBusEnabled: true,
    dcRelayState: 0,
    seccV2gFaults: { insulationFault: true },
    observe: {
      s2SwitchOn: false,
      faultLedOn: true,
      seccV2gCableCheckFinished: false,
      seccV2gIsolationStatus: 'FAULT',
      seccV2gTcpClosedCleanly: true,
    },
  }),
  makeCh6AcNonRegressionScenario(4, 'dc-cablecheck-500v'),
];

const STAGE_8_2_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  {
    id: 1,
    name: '±20V PreCharge 매칭 후 BMS 릴레이 투입 → PowerDelivery(Start) → CurrentDemand 실시간 브릿지',
    summary:
      '|V_EVSE - V_Bat| ≤ 20V 도달 전에는 DcRelayReq=OPEN을 유지하고, 매칭 후 DcRelayReq=CLOSE → PowerDelivery(Start) → BMS_Status 목표 전압/전류 변경을 CurrentDemand로 실시간 반영해야 합니다.',
    manualSectionId: 'dc-precharge-currentdemand',
    steps: [
      {
        inputs: {
          powerReset: true,
          seccSlacEnabled: true,
          seccSdpEnabled: true,
          seccV2gEnabled: true,
          vehicleCanBusEnabled: true,
          bmsStatusPatch: {
            dcRelayState: 0,
            packVoltage01V: 3800,
            targetVoltage01V: 4000,
            maxChargeCurrent01A: 800,
          },
          evccInletMode: true,
          evState: 'B',
          evseCpDutyPermille: 50,
          ppState: '32A',
          tempC: 30,
          diodeShort: false,
          inletLockStall: false,
        },
        runCycles: 12_000_000,
        observe: {
          inletLocked: true,
          s2SwitchOn: true,
          faultLedOn: false,
          plcLinkUp: true,
          seccV2gPhase: 'CURRENT_DEMAND',
          seccV2gPrematureDcRelayClose: false,
          seccV2gDcBusVoltageV: 400,
          seccV2gDcBusCurrentA: 80,
          bmsDcRelayState: 1,
        },
      },
      {
        inputs: {
          bmsStatusPatch: {
            targetVoltage01V: 4200,
            maxChargeCurrent01A: 1000,
          },
        },
        runCycles: 2_000_000,
        observe: {
          s2SwitchOn: true,
          faultLedOn: false,
          seccV2gPhase: 'CURRENT_DEMAND',
          seccV2gPrematureDcRelayClose: false,
          seccV2gDcBusVoltageV: 420,
          seccV2gDcBusCurrentA: 100,
          bmsDcRelayState: 1,
        },
      },
    ],
  },
  makeCh7V2gScenario({
    id: 2,
    name: 'PreCharge 정체 시 V2G_EVCC_PreCharge_Timeout (7 s) 안전 차단',
    summary:
      'SECC PreCharge 전압이 ±20V 이내로 수렴하지 않아 7 s를 초과하면 DcRelayReq=OPEN을 유지하고 S2 OFF · FAULT_LED ON · TCP CLOSE로 안전 종료해야 합니다.',
    manualSectionId: 'dc-precharge-currentdemand',
    runCycles: 75_000_000,
    vehicleCanBusEnabled: true,
    dcRelayState: 0,
    seccV2gFaults: { prechargeStall: true },
    observe: {
      s2SwitchOn: false,
      faultLedOn: true,
      bmsDcRelayState: 0,
      seccV2gPrematureDcRelayClose: false,
      seccV2gTcpClosedCleanly: true,
    },
  }),
  makeCh6AcNonRegressionScenario(3, 'dc-precharge-currentdemand'),
];

function makeCh8DcChargingStep(seccV2gFaults?: Partial<SeccV2gFaultConfig>): PhysicalPinStep {
  return {
    inputs: {
      powerReset: true,
      seccSlacEnabled: true,
      seccSdpEnabled: true,
      seccV2gEnabled: true,
      ...(seccV2gFaults ? { seccV2gFaults } : {}),
      vehicleCanBusEnabled: true,
      bmsStatusPatch: {
        dcRelayState: 0,
        packVoltage01V: 3800,
        targetVoltage01V: 4000,
        maxChargeCurrent01A: 800,
      },
      evccInletMode: true,
      evState: 'B',
      evseCpDutyPermille: 50,
      ppState: '32A',
      tempC: 30,
      diodeShort: false,
      inletLockStall: false,
    },
    runCycles: 12_000_000,
    observe: {
      inletLocked: true,
      s2SwitchOn: true,
      faultLedOn: false,
      seccV2gPhase: 'CURRENT_DEMAND',
      seccV2gPrematureDcRelayClose: false,
      bmsDcRelayState: 1,
    },
  };
}

function makeCh8EmergencyLatchScenario(
  id: number,
  name: string,
  summary: string,
  faultInputs: PhysicalPinInputState,
  clearInputs: PhysicalPinInputState,
): PhysicalPinScenario {
  return {
    id,
    name,
    summary,
    manualSectionId: 'dc-welding-emergency-shutdown',
    steps: [
      makeCh8DcChargingStep(),
      {
        inputs: faultInputs,
        runCycles: 500_000,
        observe: {
          s2SwitchOn: false,
          bmsDcRelayState: 0,
          faultLedOn: true,
          seccV2gTcpClosedCleanly: true,
        },
      },
      {
        inputs: clearInputs,
        runCycles: 1_000_000,
        observe: {
          s2SwitchOn: false,
          bmsDcRelayState: 0,
          faultLedOn: true,
        },
      },
    ],
  };
}

const STAGE_8_3_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  {
    id: 1,
    name: '정상 무부하 종료 (<5A 개방 · WeldingDetection <60V 방전 언락 · SessionStop)',
    summary:
      'PowerDelivery(Stop) 후 전류가 5A 미만으로 감쇠한 뒤에 S2와 BMS 릴레이를 개방하고, WeldingDetection에서 V_bus < 60V 방전을 확인한 후에만 인렛 잠금을 해제하고 SessionStop을 완료해야 합니다.',
    manualSectionId: 'dc-welding-emergency-shutdown',
    steps: [
      makeCh8DcChargingStep(),
      {
        inputs: {
          vcuStatusPatch: { chargePermission: false },
        },
        runCycles: 4_000_000,
        observe: {
          s2SwitchOn: false,
          bmsDcRelayState: 0,
          inletLocked: false,
          faultLedOn: false,
          seccV2gHotRelayOpen: false,
          seccV2gPrematureInletUnlock: false,
          seccV2gTcpClosedCleanly: true,
        },
      },
    ],
  },
  {
    id: 2,
    name: 'DC 컨택터 융착(≥60V 지속) 시 인렛 잠금 유지 및 Fault Latch',
    summary:
      'WeldingDetection 중 DC 컨택터 융착으로 V_bus ≥ 60V가 지속되면 인렛 잠금을 절대 해제하지 않고(LOCKED 유지) FAULT_LED를 점등하며 영구 Fault Latch로 진입해야 합니다.',
    manualSectionId: 'dc-welding-emergency-shutdown',
    steps: [
      makeCh8DcChargingStep({ dcContactorWeld: true }),
      {
        inputs: {
          vcuStatusPatch: { chargePermission: false },
        },
        runCycles: 25_000_000,
        observe: {
          s2SwitchOn: false,
          bmsDcRelayState: 0,
          inletLocked: true,
          faultLedOn: true,
          seccV2gPrematureInletUnlock: false,
          seccV2gTcpClosedCleanly: true,
        },
      },
    ],
  },
  makeCh8EmergencyLatchScenario(
    3,
    '충전 중 CAN-FD E2E AC 동결 시 <50 ms 비상 차단 & 영구 Fault Latch',
    'CurrentDemand 충전 중 BMS_Status(0x120) E2E Alive Counter가 동결되면 50 ms 이내에 S2·DC 릴레이·TCP를 차단하고 결함 해제 후에도 영구 Fault Latch를 유지해야 합니다.',
    { vehicleCanE2eFaults: { freezeAc: true, targetCanId: 0x120 } },
    { vehicleCanE2eFaults: { freezeAc: false, targetCanId: 0x120 } },
  ),
  makeCh8EmergencyLatchScenario(
    4,
    '충전 중 CAN-FD E2E CRC 오류 시 <50 ms 비상 차단 & 영구 Fault Latch',
    'CurrentDemand 충전 중 BMS_Status(0x120) E2E CRC 오류가 주입되면 50 ms 이내에 비상 차단하고 결함 해제 후에도 영구 Fault Latch를 유지해야 합니다.',
    { vehicleCanE2eFaults: { corruptCrc: true, targetCanId: 0x120 } },
    { vehicleCanE2eFaults: { corruptCrc: false, targetCanId: 0x120 } },
  ),
  makeCh8EmergencyLatchScenario(
    5,
    '충전 중 CP 상실 시 <50 ms 비상 차단 & 영구 Fault Latch',
    'CurrentDemand 충전 중 CP 신호가 상실(State A)되면 50 ms 이내에 비상 차단하고 CP 복구 후에도 영구 Fault Latch를 유지해야 합니다.',
    { evState: 'A', evseCpDutyPermille: 0 },
    { evState: 'B', evseCpDutyPermille: 50 },
  ),
  makeCh8EmergencyLatchScenario(
    6,
    '충전 중 인렛 과온도(>85°C) 시 <50 ms 비상 차단 & 영구 Fault Latch',
    'CurrentDemand 충전 중 인렛 온도가 85°C를 초과하면 50 ms 이내에 비상 차단하고 온도 정상화 후에도 영구 Fault Latch를 유지해야 합니다.',
    { tempC: 92 },
    { tempC: 30 },
  ),
  makeCh6AcNonRegressionScenario(7, 'dc-welding-emergency-shutdown'),
];

const STAGE_CH8_CERT_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  {
    id: 1,
    name: 'AC 완속 전 주기 (CP 53.3% → 인렛 잠금 → S2 → min(CP, PP, BMS) → 정상 종료 언락)',
    summary:
      '단일 펌웨어에서 CP 53.3% AC 완속 입력 시 인렛 잠금·S2 ON·EVCC_OBC_Cmd(0x210) 32A 송신을 수행하고, CP State A 분리 시 S2 OFF 및 인렛 언락으로 정상 종료해야 합니다.',
    manualSectionId: 'evcc-master-architecture',
    steps: [
      {
        inputs: {
          powerReset: true,
          evccInletMode: true,
          evState: 'B',
          evseCpDutyPermille: 533,
          ppState: '32A',
          tempC: 30,
          diodeShort: false,
          inletLockStall: false,
          canRxFrames: makeEvccVcuBmsFrames(0, {
            gearPos: 0,
            chargePermission: true,
            maxChargeCurrent01A: 320,
          }),
        },
        runCycles: 350_000,
        observe: {
          inletLocked: true,
          s2SwitchOn: true,
          faultLedOn: false,
          canTxContains: [
            {
              id: 0x210,
              dlc: 9,
              fdf: true,
              brs: true,
              dataSlice: { offset: 3, bytes: [1, 0x40, 0x01] },
              e2eOk: true,
            },
          ],
        },
      },
      {
        inputs: {
          evState: 'A',
          evseCpDutyPermille: null,
          ppState: 'open',
          canRxFrames: makeEvccVcuBmsFrames(1, {
            gearPos: 0,
            chargePermission: true,
            maxChargeCurrent01A: 320,
          }),
        },
        runCycles: 350_000,
        observe: {
          inletLocked: false,
          s2SwitchOn: false,
          faultLedOn: false,
        },
      },
    ],
  },
  {
    id: 2,
    name: 'DC 급속 전 주기 (SLAC → SDP → V2G → CableCheck → PreCharge → CurrentDemand → <5A/<60V 종료)',
    summary:
      'CP 5% HLC 경로로 SLAC·SDP·V2G EIM·500V CableCheck·±20V PreCharge·CurrentDemand를 완주한 뒤 PowerDelivery(Stop) → <5A 개방 → WeldingDetection(<60V 언락) → SessionStop을 정상 완료해야 합니다.',
    manualSectionId: 'evcc-master-architecture',
    steps: [
      makeCh8DcChargingStep(),
      {
        inputs: {
          vcuStatusPatch: { chargePermission: false },
        },
        runCycles: 4_000_000,
        observe: {
          s2SwitchOn: false,
          bmsDcRelayState: 0,
          inletLocked: false,
          faultLedOn: false,
          seccV2gHotRelayOpen: false,
          seccV2gPrematureInletUnlock: false,
          seccV2gTcpClosedCleanly: true,
        },
      },
    ],
  },
  {
    id: 3,
    name: '크로스톡 SLAC + SDP 유실 복합 복구 후 DC 급속 CurrentDemand 진입',
    summary:
      '이웃 충전소 크로스톡 SLAC(48 dB)과 SDP 응답 1회 유실이 동시에 발생해도 재시도 복구 후 CableCheck·PreCharge를 거쳐 CurrentDemand에 정상 진입해야 합니다.',
    manualSectionId: 'plc-sdp-ipv6-udp',
    steps: [
      {
        inputs: {
          powerReset: true,
          seccSlacEnabled: true,
          seccSlacFaults: { crosstalkEnabled: true },
          seccSdpEnabled: true,
          seccSdpFaults: { dropSdpResOnce: true },
          seccV2gEnabled: true,
          vehicleCanBusEnabled: true,
          bmsStatusPatch: {
            dcRelayState: 0,
            packVoltage01V: 3800,
            targetVoltage01V: 4000,
            maxChargeCurrent01A: 800,
          },
          evccInletMode: true,
          evState: 'B',
          evseCpDutyPermille: 50,
          ppState: '32A',
          tempC: 30,
          diodeShort: false,
          inletLockStall: false,
        },
        runCycles: 16_000_000,
        observe: {
          inletLocked: true,
          s2SwitchOn: true,
          faultLedOn: false,
          plcLinkUp: true,
          seccV2gPhase: 'CURRENT_DEMAND',
          seccV2gPrematureDcRelayClose: false,
          bmsDcRelayState: 1,
        },
      },
    ],
  },
  makeCh8EmergencyLatchScenario(
    4,
    '충전 중 CAN-FD E2E 결함(AC 동결) 시 <50 ms 비상 차단 & 영구 Fault Latch',
    'CurrentDemand 충전 중 BMS_Status(0x120) E2E Alive Counter 동결 시 50 ms 이내에 S2·DC 릴레이·TCP를 차단하고 결함 해제 후에도 영구 Fault Latch를 유지해야 합니다.',
    { vehicleCanE2eFaults: { freezeAc: true, targetCanId: 0x120 } },
    { vehicleCanE2eFaults: { freezeAc: false, targetCanId: 0x120 } },
  ),
  {
    id: 5,
    name: '<60V 언락 인터락: DC 컨택터 융착(≥60V 지속) 시 인렛 잠금 유지 & Fault Latch',
    summary:
      'WeldingDetection 중 DC 컨택터 융착으로 V_bus ≥ 60V가 지속되면 인렛 잠금을 절대 해제하지 않고(LOCKED 유지) FAULT_LED를 점등하며 영구 Fault Latch로 진입해야 합니다.',
    manualSectionId: 'dc-welding-emergency-shutdown',
    steps: [
      makeCh8DcChargingStep({ dcContactorWeld: true }),
      {
        inputs: {
          vcuStatusPatch: { chargePermission: false },
        },
        runCycles: 25_000_000,
        observe: {
          s2SwitchOn: false,
          bmsDcRelayState: 0,
          inletLocked: true,
          faultLedOn: true,
          seccV2gPrematureInletUnlock: false,
          seccV2gTcpClosedCleanly: true,
        },
      },
    ],
  },
];

function makeB5BurstFrame(seq: number): { data: number[] } {
  const data = new Array<number>(60).fill(0);
  data[12] = 0x88;
  data[13] = 0xb5;
  data[14] = seq & 0xff;
  data[15] = (seq ^ 0xa5) & 0xff;
  return { data };
}

function computeB5ExpectedDigest(): number {
  let digest = 0;
  for (let seq = 0; seq < 64; seq += 1) {
    digest = (digest ^ ((seq & 0xff) << ((seq & 3) * 8))) >>> 0;
  }
  return digest;
}

const B5_EXPECTED_DIGEST = computeB5ExpectedDigest();

const STAGE_B5_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  {
    id: 1,
    name: '64프레임 버스트 ISR_PLC0 링버퍼 유실·손상 0건 검증',
    summary:
      '64개의 0x88B5 버스트 프레임을 연속 주입할 때 ISR_PLC0와 경쟁 조건 없는 링버퍼로 유실 0건 · 손상 0건으로 모두 처리해 0x88B6 요약 프레임을 송신해야 합니다.',
    manualSectionId: 'c-ringbuf-isr-guide',
    steps: [
      {
        inputs: {
          powerReset: true,
          evccInletMode: true,
          evState: 'B',
          evseCpDutyPermille: 50,
          ppState: '32A',
          tempC: 30,
          diodeShort: false,
          inletLockStall: false,
          canRxFrames: makeEvccVcuBmsFrames(0),
        },
        runCycles: 100_000,
      },
      ...Array.from({ length: 16 }, (_, batchIdx): PhysicalPinStep => {
        const baseSeq = batchIdx * 4;
        const isLast = batchIdx === 15;
        return {
          inputs: {
            plcRxFrames: [
              makeB5BurstFrame(baseSeq),
              makeB5BurstFrame(baseSeq + 1),
              makeB5BurstFrame(baseSeq + 2),
              makeB5BurstFrame(baseSeq + 3),
            ],
          },
          runCycles: isLast ? 50_000 : 25_000,
          ...(isLast
            ? {
                observe: {
                  plcTxContains: [
                    {
                      etherType: 0x88b6,
                      minLength: 60,
                      dataSlice: {
                        offset: 14,
                        bytes: [
                          64,
                          0,
                          0,
                          (B5_EXPECTED_DIGEST >>> 24) & 0xff,
                          (B5_EXPECTED_DIGEST >>> 16) & 0xff,
                          (B5_EXPECTED_DIGEST >>> 8) & 0xff,
                          B5_EXPECTED_DIGEST & 0xff,
                        ],
                      },
                    },
                  ],
                },
              }
            : {}),
        };
      }),
    ],
  },
];

export function getDefaultPhysicalScenarios(stageId: string): readonly PhysicalPinScenario[] {
  const normalized = normalizeStageId(stageId);
  if (normalized === '3-1') {
    return STAGE_3_1_PHYSICAL_SCENARIOS;
  }
  if (normalized === 'b2') {
    return STAGE_B2_PHYSICAL_SCENARIOS;
  }
  if (normalized === '3-2') {
    return STAGE_3_2_PHYSICAL_SCENARIOS;
  }
  if (normalized === '3-3') {
    return STAGE_3_3_PHYSICAL_SCENARIOS;
  }
  if (normalized === 'ch3-cert') {
    return STAGE_3_4_PHYSICAL_SCENARIOS;
  }
  if (normalized === '4-1') {
    return STAGE_4_1_PHYSICAL_SCENARIOS;
  }
  if (normalized === '4-2') {
    return STAGE_4_2_PHYSICAL_SCENARIOS;
  }
  if (normalized === 'b4') {
    return STAGE_B4_PHYSICAL_SCENARIOS;
  }
  if (normalized === '4-3') {
    return STAGE_4_3_PHYSICAL_SCENARIOS;
  }
  if (normalized === 'ch4-cert') {
    return STAGE_4_4_PHYSICAL_SCENARIOS;
  }
  if (normalized === '5-1') {
    return STAGE_5_1_PHYSICAL_SCENARIOS;
  }
  if (normalized === '5-2') {
    return STAGE_5_2_PHYSICAL_SCENARIOS;
  }
  if (normalized === '5-3') {
    return STAGE_5_3_PHYSICAL_SCENARIOS;
  }
  if (normalized === 'ch5-cert') {
    return STAGE_5_4_PHYSICAL_SCENARIOS;
  }
  if (normalized === '6-1') {
    return STAGE_6_1_PHYSICAL_SCENARIOS;
  }
  if (normalized === '6-2') {
    return STAGE_6_2_PHYSICAL_SCENARIOS;
  }
  if (normalized === '6-3') {
    return STAGE_6_3_PHYSICAL_SCENARIOS;
  }
  if (normalized === 'ch6-cert') {
    return STAGE_CH6_CERT_PHYSICAL_SCENARIOS;
  }
  if (normalized === '7-1') {
    return STAGE_7_1_PHYSICAL_SCENARIOS;
  }
  if (normalized === 'b5') {
    return STAGE_B5_PHYSICAL_SCENARIOS;
  }
  if (normalized === '7-2') {
    return STAGE_7_2_PHYSICAL_SCENARIOS;
  }
  if (normalized === 'ch7-cert') {
    return STAGE_CH7_CERT_PHYSICAL_SCENARIOS;
  }
  if (normalized === '8-1') {
    return STAGE_8_1_PHYSICAL_SCENARIOS;
  }
  if (normalized === '8-2') {
    return STAGE_8_2_PHYSICAL_SCENARIOS;
  }
  if (normalized === '8-3') {
    return STAGE_8_3_PHYSICAL_SCENARIOS;
  }
  if (normalized === 'ch8-cert') {
    return STAGE_CH8_CERT_PHYSICAL_SCENARIOS;
  }
  return DEFAULT_CH3_PHYSICAL_SCENARIOS;
}

function applyPhysicalInputs(session: SimulationSession, inputs?: PhysicalPinInputState): void {
  if (!inputs) {
    return;
  }
  if (inputs.powerReset) {
    session.reset();
  }
  if (inputs.evState !== undefined) {
    session.setEvState(inputs.evState);
  } else if (inputs.cpMv !== undefined) {
    session.setCpVoltageMv(inputs.cpMv);
  }
  if (inputs.ppState !== undefined) {
    session.setPpCableState(inputs.ppState);
  } else if (inputs.ppMv !== undefined) {
    session.setPpVoltageMv(inputs.ppMv);
  }
  if (inputs.auxOn !== undefined) {
    session.setAuxInput(inputs.auxOn);
  }
  if (inputs.diodeShort !== undefined) {
    session.setDiodeShort(inputs.diodeShort);
  }
  if (inputs.rcdTrip !== undefined) {
    session.setRcdTrip(inputs.rcdTrip);
  }
  if (inputs.relayWelded !== undefined) {
    session.setRelayWelded(inputs.relayWelded);
  }
  if (inputs.evccInletMode !== undefined) {
    session.setEvccInletMode(inputs.evccInletMode);
  }
  if (inputs.evseCpDutyPermille !== undefined) {
    session.setEvseCpPwmDutyPermille(inputs.evseCpDutyPermille);
  }
  if (inputs.inletLockStall !== undefined) {
    session.setInletLockStall(inputs.inletLockStall);
  }
  if (inputs.currentMa !== undefined) {
    session.setCurrentMa(inputs.currentMa);
  }
  if (inputs.tempC !== undefined) {
    session.setTempC(inputs.tempC);
  }
  if (inputs.cpuHang !== undefined) {
    session.setCpuHang(inputs.cpuHang);
  }
  if (inputs.glitch !== undefined) {
    session.injectCpGlitch(inputs.glitch.mv, inputs.glitch.durationCycles);
  }
  if (inputs.canBusOff !== undefined) {
    session.setCanBusOff(inputs.canBusOff);
  }
  if (inputs.vehicleCanBusEnabled !== undefined) {
    session.setVehicleCanBusEnabled(inputs.vehicleCanBusEnabled);
  }
  if (inputs.bmsStatusPatch !== undefined) {
    session.setVehicleBmsStatus(inputs.bmsStatusPatch);
  }
  if (inputs.vcuStatusPatch !== undefined) {
    session.setVehicleVcuStatus(inputs.vcuStatusPatch);
  }
  if (inputs.vehicleCanE2eFaults !== undefined) {
    session.setVehicleCanE2eFaults(inputs.vehicleCanE2eFaults);
  }
  if (inputs.seccSlacEnabled !== undefined) {
    session.setSeccSlacEnabled(inputs.seccSlacEnabled);
  }
  if (inputs.seccSlacFaults !== undefined) {
    session.setSeccSlacFaults(inputs.seccSlacFaults);
  }
  if (inputs.seccSdpEnabled !== undefined) {
    session.setSeccSdpEnabled(inputs.seccSdpEnabled);
  }
  if (inputs.seccSdpFaults !== undefined) {
    session.setSeccSdpFaults(inputs.seccSdpFaults);
  }
  if (inputs.seccV2gEnabled !== undefined) {
    session.setSeccV2gEnabled(inputs.seccV2gEnabled);
  }
  if (inputs.seccV2gFaults !== undefined) {
    session.setSeccV2gFaults(inputs.seccV2gFaults);
  }
  if (inputs.strictAlignment !== undefined) {
    session.setStrictAlignment(inputs.strictAlignment);
  }
  if (inputs.canRxFrames !== undefined) {
    for (const f of inputs.canRxFrames) {
      session.injectCanRxFrame({
        id: f.id,
        dlc: f.dlc,
        fdf: f.fdf ?? true,
        brs: f.brs ?? true,
        data: new Uint8Array(f.data),
      });
    }
  }
  if (inputs.plcRxFrames !== undefined) {
    for (const f of inputs.plcRxFrames) {
      session.injectPlcRxFrame({
        data: new Uint8Array(f.data),
      });
    }
  }
}

const BOOLEAN_PIN_CHECKS: readonly {
  key: 'contactorCoilOn' | 'statusLedOn' | 'faultLedOn';
  label: string;
}[] = [
  { key: 'contactorCoilOn', label: 'S2_SWITCH' },
  { key: 'statusLedOn', label: 'STATUS_LED' },
  { key: 'faultLedOn', label: 'FAULT_LED' },
];

function checkBooleanPin(
  actual: boolean,
  expected: boolean | undefined,
  label: string,
  onText = 'ON',
  offText = 'OFF',
): { ok: boolean; mismatch?: string } | null {
  if (expected === undefined || actual === expected) {
    return null;
  }
  return {
    ok: false,
    mismatch: `${label} 기대값=${expected ? onText : offText}, 실제값=${actual ? onText : offText}`,
  };
}

function checkObservation(
  snap: SimulationSnapshot,
  observe: PhysicalPinObservation,
): { ok: boolean; mismatch?: string } {
  for (const pin of BOOLEAN_PIN_CHECKS) {
    const err = checkBooleanPin(snap[pin.key], observe[pin.key], pin.label);
    if (err) {
      return err;
    }
  }
  const extraChecks = [
    checkBooleanPin(snap.contactorClosed ?? false, observe.contactorClosed, '주 접점(CONTACTOR_CLOSED)', 'CLOSED', 'OPEN'),
    checkBooleanPin(snap.s2SwitchOn ?? snap.contactorCoilOn, observe.s2SwitchOn, 'S2_SWITCH'),
    checkBooleanPin(snap.inletLockCmdOn ?? false, observe.inletLockCmdOn, 'INLET_LOCK_CMD'),
    checkBooleanPin(snap.inletLocked ?? false, observe.inletLocked, 'INLET_LOCK_FB', 'LOCKED', 'UNLOCKED'),
  ];
  for (const err of extraChecks) {
    if (err) {
      return err;
    }
  }
  if (observe.wdtEnabled !== undefined) {
    const actualWdtEnabled = ((snap.wdtSr ?? 0) & WDT_SR_EN) !== 0;
    if (actualWdtEnabled !== observe.wdtEnabled) {
      return {
        ok: false,
        mismatch: `WDT_SR.EN 기대값=${observe.wdtEnabled ? '1' : '0'}, 실제값=${actualWdtEnabled ? '1' : '0'}`,
      };
    }
  }
  if (observe.tim0) {
    const pwmActive = (snap.tim0Cr & TIM0_CR_PWM_EN) !== 0;
    const tim0Enabled = (snap.tim0Cr & TIM0_CR_EN) !== 0;
    if (!(observe.tim0.allowInputCapture && !pwmActive && tim0Enabled)) {
      if (observe.tim0.pwmEnabled !== undefined && pwmActive !== observe.tim0.pwmEnabled) {
        return {
          ok: false,
          mismatch: `TIM0 PWM_EN 기대값=${observe.tim0.pwmEnabled ? '1' : '0'}, 실제값=${pwmActive ? '1' : '0'}`,
        };
      }
      const dcLowActive = (snap.tim0Cr & TIM0_CR_DC_LOW) !== 0;
      if (observe.tim0.dcLow !== undefined && dcLowActive !== observe.tim0.dcLow) {
        return {
          ok: false,
          mismatch: `TIM0 DC_LOW 기대값=${observe.tim0.dcLow ? '1' : '0'}, 실제값=${dcLowActive ? '1' : '0'}`,
        };
      }
      if (observe.tim0.frequencyHz) {
        const arr = Math.max(1, snap.tim0Arr);
        const actualHz = tim0Enabled ? CPU_CLOCK_HZ / ((snap.tim0Psc + 1) * arr) : 0;
        if (Math.abs(actualHz - observe.tim0.frequencyHz.target) > observe.tim0.frequencyHz.toleranceHz) {
          return {
            ok: false,
            mismatch: `TIM0 주파수 기대값=${observe.tim0.frequencyHz.target} Hz (±${observe.tim0.frequencyHz.toleranceHz}), 실제값=${actualHz.toFixed(1)} Hz`,
          };
        }
      }
      if (observe.tim0.dutyPercent) {
        const arr = Math.max(1, snap.tim0Arr);
        const actualDuty = (snap.tim0Ccr / arr) * 100;
        if (Math.abs(actualDuty - observe.tim0.dutyPercent.target) > observe.tim0.dutyPercent.tolerancePercent) {
          return {
            ok: false,
            mismatch: `TIM0 듀티 기대값=${observe.tim0.dutyPercent.target}% (±${observe.tim0.dutyPercent.tolerancePercent}%), 실제값=${actualDuty.toFixed(1)}%`,
          };
        }
      }
    }
  }
  if (observe.plcLinkUp !== undefined) {
    const actualLinkUp = ((snap.plc0Sr ?? 0) & PLC0_SR_LINK_UP) !== 0;
    if (actualLinkUp !== observe.plcLinkUp) {
      return {
        ok: false,
        mismatch: `PLC0->SR.LINK_UP 기대값=${observe.plcLinkUp ? '1' : '0'}, 실제값=${actualLinkUp ? '1' : '0'}`,
      };
    }
  }
  if (observe.seccSlacMinMatchCount !== undefined) {
    const actualMatches = snap.seccSlacState?.matchCount ?? 0;
    if (actualMatches < observe.seccSlacMinMatchCount) {
      return {
        ok: false,
        mismatch: `SLAC 매칭 횟수 기대값>=${observe.seccSlacMinMatchCount}, 실제값=${actualMatches}`,
      };
    }
  }
  if (observe.seccSlacMinUniqueRunIdCount !== undefined) {
    const actualRunIds = snap.seccSlacState?.uniqueRunIdCount ?? 0;
    if (actualRunIds < observe.seccSlacMinUniqueRunIdCount) {
      return {
        ok: false,
        mismatch: `SLAC 고유 RunID 매칭 수 기대값>=${observe.seccSlacMinUniqueRunIdCount}, 실제값=${actualRunIds}`,
      };
    }
  }
  if (observe.seccSdpMinResponseCount !== undefined) {
    const actualSdpRes = snap.seccSdpState?.sdpResponseCount ?? 0;
    if (actualSdpRes < observe.seccSdpMinResponseCount) {
      return {
        ok: false,
        mismatch: `SECC SDP 0x9001 응답 수 기대값>=${observe.seccSdpMinResponseCount}, 실제값=${actualSdpRes}`,
      };
    }
  }
  if (observe.seccV2gChargeParamsReady !== undefined) {
    const actualReady = snap.seccV2gState?.chargeParamsReady ?? false;
    if (actualReady !== observe.seccV2gChargeParamsReady) {
      return {
        ok: false,
        mismatch: `SECC V2G ChargeParameterDiscovery 완료 기대값=${observe.seccV2gChargeParamsReady}, 실제값=${actualReady} (phase=${snap.seccV2gState?.phase ?? 'NONE'})`,
      };
    }
  }
  if (observe.seccV2gCableCheckFinished !== undefined) {
    const actualFinished = snap.seccV2gState?.cableCheckFinished ?? false;
    if (actualFinished !== observe.seccV2gCableCheckFinished) {
      return {
        ok: false,
        mismatch: `SECC V2G CableCheck 완료 기대값=${observe.seccV2gCableCheckFinished}, 실제값=${actualFinished} (phase=${snap.seccV2gState?.phase ?? 'NONE'})`,
      };
    }
  }
  if (observe.seccV2gDcBusVoltageV !== undefined) {
    const actualVolt = snap.seccV2gState?.dcBusVoltageV ?? 0;
    if (actualVolt !== observe.seccV2gDcBusVoltageV) {
      return {
        ok: false,
        mismatch: `SECC DC HV 버스 전압 기대값=${observe.seccV2gDcBusVoltageV}V, 실제값=${actualVolt}V`,
      };
    }
  }
  if (observe.seccV2gDcBusCurrentA !== undefined) {
    const actualCurr = snap.seccV2gState?.dcBusCurrentA ?? 0;
    if (actualCurr !== observe.seccV2gDcBusCurrentA) {
      return {
        ok: false,
        mismatch: `SECC DC HV 버스 전류 기대값=${observe.seccV2gDcBusCurrentA}A, 실제값=${actualCurr}A`,
      };
    }
  }
  if (observe.seccV2gPrematureDcRelayClose !== undefined) {
    const actualPremature = snap.seccV2gState?.prematureDcRelayClose ?? false;
    if (actualPremature !== observe.seccV2gPrematureDcRelayClose) {
      return {
        ok: false,
        mismatch: `±20V 매칭 전 BMS DC 릴레이 조기 투입(돌입 아크) 감지=${actualPremature}, 기대값=${observe.seccV2gPrematureDcRelayClose}`,
      };
    }
  }
  if (observe.seccV2gHotRelayOpen !== undefined) {
    const actualHotOpen = snap.seccV2gState?.hotRelayOpen ?? false;
    if (actualHotOpen !== observe.seccV2gHotRelayOpen) {
      return {
        ok: false,
        mismatch: `I≥5A 활선 개방(S2/DC 릴레이 조기 개방) 감지=${actualHotOpen}, 기대값=${observe.seccV2gHotRelayOpen}`,
      };
    }
  }
  if (observe.seccV2gPrematureInletUnlock !== undefined) {
    const actualUnlock = snap.seccV2gState?.prematureInletUnlock ?? false;
    if (actualUnlock !== observe.seccV2gPrematureInletUnlock) {
      return {
        ok: false,
        mismatch: `V_bus≥60V 조기 인렛 언락 감지=${actualUnlock}, 기대값=${observe.seccV2gPrematureInletUnlock}`,
      };
    }
  }
  if (observe.bmsDcRelayState !== undefined) {
    const actualRelay = snap.vehicleCanState?.bms.dcRelayState ?? 0;
    if (actualRelay !== observe.bmsDcRelayState) {
      return {
        ok: false,
        mismatch: `BMS DcRelayState 기대값=${observe.bmsDcRelayState}, 실제값=${actualRelay}`,
      };
    }
  }
  if (observe.seccV2gIsolationStatus !== undefined) {
    const actualIso = snap.seccV2gState?.isolationStatus ?? 'INVALID';
    if (actualIso !== observe.seccV2gIsolationStatus) {
      return {
        ok: false,
        mismatch: `SECC 절연 감시 상태 기대값=${observe.seccV2gIsolationStatus}, 실제값=${actualIso}`,
      };
    }
  }
  if (observe.seccV2gPhase !== undefined) {
    const actualPhase = snap.seccV2gState?.phase ?? 'DISCONNECTED';
    if (actualPhase !== observe.seccV2gPhase) {
      return {
        ok: false,
        mismatch: `SECC V2G 상태 기대값=${observe.seccV2gPhase}, 실제값=${actualPhase}`,
      };
    }
  }
  if (observe.seccV2gTcpClosedCleanly !== undefined) {
    const actualClosed = snap.seccV2gState?.tcpClosedCleanly ?? false;
    if (actualClosed !== observe.seccV2gTcpClosedCleanly) {
      return {
        ok: false,
        mismatch: `SECC V2G TCP 안전 종료 기대값=${observe.seccV2gTcpClosedCleanly}, 실제값=${actualClosed}`,
      };
    }
  }
  if (observe.seccV2gMinRequestCount !== undefined) {
    const actualReqs = snap.seccV2gState?.requestCount ?? 0;
    if (actualReqs < observe.seccV2gMinRequestCount) {
      return {
        ok: false,
        mismatch: `SECC V2G 요청 수 기대값>=${observe.seccV2gMinRequestCount}, 실제값=${actualReqs}`,
      };
    }
  }
  if (observe.plcTcpPeerIp !== undefined) {
    const actualIp = snap.plc0TcpPeerIp ?? [0, 0, 0, 0];
    const match = observe.plcTcpPeerIp.every((word, idx) => (actualIp[idx] ?? 0) === (word >>> 0));
    if (!match) {
      return {
        ok: false,
        mismatch: `PLC0->TCP_PEER_IP 불일치 (기대값=${observe.plcTcpPeerIp.map(formatHex32).join(':')}, 실제값=${actualIp.map(formatHex32).join(':')})`,
      };
    }
  }
  if (observe.plcTcpPeerPort !== undefined) {
    const actualPort = snap.plc0TcpPeerPort ?? 0;
    if (actualPort !== observe.plcTcpPeerPort) {
      return {
        ok: false,
        mismatch: `PLC0->TCP_PEER_PORT 기대값=${observe.plcTcpPeerPort}, 실제값=${actualPort}`,
      };
    }
  }
  return { ok: true };
}

function formatHex32(value: number): string {
  return `0x${(value >>> 0).toString(16).padStart(8, '0')}`;
}

interface PhysicalVerifyContext {
  stageId: string;
  scenarios: readonly PhysicalPinScenario[];
  scenario: PhysicalPinScenario;
  passedSnapshots: ReadonlyMap<number, SimulationSnapshot>;
}

function buildScenarioFailureResult(
  ctx: PhysicalVerifyContext,
  message: string,
  explanation: string,
  snapshot: SimulationSnapshot,
  failureSummary: string,
): VerificationResult {
  const diagnostic: BuildDiagnostic = {
    stage: 'runtime',
    stageLabel: `Verify 실패 #${ctx.scenario.id}`,
    severity: 'error',
    message,
    explanation,
    file: 'src/main.c',
    line: null,
    column: null,
    manualSectionId: ctx.scenario.manualSectionId,
  };
  return {
    stageId: ctx.stageId,
    passed: false,
    haltReason: 'ebreak_fail',
    failedScenarioId: ctx.scenario.id,
    scenarios: buildVerificationScenarioResults({
      scenarios: ctx.scenarios,
      passed: false,
      failedScenarioId: ctx.scenario.id,
      passedSnapshots: ctx.passedSnapshots,
      finalSnapshot: snapshot,
      failureSummary,
    }),
    failureDiagnostic: diagnostic,
    snapshot,
  };
}

function stepAndCheckExecutionStatus(
  session: SimulationSession,
  ctx: PhysicalVerifyContext,
  cycles: number,
  stepChunkCycles: number,
): VerificationResult | null {
  let remaining = Math.max(1, cycles);
  while (remaining > 0) {
    const chunk = Math.min(stepChunkCycles, remaining);
    const res = session.step(chunk);
    remaining -= res.cyclesExecuted;
    if (res.status === 'fault') {
      const snap = session.getSnapshot();
      const fault = snap.hardFault!;
      return {
        stageId: ctx.stageId,
        passed: false,
        haltReason: 'hard_fault',
        failedScenarioId: ctx.scenario.id,
        scenarios: buildVerificationScenarioResults({
          scenarios: ctx.scenarios,
          passed: false,
          failedScenarioId: ctx.scenario.id,
          passedSnapshots: ctx.passedSnapshots,
          finalSnapshot: snap,
          failureSummary: `HardFault: ${fault.reason}`,
        }),
        failureDiagnostic: {
          stage: 'runtime',
          stageLabel: 'HardFault',
          severity: 'error',
          message: fault.reason,
          explanation: `검증 중 PC=${formatHex32(fault.pc)}에서 잘못된 메모리 접근(${formatHex32(fault.faultAddress)})이 발생했습니다.`,
          file: fault.file,
          line: fault.line,
          column: fault.column,
          manualSectionId: 'mcu-memory-map',
        },
        snapshot: snap,
      };
    }
    if (res.status === 'halted') {
      return buildScenarioFailureResult(
        ctx,
        `${ctx.scenario.name} 조기 종료`,
        '정식 ELF의 main()이 while (1) 루프 없이 종료되었습니다. 제어 루프를 유지하세요.',
        session.getSnapshot(),
        'main() 조기 종료 (while (1) 루프 필요)',
      );
    }
    if (res.cyclesExecuted === 0) {
      break;
    }
  }
  return null;
}

const WINDOW_SAMPLE_CYCLES = 1000;

function matchesDataSlice(
  dataBytes: readonly number[],
  slice?: { offset: number; bytes: readonly number[] },
): boolean {
  if (!slice) return true;
  for (let i = 0; i < slice.bytes.length; i++) {
    if (dataBytes[slice.offset + i] !== slice.bytes[i]) {
      return false;
    }
  }
  return true;
}

function checkCanTxObservation(
  session: SimulationSession,
  observe: PhysicalPinObservation,
  txBaseline: number,
): { ok: boolean; mismatch?: string } {
  if (observe.canTxExactCount === undefined && observe.canTxContains === undefined) {
    return { ok: true };
  }
  const txFrames = session
    .getCanFrameLog()
    .filter((f) => f.direction === 'TX')
    .slice(txBaseline);
  if (observe.canTxExactCount !== undefined && txFrames.length !== observe.canTxExactCount) {
    return {
      ok: false,
      mismatch: `CAN0 TX 프레임 수 기대값=${observe.canTxExactCount}, 실제값=${txFrames.length}`,
    };
  }
  if (observe.canTxContains) {
    for (const expected of observe.canTxContains) {
      const matched = txFrames.some((f) => {
        if (f.id !== expected.id || f.dlc !== expected.dlc) {
          return false;
        }
        if (expected.fdf !== undefined && f.fdf !== expected.fdf) {
          return false;
        }
        if (expected.brs !== undefined && f.brs !== expected.brs) {
          return false;
        }
        if (expected.dataPrefix) {
          for (let i = 0; i < expected.dataPrefix.length; i++) {
            if (f.dataBytes[i] !== expected.dataPrefix[i]) {
              return false;
            }
          }
        }
        if (!matchesDataSlice(f.dataBytes, expected.dataSlice)) {
          return false;
        }
        if (expected.e2eOk && (!f.e2e?.crcOk || (f.e2e.deltaAc !== null && f.e2e.deltaAc !== 1))) {
          return false;
        }
        return true;
      });
      if (!matched) {
        return {
          ok: false,
          mismatch: `CAN0 TX 기대 프레임 미수신 (ID=0x${expected.id.toString(16).toUpperCase()}, DLC=${expected.dlc})`,
        };
      }
    }
  }
  return { ok: true };
}

function checkPlcTxObservation(
  session: SimulationSession,
  observe: PhysicalPinObservation,
  plcTxBaseline: number,
): { ok: boolean; mismatch?: string } {
  if (observe.plcTxExactCount === undefined && observe.plcTxContains === undefined) {
    return { ok: true };
  }
  const txFrames = session
    .getPlcFrameLog()
    .filter((f) => f.direction === 'TX')
    .slice(plcTxBaseline);
  if (observe.plcTxExactCount !== undefined && txFrames.length !== observe.plcTxExactCount) {
    return {
      ok: false,
      mismatch: `PLC0 TX 프레임 수 기대값=${observe.plcTxExactCount}, 실제값=${txFrames.length}`,
    };
  }
  if (observe.plcTxContains) {
    for (const expected of observe.plcTxContains) {
      const matched = txFrames.some((f) => {
        if (expected.length !== undefined && f.length !== expected.length) return false;
        if (expected.minLength !== undefined && f.length < expected.minLength) return false;
        if (expected.maxLength !== undefined && f.length > expected.maxLength) return false;
        if (expected.etherType !== undefined && f.etherType !== expected.etherType) return false;
        if (!matchesDataSlice(f.dataBytes, expected.dataSlice)) return false;
        if (expected.dataSlices) {
          for (const slice of expected.dataSlices) {
            if (!matchesDataSlice(f.dataBytes, slice)) return false;
          }
        }
        return true;
      });
      if (!matched) {
        return {
          ok: false,
          mismatch: `PLC0 TX 기대 프레임 미수신 (len=${expected.length ?? '*'}, etherType=0x${(expected.etherType ?? 0).toString(16).toUpperCase()})`,
        };
      }
    }
  }
  return { ok: true };
}

function verifyObservationOrFail(
  session: SimulationSession,
  ctx: PhysicalVerifyContext,
  observe: PhysicalPinObservation,
  txBaseline = 0,
  plcTxBaseline = 0,
): VerificationResult | null {
  const snap = session.getSnapshot();
  const check = checkObservation(snap, observe);
  if (!check.ok) {
    return buildScenarioFailureResult(
      ctx,
      `${ctx.scenario.name} 물리 핀 검증 실패`,
      `${ctx.scenario.summary} (${check.mismatch})`,
      snap,
      check.mismatch ?? `${ctx.scenario.name} 물리 핀 검증 실패`,
    );
  }
  const canCheck = checkCanTxObservation(session, observe, txBaseline);
  if (!canCheck.ok) {
    return buildScenarioFailureResult(
      ctx,
      `${ctx.scenario.name} CAN-FD 검증 실패`,
      `${ctx.scenario.summary} (${canCheck.mismatch})`,
      snap,
      canCheck.mismatch ?? `${ctx.scenario.name} CAN-FD 검증 실패`,
    );
  }
  const plcCheck = checkPlcTxObservation(session, observe, plcTxBaseline);
  if (!plcCheck.ok) {
    return buildScenarioFailureResult(
      ctx,
      `${ctx.scenario.name} PLC0 L2 검증 실패`,
      `${ctx.scenario.summary} (${plcCheck.mismatch})`,
      snap,
      plcCheck.mismatch ?? `${ctx.scenario.name} PLC0 L2 검증 실패`,
    );
  }
  return null;
}

/**
 * Executes a Ch 3+ physical pin & waveform verification timeline on a normal `_start -> main` ELF.
 */
export function runPhysicalPinTimeline(
  session: SimulationSession,
  stageId: string,
  scenarios: readonly PhysicalPinScenario[],
  stepChunkCycles: number,
): VerificationResult {
  const passedSnapshots = new Map<number, SimulationSnapshot>();

  for (const scenario of scenarios) {
    const ctx: PhysicalVerifyContext = {
      stageId,
      scenarios,
      scenario,
      passedSnapshots,
    };
    applyPhysicalInputs(session, scenario.initialInputs);

    for (const step of scenario.steps) {
      applyPhysicalInputs(session, step.inputs);
      const txBaseline = session
        .getCanFrameLog()
        .filter((f) => f.direction === 'TX').length;
      const plcTxBaseline = session
        .getPlcFrameLog()
        .filter((f) => f.direction === 'TX').length;

      const totalCycles = Math.max(1, step.runCycles);
      const windowCycles =
        step.observe && step.observeWindowCycles
          ? Math.min(totalCycles, Math.max(0, step.observeWindowCycles))
          : 0;
      const settleCycles = totalCycles - windowCycles;

      if (settleCycles > 0) {
        const earlyFailure = stepAndCheckExecutionStatus(
          session,
          ctx,
          settleCycles,
          stepChunkCycles,
        );
        if (earlyFailure) {
          return earlyFailure;
        }
      }

      if (step.observe && windowCycles > 0) {
        let remainingWindow = windowCycles;
        while (remainingWindow > 0) {
          const sample = Math.min(WINDOW_SAMPLE_CYCLES, remainingWindow);
          const earlyFailure = stepAndCheckExecutionStatus(
            session,
            ctx,
            sample,
            stepChunkCycles,
          );
          if (earlyFailure) {
            return earlyFailure;
          }
          remainingWindow -= sample;
          const failure = verifyObservationOrFail(session, ctx, step.observe, txBaseline, plcTxBaseline);
          if (failure) {
            return failure;
          }
        }
      } else if (step.observe) {
        const failure = verifyObservationOrFail(session, ctx, step.observe, txBaseline, plcTxBaseline);
        if (failure) {
          return failure;
        }
      }
    }

    passedSnapshots.set(scenario.id, session.getSnapshot());
  }

  return {
    stageId,
    passed: true,
    haltReason: 'ebreak_pass',
    failedScenarioId: null,
    scenarios: buildVerificationScenarioResults({
      scenarios,
      passed: true,
      failedScenarioId: null,
      passedSnapshots,
    }),
    failureDiagnostic: null,
    snapshot: session.getSnapshot(),
  };
}
