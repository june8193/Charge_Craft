#ifndef CHARGECRAFT_SOFTFLOAT_INTERNAL_H
#define CHARGECRAFT_SOFTFLOAT_INTERNAL_H

typedef signed char        int8_t;
typedef short              int16_t;
typedef int                int32_t;
typedef long long          int64_t;
typedef unsigned char      uint8_t;
typedef unsigned short     uint16_t;
typedef unsigned int       uint32_t;
typedef unsigned long long uint64_t;

#define F32_SIGN_MASK 0x80000000U
#define F32_EXP_MASK  0x7f800000U
#define F32_FRAC_MASK 0x007fffffU
#define F32_QNAN      0x7fc00000U
#define F32_INF       0x7f800000U

#define F64_SIGN_MASK 0x8000000000000000ULL
#define F64_EXP_MASK  0x7ff0000000000000ULL
#define F64_FRAC_MASK 0x000fffffffffffffULL
#define F64_QNAN      0x7ff8000000000000ULL
#define F64_INF       0x7ff0000000000000ULL

static inline uint32_t f32_to_bits(float f) {
  union {
    float f;
    uint32_t u;
  } v = {f};
  return v.u;
}

static inline float bits_to_f32(uint32_t u) {
  union {
    uint32_t u;
    float f;
  } v = {u};
  return v.f;
}

static inline uint64_t f64_to_bits(double d) {
  union {
    double d;
    uint64_t u;
  } v = {d};
  return v.u;
}

static inline double bits_to_f64(uint64_t u) {
  union {
    uint64_t u;
    double d;
  } v = {u};
  return v.d;
}

static inline int sf_clz32(uint32_t x) {
  return x == 0 ? 32 : __builtin_clz(x);
}

static inline int sf_clz64(uint64_t x) {
  return x == 0 ? 64 : __builtin_clzll(x);
}

static inline uint32_t sf_shift_right_jam32(uint32_t a, uint32_t dist) {
  if (dist == 0) {
    return a;
  }
  if (dist < 32) {
    return (a >> dist) | ((a << (32 - dist)) != 0 ? 1U : 0U);
  }
  return a != 0 ? 1U : 0U;
}

static inline uint64_t sf_shift_right_jam64(uint64_t a, uint32_t dist) {
  if (dist == 0) {
    return a;
  }
  if (dist < 64) {
    return (a >> dist) | ((a << (64 - dist)) != 0 ? 1ULL : 0ULL);
  }
  return a != 0 ? 1ULL : 0ULL;
}

static inline uint32_t sf_pack_f32(uint32_t sign, uint32_t exp, uint32_t frac) {
  return (sign << 31) | (exp << 23) | frac;
}

static inline uint64_t sf_pack_f64(uint32_t sign, uint32_t exp, uint64_t frac) {
  return ((uint64_t)sign << 63) | ((uint64_t)exp << 52) | frac;
}

static inline uint32_t sf_unpack_sig_f32(int32_t *exp, uint32_t frac) {
  if (*exp == 0) {
    int shift = sf_clz32(frac) - 8;
    *exp = 1 - shift;
    return frac << shift;
  }
  return frac | 0x00800000U;
}

static inline uint64_t sf_unpack_sig_f64(int32_t *exp, uint64_t frac) {
  if (*exp == 0) {
    int shift = sf_clz64(frac) - 11;
    *exp = 1 - shift;
    return frac << shift;
  }
  return frac | 0x0010000000000000ULL;
}

static inline uint64_t sf_fix_sig_f32(uint32_t mag, int32_t exp) {
  uint64_t sig = (mag & F32_FRAC_MASK) | 0x00800000U;
  return exp >= 23 ? (sig << (exp - 23)) : (sig >> (23 - exp));
}

static inline uint64_t sf_fix_sig_f64(uint64_t mag, int32_t exp) {
  uint64_t sig = (mag & F64_FRAC_MASK) | 0x0010000000000000ULL;
  return exp >= 52 ? (sig << (exp - 52)) : (sig >> (52 - exp));
}

/* sig has implicit 1 at bit 30 (7 rounding/sticky bits in bits 6..0). */
static inline uint32_t sf_round_pack_f32(uint32_t sign, int32_t exp, uint32_t sig) {
  if (sig == 0) {
    return sign << 31;
  }
  if (exp < 1) {
    if (exp < -24) {
      return sign << 31;
    }
    sig = sf_shift_right_jam32(sig, (uint32_t)(1 - exp));
    exp = 0;
  }
  uint32_t round_bits = sig & 0x7fU;
  sig = (sig + 0x40U) >> 7;
  if (round_bits == 0x40U) {
    sig &= ~1U;
  }
  if (sig == 0) {
    return sign << 31;
  }
  if (exp == 0) {
    return (sign << 31) | sig;
  }
  if (sig >= 0x01000000U) {
    sig >>= 1;
    exp++;
  }
  if (exp >= 255) {
    return (sign << 31) | F32_INF;
  }
  return sf_pack_f32(sign, (uint32_t)exp, sig & F32_FRAC_MASK);
}

static inline uint32_t sf_norm_round_pack_f32(uint32_t sign, int32_t exp, uint32_t sig) {
  if (sig == 0) {
    return sign << 31;
  }
  int shift = sf_clz32(sig) - 1;
  exp -= shift;
  if (shift > 0) {
    sig <<= shift;
  } else if (shift < 0) {
    sig = sf_shift_right_jam32(sig, (uint32_t)(-shift));
  }
  return sf_round_pack_f32(sign, exp, sig);
}

/* sig has implicit 1 at bit 62 (10 rounding/sticky bits in bits 9..0). */
static inline uint64_t sf_round_pack_f64(uint32_t sign, int32_t exp, uint64_t sig) {
  if (sig == 0) {
    return (uint64_t)sign << 63;
  }
  if (exp < 1) {
    if (exp < -53) {
      return (uint64_t)sign << 63;
    }
    sig = sf_shift_right_jam64(sig, (uint32_t)(1 - exp));
    exp = 0;
  }
  uint64_t round_bits = sig & 0x3ffULL;
  sig = (sig + 0x200ULL) >> 10;
  if (round_bits == 0x200ULL) {
    sig &= ~1ULL;
  }
  if (sig == 0) {
    return (uint64_t)sign << 63;
  }
  if (exp == 0) {
    return ((uint64_t)sign << 63) | sig;
  }
  if (sig >= 0x0020000000000000ULL) {
    sig >>= 1;
    exp++;
  }
  if (exp >= 2047) {
    return ((uint64_t)sign << 63) | F64_INF;
  }
  return sf_pack_f64(sign, (uint32_t)exp, sig & F64_FRAC_MASK);
}

static inline uint64_t sf_norm_round_pack_f64(uint32_t sign, int32_t exp, uint64_t sig) {
  if (sig == 0) {
    return (uint64_t)sign << 63;
  }
  int shift = sf_clz64(sig) - 1;
  exp -= shift;
  if (shift > 0) {
    sig <<= shift;
  } else if (shift < 0) {
    sig = sf_shift_right_jam64(sig, (uint32_t)(-shift));
  }
  return sf_round_pack_f64(sign, exp, sig);
}

static inline void sf_mul64_to_128(uint64_t a, uint64_t b, uint64_t *hi_out, uint64_t *lo_out) {
  uint32_t a0 = (uint32_t)a;
  uint32_t a1 = (uint32_t)(a >> 32);
  uint32_t b0 = (uint32_t)b;
  uint32_t b1 = (uint32_t)(b >> 32);

  uint64_t z0 = (uint64_t)a0 * b0;
  uint64_t z1 = (uint64_t)a0 * b1;
  uint64_t z2 = (uint64_t)a1 * b0;
  uint64_t z3 = (uint64_t)a1 * b1;

  uint64_t mid = (z0 >> 32) + (uint32_t)z1 + (uint32_t)z2;
  uint64_t lo = (z0 & 0xffffffffULL) | (mid << 32);
  uint64_t hi = z3 + (z1 >> 32) + (z2 >> 32) + (mid >> 32);

  *hi_out = hi;
  *lo_out = lo;
}

#endif
