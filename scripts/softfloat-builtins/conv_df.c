#include "softfloat_internal.h"

double __floatunsidf(uint32_t a) {
  if (a == 0) {
    return 0.0;
  }
  return bits_to_f64(sf_norm_round_pack_f64(0, 1023 + 62, (uint64_t)a));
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
  if (a == 0) {
    return 0.0;
  }
  return bits_to_f64(sf_norm_round_pack_f64(0, 1023 + 62, a));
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
  uint64_t ua = f64_to_bits(a);
  uint32_t sign = (uint32_t)(ua >> 63);
  uint64_t mag = ua & ~F64_SIGN_MASK;
  if (mag > F64_INF) {
    return 0x7fffffff;
  }
  int32_t exp = (int32_t)(mag >> 52) - 1023;
  if (exp < 0) {
    return 0;
  }
  if (exp >= 31) {
    return sign ? (-2147483647 - 1) : 0x7fffffff;
  }
  uint64_t sig = (mag & F64_FRAC_MASK) | 0x0010000000000000ULL;
  uint32_t val = (uint32_t)(exp >= 52 ? (sig << (exp - 52)) : (sig >> (52 - exp)));
  return sign ? -(int32_t)val : (int32_t)val;
}

uint32_t __fixunsdfsi(double a) {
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
  if (exp >= 32) {
    return 0xffffffffU;
  }
  uint64_t sig = (mag & F64_FRAC_MASK) | 0x0010000000000000ULL;
  return (uint32_t)(exp >= 52 ? (sig << (exp - 52)) : (sig >> (52 - exp)));
}

int64_t __fixdfdi(double a) {
  uint64_t ua = f64_to_bits(a);
  uint32_t sign = (uint32_t)(ua >> 63);
  uint64_t mag = ua & ~F64_SIGN_MASK;
  if (mag > F64_INF) {
    return 0x7fffffffffffffffLL;
  }
  int32_t exp = (int32_t)(mag >> 52) - 1023;
  if (exp < 0) {
    return 0;
  }
  if (exp >= 63) {
    return sign ? (-9223372036854775807LL - 1LL) : 0x7fffffffffffffffLL;
  }
  uint64_t sig = (mag & F64_FRAC_MASK) | 0x0010000000000000ULL;
  uint64_t val = exp >= 52 ? (sig << (exp - 52)) : (sig >> (52 - exp));
  return sign ? -(int64_t)val : (int64_t)val;
}

uint64_t __fixunsdfdi(double a) {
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
  if (exp >= 64) {
    return 0xffffffffffffffffULL;
  }
  uint64_t sig = (mag & F64_FRAC_MASK) | 0x0010000000000000ULL;
  return exp >= 52 ? (sig << (exp - 52)) : (sig >> (52 - exp));
}
