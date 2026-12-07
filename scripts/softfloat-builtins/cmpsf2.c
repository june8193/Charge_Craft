#include "softfloat_internal.h"

static inline int is_nan_f32(uint32_t u) {
  return (u & ~F32_SIGN_MASK) > F32_INF;
}

int __unordsf2(float a, float b) {
  return is_nan_f32(f32_to_bits(a)) || is_nan_f32(f32_to_bits(b));
}

static int cmp_f32(float a, float b, int nan_result) {
  uint32_t ua = f32_to_bits(a);
  uint32_t ub = f32_to_bits(b);
  if (is_nan_f32(ua) || is_nan_f32(ub)) {
    return nan_result;
  }
  if (((ua | ub) & ~F32_SIGN_MASK) == 0) {
    return 0;
  }
  if (ua == ub) {
    return 0;
  }
  uint32_t sign_a = ua >> 31;
  uint32_t sign_b = ub >> 31;
  if (sign_a != sign_b) {
    return sign_a ? -1 : 1;
  }
  if (sign_a) {
    return ua > ub ? -1 : 1;
  }
  return ua < ub ? -1 : 1;
}

int __cmpsf2(float a, float b) {
  return cmp_f32(a, b, 1);
}

int __eqsf2(float a, float b) {
  return cmp_f32(a, b, 1);
}

int __nesf2(float a, float b) {
  return cmp_f32(a, b, 1);
}

int __ltsf2(float a, float b) {
  return cmp_f32(a, b, 1);
}

int __lesf2(float a, float b) {
  return cmp_f32(a, b, 1);
}

int __gtsf2(float a, float b) {
  return cmp_f32(a, b, -1);
}

int __gesf2(float a, float b) {
  return cmp_f32(a, b, -1);
}
