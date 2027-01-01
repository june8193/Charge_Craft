import {
  corruptOneBitE2eFrame,
  encodeVcuStatusFrame,
} from '../VehicleCanBusModel';
import { makeEvccArmStep, makeEvccVcuBmsFrames, stampDbcRxFrame } from './builders';
import type { PhysicalPinScenario } from './types';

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

export const CH5_PHYSICAL_SCENARIOS: Readonly<Record<string, readonly PhysicalPinScenario[]>> = {
  '5-1': STAGE_5_1_PHYSICAL_SCENARIOS,
  '5-2': STAGE_5_2_PHYSICAL_SCENARIOS,
  '5-3': STAGE_5_3_PHYSICAL_SCENARIOS,
  'ch5-cert': STAGE_5_4_PHYSICAL_SCENARIOS,
};
