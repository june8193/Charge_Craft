import { describe, expect, it } from 'vitest';
import {
  SECC_PRIMARY_MAC,
  SECC_CROSSTALK_MAC,
  SLAC_MMTYPE_ATTEN_CHAR_IND,
  SLAC_MMTYPE_ATTEN_CHAR_RSP,
  SLAC_MMTYPE_MNBC_SOUND_IND,
  SLAC_MMTYPE_SLAC_MATCH_CNF,
  SLAC_MMTYPE_SLAC_MATCH_REQ,
  SLAC_MMTYPE_SLAC_PARM_CNF,
  SLAC_MMTYPE_SLAC_PARM_REQ,
  SLAC_MMTYPE_START_ATTEN_CHAR_IND,
  SeccSlacModel,
} from '../../src/core/simulation/SeccSlacModel';

const EVCC_MAC = [0x02, 0xcc, 0x00, 0x00, 0x00, 0x01] as const;
const BROADCAST_MAC = [0xff, 0xff, 0xff, 0xff, 0xff, 0xff] as const;

function buildSlacFrame(opts: {
  dstMac: readonly number[];
  srcMac: readonly number[];
  mmtype: number;
  payload: readonly number[];
  minLen?: number;
}): Uint8Array {
  const len = Math.max(opts.minLen ?? 60, 19 + opts.payload.length);
  const buf = new Uint8Array(len);
  for (let i = 0; i < 6; i++) {
    buf[i] = opts.dstMac[i] ?? 0;
    buf[6 + i] = opts.srcMac[i] ?? 0;
  }
  buf[12] = 0x88;
  buf[13] = 0xe1;
  buf[14] = 0x01; // MMV
  buf[15] = opts.mmtype & 0xff;
  buf[16] = (opts.mmtype >> 8) & 0xff;
  buf[17] = 0x00;
  buf[18] = 0x00;
  for (let i = 0; i < opts.payload.length; i++) {
    buf[19 + i] = opts.payload[i] ?? 0;
  }
  return buf;
}

function readMmtype(frame: Uint8Array): number {
  return (frame[15]! | (frame[16]! << 8)) >>> 0;
}

function readLe32(buf: Uint8Array, offset: number, count = 4): number {
  let v = 0;
  for (let i = 0; i < count; i++) {
    v |= (buf[offset + i]! & 0xff) << (i * 8);
  }
  return v >>> 0;
}

function applyMatchCnfKeys(model: SeccSlacModel, matchCnfFrame: Uint8Array): boolean {
  const payloadOffset = 19;
  const nid: [number, number] = [
    readLe32(matchCnfFrame, payloadOffset + 66, 4),
    readLe32(matchCnfFrame, payloadOffset + 70, 3),
  ];
  const nmk: [number, number, number, number] = [
    readLe32(matchCnfFrame, payloadOffset + 74, 4),
    readLe32(matchCnfFrame, payloadOffset + 78, 4),
    readLe32(matchCnfFrame, payloadOffset + 82, 4),
    readLe32(matchCnfFrame, payloadOffset + 86, 4),
  ];
  return model.confirmMatchCnfApplied(nid, nmk);
}

describe('SeccSlacModel (ISO 15118-3 SLAC Responder & Crosstalk Injector)', () => {
  it('completes nominal SLAC handshake and sets linkUp=true after CM_SLAC_MATCH.REQ', () => {
    const model = new SeccSlacModel();
    const runId = [0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77, 0x88];

    expect(model.getState().linkUp).toBe(false);

    // 1. CM_SLAC_PARM.REQ -> CM_SLAC_PARM.CNF
    const parmReq = buildSlacFrame({
      dstMac: BROADCAST_MAC,
      srcMac: EVCC_MAC,
      mmtype: SLAC_MMTYPE_SLAC_PARM_REQ,
      payload: [0x00, 0x00, ...runId],
    });
    const r1 = model.handleEvccTxFrame({ data: parmReq }, 10_000);
    expect(r1.rxFrames).toHaveLength(1);
    expect(readMmtype(r1.rxFrames[0]!.data)).toBe(SLAC_MMTYPE_SLAC_PARM_CNF);
    expect(r1.rxFrames[0]!.data[19 + 6]).toBe(10); // C_EV_match_MNBC = 10
    expect(Array.from(r1.rxFrames[0]!.data.slice(19 + 17, 19 + 25))).toEqual(runId);
    expect(r1.linkUp).toBe(false);

    // 2. CM_START_ATTEN_CHAR.IND + 10x CM_MNBC_SOUND.IND -> CM_ATTEN_CHAR.IND
    const startInd = buildSlacFrame({
      dstMac: BROADCAST_MAC,
      srcMac: EVCC_MAC,
      mmtype: SLAC_MMTYPE_START_ATTEN_CHAR_IND,
      payload: [0x00, 0x00, 10, 0x0c, 0x01, ...EVCC_MAC, ...runId],
    });
    expect(model.handleEvccTxFrame({ data: startInd }, 20_000).rxFrames).toHaveLength(0);

    for (let i = 0; i < 9; i++) {
      const sound = buildSlacFrame({
        dstMac: BROADCAST_MAC,
        srcMac: EVCC_MAC,
        mmtype: SLAC_MMTYPE_MNBC_SOUND_IND,
        payload: [0x00, 0x00, ...new Array(17).fill(0), 9 - i, ...runId, 1, 2, 3, 4, 5, 6, 7, 8],
      });
      expect(model.handleEvccTxFrame({ data: sound }, 30_000 + i * 200_000).rxFrames).toHaveLength(0);
    }

    const lastSound = buildSlacFrame({
      dstMac: BROADCAST_MAC,
      srcMac: EVCC_MAC,
      mmtype: SLAC_MMTYPE_MNBC_SOUND_IND,
      payload: [0x00, 0x00, ...new Array(17).fill(0), 0, ...runId, 1, 2, 3, 4, 5, 6, 7, 8],
    });
    const r2 = model.handleEvccTxFrame({ data: lastSound }, 2_000_000);
    expect(r2.rxFrames).toHaveLength(1);
    expect(readMmtype(r2.rxFrames[0]!.data)).toBe(SLAC_MMTYPE_ATTEN_CHAR_IND);
    expect(r2.rxFrames[0]!.data[19 + 50]).toBe(10); // NUM_SOUNDS = 10
    expect(r2.rxFrames[0]!.data[19 + 52]).toBe(12); // 12 dB primary attenuation

    // 3. CM_ATTEN_CHAR.RSP
    const attenRsp = buildSlacFrame({
      dstMac: SECC_PRIMARY_MAC,
      srcMac: EVCC_MAC,
      mmtype: SLAC_MMTYPE_ATTEN_CHAR_RSP,
      payload: [0x00, 0x00, ...EVCC_MAC, ...runId, ...new Array(34).fill(0), 0x00],
    });
    expect(model.handleEvccTxFrame({ data: attenRsp }, 2_100_000).rxFrames).toHaveLength(0);

    // 4. CM_SLAC_MATCH.REQ -> CM_SLAC_MATCH.CNF + linkUp=true
    const matchReq = buildSlacFrame({
      dstMac: SECC_PRIMARY_MAC,
      srcMac: EVCC_MAC,
      mmtype: SLAC_MMTYPE_SLAC_MATCH_REQ,
      payload: [
        0x00, 0x00, 0x3e, 0x00,
        ...new Array(17).fill(0), ...EVCC_MAC,
        ...new Array(17).fill(0), ...SECC_PRIMARY_MAC,
        ...runId,
      ],
    });
    const r3 = model.handleEvccTxFrame({ data: matchReq }, 2_200_000);
    expect(r3.rxFrames).toHaveLength(1);
    expect(readMmtype(r3.rxFrames[0]!.data)).toBe(SLAC_MMTYPE_SLAC_MATCH_CNF);
    expect(r3.linkUp).toBe(false);
    expect(model.getState().phase).toBe('MATCH_CNF_SENT');
    expect(applyMatchCnfKeys(model, r3.rxFrames[0]!.data)).toBe(true);
    expect(model.getState().linkUp).toBe(true);
    expect(model.getState().matchCount).toBe(1);
  });

  it('injects crosstalk neighbor (wrong RunID + high attenuation) and rejects match to neighbor', () => {
    const model = new SeccSlacModel();
    model.patchFaults({ crosstalkEnabled: true });
    const runId = [0xaa, 0xbb, 0xcc, 0xdd, 0x01, 0x02, 0x03, 0x04];

    const parmReq = buildSlacFrame({
      dstMac: BROADCAST_MAC,
      srcMac: EVCC_MAC,
      mmtype: SLAC_MMTYPE_SLAC_PARM_REQ,
      payload: [0x00, 0x00, ...runId],
    });
    const r1 = model.handleEvccTxFrame({ data: parmReq }, 10_000);
    expect(r1.rxFrames).toHaveLength(2);
    // Crosstalk frame has neighbor MAC and corrupted RunID
    const neighborFrame = r1.rxFrames.find(
      (f) => Array.from(f.data.slice(6, 12)).join(',') === Array.from(SECC_CROSSTALK_MAC).join(','),
    );
    expect(neighborFrame).toBeDefined();
    expect(Array.from(neighborFrame!.data.slice(19 + 17, 19 + 25))).not.toEqual(runId);

    // Sending CM_SLAC_MATCH.REQ to crosstalk MAC must NOT bring link up
    const badMatch = buildSlacFrame({
      dstMac: SECC_CROSSTALK_MAC,
      srcMac: EVCC_MAC,
      mmtype: SLAC_MMTYPE_SLAC_MATCH_REQ,
      payload: [
        0x00, 0x00, 0x3e, 0x00,
        ...new Array(17).fill(0), ...EVCC_MAC,
        ...new Array(17).fill(0), ...SECC_CROSSTALK_MAC,
        ...runId,
      ],
    });
    const rBad = model.handleEvccTxFrame({ data: badMatch }, 20_000);
    expect(rBad.rxFrames).toHaveLength(0);
    expect(rBad.linkUp).toBe(false);
  });

  it('drops one CM_SLAC_PARM.CNF when dropParmCnfOnce=true and recovers on retry', () => {
    const model = new SeccSlacModel();
    model.patchFaults({ dropParmCnfOnce: true });
    const runId = [1, 2, 3, 4, 5, 6, 7, 8];

    const parmReq = buildSlacFrame({
      dstMac: BROADCAST_MAC,
      srcMac: EVCC_MAC,
      mmtype: SLAC_MMTYPE_SLAC_PARM_REQ,
      payload: [0x00, 0x00, ...runId],
    });
    expect(model.handleEvccTxFrame({ data: parmReq }, 10_000).rxFrames).toHaveLength(0);
    expect(model.handleEvccTxFrame({ data: parmReq }, 2_100_000).rxFrames).toHaveLength(1);
  });

  it('drops link on unplug and tracks new RunID on re-match', () => {
    const model = new SeccSlacModel();
    const runId1 = [1, 1, 1, 1, 1, 1, 1, 1];
    const runId2 = [2, 2, 2, 2, 2, 2, 2, 2];

    const runQuickSlac = (runId: readonly number[]) => {
      model.handleEvccTxFrame(
        {
          data: buildSlacFrame({
            dstMac: BROADCAST_MAC,
            srcMac: EVCC_MAC,
            mmtype: SLAC_MMTYPE_SLAC_PARM_REQ,
            payload: [0x00, 0x00, ...runId],
          }),
        },
        10_000,
      );
      model.handleEvccTxFrame(
        {
          data: buildSlacFrame({
            dstMac: BROADCAST_MAC,
            srcMac: EVCC_MAC,
            mmtype: SLAC_MMTYPE_START_ATTEN_CHAR_IND,
            payload: [0x00, 0x00, 10, 0x0c, 0x01, ...EVCC_MAC, ...runId],
          }),
        },
        20_000,
      );
      for (let i = 0; i < 10; i++) {
        model.handleEvccTxFrame(
          {
            data: buildSlacFrame({
              dstMac: BROADCAST_MAC,
              srcMac: EVCC_MAC,
              mmtype: SLAC_MMTYPE_MNBC_SOUND_IND,
              payload: [0x00, 0x00, ...new Array(17).fill(0), 9 - i, ...runId, 0, 0, 0, 0, 0, 0, 0, 0],
            }),
          },
          30_000 + i * 10_000,
        );
      }
      const rMatch = model.handleEvccTxFrame(
        {
          data: buildSlacFrame({
            dstMac: SECC_PRIMARY_MAC,
            srcMac: EVCC_MAC,
            mmtype: SLAC_MMTYPE_SLAC_MATCH_REQ,
            payload: [
              0x00, 0x00, 0x3e, 0x00,
              ...new Array(17).fill(0), ...EVCC_MAC,
              ...new Array(17).fill(0), ...SECC_PRIMARY_MAC,
              ...runId,
            ],
          }),
        },
        200_000,
      );
      if (rMatch.rxFrames[0]) {
        applyMatchCnfKeys(model, rMatch.rxFrames[0].data);
      }
      return model.getState().linkUp;
    };

    expect(runQuickSlac(runId1)).toBe(true);
    model.handleUnplug();
    expect(model.getState().linkUp).toBe(false);
    expect(runQuickSlac(runId2)).toBe(true);
    expect(model.getState().matchCount).toBe(2);
    expect(model.getState().uniqueRunIdCount).toBe(2);
  });
});
