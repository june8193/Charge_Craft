#include "softfloat_internal.h"

float __mulsf3(float a, float b) {
  uint32_t ua = f32_to_bits(a);
  uint32_t ub = f32_to_bits(b);
  uint32_t sign = (ua ^ ub) >> 31;
  uint32_t mag_a = ua & ~F32_SIGN_MASK;
  uint32_t mag_b = ub & ~F32_SIGN_MASK;

  if (mag_a > F32_INF || mag_b > F32_INF) {
    return bits_to_f32(F32_QNAN);
  }
  if (mag_a == F32_INF || mag_b == F32_INF) {
    if (mag_a == 0 || mag_b == 0) {
      return bits_to_f32(F32_QNAN);
    }
    return bits_to_f32((sign << 31) | F32_INF);
  }
  if (mag_a == 0 || mag_b == 0) {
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

  int32_t exp_z = exp_a + exp_b - 127;
  uint64_t prod = (uint64_t)sig_a * (uint64_t)sig_b;
  uint32_t sig_z = (uint32_t)sf_shift_right_jam64(prod, 16);
  return bits_to_f32(sf_norm_round_pack_f32(sign, exp_z, sig_z));
}
