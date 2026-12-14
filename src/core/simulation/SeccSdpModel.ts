import type { Plc0Frame } from './Peripherals';
import { SECC_PRIMARY_MAC } from './SeccSlacModel';

export const IPV6_ETHER_TYPE = 0x86dd;
export const IPV6_HEADER_LEN = 40;
export const IPV6_NEXT_HEADER_UDP = 17;
export const IPV6_NEXT_HEADER_ICMPV6 = 58;

export const ICMPV6_TYPE_NEIGHBOR_SOLICIT = 135;
export const ICMPV6_TYPE_NEIGHBOR_ADVERT = 136;

export const SDP_PORT = 15118;
export const SECC_PRIMARY_TCP_PORT = 15119;

export const V2GTP_VERSION = 0x01;
export const V2GTP_INVERSE_VERSION = 0xfe;
export const V2GTP_HEADER_LEN = 8;
export const V2GTP_PAYLOAD_SDP_REQ = 0x9000;
export const V2GTP_PAYLOAD_SDP_RES = 0x9001;

export const SDP_SECURITY_NONE = 0x10;
export const SDP_TRANSPORT_TCP = 0x00;

/**
 * EUI-64 Link-Local IPv6 derived from SECC_PRIMARY_MAC (02:5E:CC:00:00:01):
 * fe80::005e:ccff:fe00:0001
 */
export const SECC_PRIMARY_IPV6: readonly number[] = [
  0xfe, 0x80, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x5e, 0xcc, 0xff, 0xfe, 0x00, 0x00, 0x01,
];

export const SECC_PRIMARY_IPV6_WORDS: readonly number[] = [
  0xfe800000,
  0x00000000,
  0x005eccff,
  0xfe000001,
];

const ALL_NODES_MULTICAST_IPV6: readonly number[] = [
  0xff, 0x02, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01,
];

export interface SeccSdpFaultConfig {
  dropSdpResOnce: boolean;
  injectBadInverseVersionOnce: boolean;
}

export interface SeccSdpState {
  sdpRequestCount: number;
  sdpResponseCount: number;
  ndpReplyCount: number;
  rejectedCount: number;
  faults: SeccSdpFaultConfig;
}

function createDefaultFaults(): SeccSdpFaultConfig {
  return {
    dropSdpResOnce: false,
    injectBadInverseVersionOnce: false,
  };
}

function sum16BeWords(bytes: ArrayLike<number>, offset: number, length: number): number {
  let sum = 0;
  let i = 0;
  while (i + 1 < length) {
    sum += ((bytes[offset + i]! & 0xff) << 8) | (bytes[offset + i + 1]! & 0xff);
    i += 2;
  }
  if (i < length) {
    sum += (bytes[offset + i]! & 0xff) << 8;
  }
  return sum;
}

/**
 * Computes the RFC 8200 Section 8.1 IPv6 upper-layer 16-bit one's complement checksum
 * over the IPv6 pseudo-header (src, dst, upper-layer length, next header) and payload.
 * When verifying a received packet whose checksum field is intact, returns 0.
 */
export function computeIpv6UpperLayerChecksum(
  srcIpv6: ArrayLike<number>,
  dstIpv6: ArrayLike<number>,
  nextHeader: number,
  upperLayer: ArrayLike<number>,
): number {
  let sum = 0;
  sum += sum16BeWords(srcIpv6, 0, 16);
  sum += sum16BeWords(dstIpv6, 0, 16);
  const len = upperLayer.length >>> 0;
  sum += (len >>> 16) & 0xffff;
  sum += len & 0xffff;
  sum += nextHeader & 0xff;
  sum += sum16BeWords(upperLayer, 0, upperLayer.length);

  while ((sum >>> 16) !== 0) {
    sum = (sum & 0xffff) + (sum >>> 16);
  }
  return (~sum) & 0xffff;
}

function bytesEqual(a: ArrayLike<number>, aOffset: number, b: ArrayLike<number>, len: number): boolean {
  for (let i = 0; i < len; i++) {
    if ((a[aOffset + i] ?? 0) !== (b[i] ?? 0)) return false;
  }
  return true;
}

function isLinkLocalFe80(bytes: ArrayLike<number>, offset: number): boolean {
  return (bytes[offset] ?? 0) === 0xfe && ((bytes[offset + 1] ?? 0) & 0xc0) === 0x80;
}

function readBe16(bytes: ArrayLike<number>, offset: number): number {
  return (((bytes[offset] ?? 0) & 0xff) << 8) | ((bytes[offset + 1] ?? 0) & 0xff);
}

function readBe32(bytes: ArrayLike<number>, offset: number): number {
  return (
    (((bytes[offset] ?? 0) & 0xff) << 24) |
    (((bytes[offset + 1] ?? 0) & 0xff) << 16) |
    (((bytes[offset + 2] ?? 0) & 0xff) << 8) |
    ((bytes[offset + 3] ?? 0) & 0xff)
  ) >>> 0;
}

function writeBe16(buf: Uint8Array, offset: number, val: number): void {
  buf[offset] = (val >>> 8) & 0xff;
  buf[offset + 1] = val & 0xff;
}

function writeBe32(buf: Uint8Array, offset: number, val: number): void {
  buf[offset] = (val >>> 24) & 0xff;
  buf[offset + 1] = (val >>> 16) & 0xff;
  buf[offset + 2] = (val >>> 8) & 0xff;
  buf[offset + 3] = val & 0xff;
}

function writeEthIpv6Header(
  buf: Uint8Array,
  dstMac: ArrayLike<number>,
  srcMac: ArrayLike<number>,
  payloadLen: number,
  nextHeader: number,
  hopLimit: number,
  srcIpv6: ArrayLike<number>,
  dstIpv6: ArrayLike<number>,
): void {
  buf.set(dstMac, 0);
  buf.set(srcMac, 6);
  writeBe16(buf, 12, IPV6_ETHER_TYPE);
  buf[14] = 0x60;
  writeBe16(buf, 18, payloadLen);
  buf[20] = nextHeader;
  buf[21] = hopLimit;
  buf.set(srcIpv6, 22);
  buf.set(dstIpv6, 38);
}

/**
 * Virtual SECC IPv6 Link-Local + ICMPv6 NDP + UDP 15118 V2GTP SDP responder.
 */
export class SeccSdpModel {
  private sdpRequestCount = 0;
  private sdpResponseCount = 0;
  private ndpReplyCount = 0;
  private rejectedCount = 0;
  private faults: SeccSdpFaultConfig = createDefaultFaults();

  reset(): void {
    this.sdpRequestCount = 0;
    this.sdpResponseCount = 0;
    this.ndpReplyCount = 0;
    this.rejectedCount = 0;
    this.faults = createDefaultFaults();
  }

  patchFaults(patch: Partial<SeccSdpFaultConfig>): void {
    this.faults = { ...this.faults, ...patch };
  }

  getState(): SeccSdpState {
    return {
      sdpRequestCount: this.sdpRequestCount,
      sdpResponseCount: this.sdpResponseCount,
      ndpReplyCount: this.ndpReplyCount,
      rejectedCount: this.rejectedCount,
      faults: { ...this.faults },
    };
  }

  handleEvccTxFrame(frame: Plc0Frame): Plc0Frame[] {
    const data = frame.data;
    if (data.length < 14 + IPV6_HEADER_LEN) {
      return [];
    }
    const etherType = readBe16(data, 12);
    if (etherType !== IPV6_ETHER_TYPE) {
      return [];
    }
    // IPv6 version == 6
    if (((data[14] ?? 0) >>> 4) !== 6) {
      return [];
    }

    const payloadLen = readBe16(data, 18);
    if (14 + IPV6_HEADER_LEN + payloadLen > data.length) {
      this.rejectedCount += 1;
      return [];
    }

    const nextHeader = data[20] ?? 0;
    const srcMac = data.subarray(6, 12);
    const srcIpv6 = data.subarray(22, 38);
    const dstIpv6 = data.subarray(38, 54);
    const upper = data.subarray(54, 54 + payloadLen);

    if (nextHeader === IPV6_NEXT_HEADER_ICMPV6) {
      return this.handleIcmpv6(srcMac, srcIpv6, dstIpv6, upper);
    }
    if (nextHeader === IPV6_NEXT_HEADER_UDP) {
      return this.handleUdpSdp(srcMac, srcIpv6, dstIpv6, upper);
    }
    return [];
  }

  private handleIcmpv6(
    srcMac: Uint8Array,
    srcIpv6: Uint8Array,
    dstIpv6: Uint8Array,
    upper: Uint8Array,
  ): Plc0Frame[] {
    if (upper.length < 24 || upper[0] !== ICMPV6_TYPE_NEIGHBOR_SOLICIT || upper[1] !== 0) {
      return [];
    }
    if (computeIpv6UpperLayerChecksum(srcIpv6, dstIpv6, IPV6_NEXT_HEADER_ICMPV6, upper) !== 0) {
      this.rejectedCount += 1;
      return [];
    }
    // Check target address matches SECC_PRIMARY_IPV6 (offset 8 in ICMPv6 NS)
    if (!bytesEqual(upper, 8, SECC_PRIMARY_IPV6, 16)) {
      return [];
    }

    // Build ICMPv6 Neighbor Advertisement (24B + 8B TLLAO = 32B)
    const icmpLen = 32;
    const res = new Uint8Array(Math.max(60, 14 + IPV6_HEADER_LEN + icmpLen));
    writeEthIpv6Header(
      res,
      srcMac,
      SECC_PRIMARY_MAC,
      icmpLen,
      IPV6_NEXT_HEADER_ICMPV6,
      255,
      SECC_PRIMARY_IPV6,
      srcIpv6,
    );

    res[54] = ICMPV6_TYPE_NEIGHBOR_ADVERT;
    res[55] = 0;
    // Flags: Solicited (0x40) + Override (0x20) = 0x60000000
    writeBe32(res, 58, 0x60000000);
    res.set(SECC_PRIMARY_IPV6, 62);
    // Target Link-Layer Address Option (Type=2, Len=1, MAC=6B)
    res[78] = 2;
    res[79] = 1;
    res.set(SECC_PRIMARY_MAC, 80);

    const csum = computeIpv6UpperLayerChecksum(
      SECC_PRIMARY_IPV6,
      srcIpv6,
      IPV6_NEXT_HEADER_ICMPV6,
      res.subarray(54, 54 + icmpLen),
    );
    writeBe16(res, 56, csum);

    this.ndpReplyCount += 1;
    return [{ data: res }];
  }

  private handleUdpSdp(
    srcMac: Uint8Array,
    srcIpv6: Uint8Array,
    dstIpv6: Uint8Array,
    upper: Uint8Array,
  ): Plc0Frame[] {
    if (upper.length < 8 + V2GTP_HEADER_LEN + 2) {
      return [];
    }
    const srcPort = readBe16(upper, 0);
    const dstPort = readBe16(upper, 2);
    const udpLen = readBe16(upper, 4);
    const udpCsumField = readBe16(upper, 6);

    if (dstPort !== SDP_PORT) {
      return [];
    }
    // RFC 8200: IPv6 UDP checksum of 0 is invalid; checksum verification must yield 0
    if (udpLen > upper.length || udpLen < 8 + V2GTP_HEADER_LEN + 2 || udpCsumField === 0) {
      this.rejectedCount += 1;
      return [];
    }
    if (computeIpv6UpperLayerChecksum(srcIpv6, dstIpv6, IPV6_NEXT_HEADER_UDP, upper.subarray(0, udpLen)) !== 0) {
      this.rejectedCount += 1;
      return [];
    }
    if (!isLinkLocalFe80(srcIpv6, 0)) {
      this.rejectedCount += 1;
      return [];
    }
    const isDestValid =
      bytesEqual(dstIpv6, 0, ALL_NODES_MULTICAST_IPV6, 16) ||
      bytesEqual(dstIpv6, 0, SECC_PRIMARY_IPV6, 16);
    if (!isDestValid) {
      this.rejectedCount += 1;
      return [];
    }

    // V2GTP header (offset 8 in UDP)
    const v2gVer = upper[8] ?? 0;
    const v2gInvVer = upper[9] ?? 0;
    const v2gType = readBe16(upper, 10);
    const v2gLen = readBe32(upper, 12);
    if (
      v2gVer !== V2GTP_VERSION ||
      v2gInvVer !== V2GTP_INVERSE_VERSION ||
      v2gType !== V2GTP_PAYLOAD_SDP_REQ ||
      v2gLen !== 2 ||
      udpLen < 8 + V2GTP_HEADER_LEN + 2
    ) {
      this.rejectedCount += 1;
      return [];
    }

    const security = upper[16] ?? 0;
    const transport = upper[17] ?? 0;
    if (security !== SDP_SECURITY_NONE || transport !== SDP_TRANSPORT_TCP) {
      this.rejectedCount += 1;
      return [];
    }

    this.sdpRequestCount += 1;

    if (this.faults.dropSdpResOnce) {
      this.faults.dropSdpResOnce = false;
      return [];
    }

    const injectBadInv = this.faults.injectBadInverseVersionOnce;
    if (injectBadInv) {
      this.faults.injectBadInverseVersionOnce = false;
    }

    const resFrame = this.buildSdpResponseFrame(srcMac, srcIpv6, srcPort, injectBadInv);
    if (!injectBadInv) {
      this.sdpResponseCount += 1;
    }
    return [{ data: resFrame }];
  }

  private buildSdpResponseFrame(
    dstMac: Uint8Array,
    dstIpv6: Uint8Array,
    dstPort: number,
    badInverseVersion: boolean,
  ): Uint8Array {
    const sdpPayloadLen = 20;
    const v2gtpLen = V2GTP_HEADER_LEN + sdpPayloadLen;
    const udpLen = 8 + v2gtpLen;
    const res = new Uint8Array(Math.max(60, 14 + IPV6_HEADER_LEN + udpLen));

    // Ethernet II + IPv6
    writeEthIpv6Header(
      res,
      dstMac,
      SECC_PRIMARY_MAC,
      udpLen,
      IPV6_NEXT_HEADER_UDP,
      64,
      SECC_PRIMARY_IPV6,
      dstIpv6,
    );

    // UDP
    writeBe16(res, 54, SDP_PORT);
    writeBe16(res, 56, dstPort);
    writeBe16(res, 58, udpLen);

    // V2GTP
    res[62] = V2GTP_VERSION;
    res[63] = badInverseVersion ? 0x01 : V2GTP_INVERSE_VERSION;
    writeBe16(res, 64, V2GTP_PAYLOAD_SDP_RES);
    writeBe32(res, 66, sdpPayloadLen);

    // SDP Response Payload (20B): SECC IPv6 (16B) + TCP Port (2B BE) + Security (1B) + Transport (1B)
    res.set(SECC_PRIMARY_IPV6, 70);
    writeBe16(res, 86, SECC_PRIMARY_TCP_PORT);
    res[88] = SDP_SECURITY_NONE;
    res[89] = SDP_TRANSPORT_TCP;

    const csum = computeIpv6UpperLayerChecksum(
      SECC_PRIMARY_IPV6,
      dstIpv6,
      IPV6_NEXT_HEADER_UDP,
      res.subarray(54, 54 + udpLen),
    );
    writeBe16(res, 60, csum === 0 ? 0xffff : csum);
    return res;
  }
}
