#include "softfloat_internal.h"

static inline int is_nan_f64(uint64_t u) {
  return (u & ~F64_SIGN_MASK) > F64_INF;
}

int __unorddf2(double a, double b) {
  return is_nan_f64(f64_to_bits(a)) || is_nan_f64(f64_to_bits(b));
}

static int cmp_f64(double a, double b, int nan_result) {
  uint64_t ua = f64_to_bits(a);
  uint64_t ub = f64_to_bits(b);
  if (is_nan_f64(ua) || is_nan_f64(ub)) {
    return nan_result;
  }
  if (((ua | ub) & ~F64_SIGN_MASK) == 0) {
    return 0;
  }
  if (ua == ub) {
    return 0;
  }
  uint32_t sign_a = (uint32_t)(ua >> 63);
  uint32_t sign_b = (uint32_t)(ub >> 63);
  if (sign_a != sign_b) {
    return sign_a ? -1 : 1;
  }
  if (sign_a) {
    return ua > ub ? -1 : 1;
  }
  return ua < ub ? -1 : 1;
}

int __cmpdf2(double a, double b) {
  return cmp_f64(a, b, 1);
}

int __eqdf2(double a, double b) {
  return cmp_f64(a, b, 1);
}

int __nedf2(double a, double b) {
  return cmp_f64(a, b, 1);
}

int __ltdf2(double a, double b) {
  return cmp_f64(a, b, 1);
}

int __ledf2(double a, double b) {
  return cmp_f64(a, b, 1);
}

int __gtdf2(double a, double b) {
  return cmp_f64(a, b, -1);
}

int __gedf2(double a, double b) {
  return cmp_f64(a, b, -1);
}
