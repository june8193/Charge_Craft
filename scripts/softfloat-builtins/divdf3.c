#include "softfloat_internal.h"

double __divdf3(double a, double b) {
  uint64_t ua = f64_to_bits(a);
  uint64_t ub = f64_to_bits(b);
  uint32_t sign = (uint32_t)((ua ^ ub) >> 63);
  uint64_t mag_a = ua & ~F64_SIGN_MASK;
  uint64_t mag_b = ub & ~F64_SIGN_MASK;

  if (mag_a > F64_INF || mag_b > F64_INF) {
    return bits_to_f64(F64_QNAN);
  }
  if (mag_a == F64_INF) {
    if (mag_b == F64_INF) {
      return bits_to_f64(F64_QNAN);
    }
    return bits_to_f64(((uint64_t)sign << 63) | F64_INF);
  }
  if (mag_b == F64_INF) {
    return bits_to_f64((uint64_t)sign << 63);
  }
  if (mag_b == 0) {
    if (mag_a == 0) {
      return bits_to_f64(F64_QNAN);
    }
    return bits_to_f64(((uint64_t)sign << 63) | F64_INF);
  }
  if (mag_a == 0) {
    return bits_to_f64((uint64_t)sign << 63);
  }

  int32_t exp_a = (int32_t)(mag_a >> 52);
  int32_t exp_b = (int32_t)(mag_b >> 52);
  uint64_t sig_a = mag_a & F64_FRAC_MASK;
  uint64_t sig_b = mag_b & F64_FRAC_MASK;

  if (exp_a == 0) {
    int shift = sf_clz64(sig_a) - 11;
    exp_a = 1 - shift;
    sig_a <<= shift;
  } else {
    sig_a |= 0x0010000000000000ULL;
  }
  if (exp_b == 0) {
    int shift = sf_clz64(sig_b) - 11;
    exp_b = 1 - shift;
    sig_b <<= shift;
  } else {
    sig_b |= 0x0010000000000000ULL;
  }

  int32_t exp_z = exp_a - exp_b + 1023;
  if (sig_a < sig_b) {
    sig_a <<= 1;
    exp_z--;
  }

  /* Compute 63-bit quotient with sticky bit (bit 62 = 1). */
  uint64_t rem = sig_a;
  uint64_t q = 0;
  for (int i = 0; i < 63; i++) {
    q <<= 1;
    if (rem >= sig_b) {
      rem -= sig_b;
      q |= 1ULL;
    }
    rem <<= 1;
  }
  if (rem != 0) {
    q |= 1ULL;
  }
  return bits_to_f64(sf_round_pack_f64(sign, exp_z, q));
}
