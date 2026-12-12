import { normalizeStageId } from '../curriculum/curriculumData';
import type { BuildDiagnostic } from '../build/DiagnosticsParser';
import type { EvCpState, PpCableState } from './EvseTestbedModel';
import {
  CPU_CLOCK_HZ,
  TIM0_CR_DC_LOW,
  TIM0_CR_EN,
  TIM0_CR_PWM_EN,
  WDT_SR_EN,
} from './MemoryMap';
import { SimulationSession, type SimulationSnapshot } from './SimulationSession';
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
  currentMa?: number;
  tempC?: number;
  cpuHang?: boolean;
  glitch?: {
    mv: number;
    durationCycles: number;
  };
}

export interface PhysicalPinTim0Expectation {
  pwmEnabled?: boolean;
  dcLow?: boolean;
  frequencyHz?: { target: number; toleranceHz: number };
  dutyPercent?: { target: number; tolerancePercent: number };
}

export interface PhysicalPinObservation {
  contactorCoilOn?: boolean;
  contactorClosed?: boolean;
  statusLedOn?: boolean;
  faultLedOn?: boolean;
  wdtEnabled?: boolean;
  tim0?: PhysicalPinTim0Expectation;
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
    name: 'TIM0 1 kHz 50% CP PWM 및 STATUS_LED 점등',
    summary: '정식 ELF가 make_lab.h 설정(500‰)에 따라 TIM0 1 kHz 50% PWM과 STATUS_LED를 출력해야 합니다.',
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
            frequencyHz: { target: 1000, toleranceHz: 25 },
            dutyPercent: { target: 50, tolerancePercent: 2 },
          },
        },
      },
    ],
  },
  {
    id: 2,
    name: 'State C (+6V) & 유효 PP 시 CONTACTOR_COIL 여자',
    summary: 'State C (+6V) 및 유효 PP 입력 시 CONTACTOR_COIL을 켜고 FAULT_LED는 꺼야 합니다.',
    manualSectionId: 'mcu-tim0',
    steps: [
      {
        inputs: { evState: 'C', ppState: '32A' },
        runCycles: 20_000,
        observe: {
          contactorCoilOn: true,
          statusLedOn: true,
          faultLedOn: false,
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

function expect1kHzPwm(dutyTargetPercent: number, tolerancePercent = 2): PhysicalPinTim0Expectation {
  return {
    pwmEnabled: true,
    frequencyHz: { target: 1000, toleranceHz: 25 },
    dutyPercent: { target: dutyTargetPercent, tolerancePercent },
  };
}

const STAGE_3_2_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  {
    id: 1,
    name: 'CP State A(+12V) → B(+9V) → C(+6V) 핸드셰이크 및 1 kHz 53.3% PWM',
    summary: 'State A 대기, State B 1 kHz 53.3% PWM(32A), State C에서 CONTACTOR_COIL ON을 검증합니다.',
    manualSectionId: 'iec-cp-states',
    steps: [
      {
        inputs: { evState: 'A', ppState: '32A', diodeShort: false },
        runCycles: 30_000,
        observe: {
          contactorCoilOn: false,
          faultLedOn: false,
        },
      },
      {
        inputs: { evState: 'B', ppState: '32A', diodeShort: false },
        runCycles: 30_000,
        observe: {
          contactorCoilOn: false,
          faultLedOn: false,
          tim0: expect1kHzPwm(53.3),
        },
      },
      {
        inputs: { evState: 'C', ppState: '32A', diodeShort: false },
        runCycles: 50_000,
        observeWindowCycles: 10_000,
        observe: {
          contactorCoilOn: true,
          faultLedOn: false,
          tim0: expect1kHzPwm(53.3),
        },
      },
    ],
  },
  {
    id: 2,
    name: 'CP 스파이크 글리치 디바운싱 (200 µs 단발 글리치 무시)',
    summary: '충전 중 200 µs 단기 CP 스파이크 글리치 인가 시 디바운싱으로 오트립 없이 충전을 유지해야 합니다.',
    manualSectionId: 'iec-cp-states',
    steps: [
      {
        inputs: { evState: 'C', ppState: '32A', diodeShort: false },
        runCycles: 30_000,
        observe: {
          contactorCoilOn: true,
          faultLedOn: false,
        },
      },
      {
        inputs: {
          evState: 'C',
          ppState: '32A',
          glitch: { mv: 0, durationCycles: 2_000 },
        },
        runCycles: 20_000,
        observeWindowCycles: 18_000,
        observe: {
          contactorCoilOn: true,
          faultLedOn: false,
        },
      },
    ],
  },
  {
    id: 3,
    name: 'D1 다이오드 단락 (-12V 음피크 소실) 시 충전 거부',
    summary: '차량 D1 다이오드 단락으로 PWM 음피크가 -12V에 도달하지 않으면 CONTACTOR_COIL을 차단하고 FAULT_LED를 점등해야 합니다.',
    manualSectionId: 'iec-cp-states',
    steps: [
      {
        inputs: { evState: 'C', ppState: '32A', diodeShort: true },
        runCycles: 60_000,
        observe: {
          contactorCoilOn: false,
          faultLedOn: true,
        },
      },
    ],
  },
  {
    id: 4,
    name: '비규격 +3V · State E(0V) · State F(-12V) 결함 차단',
    summary: '비규격 +3V, State E(0V), State F(-12V) 인가 시 충전을 차단하고 FAULT_LED를 점등해야 합니다.',
    manualSectionId: 'iec-cp-states',
    steps: [
      {
        inputs: { evState: 'invalid_3v', ppState: '32A', diodeShort: false },
        runCycles: 60_000,
        observe: {
          contactorCoilOn: false,
          faultLedOn: true,
        },
      },
      {
        inputs: { evState: 'E', ppState: '32A', diodeShort: false },
        runCycles: 60_000,
        observe: {
          contactorCoilOn: false,
          faultLedOn: true,
        },
      },
      {
        inputs: { evState: 'F', ppState: '32A', diodeShort: false },
        runCycles: 60_000,
        observe: {
          contactorCoilOn: false,
          faultLedOn: true,
        },
      },
    ],
  },
];

const STAGE_3_3_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  {
    id: 1,
    name: 'Type 2 PP 13A(1500 Ω) · 20A(680 Ω) 케이블 전류 제한',
    summary: '13A(21.7%) 및 20A(33.3%) PP 케이블에 맞춰 1 kHz CP PWM 듀티가 제한되고 State C에서 충전이 허가되어야 합니다.',
    manualSectionId: 'iec-pp-table',
    steps: [
      {
        inputs: { evState: 'C', ppState: '13A', diodeShort: false },
        runCycles: 40_000,
        observeWindowCycles: 10_000,
        observe: {
          contactorCoilOn: true,
          faultLedOn: false,
          tim0: expect1kHzPwm(21.7),
        },
      },
      {
        inputs: { evState: 'C', ppState: '20A', diodeShort: false },
        runCycles: 40_000,
        observeWindowCycles: 10_000,
        observe: {
          contactorCoilOn: true,
          faultLedOn: false,
          tim0: expect1kHzPwm(33.3),
        },
      },
    ],
  },
  {
    id: 2,
    name: 'Type 2 PP 32A(220 Ω) · 63A(100 Ω) 및 min(I_EVSE_rated=32A, I_PP_cable) 제한',
    summary: '32A 및 63A PP 케이블에서 EVSE 정격 전류(32A)를 초과하지 않도록 듀티가 53.3%로 제한되어야 합니다.',
    manualSectionId: 'iec-pp-table',
    steps: [
      {
        inputs: { evState: 'C', ppState: '32A', diodeShort: false },
        runCycles: 40_000,
        observeWindowCycles: 10_000,
        observe: {
          contactorCoilOn: true,
          faultLedOn: false,
          tim0: expect1kHzPwm(53.3),
        },
      },
      {
        inputs: { evState: 'C', ppState: '63A', diodeShort: false },
        runCycles: 40_000,
        observeWindowCycles: 10_000,
        observe: {
          contactorCoilOn: true,
          faultLedOn: false,
          tim0: expect1kHzPwm(53.3),
        },
      },
    ],
  },
  {
    id: 3,
    name: 'PP 케이블 단선(Open) 및 비규격 저항(Invalid) 충전 거부',
    summary: 'PP Open(3.3V) 또는 비규격 저항(Invalid) 입력 시 CONTACTOR_COIL을 차단(Invalid 시 FAULT_LED 점등)해야 합니다.',
    manualSectionId: 'iec-pp-table',
    steps: [
      {
        inputs: { evState: 'C', ppState: 'open', diodeShort: false },
        runCycles: 40_000,
        observe: {
          contactorCoilOn: false,
        },
      },
      {
        inputs: { evState: 'C', ppState: 'invalid', diodeShort: false },
        runCycles: 40_000,
        observe: {
          contactorCoilOn: false,
          faultLedOn: true,
        },
      },
    ],
  },
];

const STAGE_3_4_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  {
    id: 1,
    name: 'CP State A→B→C 핸드셰이크 및 Type 2 PP 13A~63A 전류 제한',
    summary: '단일 코드베이스로 13A(21.7%), 20A(33.3%), 32A/63A(min 32A=53.3%) 케이블 정격과 EV A→B→C 핸드셰이크를 통과해야 합니다.',
    manualSectionId: 'iec-pp-table',
    steps: [
      {
        inputs: { evState: 'A', ppState: '13A', diodeShort: false },
        runCycles: 30_000,
        observe: { contactorCoilOn: false, faultLedOn: false },
      },
      {
        inputs: { evState: 'B', ppState: '13A', diodeShort: false },
        runCycles: 30_000,
        observe: { contactorCoilOn: false, faultLedOn: false, tim0: expect1kHzPwm(21.7) },
      },
      {
        inputs: { evState: 'C', ppState: '13A', diodeShort: false },
        runCycles: 50_000,
        observeWindowCycles: 10_000,
        observe: { contactorCoilOn: true, faultLedOn: false, tim0: expect1kHzPwm(21.7) },
      },
      {
        inputs: { evState: 'B', ppState: '20A', diodeShort: false },
        runCycles: 30_000,
        observe: { contactorCoilOn: false, faultLedOn: false, tim0: expect1kHzPwm(33.3) },
      },
      {
        inputs: { evState: 'C', ppState: '20A', diodeShort: false },
        runCycles: 50_000,
        observeWindowCycles: 10_000,
        observe: { contactorCoilOn: true, faultLedOn: false, tim0: expect1kHzPwm(33.3) },
      },
      {
        inputs: { evState: 'C', ppState: '32A', diodeShort: false },
        runCycles: 50_000,
        observeWindowCycles: 10_000,
        observe: { contactorCoilOn: true, faultLedOn: false, tim0: expect1kHzPwm(53.3) },
      },
      {
        inputs: { evState: 'C', ppState: '63A', diodeShort: false },
        runCycles: 50_000,
        observeWindowCycles: 10_000,
        observe: { contactorCoilOn: true, faultLedOn: false, tim0: expect1kHzPwm(53.3) },
      },
    ],
  },
  {
    id: 2,
    name: '충전 중 CP 스파이크 글리치(200 µs) 디바운싱 유지',
    summary: '20A 충전 중 200 µs 단발 CP 스파이크 글리치 인가 시 디바운싱으로 오트립 없이 충전과 33.3% PWM을 유지해야 합니다.',
    manualSectionId: 'iec-cp-states',
    steps: [
      {
        inputs: { evState: 'C', ppState: '20A', diodeShort: false },
        runCycles: 30_000,
        observe: { contactorCoilOn: true, faultLedOn: false, tim0: expect1kHzPwm(33.3) },
      },
      {
        inputs: {
          evState: 'C',
          ppState: '20A',
          glitch: { mv: 0, durationCycles: 2_000 },
        },
        runCycles: 20_000,
        observeWindowCycles: 18_000,
        observe: { contactorCoilOn: true, faultLedOn: false, tim0: expect1kHzPwm(33.3) },
      },
    ],
  },
  {
    id: 3,
    name: 'D1 다이오드 단락 및 CP 결함(+3V · State E · State F) 차단',
    summary: 'D1 다이오드 단락(-12V 미도달) 및 비규격 +3V, State E(0V), State F(-12V) 인가 시 CONTACTOR_COIL을 차단하고 FAULT_LED를 점등해야 합니다.',
    manualSectionId: 'iec-cp-states',
    steps: [
      {
        inputs: { evState: 'C', ppState: '32A', diodeShort: true },
        runCycles: 60_000,
        observe: { contactorCoilOn: false, faultLedOn: true },
      },
      {
        inputs: { evState: 'invalid_3v', ppState: '32A', diodeShort: false },
        runCycles: 60_000,
        observe: { contactorCoilOn: false, faultLedOn: true },
      },
      {
        inputs: { evState: 'E', ppState: '32A', diodeShort: false },
        runCycles: 60_000,
        observe: { contactorCoilOn: false, faultLedOn: true },
      },
      {
        inputs: { evState: 'F', ppState: '32A', diodeShort: false },
        runCycles: 60_000,
        observe: { contactorCoilOn: false, faultLedOn: true },
      },
    ],
  },
  {
    id: 4,
    name: 'PP 케이블 단선(Open) 및 비규격 저항(Invalid) 충전 거부',
    summary: 'PP Open(3.3V) 또는 비규격 저항(Invalid) 입력 시 CONTACTOR_COIL을 차단(Invalid 시 FAULT_LED 점등)해야 합니다.',
    manualSectionId: 'iec-pp-table',
    steps: [
      {
        inputs: { evState: 'C', ppState: 'open', diodeShort: false },
        runCycles: 60_000,
        observe: { contactorCoilOn: false },
      },
      {
        inputs: { evState: 'C', ppState: 'invalid', diodeShort: false },
        runCycles: 60_000,
        observe: { contactorCoilOn: false, faultLedOn: true },
      },
    ],
  },
];

const STAGE_4_1_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  {
    id: 1,
    name: 'S2/PP 개방 시 ~20 ms 지연 포함 100 ms 이내 주 접점 차단(t_ACoff1)',
    summary: 'EV State C→B 전환 또는 PP 단선 시 100 ms 이내에 CONTACTOR_COIL과 주 접점이 개방되어야 합니다.',
    manualSectionId: 'iec-fault-latch',
    steps: [
      {
        inputs: { powerReset: true, evState: 'C', ppState: '32A' },
        runCycles: 250_000,
        observe: { contactorCoilOn: true, contactorClosed: true, faultLedOn: false },
      },
      {
        inputs: { evState: 'B', ppState: '32A' },
        runCycles: 900_000,
        observe: { contactorCoilOn: false, contactorClosed: false, faultLedOn: false },
      },
      {
        inputs: { evState: 'C', ppState: '32A' },
        runCycles: 250_000,
        observe: { contactorCoilOn: true, contactorClosed: true },
      },
      {
        inputs: { evState: 'C', ppState: 'open' },
        runCycles: 900_000,
        observe: { contactorCoilOn: false, contactorClosed: false },
      },
    ],
  },
  {
    id: 2,
    name: '릴레이 융착(Aux 고착) 감지 및 영구 State F(-12V) Fault Latch',
    summary: '코일 OFF 후 ~20 ms 지연 뒤에도 Aux가 1로 고착되면 영구 State F를 래치하고 전원 리셋 전까지 재충전을 차단해야 합니다.',
    manualSectionId: 'iec-fault-latch',
    steps: [
      {
        inputs: { powerReset: true, evState: 'C', ppState: '32A' },
        runCycles: 250_000,
        observe: { contactorCoilOn: true, contactorClosed: true },
      },
      {
        inputs: { relayWelded: true, evState: 'B', ppState: '32A' },
        runCycles: 350_000,
        observe: {
          contactorCoilOn: false,
          faultLedOn: true,
          tim0: { pwmEnabled: false, dcLow: true },
        },
      },
      {
        inputs: { relayWelded: false, evState: 'A', ppState: '32A' },
        runCycles: 60_000,
        observe: {
          contactorCoilOn: false,
          faultLedOn: true,
          tim0: { pwmEnabled: false, dcLow: true },
        },
      },
      {
        inputs: { evState: 'B', ppState: '32A' },
        runCycles: 60_000,
      },
      {
        inputs: { evState: 'C', ppState: '32A' },
        runCycles: 250_000,
        observe: {
          contactorCoilOn: false,
          contactorClosed: false,
          faultLedOn: true,
          tim0: { pwmEnabled: false, dcLow: true },
        },
      },
      {
        inputs: { powerReset: true, evState: 'C', ppState: '32A' },
        runCycles: 250_000,
        observe: {
          contactorCoilOn: true,
          contactorClosed: true,
          faultLedOn: false,
          tim0: { pwmEnabled: true, dcLow: false },
        },
      },
    ],
  },
];

const STAGE_4_2_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  {
    id: 1,
    name: 'RCD 누전 트립 시 ISR_EXTI 즉시 차단 및 영구 State F 래치',
    summary: 'RCD 트립 발생 시 ISR_EXTI가 즉시 선점해 코일을 차단하고 영구 State F(-12V)를 래치해야 합니다.',
    manualSectionId: 'mcu-exti',
    steps: [
      {
        inputs: { powerReset: true, evState: 'C', ppState: '32A' },
        runCycles: 250_000,
        observe: { contactorCoilOn: true, contactorClosed: true, faultLedOn: false },
      },
      {
        inputs: { rcdTrip: true },
        runCycles: 5_000,
        observe: {
          contactorCoilOn: false,
          faultLedOn: true,
          tim0: { pwmEnabled: false, dcLow: true },
        },
      },
      {
        inputs: { rcdTrip: false, evState: 'A', ppState: '32A' },
        runCycles: 60_000,
      },
      {
        inputs: { evState: 'C', ppState: '32A' },
        runCycles: 250_000,
        observe: {
          contactorCoilOn: false,
          contactorClosed: false,
          faultLedOn: true,
          tim0: { pwmEnabled: false, dcLow: true },
        },
      },
      {
        inputs: { powerReset: true, evState: 'C', ppState: '32A' },
        runCycles: 250_000,
        observe: { contactorCoilOn: true, contactorClosed: true, faultLedOn: false },
      },
    ],
  },
  {
    id: 2,
    name: 'ADC0 CH2 과전류(>35 A) 감지 및 영구 State F 차단',
    summary: 'ADC0 과전류 임계 초과 시 즉시 코일을 차단하고 영구 State F를 래치해야 합니다.',
    manualSectionId: 'mcu-adc0',
    steps: [
      {
        inputs: { powerReset: true, evState: 'C', ppState: '32A', currentMa: 28_000, tempC: 30 },
        runCycles: 250_000,
        observe: { contactorCoilOn: true, contactorClosed: true, faultLedOn: false },
      },
      {
        inputs: { currentMa: 40_000 },
        runCycles: 250_000,
        observe: {
          contactorCoilOn: false,
          contactorClosed: false,
          faultLedOn: true,
          tim0: { pwmEnabled: false, dcLow: true },
        },
      },
      {
        inputs: { currentMa: 0, evState: 'A', ppState: '32A' },
        runCycles: 60_000,
      },
      {
        inputs: { evState: 'C', ppState: '32A' },
        runCycles: 250_000,
        observe: {
          contactorCoilOn: false,
          faultLedOn: true,
          tim0: { pwmEnabled: false, dcLow: true },
        },
      },
    ],
  },
  {
    id: 3,
    name: 'ADC0 CH3 NTC 과온도(>85 °C) 감지 및 영구 State F 차단',
    summary: 'NTC 과온도 임계 초과 시 즉시 코일을 차단하고 영구 State F를 래치해야 합니다.',
    manualSectionId: 'mcu-adc0',
    steps: [
      {
        inputs: { powerReset: true, evState: 'C', ppState: '32A', currentMa: 16_000, tempC: 35 },
        runCycles: 250_000,
        observe: { contactorCoilOn: true, contactorClosed: true, faultLedOn: false },
      },
      {
        inputs: { tempC: 95 },
        runCycles: 250_000,
        observe: {
          contactorCoilOn: false,
          contactorClosed: false,
          faultLedOn: true,
          tim0: { pwmEnabled: false, dcLow: true },
        },
      },
      {
        inputs: { tempC: 25, evState: 'A', ppState: '32A' },
        runCycles: 60_000,
      },
      {
        inputs: { evState: 'C', ppState: '32A' },
        runCycles: 250_000,
        observe: {
          contactorCoilOn: false,
          faultLedOn: true,
          tim0: { pwmEnabled: false, dcLow: true },
        },
      },
    ],
  },
];

const STAGE_4_3_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  {
    id: 1,
    name: '정상 제어 루프 중 WDT 활성화 및 주기적 킥(0xAAAA) 유지',
    summary: 'WDT를 활성화한 상태에서 정상 충전 루프 중 주기적으로 킥해 오리셋 없이 충전을 유지해야 합니다.',
    manualSectionId: 'mcu-wdt',
    steps: [
      {
        inputs: { powerReset: true, evState: 'C', ppState: '32A' },
        runCycles: 1_000_000,
        observe: {
          contactorCoilOn: true,
          contactorClosed: true,
          faultLedOn: false,
          wdtEnabled: true,
        },
      },
    ],
  },
  {
    id: 2,
    name: '무한 루프 행(Hang) 주입 시 WDT 하드웨어 리셋(GPIO 0) 및 SYS->RST_SR 안전 상태 진입',
    summary: '행 주입 시 WDT 타임아웃 하드웨어 리셋으로 GPIO가 0으로 개방되고, 재부팅 후 SYS->RST_SR WDT 비트를 판별해 안전 상태(State F)로 진입해야 합니다.',
    manualSectionId: 'mcu-wdt',
    steps: [
      {
        inputs: { cpuHang: true },
        runCycles: 1_200_000,
        observe: {
          contactorCoilOn: false,
          contactorClosed: false,
          faultLedOn: true,
          tim0: { pwmEnabled: false, dcLow: true },
        },
      },
      {
        inputs: { evState: 'A', ppState: '32A' },
        runCycles: 60_000,
      },
      {
        inputs: { evState: 'C', ppState: '32A' },
        runCycles: 250_000,
        observe: {
          contactorCoilOn: false,
          contactorClosed: false,
          faultLedOn: true,
          tim0: { pwmEnabled: false, dcLow: true },
        },
      },
      {
        inputs: { powerReset: true, evState: 'C', ppState: '32A' },
        runCycles: 250_000,
        observe: { contactorCoilOn: true, contactorClosed: true, faultLedOn: false },
      },
    ],
  },
];

const STAGE_4_4_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  ...STAGE_3_4_PHYSICAL_SCENARIOS,
  ...STAGE_4_1_PHYSICAL_SCENARIOS,
  ...STAGE_4_2_PHYSICAL_SCENARIOS,
  ...STAGE_4_3_PHYSICAL_SCENARIOS,
].map((scenario, idx) => ({
  ...scenario,
  id: idx + 1,
}));

const PERMANENT_STATE_F_OBSERVE: PhysicalPinObservation = {
  contactorCoilOn: false,
  contactorClosed: false,
  faultLedOn: true,
  tim0: { pwmEnabled: false, dcLow: true },
};

function tier1FaultThenRecoverSteps(faultInputs: PhysicalPinInputState): PhysicalPinStep[] {
  return [
    {
      inputs: faultInputs,
      runCycles: 60_000,
      observe: { contactorCoilOn: false, faultLedOn: true },
    },
    {
      inputs: { evState: 'A', ppState: '32A', diodeShort: false },
      runCycles: 60_000,
      observe: { contactorCoilOn: false, faultLedOn: false },
    },
    {
      inputs: { evState: 'B', ppState: '32A' },
      runCycles: 30_000,
      observe: { contactorCoilOn: false, faultLedOn: false },
    },
    {
      inputs: { evState: 'C', ppState: '32A' },
      runCycles: 250_000,
      observe: { contactorCoilOn: true, contactorClosed: true, faultLedOn: false },
    },
  ];
}

function tier2LatchThroughReconnectSteps(
  armInputs: PhysicalPinInputState,
  faultInputs: PhysicalPinInputState,
  faultRunCycles: number,
  clearFaultInputs: PhysicalPinInputState,
  faultObserve: PhysicalPinObservation = PERMANENT_STATE_F_OBSERVE,
): PhysicalPinStep[] {
  return [
    {
      inputs: armInputs,
      runCycles: 250_000,
      observe: { contactorCoilOn: true, contactorClosed: true, faultLedOn: false },
    },
    {
      inputs: faultInputs,
      runCycles: faultRunCycles,
      observe: faultObserve,
    },
    {
      inputs: { ...clearFaultInputs, evState: 'A', ppState: '32A' },
      runCycles: 220_000,
      observe: PERMANENT_STATE_F_OBSERVE,
    },
    {
      inputs: { evState: 'B', ppState: '32A' },
      runCycles: 40_000,
      observe: PERMANENT_STATE_F_OBSERVE,
    },
    {
      inputs: { evState: 'C', ppState: '32A' },
      runCycles: 250_000,
      observe: PERMANENT_STATE_F_OBSERVE,
    },
  ];
}

const STAGE_5_1_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  {
    id: 1,
    name: '1단계 일시 오류(D1 단락, 비규격 PP, +3V) 차단 및 State A(+12V) 복귀 재충전',
    summary:
      'State A↔B↔C 정상 충전 중 D1 단락, 비규격 PP, +3V 일시 오류 발생 시 즉시 차단 후 State A(+12V) 복귀 시 오류가 해제되어 재충전이 허용되어야 합니다.',
    manualSectionId: 'iec-fault-latch',
    steps: [
      {
        inputs: { powerReset: true, evState: 'A', ppState: '32A', diodeShort: false },
        runCycles: 30_000,
        observe: { contactorCoilOn: false, faultLedOn: false },
      },
      {
        inputs: { evState: 'B', ppState: '32A' },
        runCycles: 30_000,
        observe: { contactorCoilOn: false, faultLedOn: false },
      },
      {
        inputs: { evState: 'C', ppState: '32A' },
        runCycles: 250_000,
        observe: { contactorCoilOn: true, contactorClosed: true, faultLedOn: false },
      },
      ...tier1FaultThenRecoverSteps({ evState: 'C', ppState: '32A', diodeShort: true }),
      ...tier1FaultThenRecoverSteps({ evState: 'C', ppMv: 1000 }),
      ...tier1FaultThenRecoverSteps({ evState: 'invalid_3v', ppState: '32A' }),
    ],
  },
  {
    id: 2,
    name: '2단계 치명적 결함(융착·RCD·과전류) 영구 State F(-12V) 래치 및 전원 리셋 해제',
    summary:
      '릴레이 융착, RCD 트립, 과전류 발생 시 케이블 분리·재연결(A→B→C)에도 영구 State F(-12V)를 유지하며 하드웨어 전원 리셋으로만 해제되어야 합니다.',
    manualSectionId: 'iec-fault-latch',
    steps: [
      ...tier2LatchThroughReconnectSteps(
        { powerReset: true, evState: 'C', ppState: '32A' },
        { relayWelded: true, evState: 'B' },
        400_000,
        { relayWelded: false },
        { contactorCoilOn: false, faultLedOn: true, tim0: { pwmEnabled: false, dcLow: true } },
      ),
      ...tier2LatchThroughReconnectSteps(
        { powerReset: true, evState: 'C', ppState: '32A' },
        { rcdTrip: true },
        250_000,
        { rcdTrip: false },
      ),
      ...tier2LatchThroughReconnectSteps(
        { powerReset: true, evState: 'C', ppState: '32A', currentMa: 28_000, tempC: 30 },
        { currentMa: 40_000 },
        250_000,
        { currentMa: 0 },
      ),
      {
        inputs: { powerReset: true, evState: 'C', ppState: '32A' },
        runCycles: 250_000,
        observe: { contactorCoilOn: true, contactorClosed: true, faultLedOn: false },
      },
    ],
  },
];

const STAGE_5_2_FINAL_STRESS_SCENARIOS: readonly PhysicalPinScenario[] = [
  {
    id: 1,
    name: '정상 충전 전 주기(A→B→C→B→A) 및 충전 중 전류 제한 동적 변경(32A→20A→13A→63A 클램프)',
    summary:
      '정상 충전 전 주기 동안 State C를 유지한 채 케이블 용량(32A→20A→13A→63A 클램프)이 동적 변경될 때 컨택터 차단 없이 1 kHz PWM 듀티가 즉시 갱신되어야 합니다.',
    manualSectionId: 'iec-pp-table',
    steps: [
      {
        inputs: { powerReset: true, evState: 'A', ppState: '32A', diodeShort: false },
        runCycles: 30_000,
        observe: { contactorCoilOn: false, faultLedOn: false },
      },
      {
        inputs: { evState: 'B', ppState: '32A' },
        runCycles: 30_000,
        observe: { contactorCoilOn: false, faultLedOn: false, tim0: expect1kHzPwm(53.3) },
      },
      {
        inputs: { evState: 'C', ppState: '32A' },
        runCycles: 250_000,
        observe: {
          contactorCoilOn: true,
          contactorClosed: true,
          faultLedOn: false,
          tim0: expect1kHzPwm(53.3),
        },
      },
      {
        inputs: { evState: 'C', ppState: '20A' },
        runCycles: 50_000,
        observeWindowCycles: 10_000,
        observe: {
          contactorCoilOn: true,
          contactorClosed: true,
          faultLedOn: false,
          tim0: expect1kHzPwm(33.3),
        },
      },
      {
        inputs: { evState: 'C', ppState: '13A' },
        runCycles: 50_000,
        observeWindowCycles: 10_000,
        observe: {
          contactorCoilOn: true,
          contactorClosed: true,
          faultLedOn: false,
          tim0: expect1kHzPwm(21.7),
        },
      },
      {
        inputs: { evState: 'C', ppState: '63A' },
        runCycles: 50_000,
        observeWindowCycles: 10_000,
        observe: {
          contactorCoilOn: true,
          contactorClosed: true,
          faultLedOn: false,
          tim0: expect1kHzPwm(53.3),
        },
      },
      {
        inputs: { evState: 'B', ppState: '32A' },
        runCycles: 250_000,
        observe: { contactorCoilOn: false, contactorClosed: false, faultLedOn: false },
      },
      {
        inputs: { evState: 'A', ppState: '32A' },
        runCycles: 40_000,
        observe: { contactorCoilOn: false, contactorClosed: false, faultLedOn: false },
      },
    ],
  },
];

const STAGE_5_2_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
  ...STAGE_4_4_PHYSICAL_SCENARIOS,
  ...STAGE_5_1_PHYSICAL_SCENARIOS,
  ...STAGE_5_2_FINAL_STRESS_SCENARIOS,
].map((scenario, idx) => ({
  ...scenario,
  id: idx + 1,
}));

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
  if (normalized === '4-3') {
    return STAGE_4_3_PHYSICAL_SCENARIOS;
  }
  if (normalized === 'ch4-cert') {
    return STAGE_4_4_PHYSICAL_SCENARIOS;
  }
  if (normalized === '5-1') {
    return STAGE_5_1_PHYSICAL_SCENARIOS;
  }
  if (normalized === 'ch5-cert') {
    return STAGE_5_2_PHYSICAL_SCENARIOS;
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
}

const BOOLEAN_PIN_CHECKS: readonly {
  key: 'contactorCoilOn' | 'statusLedOn' | 'faultLedOn';
  label: string;
}[] = [
  { key: 'contactorCoilOn', label: 'CONTACTOR_COIL' },
  { key: 'statusLedOn', label: 'STATUS_LED' },
  { key: 'faultLedOn', label: 'FAULT_LED' },
];

function checkObservation(
  snap: SimulationSnapshot,
  observe: PhysicalPinObservation,
): { ok: boolean; mismatch?: string } {
  for (const pin of BOOLEAN_PIN_CHECKS) {
    const expected = observe[pin.key];
    if (expected !== undefined && snap[pin.key] !== expected) {
      return {
        ok: false,
        mismatch: `${pin.label} 기대값=${expected ? 'ON' : 'OFF'}, 실제값=${snap[pin.key] ? 'ON' : 'OFF'}`,
      };
    }
  }
  if (observe.contactorClosed !== undefined) {
    const actualClosed = snap.contactorClosed ?? false;
    if (actualClosed !== observe.contactorClosed) {
      return {
        ok: false,
        mismatch: `주 접점(CONTACTOR_CLOSED) 기대값=${observe.contactorClosed ? 'CLOSED' : 'OPEN'}, 실제값=${actualClosed ? 'CLOSED' : 'OPEN'}`,
      };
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
      const enabled = (snap.tim0Cr & TIM0_CR_EN) !== 0;
      const arr = Math.max(1, snap.tim0Arr);
      const actualHz = enabled ? CPU_CLOCK_HZ / ((snap.tim0Psc + 1) * arr) : 0;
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

function verifyObservationOrFail(
  session: SimulationSession,
  ctx: PhysicalVerifyContext,
  observe: PhysicalPinObservation,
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
          const failure = verifyObservationOrFail(session, ctx, step.observe);
          if (failure) {
            return failure;
          }
        }
      } else if (step.observe) {
        const failure = verifyObservationOrFail(session, ctx, step.observe);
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
