#include "softfloat_internal.h"

static inline int64_t f64_to_i64_clamp(double a, int max_exp, int64_t min_val, int64_t max_val) {
  uint64_t ua = f64_to_bits(a);
  uint32_t sign = (uint32_t)(ua >> 63);
  uint64_t mag = ua & ~F64_SIGN_MASK;
  if (mag > F64_INF) {
    return max_val;
  }
  int32_t exp = (int32_t)(mag >> 52) - 1023;
  if (exp < 0) {
    return 0;
  }
  if (exp >= max_exp) {
    return sign ? min_val : max_val;
  }
  int64_t val = (int64_t)sf_fix_sig_f64(mag, exp);
  return sign ? -val : val;
}

static inline uint64_t f64_to_u64_clamp(double a, int max_exp, uint64_t max_val) {
  uint64_t ua = f64_to_bits(a);
  uint32_t sign = (uint32_t)(ua >> 63);
  uint64_t mag = ua & ~F64_SIGN_MASK;
  if (sign || mag > F64_INF) {
    return 0;
  }
  int32_t exp = (int32_t)(mag >> 52) - 1023;
  if (exp < 0) {
    return 0;
  }
  if (exp >= max_exp) {
    return max_val;
  }
  return sf_fix_sig_f64(mag, exp);
}

double __floatunsidf(uint32_t a) {
  return a == 0 ? 0.0 : bits_to_f64(sf_norm_round_pack_f64(0, 1023 + 62, (uint64_t)a));
}

double __floatsidf(int32_t a) {
  if (a == 0) {
    return 0.0;
  }
  uint32_t sign = a < 0 ? 1U : 0U;
  uint32_t mag = sign ? (uint32_t)(-(a + 1)) + 1U : (uint32_t)a;
  return bits_to_f64(sf_norm_round_pack_f64(sign, 1023 + 62, (uint64_t)mag));
}

double __floatundidf(uint64_t a) {
  return a == 0 ? 0.0 : bits_to_f64(sf_norm_round_pack_f64(0, 1023 + 62, a));
}

double __floatdidf(int64_t a) {
  if (a == 0) {
    return 0.0;
  }
  uint32_t sign = a < 0 ? 1U : 0U;
  uint64_t mag = sign ? (uint64_t)(-(a + 1)) + 1ULL : (uint64_t)a;
  return bits_to_f64(sf_norm_round_pack_f64(sign, 1023 + 62, mag));
}

int32_t __fixdfsi(double a) {
  return (int32_t)f64_to_i64_clamp(a, 31, (-2147483647 - 1), 0x7fffffff);
}

uint32_t __fixunsdfsi(double a) {
  return (uint32_t)f64_to_u64_clamp(a, 32, 0xffffffffU);
}

int64_t __fixdfdi(double a) {
  return f64_to_i64_clamp(a, 63, (-9223372036854775807LL - 1LL), 0x7fffffffffffffffLL);
}

uint64_t __fixunsdfdi(double a) {
  return f64_to_u64_clamp(a, 64, 0xffffffffffffffffULL);
}
