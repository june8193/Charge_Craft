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

export const V2G_EVCC_MSG_TIMEOUT_MS = 2000;
const CYCLES_PER_MS = 10_000;

export type SeccV2gPhase =
  | 'DISCONNECTED'
  | 'CONNECTED'
  | 'APP_PROTOCOL_NEGOTIATED'
  | 'SESSION_SETUP'
  | 'SERVICE_DISCOVERED'
  | 'PAYMENT_SELECTED'
  | 'AUTHORIZED'
  | 'CHARGE_PARAMS_READY'
  | 'FAILED'
  | 'CLOSED';

export type SeccV2gStepName =
  | 'none'
  | 'SupportedAppProtocol'
  | 'SessionSetup'
  | 'ServiceDiscovery'
  | 'PaymentServiceSelection'
  | 'Authorization'
  | 'ChargeParameterDiscovery';

export interface SeccV2gFaultConfig {
  responseDelayMs: number;
  injectFailedResponseAt: SeccV2gStepName;
}

export interface SeccV2gState {
  phase: SeccV2gPhase;
  tcpConnected: boolean;
  tcpClosedCleanly: boolean;
  sessionIdHex: string;
  requestCount: number;
  responseCount: number;
  chargeParamsReady: boolean;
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
    this.lastErrorCode = null;
    this.delayedResponses.length = 0;
  }

  patchFaults(patch: Partial<SeccV2gFaultConfig>): void {
    this.faults = { ...this.faults, ...patch };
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

    const exi = payload.subarray(8);
    const msgType = exi[1]!;
    this.requestCount += 1;

    const resExi = this.processExiRequest(msgType, exi);
    if (!resExi) {
      return [];
    }

    const wrapped = wrapV2gtpExi(resExi);
    const delayCycles = Math.max(0, Math.round(this.faults.responseDelayMs * CYCLES_PER_MS));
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

  private processExiRequest(msgType: number, exi: Uint8Array): Uint8Array | null {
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

      default:
        return null;
    }
  }

  private checkStep(step: SeccV2gStepName, requiredPhase: SeccV2gPhase, reqSessionId: Uint8Array): number {
    if (this.faults.injectFailedResponseAt === step) {
      this.phase = 'FAILED';
      this.lastErrorCode = V2G_RC_FAILED;
      return V2G_RC_FAILED;
    }
    if (this.phase !== requiredPhase) {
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
