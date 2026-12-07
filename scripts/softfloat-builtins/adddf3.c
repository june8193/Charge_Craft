#include "softfloat_internal.h"

double __negdf2(double a) {
  return bits_to_f64(f64_to_bits(a) ^ F64_SIGN_MASK);
}

static uint64_t add_f64_bits(uint64_t ua, uint64_t ub) {
  uint32_t sign_a = (uint32_t)(ua >> 63);
  uint32_t sign_b = (uint32_t)(ub >> 63);
  uint64_t mag_a = ua & ~F64_SIGN_MASK;
  uint64_t mag_b = ub & ~F64_SIGN_MASK;

  if (mag_a > F64_INF || mag_b > F64_INF) {
    return F64_QNAN;
  }
  if (mag_a == F64_INF) {
    if (mag_b == F64_INF && sign_a != sign_b) {
      return F64_QNAN;
    }
    return ua;
  }
  if (mag_b == F64_INF) {
    return ub;
  }
  if (mag_a < mag_b) {
    uint64_t tmp_u = ua;
    ua = ub;
    ub = tmp_u;
    uint32_t tmp_s = sign_a;
    sign_a = sign_b;
    sign_b = tmp_s;
    uint64_t tmp_m = mag_a;
    mag_a = mag_b;
    mag_b = tmp_m;
  }
  if (mag_b == 0) {
    if (mag_a == 0) {
      return (uint64_t)(sign_a & sign_b) << 63;
    }
    return ua;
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

  sig_a <<= 9;
  sig_b <<= 9;
  uint32_t exp_diff = (uint32_t)(exp_a - exp_b);
  sig_b = sf_shift_right_jam64(sig_b, exp_diff);

  if (sign_a == sign_b) {
    uint64_t sum = sig_a + sig_b;
    return sf_norm_round_pack_f64(sign_a, exp_a + 1, sum);
  }
  uint64_t diff = sig_a - sig_b;
  if (diff == 0) {
    return 0;
  }
  return sf_norm_round_pack_f64(sign_a, exp_a + 1, diff);
}

double __adddf3(double a, double b) {
  return bits_to_f64(add_f64_bits(f64_to_bits(a), f64_to_bits(b)));
}

double __subdf3(double a, double b) {
  return bits_to_f64(add_f64_bits(f64_to_bits(a), f64_to_bits(b) ^ F64_SIGN_MASK));
}
