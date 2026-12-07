export const CANONICAL_NAN = 0x7fc00000;

export const FFLAG_NV = 0x10;
export const FFLAG_DZ = 0x08;
export const FFLAG_OF = 0x04;
export const FFLAG_UF = 0x02;
export const FFLAG_NX = 0x01;

export const RM_RNE = 0;
export const RM_RTZ = 1;
export const RM_RDN = 2;
export const RM_RUP = 3;
export const RM_RMM = 4;

export type RoundingMode = 0 | 1 | 2 | 3 | 4;

export interface FpResult {
  bits: number;
  flags: number;
}

export interface UnpackedF32 {
  sign: number;
  exp: number;
  sig: number;
  isZero: boolean;
  isInf: boolean;
  isNaN: boolean;
  isSNaN: boolean;
}

export function unpackF32(u32: number): UnpackedF32 {
  const u = u32 >>> 0;
  const sign = (u >>> 31) & 1;
  const rawExp = (u >>> 23) & 0xff;
  const frac = u & 0x7fffff;

  if (rawExp === 0xff) {
    const isNaN = frac !== 0;
    return {
      sign,
      exp: 0,
      sig: 0,
      isZero: false,
      isInf: !isNaN,
      isNaN,
      isSNaN: isNaN && (frac & 0x400000) === 0,
    };
  }
  if (rawExp === 0) {
    if (frac === 0) {
      return { sign, exp: 0, sig: 0, isZero: true, isInf: false, isNaN: false, isSNaN: false };
    }
    let e = -126;
    let s = frac;
    while ((s & 0x800000) === 0) {
      s <<= 1;
      e--;
    }
    return { sign, exp: e, sig: s, isZero: false, isInf: false, isNaN: false, isSNaN: false };
  }
  return {
    sign,
    exp: rawExp - 127,
    sig: 0x800000 | frac,
    isZero: false,
    isInf: false,
    isNaN: false,
    isSNaN: false,
  };
}

function bitLengthBigInt(v: bigint): number {
  if (v === 0n) return 0;
  return v.toString(2).length;
}

function shiftRightWithSticky(v: bigint, shift: number): bigint {
  if (shift <= 0) return v;
  if (shift > 128) return v === 0n ? 0n : 1n;
  const s = BigInt(shift);
  const mask = (1n << s) - 1n;
  const lost = (v & mask) !== 0n ? 1n : 0n;
  return (v >> s) | lost;
}

function shouldRoundUp(
  rm: RoundingMode,
  sign: number,
  lsb: number,
  guard: number,
  sticky: number,
): boolean {
  const inexact = guard !== 0 || sticky !== 0;
  if (rm === RM_RNE) {
    return guard === 1 && (sticky === 1 || lsb === 1);
  }
  if (rm === RM_RDN) {
    return sign === 1 && inexact;
  }
  if (rm === RM_RUP) {
    return sign === 0 && inexact;
  }
  if (rm === RM_RMM) {
    return guard === 1;
  }
  return false;
}

/**
 * Rounds and packs a non-zero finite value (-1)^sign * (sig * 2^(exp - 26)),
 * where bit 26 of sig corresponds to 2^0 of the normalized 24-bit significand
 * (i.e. 3 guard/round/sticky bits at bits [2:0] when normalized to 27 bits).
 */
export function roundPackF32(sign: number, exp: number, sig: bigint, rm: RoundingMode): FpResult {
  if (sig === 0n) {
    return { bits: (sign << 31) >>> 0, flags: 0 };
  }

  const len = bitLengthBigInt(sig);
  let normExp = exp + (len - 27);
  let normSig: bigint;
  if (len > 27) {
    normSig = shiftRightWithSticky(sig, len - 27);
  } else if (len < 27) {
    normSig = sig << BigInt(27 - len);
  } else {
    normSig = sig;
  }

  let tiny = false;
  if (normExp < -126) {
    tiny = true;
    const subShift = -126 - normExp;
    normSig = shiftRightWithSticky(normSig, subShift);
    normExp = -126;
  }

  let m = Number(normSig >> 3n);
  const grs = Number(normSig & 7n);
  const inexact = grs !== 0;

  const g = (grs >> 2) & 1;
  const rOrS = (grs & 3) !== 0 ? 1 : 0;

  if (shouldRoundUp(rm, sign, m & 1, g, rOrS)) {
    m += 1;
    if (m === 0x1000000) {
      m = 0x800000;
      normExp += 1;
    }
  }

  let flags = inexact ? FFLAG_NX : 0;
  if (tiny && inexact) {
    flags |= FFLAG_UF;
  }

  if (normExp > 127) {
    flags |= FFLAG_OF | FFLAG_NX;
    const roundToMax =
      rm === RM_RTZ || (rm === RM_RDN && sign === 0) || (rm === RM_RUP && sign === 1);
    const mag = roundToMax ? 0x7f7fffff : 0x7f800000;
    return { bits: ((sign << 31) | mag) >>> 0, flags };
  }

  if (m === 0) {
    return { bits: (sign << 31) >>> 0, flags };
  }
  if (m < 0x800000) {
    return { bits: ((sign << 31) | m) >>> 0, flags };
  }
  const biasedExp = normExp + 127;
  return {
    bits: ((sign << 31) | (biasedExp << 23) | (m & 0x7fffff)) >>> 0,
    flags,
  };
}

function addSignedF32(
  aSign: number,
  aExp: number,
  aSig: bigint,
  bSign: number,
  bExp: number,
  bSig: bigint,
  rm: RoundingMode,
): FpResult {
  // Both aSig and bSig are at exponent (exp - 26)
  let hiSign = aSign;
  let hiExp = aExp;
  let hiSig = aSig;
  let loSign = bSign;
  let loExp = bExp;
  let loSig = bSig;

  if (loExp > hiExp || (loExp === hiExp && loSig > hiSig)) {
    hiSign = bSign;
    hiExp = bExp;
    hiSig = bSig;
    loSign = aSign;
    loExp = aExp;
    loSig = aSig;
  }

  const diff = hiExp - loExp;
  const shiftedLo = shiftRightWithSticky(loSig, diff);

  if (hiSign === loSign) {
    return roundPackF32(hiSign, hiExp, hiSig + shiftedLo, rm);
  }

  // Ensure hiSig >= shiftedLo in magnitude (only equal when diff === 0 and hiSig === loSig)
  if (hiSig === shiftedLo && diff === 0) {
    return { bits: rm === RM_RDN ? 0x80000000 : 0x00000000, flags: 0 };
  }
  // If diff > 0, hiSig is normalized (>= 2^26) or subnormal, wait: if hiSig wasn't 27-bit normalized,
  // normalize both before calling or handle hiSig < shiftedLo:
  if (hiSig < shiftedLo) {
    return roundPackF32(loSign, hiExp, shiftedLo - hiSig, rm);
  }
  return roundPackF32(hiSign, hiExp, hiSig - shiftedLo, rm);
}

export function faddF32(aBits: number, bBits: number, rm: RoundingMode, subtract = false): FpResult {
  const a = unpackF32(aBits);
  const b = unpackF32(bBits);
  const bSign = subtract ? b.sign ^ 1 : b.sign;

  if (a.isNaN || b.isNaN) {
    return { bits: CANONICAL_NAN, flags: a.isSNaN || b.isSNaN ? FFLAG_NV : 0 };
  }
  if (a.isInf && b.isInf) {
    if (a.sign !== bSign) {
      return { bits: CANONICAL_NAN, flags: FFLAG_NV };
    }
    return { bits: ((a.sign << 31) | 0x7f800000) >>> 0, flags: 0 };
  }
  if (a.isInf) return { bits: ((a.sign << 31) | 0x7f800000) >>> 0, flags: 0 };
  if (b.isInf) return { bits: ((bSign << 31) | 0x7f800000) >>> 0, flags: 0 };

  if (a.isZero && b.isZero) {
    const sign = a.sign === bSign ? a.sign : rm === RM_RDN ? 1 : 0;
    return { bits: (sign << 31) >>> 0, flags: 0 };
  }
  if (a.isZero) return { bits: ((bSign << 31) | (bBits & 0x7fffffff)) >>> 0, flags: 0 };
  if (b.isZero) return { bits: aBits >>> 0, flags: 0 };

  return addSignedF32(a.sign, a.exp, BigInt(a.sig) << 3n, bSign, b.exp, BigInt(b.sig) << 3n, rm);
}

export function fmulF32(aBits: number, bBits: number, rm: RoundingMode): FpResult {
  const a = unpackF32(aBits);
  const b = unpackF32(bBits);
  const sign = a.sign ^ b.sign;

  if (a.isNaN || b.isNaN) {
    return { bits: CANONICAL_NAN, flags: a.isSNaN || b.isSNaN ? FFLAG_NV : 0 };
  }
  if ((a.isInf && b.isZero) || (a.isZero && b.isInf)) {
    return { bits: CANONICAL_NAN, flags: FFLAG_NV };
  }
  if (a.isInf || b.isInf) {
    return { bits: ((sign << 31) | 0x7f800000) >>> 0, flags: 0 };
  }
  if (a.isZero || b.isZero) {
    return { bits: (sign << 31) >>> 0, flags: 0 };
  }

  // a.sig * b.sig has 47 or 48 bits; product * 2^(a.exp + b.exp - 46)
  // In roundPackF32, 27-bit sig has value sig * 2^(exp - 26), so exp = a.exp + b.exp + 26 - 46 = a.exp + b.exp - 20
  // Shift prod right by 20? Better: let prod = BigInt(a.sig) * BigInt(b.sig).
  // Value is prod * 2^(a.exp + b.exp - 46).
  // If we pass exp = a.exp + b.exp + 1, then a 48-bit prod has MSB at bit 47, which is 20 bits above 27 -> roundPackF32 adjusts exp by (48 - 27) = +21 -> a.exp + b.exp + 1 + 21... wait:
  // value = (prod >> (len-27)) * 2^(exp + (len-27) - 26) = prod * 2^(exp - 26).
  // So we just pass exp = a.exp + b.exp - 20!
  const prod = BigInt(a.sig) * BigInt(b.sig);
  return roundPackF32(sign, a.exp + b.exp - 20, prod, rm);
}

export function fmaF32(
  aBits: number,
  bBits: number,
  cBits: number,
  rm: RoundingMode,
  negProd: boolean,
  negC: boolean,
): FpResult {
  const a = unpackF32(aBits);
  const b = unpackF32(bBits);
  const c = unpackF32(cBits);
  const prodSign = a.sign ^ b.sign ^ (negProd ? 1 : 0);
  const cSign = c.sign ^ (negC ? 1 : 0);

  if (a.isNaN || b.isNaN || c.isNaN) {
    const snan = a.isSNaN || b.isSNaN || c.isSNaN;
    const infZero = (a.isInf && b.isZero) || (a.isZero && b.isInf);
    return { bits: CANONICAL_NAN, flags: snan || infZero ? FFLAG_NV : 0 };
  }
  if ((a.isInf && b.isZero) || (a.isZero && b.isInf)) {
    return { bits: CANONICAL_NAN, flags: FFLAG_NV };
  }
  const prodInf = a.isInf || b.isInf;
  if (prodInf && c.isInf) {
    if (prodSign !== cSign) {
      return { bits: CANONICAL_NAN, flags: FFLAG_NV };
    }
    return { bits: ((prodSign << 31) | 0x7f800000) >>> 0, flags: 0 };
  }
  if (prodInf) return { bits: ((prodSign << 31) | 0x7f800000) >>> 0, flags: 0 };
  if (c.isInf) return { bits: ((cSign << 31) | 0x7f800000) >>> 0, flags: 0 };

  const prodZero = a.isZero || b.isZero;
  if (prodZero && c.isZero) {
    const sign = prodSign === cSign ? prodSign : rm === RM_RDN ? 1 : 0;
    return { bits: (sign << 31) >>> 0, flags: 0 };
  }
  if (prodZero) {
    return { bits: ((cSign << 31) | (cBits & 0x7fffffff)) >>> 0, flags: 0 };
  }
  if (c.isZero) {
    const prod = BigInt(a.sig) * BigInt(b.sig);
    return roundPackF32(prodSign, a.exp + b.exp - 20, prod, rm);
  }

  // Both non-zero finite:
  // prod = (a.sig * b.sig) * 2^(a.exp + b.exp - 46)
  // Align prod and c with extra guard bits so prod is at exp (pExp - 26) and c is at exp (c.exp - 26).
  // Keep prod at 52 bits (shifted left by 4) -> pExp = a.exp + b.exp - 24,
  // or shift prod to have MSB near bit 50:
  const prod = BigInt(a.sig) * BigInt(b.sig);
  const pLen = bitLengthBigInt(prod);
  // Align prod and c to the larger MSB exponent:
  // In addSignedF32, both numbers must be scaled to `2^(exp - 26)`!
  // If we use 30 extra bits for both (i.e. shift by +27+3?):
  // Let's normalize prod to 27 bits? NO, prod has 48 bits, we must NOT truncate prod before adding c!
  // Instead, scale both to `exp - 50` (24 + 26 = 50 bits below 2^exp):
  // prod * 2^(a.exp + b.exp - 46) = prod * 2^(pExp_50 - 50) -> pExp_50 = a.exp + b.exp + 4!
  // Wait: if we just pass `sig` at `exp - 50` to addSignedF32, roundPackF32 expects `sig` at `exp - 26`!
  // So we can shift `addSignedF32`'s result? No: in `roundPackF32(sign, exp, sig, rm)`, `value = sig * 2^(exp - 26)`.
  // Therefore ANY `(exp, sig)` where `value = sig * 2^(exp - 26)` works in `roundPackF32`!
  // Because `roundPackF32` shifts `sig` right if `len > 27` and adds `(len - 27)` to `exp`!
  // Let's verify:
  //   prod has `value = prod * 2^(a.exp + b.exp - 46)`.
  //   If we set `pExp = a.exp + b.exp - 20`, then `prod * 2^(pExp - 26) = prod * 2^(a.exp + b.exp - 46)`!
  //   And for `c`, `value = c.sig * 2^(c.exp - 23) = (c.sig << 3) * 2^(c.exp - 26)`.
  //   Wait: in `addSignedF32`, we need `hiExp >= loExp` when `hiSig` is at least as large as `shiftedLo`.
  //   Wait: `prod` has 47..48 bits, so at `pExp = a.exp + b.exp - 20`, `prod` is ~20 bits larger than a 27-bit `c`!
  //   So normalize `pExp` to the true MSB exponent:
  //   Let `prodScaled = prod << 3n`? No: if `prod` has 48 bits, `len - 27 = 21`, so true MSB exponent is `pExp + 21`.
  //   If we compare `pTrueExp = a.exp + b.exp + (pLen - 47)` vs `c.exp`, we can shift both to `maxTrueExp - 52`!
  //   Wait: at `baseExp = maxTrueExp - 26`, `maxTrueExp` is at bit 52 (53 bits total, 26 bits below bit 26),
  //   Wait: `prod` only has 48 bits, `c` has 24 bits. If we align to `min(pExp, cExp)`? No, if `c` is huge and `prod` is tiny (diff > 100), we don't want huge shifts.
  //   Align to `hiTrueExp`:
  const pTrueExp = a.exp + b.exp + (pLen - 47);
  const hiTrueExp = pTrueExp >= c.exp ? pTrueExp : c.exp;
  // Scale both to exponent `hiTrueExp - 51` (so value = sig * 2^(hiTrueExp - 51), which is `exp - 26` with `exp = hiTrueExp - 25`):
  // Wait: for prod, value = prod * 2^(a.exp + b.exp - 46) = prod * 2^(pShift) * 2^(hiTrueExp - 51),
  // where pShift = (a.exp + b.exp - 46) - (hiTrueExp - 51) = a.exp + b.exp - hiTrueExp + 5.
  const pShift = a.exp + b.exp - hiTrueExp + 5;
  const pAligned = pShift >= 0 ? prod << BigInt(pShift) : shiftRightWithSticky(prod, -pShift);

  const cShift = c.exp - 23 - (hiTrueExp - 51); // = c.exp - hiTrueExp + 28
  const cBig = BigInt(c.sig);
  const cAligned = cShift >= 0 ? cBig << BigInt(cShift) : shiftRightWithSticky(cBig, -cShift);

  const targetExp = hiTrueExp - 25;
  if (prodSign === cSign) {
    return roundPackF32(prodSign, targetExp, pAligned + cAligned, rm);
  }
  if (pAligned === cAligned) {
    return { bits: rm === RM_RDN ? 0x80000000 : 0x00000000, flags: 0 };
  }
  if (pAligned > cAligned) {
    return roundPackF32(prodSign, targetExp, pAligned - cAligned, rm);
  }
  return roundPackF32(cSign, targetExp, cAligned - pAligned, rm);
}

export function fdivF32(aBits: number, bBits: number, rm: RoundingMode): FpResult {
  const a = unpackF32(aBits);
  const b = unpackF32(bBits);
  const sign = a.sign ^ b.sign;

  if (a.isNaN || b.isNaN) {
    return { bits: CANONICAL_NAN, flags: a.isSNaN || b.isSNaN ? FFLAG_NV : 0 };
  }
  if ((a.isInf && b.isInf) || (a.isZero && b.isZero)) {
    return { bits: CANONICAL_NAN, flags: FFLAG_NV };
  }
  if (a.isInf) return { bits: ((sign << 31) | 0x7f800000) >>> 0, flags: 0 };
  if (b.isInf) return { bits: (sign << 31) >>> 0, flags: 0 };
  if (b.isZero) return { bits: ((sign << 31) | 0x7f800000) >>> 0, flags: FFLAG_DZ };
  if (a.isZero) return { bits: (sign << 31) >>> 0, flags: 0 };

  // (a.sig / b.sig) * 2^(a.exp - b.exp)
  // Scale dividend by 2^27: q = (a.sig << 27) / b.sig, rem = (a.sig << 27) % b.sig
  // q has 27 or 28 bits; value = (q + rem/b.sig) * 2^(a.exp - b.exp - 27)
  const num = BigInt(a.sig) << 27n;
  const den = BigInt(b.sig);
  let q = num / den;
  const rem = num % den;
  if (rem !== 0n) {
    q = (q << 1n) | 1n;
    return roundPackF32(sign, a.exp - b.exp - 2, q, rm);
  }
  return roundPackF32(sign, a.exp - b.exp - 1, q, rm);
}

function bigIntSqrt(n: bigint): bigint {
  if (n < 2n) return n;
  let x = n;
  let y = (x + 1n) >> 1n;
  while (y < x) {
    x = y;
    y = (x + n / x) >> 1n;
  }
  return x;
}

export function fsqrtF32(aBits: number, rm: RoundingMode): FpResult {
  const a = unpackF32(aBits);
  if (a.isNaN) {
    return { bits: CANONICAL_NAN, flags: a.isSNaN ? FFLAG_NV : 0 };
  }
  if (a.isZero) {
    return { bits: (a.sign << 31) >>> 0, flags: 0 };
  }
  if (a.sign === 1) {
    return { bits: CANONICAL_NAN, flags: FFLAG_NV };
  }
  if (a.isInf) {
    return { bits: 0x7f800000, flags: 0 };
  }

  // Value = a.sig * 2^(a.exp - 23). Make exponent even:
  // If (a.exp & 1) !== 0, multiply sig by 2 and subtract 1 from exp.
  let exp = a.exp;
  let sig = BigInt(a.sig);
  if ((exp & 1) !== 0) {
    sig <<= 1n;
    exp -= 1;
  }
  // Now value = sig * 2^(exp - 23) = (sig << 31) * 2^(exp - 54), and (exp - 54) is even!
  // sqrt(value) = sqrt(sig << 31) * 2^(exp/2 - 27).
  // sig has 24..25 bits, so sig << 31 has 55..56 bits, sqrt has 28 bits!
  const radicand = sig << 31n;
  let q = bigIntSqrt(radicand);
  const exact = q * q === radicand;
  if (!exact) {
    q = (q << 1n) | 1n;
    return roundPackF32(0, (exp >> 1) - 2, q, rm);
  }
  return roundPackF32(0, (exp >> 1) - 1, q, rm);
}

export function fsgnjF32(aBits: number, bBits: number, mode: 0 | 1 | 2): number {
  const aMag = aBits & 0x7fffffff;
  const aSign = aBits & 0x80000000;
  const bSign = bBits & 0x80000000;
  let resSign: number;
  if (mode === 0) {
    resSign = bSign;
  } else if (mode === 1) {
    resSign = bSign ^ 0x80000000;
  } else {
    resSign = aSign ^ bSign;
  }
  return (resSign | aMag) >>> 0;
}

function compareMagOrdered(aBits: number, bBits: number): number {
  const ua = unpackF32(aBits);
  const ub = unpackF32(bBits);
  if (ua.isZero && ub.isZero) return 0;
  if (ua.sign !== ub.sign) return ua.sign === 1 ? -1 : 1;
  const magA = aBits & 0x7fffffff;
  const magB = bBits & 0x7fffffff;
  if (magA === magB) return 0;
  const lt = magA < magB ? -1 : 1;
  return ua.sign === 1 ? -lt : lt;
}

export function fminmaxF32(aBits: number, bBits: number, isMax: boolean): FpResult {
  const a = unpackF32(aBits);
  const b = unpackF32(bBits);
  const snanFlags = a.isSNaN || b.isSNaN ? FFLAG_NV : 0;

  if (a.isNaN && b.isNaN) {
    return { bits: CANONICAL_NAN, flags: snanFlags };
  }
  if (a.isNaN) return { bits: bBits >>> 0, flags: snanFlags };
  if (b.isNaN) return { bits: aBits >>> 0, flags: snanFlags };

  if (a.isZero && b.isZero) {
    const bits = isMax
      ? a.sign === 0 || b.sign === 0
        ? 0x00000000
        : 0x80000000
      : a.sign === 1 || b.sign === 1
        ? 0x80000000
        : 0x00000000;
    return { bits, flags: 0 };
  }

  const cmp = compareMagOrdered(aBits, bBits);
  const pickA = isMax ? cmp >= 0 : cmp <= 0;
  return { bits: (pickA ? aBits : bBits) >>> 0, flags: 0 };
}

export function fcmpF32(
  aBits: number,
  bBits: number,
  op: 'eq' | 'lt' | 'le',
): { value: 0 | 1; flags: number } {
  const a = unpackF32(aBits);
  const b = unpackF32(bBits);
  if (a.isNaN || b.isNaN) {
    const flags = op === 'eq' ? (a.isSNaN || b.isSNaN ? FFLAG_NV : 0) : FFLAG_NV;
    return { value: 0, flags };
  }
  const cmp = compareMagOrdered(aBits, bBits);
  if (op === 'eq') return { value: cmp === 0 ? 1 : 0, flags: 0 };
  if (op === 'lt') return { value: cmp < 0 ? 1 : 0, flags: 0 };
  return { value: cmp <= 0 ? 1 : 0, flags: 0 };
}

export function fclassF32(aBits: number): number {
  const u = aBits >>> 0;
  const a = unpackF32(u);
  if (a.isNaN) return a.isSNaN ? 0x100 : 0x200;
  if (a.isInf) return a.sign === 1 ? 0x001 : 0x080;
  if (a.isZero) return a.sign === 1 ? 0x008 : 0x010;
  const rawExp = (u >>> 23) & 0xff;
  if (rawExp === 0) return a.sign === 1 ? 0x004 : 0x020;
  return a.sign === 1 ? 0x002 : 0x040;
}

export function fcvtToIntF32(
  aBits: number,
  rm: RoundingMode,
  unsigned: boolean,
): { value: number; flags: number } {
  const a = unpackF32(aBits);
  const minVal = unsigned ? 0n : -0x80000000n;
  const maxVal = unsigned ? 0xffffffffn : 0x7fffffffn;

  if (a.isNaN) {
    return { value: Number(maxVal) >>> 0, flags: FFLAG_NV };
  }
  if (a.isInf) {
    return { value: Number(a.sign === 1 ? minVal : maxVal) >>> 0, flags: FFLAG_NV };
  }
  if (a.isZero) {
    return { value: 0, flags: 0 };
  }

  // Value = (-1)^a.sign * a.sig * 2^(a.exp - 23)
  let intMag: bigint;
  let remZero = true;
  let guardBit = 0;
  let stickyBit = 0;

  if (a.exp >= 23) {
    if (a.exp > 33) {
      // Guaranteed out of 32-bit int range
      return { value: Number(a.sign === 1 ? minVal : maxVal) >>> 0, flags: FFLAG_NV };
    }
    intMag = BigInt(a.sig) << BigInt(a.exp - 23);
  } else {
    const rshift = 23 - a.exp;
    const sigBig = BigInt(a.sig);
    if (rshift > 30) {
      intMag = 0n;
      guardBit = 0;
      stickyBit = 1;
      remZero = false;
    } else {
      intMag = sigBig >> BigInt(rshift);
      const fracMask = (1n << BigInt(rshift)) - 1n;
      const frac = sigBig & fracMask;
      if (frac !== 0n) {
        remZero = false;
        const half = 1n << BigInt(rshift - 1);
        guardBit = (frac & half) !== 0n ? 1 : 0;
        stickyBit = (frac & (half - 1n)) !== 0n ? 1 : 0;
      }
    }
  }

  const inexact = !remZero;
  if (shouldRoundUp(rm, a.sign, Number(intMag & 1n), guardBit, stickyBit)) {
    intMag += 1n;
  }

  const signedVal = a.sign === 1 ? -intMag : intMag;
  if (signedVal < minVal) {
    return { value: Number(minVal) >>> 0, flags: FFLAG_NV };
  }
  if (signedVal > maxVal) {
    return { value: Number(maxVal) >>> 0, flags: FFLAG_NV };
  }
  return { value: Number(signedVal) >>> 0, flags: inexact ? FFLAG_NX : 0 };
}

export function fcvtFromIntF32(intVal: number, rm: RoundingMode, unsigned: boolean): FpResult {
  const val = unsigned ? intVal >>> 0 : intVal | 0;
  if (val === 0) {
    return { bits: 0x00000000, flags: 0 };
  }
  const sign = val < 0 ? 1 : 0;
  const mag = BigInt(val < 0 ? -val : val);
  return roundPackF32(sign, 26, mag, rm);
}
