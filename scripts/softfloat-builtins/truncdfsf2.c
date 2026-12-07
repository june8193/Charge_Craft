#include "softfloat_internal.h"

float __truncdfsf2(double a) {
  uint64_t ua = f64_to_bits(a);
  uint32_t sign = (uint32_t)(ua >> 63);
  uint64_t mag = ua & ~F64_SIGN_MASK;

  if (mag > F64_INF) {
    return bits_to_f32(F32_QNAN);
  }
  if (mag == F64_INF) {
    return bits_to_f32((sign << 31) | F32_INF);
  }
  if (mag == 0) {
    return bits_to_f32(sign << 31);
  }

  int32_t exp = (int32_t)(mag >> 52) - 1023 + 127;
  uint64_t sig = (mag & F64_FRAC_MASK) | 0x0010000000000000ULL;
  /* Shift 53-bit significand (bit 52) down to bit 30 (shift 22 with sticky). */
  uint32_t sig32 = (uint32_t)sf_shift_right_jam64(sig, 22);
  return bits_to_f32(sf_round_pack_f32(sign, exp, sig32));
}
