import {
  SECC_PRIMARY_IPV6,
  SECC_PRIMARY_TCP_PORT,
  type SeccSdpFaultConfig,
} from '../SeccSdpModel';
import {
  makeCh6AcNonRegressionScenario,
  makeCh7V2gScenario,
  makeEvccVcuBmsFrames,
} from './builders';
import type { PhysicalPinScenario, PhysicalPinStep } from './types';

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

export const CH7_PHYSICAL_SCENARIOS: Readonly<Record<string, readonly PhysicalPinScenario[]>> = {
  '7-1': STAGE_7_1_PHYSICAL_SCENARIOS,
  b5: STAGE_B5_PHYSICAL_SCENARIOS,
  '7-2': STAGE_7_2_PHYSICAL_SCENARIOS,
  'ch7-cert': STAGE_CH7_CERT_PHYSICAL_SCENARIOS,
};
