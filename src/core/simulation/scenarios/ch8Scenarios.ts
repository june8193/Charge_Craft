import type { SeccV2gFaultConfig } from '../SeccV2gModel';
import {
  makeCh6AcNonRegressionScenario,
  makeCh7V2gScenario,
  makeEvccVcuBmsFrames,
} from './builders';
import type { PhysicalPinInputState, PhysicalPinScenario, PhysicalPinStep } from './types';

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
        runCycles: 20_000_000,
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
    runCycles: 20_000_000,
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

export const CH8_PHYSICAL_SCENARIOS: Readonly<Record<string, readonly PhysicalPinScenario[]>> = {
  '8-1': STAGE_8_1_PHYSICAL_SCENARIOS,
  '8-2': STAGE_8_2_PHYSICAL_SCENARIOS,
  '8-3': STAGE_8_3_PHYSICAL_SCENARIOS,
  'ch8-cert': STAGE_CH8_CERT_PHYSICAL_SCENARIOS,
};
