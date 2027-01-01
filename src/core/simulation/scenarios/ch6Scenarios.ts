import { makeCh6AcNonRegressionScenario, makeEvccVcuBmsFrames } from './builders';
import type { PhysicalPinScenario } from './types';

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

export const CH6_PHYSICAL_SCENARIOS: Readonly<Record<string, readonly PhysicalPinScenario[]>> = {
  '6-1': STAGE_6_1_PHYSICAL_SCENARIOS,
  '6-2': STAGE_6_2_PHYSICAL_SCENARIOS,
  '6-3': STAGE_6_3_PHYSICAL_SCENARIOS,
  'ch6-cert': STAGE_CH6_CERT_PHYSICAL_SCENARIOS,
};
