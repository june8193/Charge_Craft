#include "softfloat_internal.h"

static inline float u64_to_f32(uint32_t sign, uint64_t mag) {
  if (mag == 0) {
    return 0.0f;
  }
  int shift = sf_clz64(mag);
  int32_t exp = 127 + 63 - shift;
  uint32_t sig32 = (uint32_t)sf_shift_right_jam64(mag << shift, 33);
  return bits_to_f32(sf_round_pack_f32(sign, exp, sig32));
}

static inline int64_t f32_to_i64_clamp(float a, int max_exp, int64_t min_val, int64_t max_val) {
  uint32_t ua = f32_to_bits(a);
  uint32_t sign = ua >> 31;
  uint32_t mag = ua & ~F32_SIGN_MASK;
  if (mag > F32_INF) {
    return max_val;
  }
  int32_t exp = (int32_t)(mag >> 23) - 127;
  if (exp < 0) {
    return 0;
  }
  if (exp >= max_exp) {
    return sign ? min_val : max_val;
  }
  int64_t val = (int64_t)sf_fix_sig_f32(mag, exp);
  return sign ? -val : val;
}

static inline uint64_t f32_to_u64_clamp(float a, int max_exp, uint64_t max_val) {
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
  if (exp >= max_exp) {
    return max_val;
  }
  return sf_fix_sig_f32(mag, exp);
}

float __floatunsisf(uint32_t a) {
  return a == 0 ? 0.0f : bits_to_f32(sf_norm_round_pack_f32(0, 127 + 30, a));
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
  return u64_to_f32(0, a);
}

float __floatdisf(int64_t a) {
  uint32_t sign = a < 0 ? 1U : 0U;
  uint64_t mag = sign ? (uint64_t)(-(a + 1)) + 1ULL : (uint64_t)a;
  return u64_to_f32(sign, mag);
}

int32_t __fixsfsi(float a) {
  return (int32_t)f32_to_i64_clamp(a, 31, (-2147483647 - 1), 0x7fffffff);
}

uint32_t __fixunssfsi(float a) {
  return (uint32_t)f32_to_u64_clamp(a, 32, 0xffffffffU);
}

int64_t __fixsfdi(float a) {
  return f32_to_i64_clamp(a, 63, (-9223372036854775807LL - 1LL), 0x7fffffffffffffffLL);
}

uint64_t __fixunssfdi(float a) {
  return f32_to_u64_clamp(a, 64, 0xffffffffffffffffULL);
}
