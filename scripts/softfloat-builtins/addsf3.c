#include "softfloat_internal.h"

float __negsf2(float a) {
  return bits_to_f32(f32_to_bits(a) ^ F32_SIGN_MASK);
}

static uint32_t add_f32_bits(uint32_t ua, uint32_t ub) {
  uint32_t sign_a = ua >> 31;
  uint32_t sign_b = ub >> 31;
  uint32_t mag_a = ua & ~F32_SIGN_MASK;
  uint32_t mag_b = ub & ~F32_SIGN_MASK;

  if (mag_a > F32_INF || mag_b > F32_INF) {
    return F32_QNAN;
  }
  if (mag_a == F32_INF) {
    if (mag_b == F32_INF && sign_a != sign_b) {
      return F32_QNAN;
    }
    return ua;
  }
  if (mag_b == F32_INF) {
    return ub;
  }
  if (mag_a < mag_b) {
    uint32_t tmp_u = ua;
    ua = ub;
    ub = tmp_u;
    uint32_t tmp_s = sign_a;
    sign_a = sign_b;
    sign_b = tmp_s;
    uint32_t tmp_m = mag_a;
    mag_a = mag_b;
    mag_b = tmp_m;
  }
  if (mag_b == 0) {
    if (mag_a == 0) {
      return (sign_a & sign_b) << 31;
    }
    return ua;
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

  sig_a <<= 6;
  sig_b <<= 6;
  uint32_t exp_diff = (uint32_t)(exp_a - exp_b);
  sig_b = sf_shift_right_jam32(sig_b, exp_diff);

  if (sign_a == sign_b) {
    uint32_t sum = sig_a + sig_b;
    return sf_norm_round_pack_f32(sign_a, exp_a + 1, sum);
  }
  uint32_t diff = sig_a - sig_b;
  if (diff == 0) {
    return 0;
  }
  return sf_norm_round_pack_f32(sign_a, exp_a + 1, diff);
}

float __addsf3(float a, float b) {
  return bits_to_f32(add_f32_bits(f32_to_bits(a), f32_to_bits(b)));
}

float __subsf3(float a, float b) {
  return bits_to_f32(add_f32_bits(f32_to_bits(a), f32_to_bits(b) ^ F32_SIGN_MASK));
}
