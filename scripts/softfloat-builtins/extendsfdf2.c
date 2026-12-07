#include "softfloat_internal.h"

double __extendsfdf2(float a) {
  uint32_t ua = f32_to_bits(a);
  uint32_t sign = ua >> 31;
  uint32_t mag = ua & ~F32_SIGN_MASK;

  if (mag > F32_INF) {
    return bits_to_f64(F64_QNAN);
  }
  if (mag == F32_INF) {
    return bits_to_f64(((uint64_t)sign << 63) | F64_INF);
  }
  if (mag == 0) {
    return bits_to_f64((uint64_t)sign << 63);
  }

  int32_t exp = (int32_t)(mag >> 23);
  uint32_t frac = mag & F32_FRAC_MASK;
  if (exp == 0) {
    int shift = sf_clz32(frac) - 8;
    exp = 1 - shift;
    frac <<= shift;
    frac &= F32_FRAC_MASK;
  }
  uint64_t exp64 = (uint64_t)(exp - 127 + 1023);
  uint64_t frac64 = (uint64_t)frac << (52 - 23);
  return bits_to_f64(sf_pack_f64(sign, (uint32_t)exp64, frac64));
}
