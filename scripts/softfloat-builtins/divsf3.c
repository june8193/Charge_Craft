#include "softfloat_internal.h"

float __divsf3(float a, float b) {
  uint32_t ua = f32_to_bits(a);
  uint32_t ub = f32_to_bits(b);
  uint32_t sign = (ua ^ ub) >> 31;
  uint32_t mag_a = ua & ~F32_SIGN_MASK;
  uint32_t mag_b = ub & ~F32_SIGN_MASK;

  if (mag_a > F32_INF || mag_b > F32_INF) {
    return bits_to_f32(F32_QNAN);
  }
  if (mag_a == F32_INF) {
    if (mag_b == F32_INF) {
      return bits_to_f32(F32_QNAN);
    }
    return bits_to_f32((sign << 31) | F32_INF);
  }
  if (mag_b == F32_INF) {
    return bits_to_f32(sign << 31);
  }
  if (mag_b == 0) {
    if (mag_a == 0) {
      return bits_to_f32(F32_QNAN);
    }
    return bits_to_f32((sign << 31) | F32_INF);
  }
  if (mag_a == 0) {
    return bits_to_f32(sign << 31);
  }

  int32_t exp_a = (int32_t)(mag_a >> 23);
  int32_t exp_b = (int32_t)(mag_b >> 23);
  uint32_t sig_a = mag_a & F32_FRAC_MASK;
  uint32_t sig_b = mag_b & F32_FRAC_MASK;

  if (exp_a == 0) {
    int shift = sf_clz32(sig_a) - 8;
    exp_a = 1 - shift;
    sig_a <<= shift;
  } else {
    sig_a |= 0x00800000U;
  }
  if (exp_b == 0) {
    int shift = sf_clz32(sig_b) - 8;
    exp_b = 1 - shift;
    sig_b <<= shift;
  } else {
    sig_b |= 0x00800000U;
  }

  int32_t exp_z = exp_a - exp_b + 127;
  if (sig_a < sig_b) {
    sig_a <<= 1;
    exp_z--;
  }

  /* Compute 31-bit quotient with sticky bit (bit 30 = 1). */
  uint32_t rem = sig_a;
  uint32_t q = 0;
  for (int i = 0; i < 31; i++) {
    q <<= 1;
    if (rem >= sig_b) {
      rem -= sig_b;
      q |= 1U;
    }
    rem <<= 1;
  }
  if (rem != 0) {
    q |= 1U;
  }
  return bits_to_f32(sf_round_pack_f32(sign, exp_z, q));
}
