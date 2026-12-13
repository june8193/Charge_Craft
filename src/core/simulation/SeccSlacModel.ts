import type { Plc0Frame } from './Peripherals';

export const ETHERTYPE_HOMEPLUG_AV = 0x88e1;
export const HOMEPLUG_MMV_1_1 = 0x01;
export const MME_HEADER_OFFSET = 14;
export const MME_PAYLOAD_OFFSET = 19;

export const SLAC_MMTYPE_SLAC_PARM_REQ = 0x6064;
export const SLAC_MMTYPE_SLAC_PARM_CNF = 0x6065;
export const SLAC_MMTYPE_START_ATTEN_CHAR_IND = 0x606a;
export const SLAC_MMTYPE_ATTEN_CHAR_IND = 0x606e;
export const SLAC_MMTYPE_ATTEN_CHAR_RSP = 0x606f;
export const SLAC_MMTYPE_MNBC_SOUND_IND = 0x6076;
export const SLAC_MMTYPE_SLAC_MATCH_REQ = 0x607c;
export const SLAC_MMTYPE_SLAC_MATCH_CNF = 0x607d;

export const C_EV_MATCH_MNBC = 10;
export const SLAC_PRIMARY_ATTEN_DB = 12;
export const SLAC_CROSSTALK_ATTEN_DB = 48;
export const SLAC_ATTEN_GROUPS = 58;

export const SECC_PRIMARY_MAC: readonly number[] = [0x02, 0x5e, 0xcc, 0x00, 0x00, 0x01];
export const SECC_CROSSTALK_MAC: readonly number[] = [0x02, 0x5e, 0xcc, 0x00, 0x00, 0x99];
export const SECC_PRIMARY_NID: readonly number[] = [0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x01];
export const SECC_PRIMARY_NMK: readonly number[] = [
  0x50, 0xd3, 0xe4, 0x93, 0x3f, 0x85, 0x5b, 0x70,
  0x40, 0x78, 0x4d, 0xf8, 0x15, 0xaa, 0x8d, 0xb7,
];

export interface SeccSlacFaultConfig {
  crosstalkEnabled: boolean;
  dropParmCnfOnce: boolean;
  dropAttenIndOnce: boolean;
}

export type SeccSlacPhase =
  | 'IDLE'
  | 'PARM_EXCHANGED'
  | 'SOUNDING'
  | 'ATTEN_SENT'
  | 'MATCH_CNF_SENT'
  | 'MATCHED';

export interface SeccSlacState {
  phase: SeccSlacPhase;
  linkUp: boolean;
  soundsReceived: number;
  matchCount: number;
  uniqueRunIdCount: number;
  lastRunIdHex: string;
  faults: SeccSlacFaultConfig;
}

export interface SeccSlacStepOutput {
  rxFrames: Plc0Frame[];
  linkUp: boolean;
}

function createDefaultFaults(): SeccSlacFaultConfig {
  return {
    crosstalkEnabled: false,
    dropParmCnfOnce: false,
    dropAttenIndOnce: false,
  };
}

export function createDefaultSeccSlacState(): SeccSlacState {
  return {
    phase: 'IDLE',
    linkUp: false,
    soundsReceived: 0,
    matchCount: 0,
    uniqueRunIdCount: 0,
    lastRunIdHex: '',
    faults: createDefaultFaults(),
  };
}

function macEquals(a: Uint8Array, offset: number, b: readonly number[]): boolean {
  for (let i = 0; i < 6; i++) {
    if ((a[offset + i] ?? 0) !== (b[i] ?? 0)) return false;
  }
  return true;
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => (b & 0xff).toString(16).padStart(2, '0').toUpperCase())
    .join('');
}

function packBytesLe32(bytes: readonly number[], offset: number, count: number): number {
  let word = 0;
  for (let i = 0; i < count; i++) {
    word |= ((bytes[offset + i] ?? 0) & 0xff) << (i * 8);
  }
  return word >>> 0;
}

const EXPECTED_NID_WORDS: readonly number[] = [
  packBytesLe32(SECC_PRIMARY_NID, 0, 4),
  packBytesLe32(SECC_PRIMARY_NID, 4, 3),
];

const EXPECTED_NMK_WORDS: readonly number[] = [
  packBytesLe32(SECC_PRIMARY_NMK, 0, 4),
  packBytesLe32(SECC_PRIMARY_NMK, 4, 4),
  packBytesLe32(SECC_PRIMARY_NMK, 8, 4),
  packBytesLe32(SECC_PRIMARY_NMK, 12, 4),
];

function buildMmeFrame(
  dstMac: readonly number[],
  srcMac: readonly number[],
  mmtype: number,
  fmi: number,
  payload: Uint8Array,
): Plc0Frame {
  const totalLen = Math.max(60, MME_PAYLOAD_OFFSET + payload.length);
  const data = new Uint8Array(totalLen);
  for (let i = 0; i < 6; i++) {
    data[i] = dstMac[i] ?? 0;
    data[6 + i] = srcMac[i] ?? 0;
  }
  data[12] = (ETHERTYPE_HOMEPLUG_AV >> 8) & 0xff;
  data[13] = ETHERTYPE_HOMEPLUG_AV & 0xff;
  data[MME_HEADER_OFFSET] = HOMEPLUG_MMV_1_1;
  data[15] = mmtype & 0xff;
  data[16] = (mmtype >> 8) & 0xff;
  data[17] = fmi & 0xff;
  data[18] = (fmi >> 8) & 0xff;
  data.set(payload, MME_PAYLOAD_OFFSET);
  return { data };
}

function buildParmCnfPayload(
  evccMac: readonly number[],
  runId: Uint8Array,
): Uint8Array {
  const payload = new Uint8Array(25);
  payload.fill(0xff, 0, 6);
  payload[6] = C_EV_MATCH_MNBC;
  payload[7] = 0x0c;
  payload[8] = 0x01;
  for (let i = 0; i < 6; i++) {
    payload[9 + i] = evccMac[i] ?? 0;
  }
  payload.set(runId.subarray(0, 8), 17);
  return payload;
}

function buildAttenCharIndFrame(
  evccMac: readonly number[],
  seccMac: readonly number[],
  fmi: number,
  runId: Uint8Array,
  sounds: number,
  attenDb: number,
): Plc0Frame {
  const payload = new Uint8Array(52 + SLAC_ATTEN_GROUPS);
  for (let i = 0; i < 6; i++) {
    payload[2 + i] = evccMac[i] ?? 0;
  }
  payload.set(runId.subarray(0, 8), 8);
  payload[50] = sounds & 0xff;
  payload[51] = SLAC_ATTEN_GROUPS;
  payload.fill(attenDb & 0xff, 52, 52 + SLAC_ATTEN_GROUPS);
  return buildMmeFrame(evccMac, seccMac, SLAC_MMTYPE_ATTEN_CHAR_IND, fmi, payload);
}

function buildSlacMatchCnfPayload(
  evccMac: readonly number[],
  seccMac: readonly number[],
  runId: Uint8Array,
): Uint8Array {
  const payload = new Uint8Array(90);
  payload[2] = 0x56;
  for (let i = 0; i < 6; i++) {
    payload[21 + i] = evccMac[i] ?? 0;
    payload[44 + i] = seccMac[i] ?? 0;
  }
  payload.set(runId.subarray(0, 8), 50);
  payload.set(SECC_PRIMARY_NID, 66);
  payload.set(SECC_PRIMARY_NMK, 74);
  return payload;
}

/**
 * Deterministic ISO 15118-3 SLAC SECC responder with crosstalk and fault injection.
 */
export class SeccSlacModel {
  private phase: SeccSlacPhase = 'IDLE';
  private linkUp = false;
  private activeRunId: Uint8Array | null = null;
  private activeEvccMac: number[] = [0x02, 0xcc, 0x00, 0x00, 0x00, 0x01];
  private soundsReceived = 0;
  private matchCount = 0;
  private readonly seenMatchedRunIds = new Set<string>();
  private faults: SeccSlacFaultConfig = createDefaultFaults();

  reset(preserveFaults = false): void {
    this.phase = 'IDLE';
    this.linkUp = false;
    this.activeRunId = null;
    this.soundsReceived = 0;
    this.matchCount = 0;
    this.seenMatchedRunIds.clear();
    if (!preserveFaults) {
      this.faults = createDefaultFaults();
    }
  }

  handleUnplug(): void {
    this.phase = 'IDLE';
    this.linkUp = false;
    this.activeRunId = null;
    this.soundsReceived = 0;
  }

  patchFaults(patch: Partial<SeccSlacFaultConfig>): void {
    this.faults = {
      ...this.faults,
      ...patch,
    };
  }

  getState(): SeccSlacState {
    return {
      phase: this.phase,
      linkUp: this.linkUp,
      soundsReceived: this.soundsReceived,
      matchCount: this.matchCount,
      uniqueRunIdCount: this.seenMatchedRunIds.size,
      lastRunIdHex: this.activeRunId ? bytesToHex(this.activeRunId) : '',
      faults: { ...this.faults },
    };
  }

  /**
   * Transitions PLC0->SR.LINK_UP to true once the EVCC processes CM_SLAC_MATCH.CNF
   * and writes the matching NID/NMK into PLC0 registers.
   */
  confirmMatchCnfApplied(
    nidWords: readonly [number, number],
    nmkWords: readonly [number, number, number, number],
  ): boolean {
    if (this.phase !== 'MATCH_CNF_SENT' || !this.activeRunId) {
      return false;
    }
    if (
      (nidWords[0] >>> 0) !== EXPECTED_NID_WORDS[0] ||
      ((nidWords[1] >>> 0) & 0x00ffffff) !== EXPECTED_NID_WORDS[1]
    ) {
      return false;
    }
    for (let i = 0; i < 4; i++) {
      if ((nmkWords[i]! >>> 0) !== EXPECTED_NMK_WORDS[i]) {
        return false;
      }
    }
    this.phase = 'MATCHED';
    this.linkUp = true;
    this.matchCount += 1;
    this.seenMatchedRunIds.add(bytesToHex(this.activeRunId));
    return true;
  }

  handleEvccTxFrame(frame: Plc0Frame, _cycle: number): SeccSlacStepOutput {
    const data = frame.data;
    if (data.length < 60) {
      return { rxFrames: [], linkUp: this.linkUp };
    }
    const etherType = ((data[12]! << 8) | data[13]!) >>> 0;
    if (etherType !== ETHERTYPE_HOMEPLUG_AV || data[MME_HEADER_OFFSET] !== HOMEPLUG_MMV_1_1) {
      return { rxFrames: [], linkUp: this.linkUp };
    }
    const mmtype = (data[15]! | (data[16]! << 8)) >>> 0;
    const fmi = (data[17]! | (data[18]! << 8)) >>> 0;
    const evccMac = Array.from(data.subarray(6, 12));

    switch (mmtype) {
      case SLAC_MMTYPE_SLAC_PARM_REQ:
        return this.handleParmReq(data, fmi, evccMac);
      case SLAC_MMTYPE_START_ATTEN_CHAR_IND:
        return this.handleStartAttenInd(data);
      case SLAC_MMTYPE_MNBC_SOUND_IND:
        return this.handleMnbcSoundInd(data, fmi);
      case SLAC_MMTYPE_SLAC_MATCH_REQ:
        return this.handleMatchReq(data, fmi, evccMac);
      default:
        return { rxFrames: [], linkUp: this.linkUp };
    }
  }

  private handleParmReq(data: Uint8Array, fmi: number, evccMac: number[]): SeccSlacStepOutput {
    const rxFrames: Plc0Frame[] = [];
    if (data.length < MME_PAYLOAD_OFFSET + 10) {
      return { rxFrames, linkUp: this.linkUp };
    }
    const runId = new Uint8Array(data.subarray(MME_PAYLOAD_OFFSET + 2, MME_PAYLOAD_OFFSET + 10));
    if (this.faults.dropParmCnfOnce) {
      this.faults.dropParmCnfOnce = false;
      return { rxFrames, linkUp: this.linkUp };
    }
    this.activeRunId = runId;
    this.activeEvccMac = evccMac;
    this.soundsReceived = 0;
    this.phase = 'PARM_EXCHANGED';

    rxFrames.push(
      buildMmeFrame(
        evccMac,
        SECC_PRIMARY_MAC,
        SLAC_MMTYPE_SLAC_PARM_CNF,
        fmi,
        buildParmCnfPayload(evccMac, runId),
      ),
    );
    if (this.faults.crosstalkEnabled) {
      const rogueRunId = runId.map((b) => (b ^ 0xff) & 0xff);
      rxFrames.push(
        buildMmeFrame(
          evccMac,
          SECC_CROSSTALK_MAC,
          SLAC_MMTYPE_SLAC_PARM_CNF,
          fmi,
          buildParmCnfPayload(evccMac, rogueRunId),
        ),
      );
    }
    return { rxFrames, linkUp: this.linkUp };
  }

  private handleStartAttenInd(data: Uint8Array): SeccSlacStepOutput {
    if (data.length >= MME_PAYLOAD_OFFSET + 19 && this.activeRunId) {
      const runId = data.subarray(MME_PAYLOAD_OFFSET + 11, MME_PAYLOAD_OFFSET + 19);
      if (bytesEqual(runId, this.activeRunId)) {
        this.phase = 'SOUNDING';
        this.soundsReceived = 0;
      }
    }
    return { rxFrames: [], linkUp: this.linkUp };
  }

  private handleMnbcSoundInd(data: Uint8Array, fmi: number): SeccSlacStepOutput {
    const rxFrames: Plc0Frame[] = [];
    if (data.length < MME_PAYLOAD_OFFSET + 28 || !this.activeRunId || this.phase !== 'SOUNDING') {
      return { rxFrames, linkUp: this.linkUp };
    }
    const runId = data.subarray(MME_PAYLOAD_OFFSET + 20, MME_PAYLOAD_OFFSET + 28);
    if (!bytesEqual(runId, this.activeRunId)) {
      return { rxFrames, linkUp: this.linkUp };
    }
    this.soundsReceived += 1;
    if (this.soundsReceived >= C_EV_MATCH_MNBC) {
      if (this.faults.dropAttenIndOnce) {
        this.faults.dropAttenIndOnce = false;
        this.phase = 'PARM_EXCHANGED';
        this.soundsReceived = 0;
        return { rxFrames, linkUp: this.linkUp };
      }
      this.phase = 'ATTEN_SENT';
      if (this.faults.crosstalkEnabled) {
        rxFrames.push(
          buildAttenCharIndFrame(
            this.activeEvccMac,
            SECC_CROSSTALK_MAC,
            fmi,
            this.activeRunId,
            this.soundsReceived,
            SLAC_CROSSTALK_ATTEN_DB,
          ),
        );
      }
      rxFrames.push(
        buildAttenCharIndFrame(
          this.activeEvccMac,
          SECC_PRIMARY_MAC,
          fmi,
          this.activeRunId,
          this.soundsReceived,
          SLAC_PRIMARY_ATTEN_DB,
        ),
      );
    }
    return { rxFrames, linkUp: this.linkUp };
  }

  private handleMatchReq(data: Uint8Array, fmi: number, evccMac: number[]): SeccSlacStepOutput {
    const rxFrames: Plc0Frame[] = [];
    if (data.length < MME_PAYLOAD_OFFSET + 58 || !this.activeRunId) {
      return { rxFrames, linkUp: this.linkUp };
    }
    if (!macEquals(data, 0, SECC_PRIMARY_MAC) || !macEquals(data, MME_PAYLOAD_OFFSET + 44, SECC_PRIMARY_MAC)) {
      return { rxFrames, linkUp: this.linkUp };
    }
    const runId = data.subarray(MME_PAYLOAD_OFFSET + 50, MME_PAYLOAD_OFFSET + 58);
    if (!bytesEqual(runId, this.activeRunId)) {
      return { rxFrames, linkUp: this.linkUp };
    }
    this.phase = 'MATCH_CNF_SENT';
    rxFrames.push(
      buildMmeFrame(
        evccMac,
        SECC_PRIMARY_MAC,
        SLAC_MMTYPE_SLAC_MATCH_CNF,
        fmi,
        buildSlacMatchCnfPayload(evccMac, SECC_PRIMARY_MAC, runId),
      ),
    );
    return { rxFrames, linkUp: this.linkUp };
  }
}
