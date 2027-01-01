import {
  corruptOneBitE2eFrame,
  encodeBmsStatusFrame,
  encodeObcStatusFrame,
  encodeVcuStatusFrame,
} from '../VehicleCanBusModel';
import { stampDbcRxFrame } from './builders';
import type { HarnessScenarioMeta, PhysicalPinScenario } from './types';

const STAGE_B3_SCENARIOS: readonly HarnessScenarioMeta[] = [
  {
    id: 1,
    name: '전류/NTC 온도 IIR 필터 수렴 정확도 검증',
    summary: '64샘플 스텝 응답 후 전류(16.0 A ± 0.2 A)와 NTC 온도(45.0 °C ± 0.5 °C)가 허용 오차 내로 수렴해야 합니다.',
    manualSectionId: 'c-fpu-guide',
  },
  {
    id: 2,
    name: '실시간 센서 필터 사이클 예산 통과 (<= 30,000 cyc)',
    summary: '단정밀도 HW FPU(-march=rv32imf) + float 리터럴(f 접미사) 또는 고정소수점 최적화로 Soft-Float/double 승격 오버헤드를 제거해야 합니다.',
    manualSectionId: 'c-fpu-guide',
  },
];

export const CH4_HARNESS_SCENARIOS: Readonly<Record<string, readonly HarnessScenarioMeta[]>> = {
  b3: STAGE_B3_SCENARIOS,
};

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

export const CH4_PHYSICAL_SCENARIOS: Readonly<Record<string, readonly PhysicalPinScenario[]>> = {
  '4-1': STAGE_4_1_PHYSICAL_SCENARIOS,
  '4-2': STAGE_4_2_PHYSICAL_SCENARIOS,
  b4: STAGE_B4_PHYSICAL_SCENARIOS,
  '4-3': STAGE_4_3_PHYSICAL_SCENARIOS,
  'ch4-cert': STAGE_4_4_PHYSICAL_SCENARIOS,
};
