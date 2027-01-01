export const V2G_EXI_HEADER_BYTE = 0x80;

export const V2G_MSG_SUPPORTED_APP_PROTOCOL_REQ = 0x01;
export const V2G_MSG_SUPPORTED_APP_PROTOCOL_RES = 0x02;
export const V2G_MSG_SESSION_SETUP_REQ = 0x10;
export const V2G_MSG_SESSION_SETUP_RES = 0x11;
export const V2G_MSG_SERVICE_DISCOVERY_REQ = 0x20;
export const V2G_MSG_SERVICE_DISCOVERY_RES = 0x21;
export const V2G_MSG_PAYMENT_SERVICE_SEL_REQ = 0x30;
export const V2G_MSG_PAYMENT_SERVICE_SEL_RES = 0x31;
export const V2G_MSG_AUTHORIZATION_REQ = 0x40;
export const V2G_MSG_AUTHORIZATION_RES = 0x41;
export const V2G_MSG_CHARGE_PARAM_DISCOVERY_REQ = 0x50;
export const V2G_MSG_CHARGE_PARAM_DISCOVERY_RES = 0x51;
export const V2G_MSG_CABLE_CHECK_REQ = 0x60;
export const V2G_MSG_CABLE_CHECK_RES = 0x61;
export const V2G_MSG_PRE_CHARGE_REQ = 0x70;
export const V2G_MSG_PRE_CHARGE_RES = 0x71;
export const V2G_MSG_POWER_DELIVERY_REQ = 0x80;
export const V2G_MSG_POWER_DELIVERY_RES = 0x81;
export const V2G_MSG_CURRENT_DEMAND_REQ = 0x90;
export const V2G_MSG_CURRENT_DEMAND_RES = 0x91;
export const V2G_MSG_WELDING_DETECTION_REQ = 0xa0;
export const V2G_MSG_WELDING_DETECTION_RES = 0xa1;
export const V2G_MSG_SESSION_STOP_REQ = 0xb0;
export const V2G_MSG_SESSION_STOP_RES = 0xb1;

export const V2G_RC_OK = 0;
export const V2G_RC_OK_NEW_SESSION_ESTABLISHED = 1;
export const V2G_RC_FAILED = 10;
export const V2G_RC_FAILED_SEQUENCE_ERROR = 11;
export const V2G_RC_FAILED_UNKNOWN_SESSION = 13;
export const V2G_RC_FAILED_PAYMENT_SEL_INVALID = 14;

export const V2G_SAP_RC_OK_NEGOTIATED = 0;
export const V2G_SAP_RC_FAILED_NO_NEG = 2;

export const V2G_PAYMENT_EIM = 0;
export const V2G_ETM_DC_EXTENDED = 3;
export const V2G_PROC_FINISHED = 0;
export const V2G_PROC_ONGOING = 1;

export const V2G_ISOLATION_INVALID = 0;
export const V2G_ISOLATION_VALID = 1;
export const V2G_ISOLATION_WARNING = 2;
export const V2G_ISOLATION_FAULT = 3;

export const V2G_EVSE_STATUS_NOT_READY = 0;
export const V2G_EVSE_STATUS_READY = 1;
export const V2G_EVSE_STATUS_SHUTDOWN = 2;
export const V2G_EVSE_STATUS_ISOLATION_MONITORING = 4;
export const V2G_EVSE_STATUS_MALFUNCTION = 6;

export const V2G_EVCC_MSG_TIMEOUT_MS = 2000;
export const V2G_PRECHARGE_VOLTAGE_TOLERANCE_V = 20;
const CYCLES_PER_MS = 10_000;
const DYNAMIC_TICK_CYCLES = 10 * CYCLES_PER_MS;
const WELD_MIN_VOLTAGE_V = 300;

export type SeccV2gPhase =
  | 'DISCONNECTED'
  | 'CONNECTED'
  | 'APP_PROTOCOL_NEGOTIATED'
  | 'SESSION_SETUP'
  | 'SERVICE_DISCOVERED'
  | 'PAYMENT_SELECTED'
  | 'AUTHORIZED'
  | 'CHARGE_PARAMS_READY'
  | 'CABLE_CHECK_ONGOING'
  | 'CABLE_CHECK_FINISHED'
  | 'PRE_CHARGE'
  | 'POWER_DELIVERY_STARTED'
  | 'CURRENT_DEMAND'
  | 'POWER_DELIVERY_STOPPED'
  | 'WELDING_DETECTION'
  | 'SESSION_STOPPED'
  | 'FAILED'
  | 'CLOSED';

export type SeccV2gStepName =
  | 'none'
  | 'SupportedAppProtocol'
  | 'SessionSetup'
  | 'ServiceDiscovery'
  | 'PaymentServiceSelection'
  | 'Authorization'
  | 'ChargeParameterDiscovery'
  | 'CableCheck'
  | 'PreCharge'
  | 'PowerDelivery'
  | 'CurrentDemand'
  | 'WeldingDetection'
  | 'SessionStop';

export type SeccIsolationStatusLabel = 'INVALID' | 'VALID' | 'WARNING' | 'FAULT';

export interface SeccV2gFaultConfig {
  responseDelayMs: number;
  injectFailedResponseAt: SeccV2gStepName;
  insulationFault?: boolean;
  prechargeStall?: boolean;
  dcContactorWeld?: boolean;
}

export interface SeccV2gState {
  phase: SeccV2gPhase;
  tcpConnected: boolean;
  tcpClosedCleanly: boolean;
  sessionIdHex: string;
  requestCount: number;
  responseCount: number;
  chargeParamsReady: boolean;
  cableCheckFinished: boolean;
  dcBusVoltageV: number;
  dcBusCurrentA: number;
  prematureDcRelayClose: boolean;
  hotRelayOpen: boolean;
  prematureInletUnlock: boolean;
  isolationStatus: SeccIsolationStatusLabel;
  lastErrorCode: number | null;
  faults: SeccV2gFaultConfig;
}

const DEFAULT_SESSION_ID = new Uint8Array([0x15, 0x11, 0x82, 0x00, 0x00, 0x00, 0x00, 0x01]);
const DEFAULT_EVSE_ID = 'DE*CC*E0001';

const V2GTP_VER = 0x01;
const V2GTP_INV_VER = 0xfe;
const V2GTP_PTYPE_EXI = 0x8001;
const V2GTP_HEADER_BYTES = 8;
const EXI_HEADER_OFFSET = V2GTP_HEADER_BYTES;
const EXI_MSGTYPE_OFFSET = V2GTP_HEADER_BYTES + 1;
const EXI_SAP_RC_OFFSET = V2GTP_HEADER_BYTES + 2;
const EXI_RES_RC_OFFSET = V2GTP_HEADER_BYTES + 10;
const EXI_CPD_MAX_V_OFFSET = V2GTP_HEADER_BYTES + 12;
const EXI_CPD_MAX_A_OFFSET = V2GTP_HEADER_BYTES + 14;

function createDefaultFaults(): SeccV2gFaultConfig {
  return {
    responseDelayMs: 0,
    injectFailedResponseAt: 'none',
    insulationFault: false,
    prechargeStall: false,
    dcContactorWeld: false,
  };
}

export function createDefaultSeccV2gState(): SeccV2gState {
  return {
    phase: 'DISCONNECTED',
    tcpConnected: false,
    tcpClosedCleanly: false,
    sessionIdHex: '0000000000000000',
    requestCount: 0,
    responseCount: 0,
    chargeParamsReady: false,
    cableCheckFinished: false,
    dcBusVoltageV: 0,
    dcBusCurrentA: 0,
    prematureDcRelayClose: false,
    hotRelayOpen: false,
    prematureInletUnlock: false,
    isolationStatus: 'INVALID',
    lastErrorCode: null,
    faults: createDefaultFaults(),
  };
}

function wrapV2gtpExi(exiPayload: Uint8Array): Uint8Array {
  const out = new Uint8Array(8 + exiPayload.length);
  out[0] = 0x01;
  out[1] = 0xfe;
  out[2] = 0x80;
  out[3] = 0x01;
  out[4] = (exiPayload.length >>> 24) & 0xff;
  out[5] = (exiPayload.length >>> 16) & 0xff;
  out[6] = (exiPayload.length >>> 8) & 0xff;
  out[7] = exiPayload.length & 0xff;
  out.set(exiPayload, 8);
  return out;
}

function putU16Be(buf: Uint8Array, offset: number, val: number): void {
  buf[offset] = (val >>> 8) & 0xff;
  buf[offset + 1] = val & 0xff;
}

function getU16Be(buf: Uint8Array, offset: number): number {
  return ((buf[offset]! << 8) | buf[offset + 1]!) >>> 0;
}

function getU32Be(buf: Uint8Array, offset: number): number {
  return (((buf[offset]! << 24) | (buf[offset + 1]! << 16) | (buf[offset + 2]! << 8) | buf[offset + 3]!) >>> 0);
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

const MSG_TYPE_NAMES: Record<number, string> = {
  [V2G_MSG_SUPPORTED_APP_PROTOCOL_REQ]: 'SupportedAppProtocolReq',
  [V2G_MSG_SUPPORTED_APP_PROTOCOL_RES]: 'SupportedAppProtocolRes',
  [V2G_MSG_SESSION_SETUP_REQ]: 'SessionSetupReq',
  [V2G_MSG_SESSION_SETUP_RES]: 'SessionSetupRes',
  [V2G_MSG_SERVICE_DISCOVERY_REQ]: 'ServiceDiscoveryReq',
  [V2G_MSG_SERVICE_DISCOVERY_RES]: 'ServiceDiscoveryRes',
  [V2G_MSG_PAYMENT_SERVICE_SEL_REQ]: 'PaymentServiceSelectionReq',
  [V2G_MSG_PAYMENT_SERVICE_SEL_RES]: 'PaymentServiceSelectionRes',
  [V2G_MSG_AUTHORIZATION_REQ]: 'AuthorizationReq',
  [V2G_MSG_AUTHORIZATION_RES]: 'AuthorizationRes',
  [V2G_MSG_CHARGE_PARAM_DISCOVERY_REQ]: 'ChargeParameterDiscoveryReq',
  [V2G_MSG_CHARGE_PARAM_DISCOVERY_RES]: 'ChargeParameterDiscoveryRes',
  [V2G_MSG_CABLE_CHECK_REQ]: 'CableCheckReq',
  [V2G_MSG_CABLE_CHECK_RES]: 'CableCheckRes',
  [V2G_MSG_PRE_CHARGE_REQ]: 'PreChargeReq',
  [V2G_MSG_PRE_CHARGE_RES]: 'PreChargeRes',
  [V2G_MSG_POWER_DELIVERY_REQ]: 'PowerDeliveryReq',
  [V2G_MSG_POWER_DELIVERY_RES]: 'PowerDeliveryRes',
  [V2G_MSG_CURRENT_DEMAND_REQ]: 'CurrentDemandReq',
  [V2G_MSG_CURRENT_DEMAND_RES]: 'CurrentDemandRes',
  [V2G_MSG_WELDING_DETECTION_REQ]: 'WeldingDetectionReq',
  [V2G_MSG_WELDING_DETECTION_RES]: 'WeldingDetectionRes',
  [V2G_MSG_SESSION_STOP_REQ]: 'SessionStopReq',
  [V2G_MSG_SESSION_STOP_RES]: 'SessionStopRes',
};

export function decodeV2gtpSummary(payload: readonly number[] | Uint8Array): string | null {
  if (payload.length < V2GTP_HEADER_BYTES || payload[0] !== V2GTP_VER || payload[1] !== V2GTP_INV_VER) {
    return null;
  }
  const payloadType = ((payload[2]! << 8) | payload[3]!) >>> 0;
  if (payloadType === 0x9000) {
    return 'V2GTP SDP Req (0x9000)';
  }
  if (payloadType === 0x9001) {
    return 'V2GTP SDP Res (0x9001)';
  }
  if (
    payloadType !== V2GTP_PTYPE_EXI ||
    payload.length < EXI_MSGTYPE_OFFSET + 1 ||
    payload[EXI_HEADER_OFFSET] !== V2G_EXI_HEADER_BYTE
  ) {
    return `V2GTP (0x${payloadType.toString(16).toUpperCase().padStart(4, '0')})`;
  }
  const msgType = payload[EXI_MSGTYPE_OFFSET]!;
  const name = MSG_TYPE_NAMES[msgType] ?? `Msg(0x${msgType.toString(16).toUpperCase()})`;
  if (msgType === V2G_MSG_SUPPORTED_APP_PROTOCOL_RES && payload.length > EXI_SAP_RC_OFFSET) {
    return `${name} (${payload[EXI_SAP_RC_OFFSET] === 0 ? 'OK' : 'FAILED'})`;
  }
  if (msgType === V2G_MSG_CHARGE_PARAM_DISCOVERY_RES && payload.length >= EXI_CPD_MAX_A_OFFSET + 2) {
    const rc = payload[EXI_RES_RC_OFFSET]!;
    const maxV = ((payload[EXI_CPD_MAX_V_OFFSET]! << 8) | payload[EXI_CPD_MAX_V_OFFSET + 1]!) >>> 0;
    const maxA = ((payload[EXI_CPD_MAX_A_OFFSET]! << 8) | payload[EXI_CPD_MAX_A_OFFSET + 1]!) >>> 0;
    return `${name} (${rc === 0 ? `OK ${maxV}V/${maxA}A` : `RC=${rc}`})`;
  }
  if (msgType === V2G_MSG_PRE_CHARGE_RES && payload.length >= V2GTP_HEADER_BYTES + 15) {
    const rc = payload[EXI_RES_RC_OFFSET]!;
    const presentV = ((payload[V2GTP_HEADER_BYTES + 13]! << 8) | payload[V2GTP_HEADER_BYTES + 14]!) >>> 0;
    return `${name} (${rc === 0 ? `OK ${presentV}V` : `RC=${rc}`})`;
  }
  if (msgType === V2G_MSG_CURRENT_DEMAND_RES && payload.length >= V2GTP_HEADER_BYTES + 17) {
    const rc = payload[EXI_RES_RC_OFFSET]!;
    const presentV = ((payload[V2GTP_HEADER_BYTES + 13]! << 8) | payload[V2GTP_HEADER_BYTES + 14]!) >>> 0;
    const presentA = ((payload[V2GTP_HEADER_BYTES + 15]! << 8) | payload[V2GTP_HEADER_BYTES + 16]!) >>> 0;
    return `${name} (${rc === 0 ? `OK ${presentV}V/${presentA}A` : `RC=${rc}`})`;
  }
  if ((msgType & 0x01) === 1 && payload.length > EXI_RES_RC_OFFSET) {
    const rc = payload[EXI_RES_RC_OFFSET]!;
    return `${name} (${rc <= 2 ? 'OK' : `RC=${rc}`})`;
  }
  return name;
}

interface PendingDelayedResponse {
  readyCycle: number;
  payload: Uint8Array;
}

export class SeccV2gModel {
  private phase: SeccV2gPhase = 'DISCONNECTED';
  private tcpConnected = false;
  private tcpClosedCleanly = false;
  private sessionId = new Uint8Array(8);
  private requestCount = 0;
  private responseCount = 0;
  private chargeParamsReady = false;
  private cableCheckFinished = false;
  private cableCheckPollCount = 0;
  private dcBusVoltageV = 0;
  private dcBusCurrentA = 0;
  private lastPreChargeTargetV = 0;
  private prematureDcRelayClose = false;
  private hotRelayOpen = false;
  private prematureInletUnlock = false;
  private lastDynamicTickCycle = 0;
  private isolationStatus: SeccIsolationStatusLabel = 'INVALID';
  private lastErrorCode: number | null = null;
  private faults: SeccV2gFaultConfig = createDefaultFaults();
  private readonly delayedResponses: PendingDelayedResponse[] = [];

  reset(): void {
    this.phase = 'DISCONNECTED';
    this.tcpConnected = false;
    this.tcpClosedCleanly = false;
    this.sessionId.fill(0);
    this.requestCount = 0;
    this.responseCount = 0;
    this.chargeParamsReady = false;
    this.cableCheckFinished = false;
    this.cableCheckPollCount = 0;
    this.dcBusVoltageV = 0;
    this.dcBusCurrentA = 0;
    this.lastPreChargeTargetV = 0;
    this.prematureDcRelayClose = false;
    this.hotRelayOpen = false;
    this.prematureInletUnlock = false;
    this.lastDynamicTickCycle = 0;
    this.isolationStatus = 'INVALID';
    this.lastErrorCode = null;
    this.delayedResponses.length = 0;
  }

  patchFaults(patch: Partial<SeccV2gFaultConfig>): void {
    this.faults = { ...this.faults, ...patch };
  }

  evaluateDcRelayClose(packVoltageV: number): void {
    const diffV = Math.abs(this.dcBusVoltageV - packVoltageV);
    if (this.phase !== 'PRE_CHARGE' || diffV > V2G_PRECHARGE_VOLTAGE_TOLERANCE_V) {
      this.prematureDcRelayClose = true;
    }
  }

  evaluatePowerTeardown(): void {
    if (
      (this.phase === 'POWER_DELIVERY_STARTED' ||
        this.phase === 'CURRENT_DEMAND' ||
        this.phase === 'POWER_DELIVERY_STOPPED' ||
        this.phase === 'WELDING_DETECTION') &&
      this.dcBusCurrentA >= 5
    ) {
      this.hotRelayOpen = true;
    }
  }

  evaluateInletUnlock(): void {
    if (
      (this.phase === 'PRE_CHARGE' ||
        this.phase === 'POWER_DELIVERY_STARTED' ||
        this.phase === 'CURRENT_DEMAND' ||
        this.phase === 'POWER_DELIVERY_STOPPED' ||
        this.phase === 'WELDING_DETECTION') &&
      this.dcBusVoltageV >= 60
    ) {
      this.prematureInletUnlock = true;
    }
  }

  private getResponseDelayCycles(): number {
    return Math.max(0, Math.round(this.faults.responseDelayMs * CYCLES_PER_MS));
  }

  private hasPendingDynamicTick(): boolean {
    return (
      (this.phase === 'POWER_DELIVERY_STOPPED' && this.dcBusCurrentA > 0) ||
      (this.phase === 'WELDING_DETECTION' &&
        (this.dcBusVoltageV > 0 || (Boolean(this.faults.dcContactorWeld) && this.dcBusVoltageV < WELD_MIN_VOLTAGE_V)))
    );
  }

  tick(cycle: number): void {
    if (cycle <= this.lastDynamicTickCycle) {
      return;
    }
    const steps = Math.floor((cycle - this.lastDynamicTickCycle) / DYNAMIC_TICK_CYCLES);
    if (steps <= 0) {
      return;
    }
    if (this.hasPendingDynamicTick()) {
      if (this.phase === 'POWER_DELIVERY_STOPPED') {
        this.dcBusCurrentA = Math.max(0, this.dcBusCurrentA - steps * 25);
      } else {
        this.applyWeldingDetectionBus(steps);
      }
    }
    this.lastDynamicTickCycle += steps * DYNAMIC_TICK_CYCLES;
  }

  private applyWeldingDetectionBus(steps: number): void {
    if (this.faults.dcContactorWeld) {
      this.dcBusVoltageV = Math.max(WELD_MIN_VOLTAGE_V, this.dcBusVoltageV);
    } else if (steps > 0 && this.dcBusVoltageV > 0) {
      this.dcBusVoltageV = Math.max(0, this.dcBusVoltageV - steps * 80);
    }
  }

  getState(): SeccV2gState {
    const sessionIdHex = Array.from(this.sessionId)
      .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
      .join('');
    return {
      phase: this.phase,
      tcpConnected: this.tcpConnected,
      tcpClosedCleanly: this.tcpClosedCleanly,
      sessionIdHex,
      requestCount: this.requestCount,
      responseCount: this.responseCount,
      chargeParamsReady: this.chargeParamsReady,
      cableCheckFinished: this.cableCheckFinished,
      dcBusVoltageV: this.dcBusVoltageV,
      dcBusCurrentA: this.dcBusCurrentA,
      prematureDcRelayClose: this.prematureDcRelayClose,
      hotRelayOpen: this.hotRelayOpen,
      prematureInletUnlock: this.prematureInletUnlock,
      isolationStatus: this.isolationStatus,
      lastErrorCode: this.lastErrorCode,
      faults: { ...this.faults },
    };
  }

  onTcpConnect(_cycle: number): void {
    this.tcpConnected = true;
    this.tcpClosedCleanly = false;
    this.delayedResponses.length = 0;
    if (this.phase === 'DISCONNECTED' || this.phase === 'CLOSED') {
      this.phase = 'CONNECTED';
    }
  }

  onTcpClose(_cycle: number): void {
    this.tcpConnected = false;
    this.tcpClosedCleanly = true;
    this.delayedResponses.length = 0;
    if (this.phase !== 'DISCONNECTED') {
      this.phase = 'CLOSED';
    }
  }

  hasPendingResponses(): boolean {
    return this.tcpConnected && this.delayedResponses.length > 0;
  }

  getNextDueCycle(): number {
    return this.delayedResponses[0]?.readyCycle ?? Number.MAX_SAFE_INTEGER;
  }

  getNextWakeCycle(currentCycle: number): number {
    const delayCycles = this.getResponseDelayCycles();
    let next = this.hasPendingResponses()
      ? this.getNextDueCycle()
      : delayCycles > 0
        ? currentCycle + Math.min(CYCLES_PER_MS, delayCycles)
        : Number.MAX_SAFE_INTEGER;
    if (this.hasPendingDynamicTick()) {
      next = Math.min(next, Math.max(currentCycle + 1, this.lastDynamicTickCycle + DYNAMIC_TICK_CYCLES));
    }
    return next;
  }

  popReadyResponses(currentCycle: number): Uint8Array[] {
    if (!this.tcpConnected || this.delayedResponses.length === 0) {
      return [];
    }
    const ready: Uint8Array[] = [];
    while (this.delayedResponses.length > 0 && currentCycle >= this.delayedResponses[0]!.readyCycle) {
      const item = this.delayedResponses.shift()!;
      this.responseCount += 1;
      ready.push(item.payload);
    }
    return ready;
  }

  handleEvccTcpPayload(payload: Uint8Array, cycle: number): Uint8Array[] {
    if (!this.tcpConnected || payload.length < 10) {
      return [];
    }
    if (payload[0] !== 0x01 || payload[1] !== 0xfe || payload[2] !== 0x80 || payload[3] !== 0x01) {
      return [];
    }
    const v2gLen = getU32Be(payload, 4);
    if (8 + v2gLen !== payload.length || payload[8] !== V2G_EXI_HEADER_BYTE) {
      return [];
    }

    this.tick(cycle);
    const exi = payload.subarray(8);
    const msgType = exi[1]!;
    this.requestCount += 1;

    const resExi = this.processExiRequest(msgType, exi, cycle);
    if (!resExi) {
      return [];
    }

    const wrapped = wrapV2gtpExi(resExi);
    const delayCycles = this.getResponseDelayCycles();
    if (delayCycles > 0) {
      this.delayedResponses.push({
        readyCycle: cycle + delayCycles,
        payload: wrapped,
      });
      return [];
    }

    this.responseCount += 1;
    return [wrapped];
  }

  private processExiRequest(msgType: number, exi: Uint8Array, cycle: number): Uint8Array | null {
    switch (msgType) {
      case V2G_MSG_SUPPORTED_APP_PROTOCOL_REQ: {
        if (exi.length < 10) return null;
        const schemaId = exi[9]!;
        const forcedFail = this.faults.injectFailedResponseAt === 'SupportedAppProtocol';
        const seqOk = this.phase === 'CONNECTED';
        const rc = forcedFail || !seqOk ? V2G_SAP_RC_FAILED_NO_NEG : V2G_SAP_RC_OK_NEGOTIATED;
        if (rc === V2G_SAP_RC_OK_NEGOTIATED) {
          this.phase = 'APP_PROTOCOL_NEGOTIATED';
        } else {
          this.phase = 'FAILED';
          this.lastErrorCode = V2G_RC_FAILED;
        }
        return new Uint8Array([V2G_EXI_HEADER_BYTE, V2G_MSG_SUPPORTED_APP_PROTOCOL_RES, rc, schemaId]);
      }

      case V2G_MSG_SESSION_SETUP_REQ: {
        if (exi.length < 8) return null;
        const forcedFail = this.faults.injectFailedResponseAt === 'SessionSetup';
        const seqOk = this.phase === 'APP_PROTOCOL_NEGOTIATED';
        const rc = forcedFail
          ? V2G_RC_FAILED
          : !seqOk
            ? V2G_RC_FAILED_SEQUENCE_ERROR
            : V2G_RC_OK_NEW_SESSION_ESTABLISHED;
        if (rc === V2G_RC_OK_NEW_SESSION_ESTABLISHED) {
          this.sessionId.set(DEFAULT_SESSION_ID);
          this.phase = 'SESSION_SETUP';
        } else {
          this.phase = 'FAILED';
          this.lastErrorCode = rc;
        }
        const out = new Uint8Array(12 + DEFAULT_EVSE_ID.length);
        out[0] = V2G_EXI_HEADER_BYTE;
        out[1] = V2G_MSG_SESSION_SETUP_RES;
        out.set(this.sessionId, 2);
        out[10] = rc;
        out[11] = DEFAULT_EVSE_ID.length;
        for (let i = 0; i < DEFAULT_EVSE_ID.length; i += 1) {
          out[12 + i] = DEFAULT_EVSE_ID.charCodeAt(i);
        }
        return out;
      }

      case V2G_MSG_SERVICE_DISCOVERY_REQ: {
        if (exi.length < 12) return null;
        const reqSid = exi.subarray(2, 10);
        const rc = this.checkStep('ServiceDiscovery', 'SESSION_SETUP', reqSid);
        if (rc === V2G_RC_OK) {
          this.phase = 'SERVICE_DISCOVERED';
        }
        const out = new Uint8Array(17);
        out[0] = V2G_EXI_HEADER_BYTE;
        out[1] = V2G_MSG_SERVICE_DISCOVERY_RES;
        out.set(this.sessionId, 2);
        out[10] = rc;
        out[11] = 1; // EIM supported
        out[12] = 0; // PnC not enabled
        putU16Be(out, 13, 1); // ChargeService ID = 1
        out[15] = 1; // FreeService
        out[16] = 0x0f; // AC/DC modes mask
        return out;
      }

      case V2G_MSG_PAYMENT_SERVICE_SEL_REQ: {
        if (exi.length < 13) return null;
        const reqSid = exi.subarray(2, 10);
        const paymentOption = exi[10]!;
        const serviceId = getU16Be(exi, 11);
        let rc = this.checkStep('PaymentServiceSelection', 'SERVICE_DISCOVERED', reqSid);
        if (rc === V2G_RC_OK && (paymentOption !== V2G_PAYMENT_EIM || serviceId !== 1)) {
          rc = V2G_RC_FAILED_PAYMENT_SEL_INVALID;
          this.phase = 'FAILED';
          this.lastErrorCode = rc;
        } else if (rc === V2G_RC_OK) {
          this.phase = 'PAYMENT_SELECTED';
        }
        const out = new Uint8Array(11);
        out[0] = V2G_EXI_HEADER_BYTE;
        out[1] = V2G_MSG_PAYMENT_SERVICE_SEL_RES;
        out.set(this.sessionId, 2);
        out[10] = rc;
        return out;
      }

      case V2G_MSG_AUTHORIZATION_REQ: {
        if (exi.length < 11) return null;
        const reqSid = exi.subarray(2, 10);
        const rc = this.checkStep('Authorization', 'PAYMENT_SELECTED', reqSid);
        if (rc === V2G_RC_OK) {
          this.phase = 'AUTHORIZED';
        }
        const out = new Uint8Array(12);
        out[0] = V2G_EXI_HEADER_BYTE;
        out[1] = V2G_MSG_AUTHORIZATION_RES;
        out.set(this.sessionId, 2);
        out[10] = rc;
        out[11] = V2G_PROC_FINISHED;
        return out;
      }

      case V2G_MSG_CHARGE_PARAM_DISCOVERY_REQ: {
        if (exi.length < 17) return null;
        const reqSid = exi.subarray(2, 10);
        const rc = this.checkStep('ChargeParameterDiscovery', 'AUTHORIZED', reqSid);
        if (rc === V2G_RC_OK) {
          this.phase = 'CHARGE_PARAMS_READY';
          this.chargeParamsReady = true;
        }
        const out = new Uint8Array(22);
        out[0] = V2G_EXI_HEADER_BYTE;
        out[1] = V2G_MSG_CHARGE_PARAM_DISCOVERY_RES;
        out.set(this.sessionId, 2);
        out[10] = rc;
        out[11] = V2G_PROC_FINISHED;
        putU16Be(out, 12, 500); // EVSEMaxVoltage = 500 V
        putU16Be(out, 14, 125); // EVSEMaxCurrent = 125 A
        putU16Be(out, 16, 60);  // EVSEMaxPower = 60 kW
        putU16Be(out, 18, 200); // EVSEMinVoltage = 200 V
        putU16Be(out, 20, 2);   // EVSEMinCurrent = 2 A
        return out;
      }

      case V2G_MSG_CABLE_CHECK_REQ: {
        if (exi.length < 13) return null;
        const reqSid = exi.subarray(2, 10);
        const allowedPhase =
          this.phase === 'CHARGE_PARAMS_READY' ||
          this.phase === 'CABLE_CHECK_ONGOING' ||
          this.phase === 'CABLE_CHECK_FINISHED';
        let rc: number;
        if (this.faults.insulationFault || this.faults.injectFailedResponseAt === 'CableCheck') {
          rc = V2G_RC_FAILED;
          this.phase = 'FAILED';
          this.lastErrorCode = rc;
          this.dcBusVoltageV = 0;
          this.dcBusCurrentA = 0;
          this.isolationStatus = 'FAULT';
        } else if (!allowedPhase) {
          rc = V2G_RC_FAILED_SEQUENCE_ERROR;
          this.phase = 'FAILED';
          this.lastErrorCode = rc;
        } else if (!bytesEqual(reqSid, this.sessionId)) {
          rc = V2G_RC_FAILED_UNKNOWN_SESSION;
          this.phase = 'FAILED';
          this.lastErrorCode = rc;
        } else {
          rc = V2G_RC_OK;
          this.cableCheckPollCount += 1;
          this.dcBusVoltageV = 500;
          this.dcBusCurrentA = 0;
          if (this.cableCheckPollCount >= 2 || this.phase === 'CABLE_CHECK_FINISHED') {
            this.phase = 'CABLE_CHECK_FINISHED';
            this.cableCheckFinished = true;
            this.isolationStatus = 'VALID';
          } else {
            this.phase = 'CABLE_CHECK_ONGOING';
            this.isolationStatus = 'INVALID';
          }
        }

        const out = new Uint8Array(14);
        out[0] = V2G_EXI_HEADER_BYTE;
        out[1] = V2G_MSG_CABLE_CHECK_RES;
        out.set(this.sessionId, 2);
        out[10] = rc;
        out[11] = this.phase === 'CABLE_CHECK_ONGOING' ? V2G_PROC_ONGOING : V2G_PROC_FINISHED;
        out[12] =
          this.isolationStatus === 'FAULT'
            ? V2G_ISOLATION_FAULT
            : this.isolationStatus === 'VALID'
              ? V2G_ISOLATION_VALID
              : V2G_ISOLATION_INVALID;
        out[13] =
          this.isolationStatus === 'FAULT'
            ? V2G_EVSE_STATUS_MALFUNCTION
            : this.phase === 'CABLE_CHECK_ONGOING'
              ? V2G_EVSE_STATUS_ISOLATION_MONITORING
              : V2G_EVSE_STATUS_READY;
        return out;
      }

      case V2G_MSG_PRE_CHARGE_REQ: {
        if (exi.length < 17) return null;
        const reqSid = exi.subarray(2, 10);
        const evTargetV = getU16Be(exi, 13);
        const rc = this.checkStep('PreCharge', ['CABLE_CHECK_FINISHED', 'PRE_CHARGE'], reqSid);
        if (rc === V2G_RC_OK) {
          if (this.phase === 'CABLE_CHECK_FINISHED') {
            this.dcBusVoltageV = 0;
            this.dcBusCurrentA = 0;
          }
          this.phase = 'PRE_CHARGE';
          const clampedTargetV = Math.min(500, Math.max(0, evTargetV));
          this.lastPreChargeTargetV = clampedTargetV;
          const rampCeilingV = this.faults.prechargeStall
            ? Math.min(200, Math.max(0, clampedTargetV - 100))
            : clampedTargetV;
          this.dcBusVoltageV = Math.min(rampCeilingV, this.dcBusVoltageV + 100);
          this.dcBusCurrentA = 0;
          this.isolationStatus = 'VALID';
        }
        const out = this.buildDcPowerResponseHeader(V2G_MSG_PRE_CHARGE_RES, 15, rc);
        putU16Be(out, 13, this.dcBusVoltageV);
        return out;
      }

      case V2G_MSG_POWER_DELIVERY_REQ: {
        if (exi.length < 14) return null;
        const reqSid = exi.subarray(2, 10);
        const isStart = exi[10]! === 0;
        const allowedPhases: readonly SeccV2gPhase[] = isStart
          ? ['PRE_CHARGE', 'POWER_DELIVERY_STARTED']
          : ['POWER_DELIVERY_STARTED', 'CURRENT_DEMAND', 'PRE_CHARGE', 'POWER_DELIVERY_STOPPED'];
        let rc = this.checkStep('PowerDelivery', allowedPhases, reqSid);
        if (
          rc === V2G_RC_OK &&
          isStart &&
          Math.abs(this.dcBusVoltageV - this.lastPreChargeTargetV) > V2G_PRECHARGE_VOLTAGE_TOLERANCE_V
        ) {
          rc = V2G_RC_FAILED;
          this.phase = 'FAILED';
          this.lastErrorCode = rc;
        } else if (rc === V2G_RC_OK) {
          if (isStart) {
            this.phase = 'POWER_DELIVERY_STARTED';
          } else {
            this.phase = 'POWER_DELIVERY_STOPPED';
            this.lastDynamicTickCycle = cycle;
          }
        }
        return this.buildDcPowerResponseHeader(V2G_MSG_POWER_DELIVERY_RES, 13, rc);
      }

      case V2G_MSG_CURRENT_DEMAND_REQ: {
        if (exi.length < 22) return null;
        const reqSid = exi.subarray(2, 10);
        const evTargetV = getU16Be(exi, 13);
        const evTargetA = getU16Be(exi, 15);
        const rc = this.checkStep('CurrentDemand', ['POWER_DELIVERY_STARTED', 'CURRENT_DEMAND'], reqSid);
        if (rc === V2G_RC_OK) {
          this.phase = 'CURRENT_DEMAND';
          this.dcBusVoltageV = Math.min(500, Math.max(0, evTargetV));
          this.dcBusCurrentA = Math.min(125, Math.max(0, evTargetA));
        }
        const out = this.buildDcPowerResponseHeader(V2G_MSG_CURRENT_DEMAND_RES, 20, rc);
        putU16Be(out, 13, this.dcBusVoltageV);
        putU16Be(out, 15, this.dcBusCurrentA);
        out[17] = evTargetA >= 125 ? 1 : 0;
        out[18] = evTargetV >= 500 ? 1 : 0;
        out[19] = this.dcBusVoltageV * this.dcBusCurrentA >= 60_000 ? 1 : 0;
        return out;
      }

      case V2G_MSG_WELDING_DETECTION_REQ: {
        if (exi.length < 13) return null;
        const reqSid = exi.subarray(2, 10);
        const rc = this.checkStep(
          'WeldingDetection',
          ['POWER_DELIVERY_STOPPED', 'WELDING_DETECTION'],
          reqSid,
        );
        if (rc === V2G_RC_OK) {
          if (this.phase !== 'WELDING_DETECTION') {
            this.phase = 'WELDING_DETECTION';
            this.lastDynamicTickCycle = cycle;
          }
          this.applyWeldingDetectionBus(0);
        }
        const out = this.buildDcPowerResponseHeader(V2G_MSG_WELDING_DETECTION_RES, 15, rc);
        putU16Be(out, 13, this.dcBusVoltageV);
        return out;
      }

      case V2G_MSG_SESSION_STOP_REQ: {
        if (exi.length < 11) return null;
        const reqSid = exi.subarray(2, 10);
        const rc = this.checkStep(
          'SessionStop',
          ['WELDING_DETECTION', 'POWER_DELIVERY_STOPPED', 'CHARGE_PARAMS_READY', 'CABLE_CHECK_FINISHED'],
          reqSid,
        );
        if (rc === V2G_RC_OK) {
          this.phase = 'SESSION_STOPPED';
        }
        const out = new Uint8Array(11);
        out[0] = V2G_EXI_HEADER_BYTE;
        out[1] = V2G_MSG_SESSION_STOP_RES;
        out.set(this.sessionId, 2);
        out[10] = rc;
        return out;
      }

      default:
        return null;
    }
  }

  private buildDcPowerResponseHeader(msgType: number, totalLen: number, rc: number): Uint8Array {
    const out = new Uint8Array(totalLen);
    out[0] = V2G_EXI_HEADER_BYTE;
    out[1] = msgType;
    out.set(this.sessionId, 2);
    out[10] = rc;
    out[11] = this.isolationStatus === 'VALID' ? V2G_ISOLATION_VALID : V2G_ISOLATION_INVALID;
    out[12] = rc === V2G_RC_OK ? V2G_EVSE_STATUS_READY : V2G_EVSE_STATUS_MALFUNCTION;
    return out;
  }

  private checkStep(
    step: SeccV2gStepName,
    requiredPhase: SeccV2gPhase | readonly SeccV2gPhase[],
    reqSessionId: Uint8Array,
  ): number {
    if (this.faults.injectFailedResponseAt === step) {
      this.phase = 'FAILED';
      this.lastErrorCode = V2G_RC_FAILED;
      return V2G_RC_FAILED;
    }
    const phaseOk = Array.isArray(requiredPhase)
      ? requiredPhase.includes(this.phase)
      : this.phase === requiredPhase;
    if (!phaseOk) {
      this.phase = 'FAILED';
      this.lastErrorCode = V2G_RC_FAILED_SEQUENCE_ERROR;
      return V2G_RC_FAILED_SEQUENCE_ERROR;
    }
    if (!bytesEqual(reqSessionId, this.sessionId)) {
      this.phase = 'FAILED';
      this.lastErrorCode = V2G_RC_FAILED_UNKNOWN_SESSION;
      return V2G_RC_FAILED_UNKNOWN_SESSION;
    }
    return V2G_RC_OK;
  }
}
