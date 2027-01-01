import { describe, expect, it } from 'vitest';
import {
  ICMPV6_TYPE_NEIGHBOR_ADVERT,
  ICMPV6_TYPE_NEIGHBOR_SOLICIT,
  IPV6_ETHER_TYPE,
  IPV6_NEXT_HEADER_ICMPV6,
  IPV6_NEXT_HEADER_UDP,
  SDP_PORT,
  SDP_SECURITY_NONE,
  SDP_TRANSPORT_TCP,
  SECC_PRIMARY_IPV6,
  SECC_PRIMARY_TCP_PORT,
  SeccSdpModel,
  V2GTP_INVERSE_VERSION,
  V2GTP_PAYLOAD_SDP_REQ,
  V2GTP_PAYLOAD_SDP_RES,
  V2GTP_VERSION,
  computeIpv6UpperLayerChecksum,
} from '../../src/core/simulation/SeccSdpModel';
import { SECC_PRIMARY_MAC } from '../../src/core/simulation/SeccSlacModel';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';

const EVCC_MAC = [0x02, 0xcc, 0x00, 0x00, 0x00, 0x01] as const;
const EVCC_IPV6 = [
  0xfe, 0x80, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0xcc, 0x00, 0xff, 0xfe, 0x00, 0x00, 0x01,
] as const;
const ALL_NODES_MAC = [0x33, 0x33, 0x00, 0x00, 0x00, 0x01] as const;
const ALL_NODES_IPV6 = [
  0xff, 0x02, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01,
] as const;

function buildSdpRequestFrame(opts?: {
  version?: number;
  inverseVersion?: number;
  payloadType?: number;
  security?: number;
  transport?: number;
  corruptUdpChecksum?: boolean;
}): Uint8Array {
  const v2gtpLen = 10; // 8B V2GTP header + 2B SDP Req
  const udpLen = 8 + v2gtpLen;
  const totalLen = Math.max(60, 14 + 40 + udpLen);
  const frame = new Uint8Array(totalLen);

  // Ethernet II
  frame.set(ALL_NODES_MAC, 0);
  frame.set(EVCC_MAC, 6);
  frame[12] = (IPV6_ETHER_TYPE >>> 8) & 0xff;
  frame[13] = IPV6_ETHER_TYPE & 0xff;

  // IPv6 (40B at offset 14)
  frame[14] = 0x60;
  frame[18] = (udpLen >>> 8) & 0xff;
  frame[19] = udpLen & 0xff;
  frame[20] = IPV6_NEXT_HEADER_UDP;
  frame[21] = 64;
  frame.set(EVCC_IPV6, 22);
  frame.set(ALL_NODES_IPV6, 38);

  // UDP (8B at offset 54)
  frame[54] = 0xc0;
  frame[55] = 0x00; // src port 49152
  frame[56] = (SDP_PORT >>> 8) & 0xff;
  frame[57] = SDP_PORT & 0xff;
  frame[58] = (udpLen >>> 8) & 0xff;
  frame[59] = udpLen & 0xff;

  // V2GTP (8B at offset 62)
  const pt = opts?.payloadType ?? V2GTP_PAYLOAD_SDP_REQ;
  frame[62] = opts?.version ?? V2GTP_VERSION;
  frame[63] = opts?.inverseVersion ?? V2GTP_INVERSE_VERSION;
  frame[64] = (pt >>> 8) & 0xff;
  frame[65] = pt & 0xff;
  frame[66] = 0;
  frame[67] = 0;
  frame[68] = 0;
  frame[69] = 2;
  frame[70] = opts?.security ?? SDP_SECURITY_NONE;
  frame[71] = opts?.transport ?? SDP_TRANSPORT_TCP;

  const upper = frame.subarray(54, 54 + udpLen);
  const csum = computeIpv6UpperLayerChecksum(EVCC_IPV6, ALL_NODES_IPV6, IPV6_NEXT_HEADER_UDP, upper);
  const finalCsum = opts?.corruptUdpChecksum ? (csum ^ 0x00ff) : (csum === 0 ? 0xffff : csum);
  frame[60] = (finalCsum >>> 8) & 0xff;
  frame[61] = finalCsum & 0xff;

  return frame;
}

function buildNeighborSolicitFrame(): Uint8Array {
  const icmpLen = 32; // 24B NS + 8B SLLAO
  const frame = new Uint8Array(14 + 40 + icmpLen);
  frame.set(ALL_NODES_MAC, 0);
  frame.set(EVCC_MAC, 6);
  frame[12] = (IPV6_ETHER_TYPE >>> 8) & 0xff;
  frame[13] = IPV6_ETHER_TYPE & 0xff;

  frame[14] = 0x60;
  frame[18] = (icmpLen >>> 8) & 0xff;
  frame[19] = icmpLen & 0xff;
  frame[20] = IPV6_NEXT_HEADER_ICMPV6;
  frame[21] = 255;
  frame.set(EVCC_IPV6, 22);
  frame.set(SECC_PRIMARY_IPV6, 38);

  // ICMPv6 NS at offset 54
  frame[54] = ICMPV6_TYPE_NEIGHBOR_SOLICIT;
  frame[55] = 0;
  // Target address at 54 + 8 = 62
  frame.set(SECC_PRIMARY_IPV6, 62);
  // SLLAO option at 54 + 24 = 78
  frame[78] = 1;
  frame[79] = 1;
  frame.set(EVCC_MAC, 80);

  const upper = frame.subarray(54, 54 + icmpLen);
  const csum = computeIpv6UpperLayerChecksum(EVCC_IPV6, SECC_PRIMARY_IPV6, IPV6_NEXT_HEADER_ICMPV6, upper);
  frame[56] = (csum >>> 8) & 0xff;
  frame[57] = csum & 0xff;
  return frame;
}

describe('SeccSdpModel', () => {
  it('responds to valid IPv6/UDP(15118)/V2GTP(0x9000) SDP Request with 0x9001 SECC IPv6 + TCP port', () => {
    const model = new SeccSdpModel();
    const rx = model.handleEvccTxFrame({ data: buildSdpRequestFrame() });
    expect(rx).toHaveLength(1);

    const res = rx[0]!.data;
    expect((res[12]! << 8) | res[13]!).toBe(IPV6_ETHER_TYPE);
    expect(res[20]).toBe(IPV6_NEXT_HEADER_UDP);
    // V2GTP at 14 + 40 + 8 = 62
    expect(res[62]).toBe(V2GTP_VERSION);
    expect(res[63]).toBe(V2GTP_INVERSE_VERSION);
    expect((res[64]! << 8) | res[65]!).toBe(V2GTP_PAYLOAD_SDP_RES);
    expect((res[68]! << 8) | res[69]!).toBe(20);
    expect(Array.from(res.subarray(70, 86))).toEqual(Array.from(SECC_PRIMARY_IPV6));
    expect((res[86]! << 8) | res[87]!).toBe(SECC_PRIMARY_TCP_PORT);
    expect(res[88]).toBe(SDP_SECURITY_NONE);
    expect(res[89]).toBe(SDP_TRANSPORT_TCP);

    // Verify UDP checksum of response
    const udpLen = (res[58]! << 8) | res[59]!;
    const check = computeIpv6UpperLayerChecksum(
      res.subarray(22, 38),
      res.subarray(38, 54),
      IPV6_NEXT_HEADER_UDP,
      res.subarray(54, 54 + udpLen),
    );
    expect(check).toBe(0);
    expect(model.getState().sdpResponseCount).toBe(1);
  });

  it('responds to ICMPv6 Neighbor Solicitation (135) with Neighbor Advertisement (136)', () => {
    const model = new SeccSdpModel();
    const rx = model.handleEvccTxFrame({ data: buildNeighborSolicitFrame() });
    expect(rx).toHaveLength(1);

    const na = rx[0]!.data;
    expect(na[20]).toBe(IPV6_NEXT_HEADER_ICMPV6);
    expect(na[54]).toBe(ICMPV6_TYPE_NEIGHBOR_ADVERT);
    expect(Array.from(na.subarray(62, 78))).toEqual(Array.from(SECC_PRIMARY_IPV6));
    expect(Array.from(na.subarray(80, 86))).toEqual(Array.from(SECC_PRIMARY_MAC));
    expect(model.getState().ndpReplyCount).toBe(1);
  });

  it('rejects corrupted UDP checksum and invalid V2GTP inverse version', () => {
    const model = new SeccSdpModel();
    expect(model.handleEvccTxFrame({ data: buildSdpRequestFrame({ corruptUdpChecksum: true }) })).toEqual([]);
    expect(model.handleEvccTxFrame({ data: buildSdpRequestFrame({ inverseVersion: 0x01 }) })).toEqual([]);
    expect(model.getState().rejectedCount).toBe(2);
    expect(model.getState().sdpResponseCount).toBe(0);
  });

  it('supports dropSdpResOnce and injectBadInverseVersionOnce fault injection', () => {
    const model = new SeccSdpModel();
    model.patchFaults({ dropSdpResOnce: true, injectBadInverseVersionOnce: true });

    // First request is dropped
    expect(model.handleEvccTxFrame({ data: buildSdpRequestFrame() })).toEqual([]);
    // Second request gets a malformed inverse-version packet first, then valid on 3rd or alongside
    const second = model.handleEvccTxFrame({ data: buildSdpRequestFrame() });
    expect(second).toHaveLength(1);
    expect(second[0]!.data[63]).toBe(0x01); // bad inverse version

    const third = model.handleEvccTxFrame({ data: buildSdpRequestFrame() });
    expect(third).toHaveLength(1);
    expect(third[0]!.data[63]).toBe(V2GTP_INVERSE_VERSION);
  });

  it('integrates with SimulationSession snapshot', () => {
    const session = new SimulationSession();
    session.applyTestbedStimulus({
      seccSdpEnabled: true,
      seccSdpFaults: { dropSdpResOnce: true },
    });
    const snap = session.getSnapshot();
    expect(snap.seccSdpState?.sdpResponseCount).toBe(0);
    expect(snap.seccSdpState?.faults.dropSdpResOnce).toBe(true);
  });
});
