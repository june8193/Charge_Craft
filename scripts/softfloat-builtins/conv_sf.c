#include "softfloat_internal.h"

float __floatunsisf(uint32_t a) {
  if (a == 0) {
    return 0.0f;
  }
  return bits_to_f32(sf_norm_round_pack_f32(0, 127 + 30, a));
}

float __floatsisf(int32_t a) {
  if (a == 0) {
    return 0.0f;
  }
  uint32_t sign = a < 0 ? 1U : 0U;
  uint32_t mag = sign ? (uint32_t)(-(a + 1)) + 1U : (uint32_t)a;
  return bits_to_f32(sf_norm_round_pack_f32(sign, 127 + 30, mag));
}

float __floatundisf(uint64_t a) {
  if (a == 0) {
    return 0.0f;
  }
  int shift = sf_clz64(a);
  int32_t exp = 127 + 63 - shift;
  uint32_t sig32 = (uint32_t)sf_shift_right_jam64(a << shift, 33);
  return bits_to_f32(sf_round_pack_f32(0, exp, sig32));
}

float __floatdisf(int64_t a) {
  if (a == 0) {
    return 0.0f;
  }
  uint32_t sign = a < 0 ? 1U : 0U;
  uint64_t mag = sign ? (uint64_t)(-(a + 1)) + 1ULL : (uint64_t)a;
  int shift = sf_clz64(mag);
  int32_t exp = 127 + 63 - shift;
  uint32_t sig32 = (uint32_t)sf_shift_right_jam64(mag << shift, 33);
  return bits_to_f32(sf_round_pack_f32(sign, exp, sig32));
}

int32_t __fixsfsi(float a) {
  uint32_t ua = f32_to_bits(a);
  uint32_t sign = ua >> 31;
  uint32_t mag = ua & ~F32_SIGN_MASK;
  if (mag > F32_INF) {
    return 0x7fffffff;
  }
  int32_t exp = (int32_t)(mag >> 23) - 127;
  if (exp < 0) {
    return 0;
  }
  if (exp >= 31) {
    return sign ? (-2147483647 - 1) : 0x7fffffff;
  }
  uint32_t sig = (mag & F32_FRAC_MASK) | 0x00800000U;
  uint32_t val = exp >= 23 ? (sig << (exp - 23)) : (sig >> (23 - exp));
  return sign ? -(int32_t)val : (int32_t)val;
}

uint32_t __fixunssfsi(float a) {
  uint32_t ua = f32_to_bits(a);
  uint32_t sign = ua >> 31;
  uint32_t mag = ua & ~F32_SIGN_MASK;
  if (sign || mag > F32_INF) {
    return 0;
  }
  int32_t exp = (int32_t)(mag >> 23) - 127;
  if (exp < 0) {
    return 0;
  }
  if (exp >= 32) {
    return 0xffffffffU;
  }
  uint32_t sig = (mag & F32_FRAC_MASK) | 0x00800000U;
  return exp >= 23 ? (sig << (exp - 23)) : (sig >> (23 - exp));
}

int64_t __fixsfdi(float a) {
  uint32_t ua = f32_to_bits(a);
  uint32_t sign = ua >> 31;
  uint32_t mag = ua & ~F32_SIGN_MASK;
  if (mag > F32_INF) {
    return 0x7fffffffffffffffLL;
  }
  int32_t exp = (int32_t)(mag >> 23) - 127;
  if (exp < 0) {
    return 0;
  }
  if (exp >= 63) {
    return sign ? (-9223372036854775807LL - 1LL) : 0x7fffffffffffffffLL;
  }
  uint64_t sig = (mag & F32_FRAC_MASK) | 0x00800000U;
  uint64_t val = exp >= 23 ? (sig << (exp - 23)) : (sig >> (23 - exp));
  return sign ? -(int64_t)val : (int64_t)val;
}

uint64_t __fixunssfdi(float a) {
  uint32_t ua = f32_to_bits(a);
  uint32_t sign = ua >> 31;
  uint32_t mag = ua & ~F32_SIGN_MASK;
  if (sign || mag > F32_INF) {
    return 0;
  }
  int32_t exp = (int32_t)(mag >> 23) - 127;
  if (exp < 0) {
    return 0;
  }
  if (exp >= 64) {
    return 0xffffffffffffffffULL;
  }
  uint64_t sig = (mag & F32_FRAC_MASK) | 0x00800000U;
  return exp >= 23 ? (sig << (exp - 23)) : (sig >> (23 - exp));
}
