import { describe, expect, it } from 'vitest';
import {
  SeccV2gModel,
  V2G_ETM_DC_EXTENDED,
  V2G_EXI_HEADER_BYTE,
  V2G_MSG_AUTHORIZATION_REQ,
  V2G_MSG_AUTHORIZATION_RES,
  V2G_MSG_CABLE_CHECK_REQ,
  V2G_MSG_CABLE_CHECK_RES,
  V2G_MSG_CHARGE_PARAM_DISCOVERY_REQ,
  V2G_MSG_CHARGE_PARAM_DISCOVERY_RES,
  V2G_MSG_CURRENT_DEMAND_REQ,
  V2G_MSG_CURRENT_DEMAND_RES,
  V2G_MSG_PAYMENT_SERVICE_SEL_REQ,
  V2G_MSG_PAYMENT_SERVICE_SEL_RES,
  V2G_MSG_POWER_DELIVERY_REQ,
  V2G_MSG_POWER_DELIVERY_RES,
  V2G_MSG_PRE_CHARGE_REQ,
  V2G_MSG_PRE_CHARGE_RES,
  V2G_MSG_SERVICE_DISCOVERY_REQ,
  V2G_MSG_SERVICE_DISCOVERY_RES,
  V2G_MSG_SESSION_SETUP_REQ,
  V2G_MSG_SESSION_SETUP_RES,
  V2G_MSG_SESSION_STOP_REQ,
  V2G_MSG_SESSION_STOP_RES,
  V2G_MSG_SUPPORTED_APP_PROTOCOL_REQ,
  V2G_MSG_SUPPORTED_APP_PROTOCOL_RES,
  V2G_MSG_WELDING_DETECTION_REQ,
  V2G_MSG_WELDING_DETECTION_RES,
  V2G_PAYMENT_EIM,
  V2G_PROC_FINISHED,
  V2G_PROC_ONGOING,
  V2G_RC_FAILED,
  V2G_RC_FAILED_SEQUENCE_ERROR,
  V2G_RC_OK,
  decodeV2gtpSummary,
} from '../../src/core/simulation/SeccV2gModel';

function wrapV2gtp(exiPayload: Uint8Array): Uint8Array {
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

describe('SeccV2gModel (ISO 15118-2 EIM Responder)', () => {
  it('completes the full 6-step ISO 15118-2 EIM handshake and decodes summaries', () => {
    const secc = new SeccV2gModel();
    secc.onTcpConnect(0);
    expect(secc.getState().phase).toBe('CONNECTED');

    // 1. SupportedAppProtocol
    const sapReq = wrapV2gtp(new Uint8Array([V2G_EXI_HEADER_BYTE, V2G_MSG_SUPPORTED_APP_PROTOCOL_REQ, 1, 2, 0, 1, 0, 0, 0, 1]));
    const sapRes = secc.handleEvccTcpPayload(sapReq, 1000);
    expect(sapRes).toHaveLength(1);
    expect(sapRes[0]![8]).toBe(V2G_EXI_HEADER_BYTE);
    expect(sapRes[0]![9]).toBe(V2G_MSG_SUPPORTED_APP_PROTOCOL_RES);
    expect(sapRes[0]![10]).toBe(0); // V2G_SAP_RC_OK_NEGOTIATED
    expect(secc.getState().phase).toBe('APP_PROTOCOL_NEGOTIATED');
    expect(decodeV2gtpSummary(sapRes[0]!)).toContain('SupportedAppProtocolRes');

    // 2. SessionSetup
    const ssReq = wrapV2gtp(new Uint8Array([V2G_EXI_HEADER_BYTE, V2G_MSG_SESSION_SETUP_REQ, 0x02, 0xcc, 0, 0, 0, 1]));
    const ssRes = secc.handleEvccTcpPayload(ssReq, 2000);
    expect(ssRes).toHaveLength(1);
    expect(ssRes[0]![9]).toBe(V2G_MSG_SESSION_SETUP_RES);
    const sessionId = ssRes[0]!.slice(10, 18);
    expect(sessionId.some((b) => b !== 0)).toBe(true);
    expect(secc.getState().phase).toBe('SESSION_SETUP');

    // 3. ServiceDiscovery
    const sdExi = new Uint8Array(12);
    sdExi[0] = V2G_EXI_HEADER_BYTE;
    sdExi[1] = V2G_MSG_SERVICE_DISCOVERY_REQ;
    sdExi.set(sessionId, 2);
    const sdRes = secc.handleEvccTcpPayload(wrapV2gtp(sdExi), 3000);
    expect(sdRes).toHaveLength(1);
    expect(sdRes[0]![9]).toBe(V2G_MSG_SERVICE_DISCOVERY_RES);
    expect(sdRes[0]![18]).toBe(V2G_RC_OK);
    expect(secc.getState().phase).toBe('SERVICE_DISCOVERED');

    // 4. PaymentServiceSelection
    const pssExi = new Uint8Array(13);
    pssExi[0] = V2G_EXI_HEADER_BYTE;
    pssExi[1] = V2G_MSG_PAYMENT_SERVICE_SEL_REQ;
    pssExi.set(sessionId, 2);
    pssExi[10] = V2G_PAYMENT_EIM;
    pssExi[11] = 0;
    pssExi[12] = 1;
    const pssRes = secc.handleEvccTcpPayload(wrapV2gtp(pssExi), 4000);
    expect(pssRes).toHaveLength(1);
    expect(pssRes[0]![9]).toBe(V2G_MSG_PAYMENT_SERVICE_SEL_RES);
    expect(pssRes[0]![18]).toBe(V2G_RC_OK);
    expect(secc.getState().phase).toBe('PAYMENT_SELECTED');

    // 5. Authorization
    const authExi = new Uint8Array(11);
    authExi[0] = V2G_EXI_HEADER_BYTE;
    authExi[1] = V2G_MSG_AUTHORIZATION_REQ;
    authExi.set(sessionId, 2);
    const authRes = secc.handleEvccTcpPayload(wrapV2gtp(authExi), 5000);
    expect(authRes).toHaveLength(1);
    expect(authRes[0]![9]).toBe(V2G_MSG_AUTHORIZATION_RES);
    expect(authRes[0]![18]).toBe(V2G_RC_OK);
    expect(secc.getState().phase).toBe('AUTHORIZED');

    // 6. ChargeParameterDiscovery
    const cpdExi = new Uint8Array(17);
    cpdExi[0] = V2G_EXI_HEADER_BYTE;
    cpdExi[1] = V2G_MSG_CHARGE_PARAM_DISCOVERY_REQ;
    cpdExi.set(sessionId, 2);
    cpdExi[10] = V2G_ETM_DC_EXTENDED;
    cpdExi[11] = 0x01;
    cpdExi[12] = 0xf4; // 500V
    const cpdRes = secc.handleEvccTcpPayload(wrapV2gtp(cpdExi), 6000);
    expect(cpdRes).toHaveLength(1);
    expect(cpdRes[0]![9]).toBe(V2G_MSG_CHARGE_PARAM_DISCOVERY_RES);
    expect(cpdRes[0]![18]).toBe(V2G_RC_OK);
    expect(secc.getState().phase).toBe('CHARGE_PARAMS_READY');
    expect(secc.getState().chargeParamsReady).toBe(true);
  });

  it('rejects out-of-order requests with V2G_RC_FAILED_SEQUENCE_ERROR', () => {
    const secc = new SeccV2gModel();
    secc.onTcpConnect(0);
    const authExi = new Uint8Array(11);
    authExi[0] = V2G_EXI_HEADER_BYTE;
    authExi[1] = V2G_MSG_AUTHORIZATION_REQ;
    const res = secc.handleEvccTcpPayload(wrapV2gtp(authExi), 1000);
    expect(res).toHaveLength(1);
    expect(res[0]![9]).toBe(V2G_MSG_AUTHORIZATION_RES);
    expect(res[0]![18]).toBe(V2G_RC_FAILED_SEQUENCE_ERROR);
  });

  it('injects FAILED response and deterministic responseDelayMs', () => {
    const secc = new SeccV2gModel();
    secc.patchFaults({ injectFailedResponseAt: 'SupportedAppProtocol' });
    secc.onTcpConnect(0);
    const sapReq = wrapV2gtp(new Uint8Array([V2G_EXI_HEADER_BYTE, V2G_MSG_SUPPORTED_APP_PROTOCOL_REQ, 1, 2, 0, 1, 0, 0, 0, 1]));
    const sapRes = secc.handleEvccTcpPayload(sapReq, 1000);
    expect(sapRes).toHaveLength(1);
    expect(sapRes[0]![10]).toBe(2); // V2G_SAP_RC_FAILED_NO_NEG
    expect(secc.getState().phase).toBe('FAILED');

    secc.reset();
    secc.patchFaults({ responseDelayMs: 2500, injectFailedResponseAt: 'none' });
    secc.onTcpConnect(0);
    const delayed = secc.handleEvccTcpPayload(sapReq, 1000);
    expect(delayed).toHaveLength(0);
    // Before 2500ms (25_000_000 cycles)
    expect(secc.popReadyResponses(1000 + 24_999_999)).toHaveLength(0);
    // At 2500ms
    const ready = secc.popReadyResponses(1000 + 25_000_000);
    expect(ready).toHaveLength(1);
    expect(ready[0]![9]).toBe(V2G_MSG_SUPPORTED_APP_PROTOCOL_RES);

    // Unused import check
    expect(V2G_RC_FAILED).toBe(10);
  });

  it('executes 500V CableCheck Ongoing -> Finished and aborts on insulation fault', () => {
    const secc = new SeccV2gModel();
    secc.onTcpConnect(0);

    // Advance through 6-step EIM handshake
    const sapReq = wrapV2gtp(new Uint8Array([V2G_EXI_HEADER_BYTE, V2G_MSG_SUPPORTED_APP_PROTOCOL_REQ, 1, 2, 0, 1, 0, 0, 0, 1]));
    secc.handleEvccTcpPayload(sapReq, 100);
    const ssRes = secc.handleEvccTcpPayload(wrapV2gtp(new Uint8Array([V2G_EXI_HEADER_BYTE, V2G_MSG_SESSION_SETUP_REQ, 2, 0xcc, 0, 0, 0, 1])), 200);
    const sid = ssRes[0]!.slice(10, 18);

    const makeReq = (msgType: number, len: number): Uint8Array => {
      const exi = new Uint8Array(len);
      exi[0] = V2G_EXI_HEADER_BYTE;
      exi[1] = msgType;
      exi.set(sid, 2);
      return exi;
    };

    secc.handleEvccTcpPayload(wrapV2gtp(makeReq(V2G_MSG_SERVICE_DISCOVERY_REQ, 12)), 300);
    const pss = makeReq(V2G_MSG_PAYMENT_SERVICE_SEL_REQ, 13);
    pss[10] = V2G_PAYMENT_EIM;
    pss[12] = 1;
    secc.handleEvccTcpPayload(wrapV2gtp(pss), 400);
    secc.handleEvccTcpPayload(wrapV2gtp(makeReq(V2G_MSG_AUTHORIZATION_REQ, 11)), 500);
    const cpd = makeReq(V2G_MSG_CHARGE_PARAM_DISCOVERY_REQ, 17);
    cpd[10] = V2G_ETM_DC_EXTENDED;
    secc.handleEvccTcpPayload(wrapV2gtp(cpd), 600);
    expect(secc.getState().phase).toBe('CHARGE_PARAMS_READY');
    expect(secc.getState().dcBusVoltageV).toBe(0);

    // 1st CableCheckReq -> Ongoing at 500V
    const ccReq = makeReq(V2G_MSG_CABLE_CHECK_REQ, 13);
    ccReq[10] = 1; // dc_ev_ready
    ccReq[12] = 35; // soc
    const ccRes1 = secc.handleEvccTcpPayload(wrapV2gtp(ccReq), 700);
    expect(ccRes1).toHaveLength(1);
    expect(ccRes1[0]![9]).toBe(V2G_MSG_CABLE_CHECK_RES);
    expect(ccRes1[0]![18]).toBe(V2G_RC_OK);
    expect(ccRes1[0]![19]).toBe(V2G_PROC_ONGOING);
    expect(secc.getState().phase).toBe('CABLE_CHECK_ONGOING');
    expect(secc.getState().dcBusVoltageV).toBe(500);
    expect(decodeV2gtpSummary(ccRes1[0]!)).toContain('CableCheckRes');

    // 2nd CableCheckReq -> Finished (isolation VALID)
    const ccRes2 = secc.handleEvccTcpPayload(wrapV2gtp(ccReq), 800);
    expect(ccRes2).toHaveLength(1);
    expect(ccRes2[0]![18]).toBe(V2G_RC_OK);
    expect(ccRes2[0]![19]).toBe(V2G_PROC_FINISHED);
    expect(ccRes2[0]![20]).toBe(1); // V2G_ISOLATION_VALID
    expect(secc.getState().phase).toBe('CABLE_CHECK_FINISHED');
    expect(secc.getState().cableCheckFinished).toBe(true);
    expect(secc.getState().isolationStatus).toBe('VALID');
    expect(secc.getState().dcBusVoltageV).toBe(500);

    // Insulation fault injection -> FAILED + 0V
    secc.patchFaults({ insulationFault: true });
    const ccResFail = secc.handleEvccTcpPayload(wrapV2gtp(ccReq), 900);
    expect(ccResFail).toHaveLength(1);
    expect(ccResFail[0]![18]).toBe(V2G_RC_FAILED);
    expect(ccResFail[0]![20]).toBe(3); // V2G_ISOLATION_FAULT
    expect(secc.getState().phase).toBe('FAILED');
    expect(secc.getState().isolationStatus).toBe('FAULT');
    expect(secc.getState().dcBusVoltageV).toBe(0);
  });

  it('ramps PreCharge voltage to within ±20V, starts PowerDelivery, and tracks CurrentDemand targets', () => {
    const secc = new SeccV2gModel();
    secc.onTcpConnect(0);
    const sapReq = wrapV2gtp(new Uint8Array([V2G_EXI_HEADER_BYTE, V2G_MSG_SUPPORTED_APP_PROTOCOL_REQ, 1, 2, 0, 1, 0, 0, 0, 1]));
    secc.handleEvccTcpPayload(sapReq, 100);
    const ssRes = secc.handleEvccTcpPayload(wrapV2gtp(new Uint8Array([V2G_EXI_HEADER_BYTE, V2G_MSG_SESSION_SETUP_REQ, 2, 0xcc, 0, 0, 0, 1])), 200);
    const sid = ssRes[0]!.slice(10, 18);

    const makeReq = (msgType: number, len: number): Uint8Array => {
      const exi = new Uint8Array(len);
      exi[0] = V2G_EXI_HEADER_BYTE;
      exi[1] = msgType;
      exi.set(sid, 2);
      return exi;
    };

    secc.handleEvccTcpPayload(wrapV2gtp(makeReq(V2G_MSG_SERVICE_DISCOVERY_REQ, 12)), 300);
    const pss = makeReq(V2G_MSG_PAYMENT_SERVICE_SEL_REQ, 13);
    pss[10] = V2G_PAYMENT_EIM;
    pss[12] = 1;
    secc.handleEvccTcpPayload(wrapV2gtp(pss), 400);
    secc.handleEvccTcpPayload(wrapV2gtp(makeReq(V2G_MSG_AUTHORIZATION_REQ, 11)), 500);
    const cpd = makeReq(V2G_MSG_CHARGE_PARAM_DISCOVERY_REQ, 17);
    cpd[10] = V2G_ETM_DC_EXTENDED;
    secc.handleEvccTcpPayload(wrapV2gtp(cpd), 600);

    const ccReq = makeReq(V2G_MSG_CABLE_CHECK_REQ, 13);
    ccReq[10] = 1;
    secc.handleEvccTcpPayload(wrapV2gtp(ccReq), 700);
    secc.handleEvccTcpPayload(wrapV2gtp(ccReq), 800);
    expect(secc.getState().phase).toBe('CABLE_CHECK_FINISHED');

    // PreChargeReq targeting 380V (0x017C), 2A
    const pcReq = makeReq(V2G_MSG_PRE_CHARGE_REQ, 17);
    pcReq[10] = 1;
    pcReq[12] = 35;
    pcReq[13] = 0x01;
    pcReq[14] = 0x7c; // 380V
    pcReq[15] = 0x00;
    pcReq[16] = 0x02; // 2A

    const pcVoltages: number[] = [];
    for (let i = 0; i < 4; i += 1) {
      const pcRes = secc.handleEvccTcpPayload(wrapV2gtp(pcReq), 900 + i * 100);
      expect(pcRes).toHaveLength(1);
      expect(pcRes[0]![9]).toBe(V2G_MSG_PRE_CHARGE_RES);
      expect(pcRes[0]![18]).toBe(V2G_RC_OK);
      const presentV = ((pcRes[0]![21]! << 8) | pcRes[0]![22]!) >>> 0;
      pcVoltages.push(presentV);
    }
    expect(secc.getState().phase).toBe('PRE_CHARGE');
    expect(pcVoltages[0]!).toBeLessThan(360);
    expect(Math.abs(pcVoltages[pcVoltages.length - 1]! - 380)).toBeLessThanOrEqual(20);
    expect(decodeV2gtpSummary(secc.handleEvccTcpPayload(wrapV2gtp(pcReq), 1300)[0]!)).toContain('PreChargeRes');

    // PowerDeliveryReq (Start = 0)
    const pdReq = makeReq(V2G_MSG_POWER_DELIVERY_REQ, 14);
    pdReq[10] = 0; // Start
    pdReq[11] = 1; // dc_ev_ready
    pdReq[13] = 35;
    const pdRes = secc.handleEvccTcpPayload(wrapV2gtp(pdReq), 1400);
    expect(pdRes).toHaveLength(1);
    expect(pdRes[0]![9]).toBe(V2G_MSG_POWER_DELIVERY_RES);
    expect(pdRes[0]![18]).toBe(V2G_RC_OK);
    expect(secc.getState().phase).toBe('POWER_DELIVERY_STARTED');

    // CurrentDemandReq (target 400V = 0x0190, 80A = 0x0050)
    const cdReq = makeReq(V2G_MSG_CURRENT_DEMAND_REQ, 22);
    cdReq[10] = 1;
    cdReq[12] = 36;
    cdReq[13] = 0x01;
    cdReq[14] = 0x90; // 400V
    cdReq[15] = 0x00;
    cdReq[16] = 0x50; // 80A
    cdReq[17] = 0x01;
    cdReq[18] = 0xf4; // max 500V
    cdReq[19] = 0x00;
    cdReq[20] = 0x7d; // max 125A
    const cdRes = secc.handleEvccTcpPayload(wrapV2gtp(cdReq), 1500);
    expect(cdRes).toHaveLength(1);
    expect(cdRes[0]![9]).toBe(V2G_MSG_CURRENT_DEMAND_RES);
    expect(cdRes[0]![18]).toBe(V2G_RC_OK);
    const cdPresentV = ((cdRes[0]![21]! << 8) | cdRes[0]![22]!) >>> 0;
    const cdPresentA = ((cdRes[0]![23]! << 8) | cdRes[0]![24]!) >>> 0;
    expect(cdPresentV).toBe(400);
    expect(cdPresentA).toBe(80);
    expect(secc.getState().phase).toBe('CURRENT_DEMAND');
    expect(secc.getState().dcBusVoltageV).toBe(400);
    expect(secc.getState().dcBusCurrentA).toBe(80);
  });

  it('stalls PreCharge below ±20V when prechargeStall fault is enabled', () => {
    const secc = new SeccV2gModel();
    secc.patchFaults({ prechargeStall: true });
    secc.onTcpConnect(0);
    const sapReq = wrapV2gtp(new Uint8Array([V2G_EXI_HEADER_BYTE, V2G_MSG_SUPPORTED_APP_PROTOCOL_REQ, 1, 2, 0, 1, 0, 0, 0, 1]));
    secc.handleEvccTcpPayload(sapReq, 100);
    const ssRes = secc.handleEvccTcpPayload(wrapV2gtp(new Uint8Array([V2G_EXI_HEADER_BYTE, V2G_MSG_SESSION_SETUP_REQ, 2, 0xcc, 0, 0, 0, 1])), 200);
    const sid = ssRes[0]!.slice(10, 18);
    const makeReq = (msgType: number, len: number): Uint8Array => {
      const exi = new Uint8Array(len);
      exi[0] = V2G_EXI_HEADER_BYTE;
      exi[1] = msgType;
      exi.set(sid, 2);
      return exi;
    };
    secc.handleEvccTcpPayload(wrapV2gtp(makeReq(V2G_MSG_SERVICE_DISCOVERY_REQ, 12)), 300);
    const pss = makeReq(V2G_MSG_PAYMENT_SERVICE_SEL_REQ, 13);
    pss[10] = V2G_PAYMENT_EIM;
    pss[12] = 1;
    secc.handleEvccTcpPayload(wrapV2gtp(pss), 400);
    secc.handleEvccTcpPayload(wrapV2gtp(makeReq(V2G_MSG_AUTHORIZATION_REQ, 11)), 500);
    const cpd = makeReq(V2G_MSG_CHARGE_PARAM_DISCOVERY_REQ, 17);
    cpd[10] = V2G_ETM_DC_EXTENDED;
    secc.handleEvccTcpPayload(wrapV2gtp(cpd), 600);
    const ccReq = makeReq(V2G_MSG_CABLE_CHECK_REQ, 13);
    ccReq[10] = 1;
    secc.handleEvccTcpPayload(wrapV2gtp(ccReq), 700);
    secc.handleEvccTcpPayload(wrapV2gtp(ccReq), 800);

    const pcReq = makeReq(V2G_MSG_PRE_CHARGE_REQ, 17);
    pcReq[10] = 1;
    pcReq[13] = 0x01;
    pcReq[14] = 0x7c; // 380V
    for (let i = 0; i < 6; i += 1) {
      secc.handleEvccTcpPayload(wrapV2gtp(pcReq), 900 + i * 100);
    }
    expect(secc.getState().dcBusVoltageV).toBeLessThan(360);
    expect(Math.abs(secc.getState().dcBusVoltageV - 380)).toBeGreaterThan(20);
  });

  it('decays current <5A on PowerDelivery(Stop), discharges <60V in WeldingDetection, and completes SessionStop', () => {
    const secc = new SeccV2gModel();
    secc.onTcpConnect(0);
    const sapReq = wrapV2gtp(new Uint8Array([V2G_EXI_HEADER_BYTE, V2G_MSG_SUPPORTED_APP_PROTOCOL_REQ, 1, 2, 0, 1, 0, 0, 0, 1]));
    secc.handleEvccTcpPayload(sapReq, 100);
    const ssRes = secc.handleEvccTcpPayload(wrapV2gtp(new Uint8Array([V2G_EXI_HEADER_BYTE, V2G_MSG_SESSION_SETUP_REQ, 2, 0xcc, 0, 0, 0, 1])), 200);
    const sid = ssRes[0]!.slice(10, 18);
    const makeReq = (msgType: number, len: number): Uint8Array => {
      const exi = new Uint8Array(len);
      exi[0] = V2G_EXI_HEADER_BYTE;
      exi[1] = msgType;
      exi.set(sid, 2);
      return exi;
    };
    secc.handleEvccTcpPayload(wrapV2gtp(makeReq(V2G_MSG_SERVICE_DISCOVERY_REQ, 12)), 300);
    const pss = makeReq(V2G_MSG_PAYMENT_SERVICE_SEL_REQ, 13);
    pss[10] = V2G_PAYMENT_EIM;
    pss[12] = 1;
    secc.handleEvccTcpPayload(wrapV2gtp(pss), 400);
    secc.handleEvccTcpPayload(wrapV2gtp(makeReq(V2G_MSG_AUTHORIZATION_REQ, 11)), 500);
    const cpd = makeReq(V2G_MSG_CHARGE_PARAM_DISCOVERY_REQ, 17);
    cpd[10] = V2G_ETM_DC_EXTENDED;
    secc.handleEvccTcpPayload(wrapV2gtp(cpd), 600);
    const ccReq = makeReq(V2G_MSG_CABLE_CHECK_REQ, 13);
    ccReq[10] = 1;
    secc.handleEvccTcpPayload(wrapV2gtp(ccReq), 700);
    secc.handleEvccTcpPayload(wrapV2gtp(ccReq), 800);

    const pcReq = makeReq(V2G_MSG_PRE_CHARGE_REQ, 17);
    pcReq[10] = 1;
    pcReq[13] = 0x01;
    pcReq[14] = 0x7c; // 380V
    for (let i = 0; i < 4; i += 1) {
      secc.handleEvccTcpPayload(wrapV2gtp(pcReq), 900 + i * 100);
    }
    const pdStart = makeReq(V2G_MSG_POWER_DELIVERY_REQ, 14);
    pdStart[10] = 0; // Start
    secc.handleEvccTcpPayload(wrapV2gtp(pdStart), 1400);

    const cdReq = makeReq(V2G_MSG_CURRENT_DEMAND_REQ, 22);
    cdReq[10] = 1;
    cdReq[13] = 0x01;
    cdReq[14] = 0x90; // 400V
    cdReq[15] = 0x00;
    cdReq[16] = 0x50; // 80A
    secc.handleEvccTcpPayload(wrapV2gtp(cdReq), 1500);
    expect(secc.getState().dcBusCurrentA).toBe(80);

    // PowerDelivery(Stop = 1)
    const pdStop = makeReq(V2G_MSG_POWER_DELIVERY_REQ, 14);
    pdStop[10] = 1; // Stop
    const pdStopRes = secc.handleEvccTcpPayload(wrapV2gtp(pdStop), 2000);
    expect(pdStopRes[0]![9]).toBe(V2G_MSG_POWER_DELIVERY_RES);
    expect(pdStopRes[0]![18]).toBe(V2G_RC_OK);
    expect(secc.getState().phase).toBe('POWER_DELIVERY_STOPPED');
    // Current should not drop to 0 instantaneously
    expect(secc.getState().dcBusCurrentA).toBeGreaterThanOrEqual(5);

    // Advance 50ms (500,000 cycles) -> current decays < 5A
    secc.tick(2000 + 500_000);
    expect(secc.getState().dcBusCurrentA).toBeLessThan(5);

    // WeldingDetectionReq -> voltage discharges < 60V over time
    const wdReq = makeReq(V2G_MSG_WELDING_DETECTION_REQ, 13);
    wdReq[10] = 1;
    const wdRes1 = secc.handleEvccTcpPayload(wrapV2gtp(wdReq), 600_000);
    expect(wdRes1[0]![9]).toBe(V2G_MSG_WELDING_DETECTION_RES);
    expect(wdRes1[0]![18]).toBe(V2G_RC_OK);
    expect(secc.getState().phase).toBe('WELDING_DETECTION');

    secc.tick(1_200_000); // +60ms
    const wdRes2 = secc.handleEvccTcpPayload(wrapV2gtp(wdReq), 1_200_100);
    const presentV = ((wdRes2[0]![21]! << 8) | wdRes2[0]![22]!) >>> 0;
    expect(presentV).toBeLessThan(60);

    // SessionStopReq
    const stopReq = makeReq(V2G_MSG_SESSION_STOP_REQ, 11);
    stopReq[10] = 0; // Terminate
    const stopRes = secc.handleEvccTcpPayload(wrapV2gtp(stopReq), 1_300_000);
    expect(stopRes[0]![9]).toBe(V2G_MSG_SESSION_STOP_RES);
    expect(stopRes[0]![18]).toBe(V2G_RC_OK);
    expect(secc.getState().phase).toBe('SESSION_STOPPED');
  });

  it('keeps HV bus >= 60V during WeldingDetection when dcContactorWeld is active, and flags hotRelayOpen / prematureInletUnlock', () => {
    const secc = new SeccV2gModel();
    secc.patchFaults({ dcContactorWeld: true });
    secc.onTcpConnect(0);
    const sapReq = wrapV2gtp(new Uint8Array([V2G_EXI_HEADER_BYTE, V2G_MSG_SUPPORTED_APP_PROTOCOL_REQ, 1, 2, 0, 1, 0, 0, 0, 1]));
    secc.handleEvccTcpPayload(sapReq, 100);
    const ssRes = secc.handleEvccTcpPayload(wrapV2gtp(new Uint8Array([V2G_EXI_HEADER_BYTE, V2G_MSG_SESSION_SETUP_REQ, 2, 0xcc, 0, 0, 0, 1])), 200);
    const sid = ssRes[0]!.slice(10, 18);
    const makeReq = (msgType: number, len: number): Uint8Array => {
      const exi = new Uint8Array(len);
      exi[0] = V2G_EXI_HEADER_BYTE;
      exi[1] = msgType;
      exi.set(sid, 2);
      return exi;
    };
    secc.handleEvccTcpPayload(wrapV2gtp(makeReq(V2G_MSG_SERVICE_DISCOVERY_REQ, 12)), 300);
    const pss = makeReq(V2G_MSG_PAYMENT_SERVICE_SEL_REQ, 13);
    pss[10] = V2G_PAYMENT_EIM;
    pss[12] = 1;
    secc.handleEvccTcpPayload(wrapV2gtp(pss), 400);
    secc.handleEvccTcpPayload(wrapV2gtp(makeReq(V2G_MSG_AUTHORIZATION_REQ, 11)), 500);
    const cpd = makeReq(V2G_MSG_CHARGE_PARAM_DISCOVERY_REQ, 17);
    cpd[10] = V2G_ETM_DC_EXTENDED;
    secc.handleEvccTcpPayload(wrapV2gtp(cpd), 600);
    const ccReq = makeReq(V2G_MSG_CABLE_CHECK_REQ, 13);
    ccReq[10] = 1;
    secc.handleEvccTcpPayload(wrapV2gtp(ccReq), 700);
    secc.handleEvccTcpPayload(wrapV2gtp(ccReq), 800);
    const pcReq = makeReq(V2G_MSG_PRE_CHARGE_REQ, 17);
    pcReq[10] = 1;
    pcReq[13] = 0x01;
    pcReq[14] = 0x7c;
    for (let i = 0; i < 4; i += 1) {
      secc.handleEvccTcpPayload(wrapV2gtp(pcReq), 900 + i * 100);
    }
    const pdStart = makeReq(V2G_MSG_POWER_DELIVERY_REQ, 14);
    pdStart[10] = 0;
    secc.handleEvccTcpPayload(wrapV2gtp(pdStart), 1400);
    const cdReq = makeReq(V2G_MSG_CURRENT_DEMAND_REQ, 22);
    cdReq[10] = 1;
    cdReq[13] = 0x01;
    cdReq[14] = 0x90;
    cdReq[15] = 0x00;
    cdReq[16] = 0x50;
    secc.handleEvccTcpPayload(wrapV2gtp(cdReq), 1500);

    // Hot relay open while current >= 5A
    secc.evaluatePowerTeardown(true);
    expect(secc.getState().hotRelayOpen).toBe(true);

    const pdStop = makeReq(V2G_MSG_POWER_DELIVERY_REQ, 14);
    pdStop[10] = 1;
    secc.handleEvccTcpPayload(wrapV2gtp(pdStop), 2000);
    secc.tick(2000 + 500_000);

    const wdReq = makeReq(V2G_MSG_WELDING_DETECTION_REQ, 13);
    wdReq[10] = 1;
    secc.handleEvccTcpPayload(wrapV2gtp(wdReq), 600_000);
    secc.tick(2_000_000);
    const wdRes = secc.handleEvccTcpPayload(wrapV2gtp(wdReq), 2_000_100);
    const presentV = ((wdRes[0]![21]! << 8) | wdRes[0]![22]!) >>> 0;
    expect(presentV).toBeGreaterThanOrEqual(300);

    // Premature inlet unlock while V_bus >= 60V
    secc.evaluateInletUnlock();
    expect(secc.getState().prematureInletUnlock).toBe(true);
  });
});

import {
  PLC0_BASE,
  PLC0_CR_EN,
  PLC0_CR_OFFSET,
  PLC0_SR_OFFSET,
  PLC0_SR_TCP_CONN,
  PLC0_TCP_CMD_CONNECT,
  PLC0_TCP_CMD_OFFSET,
  PLC0_TCP_PEER_IP0_OFFSET,
  PLC0_TCP_PEER_PORT_OFFSET,
} from '../../src/core/simulation/MemoryMap';
import { PeripheralBus } from '../../src/core/simulation/Peripherals';
import { SECC_PRIMARY_IPV6_WORDS, SECC_PRIMARY_TCP_PORT } from '../../src/core/simulation/SeccSdpModel';

describe('PLC0 TCP Connect Peer Validation', () => {
  it('rejects TCP_CMD_CONNECT when onTcpConnect returns false on mismatched peer', () => {
    const bus = new PeripheralBus();
    bus.write32(PLC0_BASE + PLC0_CR_OFFSET, PLC0_CR_EN);
    bus.setPlcLinkUp(true);
    bus.setOnPlcTcpConnect((ip, port) => {
      const ipMatches = SECC_PRIMARY_IPV6_WORDS.every((w, i) => (ip[i] ?? 0) === (w >>> 0));
      return ipMatches && port === SECC_PRIMARY_TCP_PORT;
    });

    // Wrong port -> rejected
    bus.write32(PLC0_BASE + PLC0_TCP_PEER_PORT_OFFSET, 15118);
    bus.write32(PLC0_BASE + PLC0_TCP_CMD_OFFSET, PLC0_TCP_CMD_CONNECT);
    expect(bus.read32(PLC0_BASE + PLC0_SR_OFFSET).value & PLC0_SR_TCP_CONN).toBe(0);

    // Correct IPv6 + port -> accepted
    for (let i = 0; i < 4; i += 1) {
      bus.write32(PLC0_BASE + PLC0_TCP_PEER_IP0_OFFSET + i * 4, SECC_PRIMARY_IPV6_WORDS[i]!);
    }
    bus.write32(PLC0_BASE + PLC0_TCP_PEER_PORT_OFFSET, SECC_PRIMARY_TCP_PORT);
    bus.write32(PLC0_BASE + PLC0_TCP_CMD_OFFSET, PLC0_TCP_CMD_CONNECT);
    expect(bus.read32(PLC0_BASE + PLC0_SR_OFFSET).value & PLC0_SR_TCP_CONN).toBe(PLC0_SR_TCP_CONN);
  });
});
