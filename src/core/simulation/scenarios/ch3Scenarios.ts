import type { PhysicalPinScenario } from './types';

export const DEFAULT_CH3_PHYSICAL_SCENARIOS: readonly PhysicalPinScenario[] = [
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

export const CH3_PHYSICAL_SCENARIOS: Readonly<Record<string, readonly PhysicalPinScenario[]>> = {
  '3-1': STAGE_3_1_PHYSICAL_SCENARIOS,
  b2: STAGE_B2_PHYSICAL_SCENARIOS,
  '3-2': STAGE_3_2_PHYSICAL_SCENARIOS,
  '3-3': STAGE_3_3_PHYSICAL_SCENARIOS,
  'ch3-cert': STAGE_3_4_PHYSICAL_SCENARIOS,
};
