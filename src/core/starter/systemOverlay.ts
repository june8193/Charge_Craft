const STDINT_H = `#ifndef _CHARGECRAFT_STDINT_H
#define _CHARGECRAFT_STDINT_H

typedef signed char        int8_t;
typedef short              int16_t;
typedef int                int32_t;
typedef long long          int64_t;

typedef unsigned char      uint8_t;
typedef unsigned short     uint16_t;
typedef unsigned int       uint32_t;
typedef unsigned long long uint64_t;

typedef int32_t            intptr_t;
typedef uint32_t           uintptr_t;

typedef int32_t            int_least8_t;
typedef int32_t            int_least16_t;
typedef int32_t            int_least32_t;
typedef int64_t            int_least64_t;
typedef uint32_t           uint_least8_t;
typedef uint32_t           uint_least16_t;
typedef uint32_t           uint_least32_t;
typedef uint64_t           uint_least64_t;

typedef int32_t            int_fast8_t;
typedef int32_t            int_fast16_t;
typedef int32_t            int_fast32_t;
typedef int64_t            int_fast64_t;
typedef uint32_t           uint_fast8_t;
typedef uint32_t           uint_fast16_t;
typedef uint32_t           uint_fast32_t;
typedef uint64_t           uint_fast64_t;

typedef int64_t            intmax_t;
typedef uint64_t           uintmax_t;

#define INT8_MIN   (-128)
#define INT8_MAX   (127)
#define UINT8_MAX  (255U)

#define INT16_MIN  (-32768)
#define INT16_MAX  (32767)
#define UINT16_MAX (65535U)

#define INT32_MIN  (-2147483647 - 1)
#define INT32_MAX  (2147483647)
#define UINT32_MAX (4294967295U)

#define INT64_MIN  (-9223372036854775807LL - 1LL)
#define INT64_MAX  (9223372036854775807LL)
#define UINT64_MAX (18446744073709551615ULL)

#define INTPTR_MIN  INT32_MIN
#define INTPTR_MAX  INT32_MAX
#define UINTPTR_MAX UINT32_MAX
#define SIZE_MAX    UINT32_MAX

#define INT8_C(x)   x
#define INT16_C(x)  x
#define INT32_C(x)  x
#define INT64_C(x)  x##LL
#define UINT8_C(x)  x##U
#define UINT16_C(x) x##U
#define UINT32_C(x) x##U
#define UINT64_C(x) x##ULL

#endif
`;

const STDBOOL_H = `#ifndef _CHARGECRAFT_STDBOOL_H
#define _CHARGECRAFT_STDBOOL_H

#ifndef __cplusplus
#define bool _Bool
#define true 1
#define false 0
#endif

#define __bool_true_false_are_defined 1

#endif
`;

const STDDEF_H = `#ifndef _CHARGECRAFT_STDDEF_H
#define _CHARGECRAFT_STDDEF_H

typedef unsigned int size_t;
typedef int          ptrdiff_t;

#ifndef NULL
#ifdef __cplusplus
#define NULL 0
#else
#define NULL ((void *)0)
#endif
#endif

#define offsetof(type, member) __builtin_offsetof(type, member)

#endif
`;

const LIMITS_H = `#ifndef _CHARGECRAFT_LIMITS_H
#define _CHARGECRAFT_LIMITS_H

#define CHAR_BIT   8
#define SCHAR_MIN  (-128)
#define SCHAR_MAX  127
#define UCHAR_MAX  255
#define CHAR_MIN   SCHAR_MIN
#define CHAR_MAX   SCHAR_MAX

#define SHRT_MIN   (-32768)
#define SHRT_MAX   32767
#define USHRT_MAX  65535U

#define INT_MIN    (-2147483647 - 1)
#define INT_MAX    2147483647
#define UINT_MAX   4294967295U

#define LONG_MIN   (-2147483647L - 1L)
#define LONG_MAX   2147483647L
#define ULONG_MAX  4294967295UL

#define LLONG_MIN  (-9223372036854775807LL - 1LL)
#define LLONG_MAX  9223372036854775807LL
#define ULLONG_MAX 18446744073709551615ULL

#endif
`;

const FLOAT_H = `#ifndef _CHARGECRAFT_FLOAT_H
#define _CHARGECRAFT_FLOAT_H

#define FLT_RADIX       __FLT_RADIX__
#define FLT_ROUNDS      1
#define FLT_EVAL_METHOD __FLT_EVAL_METHOD__
#define DECIMAL_DIG     __DECIMAL_DIG__

#define FLT_MANT_DIG    __FLT_MANT_DIG__
#define FLT_DIG         __FLT_DIG__
#define FLT_DECIMAL_DIG __FLT_DECIMAL_DIG__
#define FLT_MIN_EXP     __FLT_MIN_EXP__
#define FLT_MIN_10_EXP  __FLT_MIN_10_EXP__
#define FLT_MAX_EXP     __FLT_MAX_EXP__
#define FLT_MAX_10_EXP  __FLT_MAX_10_EXP__
#define FLT_MIN         __FLT_MIN__
#define FLT_MAX         __FLT_MAX__
#define FLT_EPSILON     __FLT_EPSILON__
#define FLT_TRUE_MIN    __FLT_DENORM_MIN__

#define DBL_MANT_DIG    __DBL_MANT_DIG__
#define DBL_DIG         __DBL_DIG__
#define DBL_DECIMAL_DIG __DBL_DECIMAL_DIG__
#define DBL_MIN_EXP     __DBL_MIN_EXP__
#define DBL_MIN_10_EXP  __DBL_MIN_10_EXP__
#define DBL_MAX_EXP     __DBL_MAX_EXP__
#define DBL_MAX_10_EXP  __DBL_MAX_10_EXP__
#define DBL_MIN         __DBL_MIN__
#define DBL_MAX         __DBL_MAX__
#define DBL_EPSILON     __DBL_EPSILON__
#define DBL_TRUE_MIN    __DBL_DENORM_MIN__

#define LDBL_MANT_DIG    __LDBL_MANT_DIG__
#define LDBL_DIG         __LDBL_DIG__
#define LDBL_DECIMAL_DIG __LDBL_DECIMAL_DIG__
#define LDBL_MIN_EXP     __LDBL_MIN_EXP__
#define LDBL_MIN_10_EXP  __LDBL_MIN_10_EXP__
#define LDBL_MAX_EXP     __LDBL_MAX_EXP__
#define LDBL_MAX_10_EXP  __LDBL_MAX_10_EXP__
#define LDBL_MIN         __LDBL_MIN__
#define LDBL_MAX         __LDBL_MAX__
#define LDBL_EPSILON     __LDBL_EPSILON__
#define LDBL_TRUE_MIN    __LDBL_DENORM_MIN__

#endif
`;

const MATH_H = `#ifndef _CHARGECRAFT_MATH_H
#define _CHARGECRAFT_MATH_H

#include <stdint.h>

#define NAN       (__builtin_nanf(""))
#define INFINITY  (__builtin_inff())
#define HUGE_VALF (__builtin_inff())
#define HUGE_VAL  (__builtin_inf())

#define isnan(x)    __builtin_isnan(x)
#define isinf(x)    __builtin_isinf(x)
#define isfinite(x) __builtin_isfinite(x)
#define isnormal(x) __builtin_isnormal(x)
#define signbit(x)  __builtin_signbit(x)

static inline float fabsf(float x) {
  return __builtin_fabsf(x);
}

static inline double fabs(double x) {
  return __builtin_fabs(x);
}

static inline float __cc_fminmaxf(float a, float b, int is_max) {
  if (__builtin_isnan(a)) {
    return b;
  }
  if (__builtin_isnan(b)) {
    return a;
  }
  if (a == 0.0f && b == 0.0f) {
    int choose_a = is_max ? !__builtin_signbit(a) : __builtin_signbit(a);
    return choose_a ? a : b;
  }
  return (is_max ? (a > b) : (a < b)) ? a : b;
}

static inline float fminf(float a, float b) {
  return __cc_fminmaxf(a, b, 0);
}

static inline float fmaxf(float a, float b) {
  return __cc_fminmaxf(a, b, 1);
}

static inline float sqrtf(float x) {
#ifdef __riscv_flen
  float result;
  __asm__("fsqrt.s %0, %1" : "=f"(result) : "f"(x));
  return result;
#else
  union {
    float f;
    uint32_t u;
  } v = {x};
  uint32_t ux = v.u;
  if (ux == 0U || ux == 0x80000000U) {
    return x;
  }
  if ((ux & 0x7fffffffU) > 0x7f800000U || (ux & 0x80000000U) != 0U) {
    return NAN;
  }
  if (ux == 0x7f800000U) {
    return x;
  }

  int32_t exp = (int32_t)(ux >> 23);
  uint32_t sig = ux & 0x007fffffU;
  if (exp == 0) {
    while ((sig & 0x00800000U) == 0U) {
      sig <<= 1;
      exp--;
    }
    exp++;
  } else {
    sig |= 0x00800000U;
  }
  exp -= 127;
  if ((exp & 1) != 0) {
    sig <<= 1;
    exp--;
  }
  exp = (exp >> 1) + 127;

  uint64_t op = (uint64_t)sig << 27;
  uint64_t res = 0;
  uint64_t one = 1ULL << 50;
  while (one != 0ULL) {
    if (op >= res + one) {
      op -= res + one;
      res += 2ULL * one;
    }
    res >>= 1;
    one >>= 2;
  }

  uint32_t q = (uint32_t)((res + 2ULL) >> 2);
  if ((res & 3ULL) == 2ULL && op == 0ULL) {
    q &= ~1U;
  }
  if (q >= 0x01000000U) {
    q >>= 1;
    exp++;
  }
  v.u = ((uint32_t)exp << 23) | (q & 0x007fffffU);
  return v.f;
#endif
}

#endif
`;

function buildCrt0Assembly(
  entrySymbol: string,
  targetCall: string,
  extraAfterCall = '',
  extraFunctions = '',
): string {
  return `.option arch, +zicsr
.section .text.startup, "ax", @progbits
.globl ${entrySymbol}
.type ${entrySymbol}, @function

${entrySymbol}:
  la sp, _stack_top

  /* Copy .data from Flash LMA (_sidata) to SRAM VMA (_sdata.._edata) */
  la t0, _sidata
  la t1, _sdata
  la t2, _edata
  bgeu t1, t2, 2f
1:
  lw t3, 0(t0)
  sw t3, 0(t1)
  addi t0, t0, 4
  addi t1, t1, 4
  bltu t1, t2, 1b
2:

  /* Zero .bss (__bss_start..__bss_end) */
  la t0, __bss_start
  la t1, __bss_end
  bgeu t0, t1, 4f
3:
  sw zero, 0(t0)
  addi t0, t0, 4
  bltu t0, t1, 3b
4:

  /* Install preemptive IRQ trap entry into mtvec */
  la t0, _irq_trap_entry
  csrw mtvec, t0

#ifdef __riscv_flen
  /* Enable FPU (mstatus.FS = Initial) and reset fcsr */
  li t0, 0x2000
  csrs mstatus, t0
  csrw fcsr, zero
#endif

  call ${targetCall}
${extraAfterCall}
5:
  ebreak
  j 5b
.size ${entrySymbol}, . - ${entrySymbol}

.section .text.irq, "ax", @progbits
.align 2
.globl _irq_trap_entry
.type _irq_trap_entry, @function
_irq_trap_entry:
#ifdef __riscv_flen
  addi sp, sp, -160
#else
  addi sp, sp, -64
#endif
  sw ra, 0(sp)
  sw t0, 4(sp)
  sw t1, 8(sp)
  sw t2, 12(sp)
  sw t3, 16(sp)
  sw t4, 20(sp)
  sw t5, 24(sp)
  sw t6, 28(sp)
  sw a0, 32(sp)
  sw a1, 36(sp)
  sw a2, 40(sp)
  sw a3, 44(sp)
  sw a4, 48(sp)
  sw a5, 52(sp)
  sw a6, 56(sp)
  sw a7, 60(sp)
#ifdef __riscv_flen
  fsw ft0, 64(sp)
  fsw ft1, 68(sp)
  fsw ft2, 72(sp)
  fsw ft3, 76(sp)
  fsw ft4, 80(sp)
  fsw ft5, 84(sp)
  fsw ft6, 88(sp)
  fsw ft7, 92(sp)
  fsw fa0, 96(sp)
  fsw fa1, 100(sp)
  fsw fa2, 104(sp)
  fsw fa3, 108(sp)
  fsw fa4, 112(sp)
  fsw fa5, 116(sp)
  fsw fa6, 120(sp)
  fsw fa7, 124(sp)
  fsw ft8, 128(sp)
  fsw ft9, 132(sp)
  fsw ft10, 136(sp)
  fsw ft11, 140(sp)
  csrr t0, fcsr
  sw t0, 144(sp)
#endif

  csrr t0, mcause
  andi t0, t0, 7
  slli t0, t0, 2
  la t1, _isr_vector_table
  add t1, t1, t0
  lw t1, 0(t1)
  jalr ra, t1, 0

#ifdef __riscv_flen
  lw t0, 144(sp)
  csrw fcsr, t0
  flw ft0, 64(sp)
  flw ft1, 68(sp)
  flw ft2, 72(sp)
  flw ft3, 76(sp)
  flw ft4, 80(sp)
  flw ft5, 84(sp)
  flw ft6, 88(sp)
  flw ft7, 92(sp)
  flw fa0, 96(sp)
  flw fa1, 100(sp)
  flw fa2, 104(sp)
  flw fa3, 108(sp)
  flw fa4, 112(sp)
  flw fa5, 116(sp)
  flw fa6, 120(sp)
  flw fa7, 124(sp)
  flw ft8, 128(sp)
  flw ft9, 132(sp)
  flw ft10, 136(sp)
  flw ft11, 140(sp)
#endif
  lw ra, 0(sp)
  lw t0, 4(sp)
  lw t1, 8(sp)
  lw t2, 12(sp)
  lw t3, 16(sp)
  lw t4, 20(sp)
  lw t5, 24(sp)
  lw t6, 28(sp)
  lw a0, 32(sp)
  lw a1, 36(sp)
  lw a2, 40(sp)
  lw a3, 44(sp)
  lw a4, 48(sp)
  lw a5, 52(sp)
  lw a6, 56(sp)
  lw a7, 60(sp)
#ifdef __riscv_flen
  addi sp, sp, 160
#else
  addi sp, sp, 64
#endif
  mret
.size _irq_trap_entry, . - _irq_trap_entry

.globl _default_isr_handler
.type _default_isr_handler, @function
_default_isr_handler:
  ret
.size _default_isr_handler, . - _default_isr_handler

.weak ISR_TIM0
.set ISR_TIM0, _default_isr_handler
.weak ISR_ADC0
.set ISR_ADC0, _default_isr_handler
.weak ISR_EXTI
.set ISR_EXTI, _default_isr_handler
.weak ISR_CAN0
.set ISR_CAN0, _default_isr_handler
.weak ISR_PLC0
.set ISR_PLC0, _default_isr_handler
.weak ISR_IRQ5
.set ISR_IRQ5, _default_isr_handler
.weak ISR_IRQ6
.set ISR_IRQ6, _default_isr_handler
.weak ISR_IRQ7
.set ISR_IRQ7, _default_isr_handler

.section .rodata.vectors, "a", @progbits
.align 2
.globl _isr_vector_table
_isr_vector_table:
  .word ISR_TIM0
  .word ISR_ADC0
  .word ISR_EXTI
  .word ISR_CAN0
  .word ISR_PLC0
  .word ISR_IRQ5
  .word ISR_IRQ6
  .word ISR_IRQ7
${extraFunctions}`;
}

const CRT0_S = buildCrt0Assembly('_start', 'main');

const CRT0_VERIFY_S = buildCrt0Assembly(
  '__verify_main',
  'verify_main',
  `  li a0, 0
  li a1, 0
  li a2, 0
  li a3, 0
`,
  `
.section .text, "ax", @progbits
.globl __verify_report
.type __verify_report, @function
__verify_report:
  /* a0: status (0=pass, 1=fail), a1: scenarioId, a2: expected, a3: actual */
  ebreak
  ret
.size __verify_report, . - __verify_report

.globl __verify_set_aux
.type __verify_set_aux, @function
__verify_set_aux:
  /* a0: on (0=LOW, 1=HIGH) */
  li a7, 1
  ecall
  ret
.size __verify_set_aux, . - __verify_set_aux

.globl __verify_uart_len
.type __verify_uart_len, @function
__verify_uart_len:
  li a7, 2
  ecall
  ret
.size __verify_uart_len, . - __verify_uart_len

.globl __verify_uart_byte
.type __verify_uart_byte, @function
__verify_uart_byte:
  /* a0: byte index */
  li a7, 3
  ecall
  ret
.size __verify_uart_byte, . - __verify_uart_byte

.globl __verify_uart_clear
.type __verify_uart_clear, @function
__verify_uart_clear:
  li a7, 4
  ecall
  ret
.size __verify_uart_clear, . - __verify_uart_clear

.globl __verify_set_cp_mv
.type __verify_set_cp_mv, @function
__verify_set_cp_mv:
  /* a0: CP voltage in mV (int32_t) */
  li a7, 5
  ecall
  ret
.size __verify_set_cp_mv, . - __verify_set_cp_mv

.globl __verify_set_pp_mv
.type __verify_set_pp_mv, @function
__verify_set_pp_mv:
  /* a0: PP voltage in mV (int32_t) */
  li a7, 6
  ecall
  ret
.size __verify_set_pp_mv, . - __verify_set_pp_mv

.globl __verify_scenario_pass
.type __verify_scenario_pass, @function
__verify_scenario_pass:
  /* a0: scenarioId */
  li a7, 7
  ecall
  ret
.size __verify_scenario_pass, . - __verify_scenario_pass
`,
);

const VERIFY_CONTRACT_0_1_H = `#ifndef _CHARGECRAFT_VERIFY_CONTRACT_0_1_H
#define _CHARGECRAFT_VERIFY_CONTRACT_0_1_H

void tutorial_turn_on_status_led(void);

#endif
`;

const VERIFY_HARNESS_0_1_C = `#include <stdint.h>
#include "verify_contract_0_1.h"

#define GPIO_DIR (*(volatile uint32_t *)0x40001000u)
#define GPIO_OUT (*(volatile uint32_t *)0x40001004u)

extern void __verify_report(uint32_t status, uint32_t scenario_id, uint32_t expected, uint32_t actual);
extern void __verify_scenario_pass(uint32_t scenario_id);

static void assert_eq(uint32_t scenario_id, uint32_t expected, uint32_t actual) {
  if (actual != expected) {
    __verify_report(1u, scenario_id, expected, actual);
  }
}

int verify_main(void) {
  GPIO_DIR = 0x0000A5F0u;
  GPIO_OUT = 0x00005A08u;
  tutorial_turn_on_status_led();

  /* Scenario 1: Pin 1 DIR output setup while preserving adjacent bits */
  assert_eq(1u, 0x0000A5F2u, GPIO_DIR);
  __verify_scenario_pass(1u);

  /* Scenario 2: Pin 1 STATUS_LED ON while preserving adjacent bits */
  assert_eq(2u, 0x00005A0Au, GPIO_OUT);
  __verify_scenario_pass(2u);

  __verify_report(0u, 2u, 0u, 0u);
  return 0;
}
`;

const VERIFY_CONTRACT_1_1_BITMASK_H = `#ifndef _CHARGECRAFT_VERIFY_CONTRACT_1_1_BITMASK_H
#define _CHARGECRAFT_VERIFY_CONTRACT_1_1_BITMASK_H

#include <stdbool.h>
#include <stdint.h>

#endif
`;

const VERIFY_HARNESS_1_1_BITMASK_C = `#include <stdbool.h>
#include <stdint.h>
#include "bit_utils.h"

#define GPIO_DIR (*(volatile uint32_t *)0x40001000u)
#define GPIO_OUT (*(volatile uint32_t *)0x40001004u)
#define GPIO_IN  (*(const volatile uint32_t *)0x40001008u)

extern void __verify_report(uint32_t status, uint32_t scenario_id, uint32_t expected, uint32_t actual);
extern void __verify_set_aux(uint32_t on);
extern void __verify_scenario_pass(uint32_t scenario_id);

static void assert_eq(uint32_t scenario_id, uint32_t expected, uint32_t actual) {
  if (actual != expected) {
    __verify_report(1u, scenario_id, expected, actual);
  }
}

int verify_main(void) {
  volatile uint32_t sram_reg = 0u;

  /* Scenario 1: reg_set_bit SRAM bit 0~31 boundaries + adjacent preservation */
  sram_reg = 0xA5A55A5Au;
  reg_set_bit(&sram_reg, 0u);
  assert_eq(1u, 0xA5A55A5Bu, sram_reg);
  reg_set_bit(&sram_reg, 31u);
  assert_eq(1u, 0xA5A55A5Bu, sram_reg);
  sram_reg = 0x00000000u;
  reg_set_bit(&sram_reg, 31u);
  assert_eq(1u, 0x80000000u, sram_reg);
  reg_set_bit(&sram_reg, 15u);
  assert_eq(1u, 0x80008000u, sram_reg);
  sram_reg = 0x12340000u;
  for (uint8_t b = 0u; b < 16u; b++) {
    reg_set_bit(&sram_reg, b);
  }
  assert_eq(1u, 0x1234FFFFu, sram_reg);
  __verify_scenario_pass(1u);

  /* Scenario 2: reg_clear_bit SRAM bit 0~31 boundaries + adjacent preservation */
  sram_reg = 0xFFFFFFFFu;
  reg_clear_bit(&sram_reg, 0u);
  assert_eq(2u, 0xFFFFFFFEu, sram_reg);
  reg_clear_bit(&sram_reg, 31u);
  assert_eq(2u, 0x7FFFFFFEu, sram_reg);
  reg_clear_bit(&sram_reg, 16u);
  assert_eq(2u, 0x7FFEFFFEu, sram_reg);
  __verify_scenario_pass(2u);

  /* Scenario 3: reg_write_bit (true/false) SRAM bit 0~31 + adjacent preservation */
  sram_reg = 0x00FF00FFu;
  reg_write_bit(&sram_reg, 31u, true);
  assert_eq(3u, 0x80FF00FFu, sram_reg);
  reg_write_bit(&sram_reg, 0u, false);
  assert_eq(3u, 0x80FF00FEu, sram_reg);
  reg_write_bit(&sram_reg, 31u, false);
  assert_eq(3u, 0x00FF00FEu, sram_reg);
  __verify_scenario_pass(3u);

  /* Scenario 4: reg_read_bit (const volatile uint32_t *) SRAM bit 0~31 */
  sram_reg = 0x80010001u;
  const volatile uint32_t *ro_ptr = &sram_reg;
  assert_eq(4u, 1u, reg_read_bit(ro_ptr, 0u) ? 1u : 0u);
  assert_eq(4u, 0u, reg_read_bit(ro_ptr, 1u) ? 1u : 0u);
  assert_eq(4u, 1u, reg_read_bit(ro_ptr, 16u) ? 1u : 0u);
  assert_eq(4u, 0u, reg_read_bit(ro_ptr, 30u) ? 1u : 0u);
  assert_eq(4u, 1u, reg_read_bit(ro_ptr, 31u) ? 1u : 0u);
  __verify_scenario_pass(4u);

  /* Scenario 5: GPIO MMIO DIR, OUT, IN integration */
  GPIO_DIR = 0x0000A4F0u;
  reg_set_bit(&GPIO_DIR, 1u);
  assert_eq(5u, 0x0000A4F2u, GPIO_DIR);

  GPIO_OUT = 0x00005A08u;
  reg_write_bit(&GPIO_OUT, 1u, true);
  assert_eq(5u, 0x00005A0Au, GPIO_OUT);
  reg_write_bit(&GPIO_OUT, 1u, false);
  assert_eq(5u, 0x00005A08u, GPIO_OUT);

  __verify_set_aux(0u);
  assert_eq(5u, 0u, reg_read_bit(&GPIO_IN, 8u) ? 1u : 0u);
  __verify_set_aux(1u);
  assert_eq(5u, 1u, reg_read_bit(&GPIO_IN, 8u) ? 1u : 0u);
  __verify_scenario_pass(5u);

  __verify_report(0u, 5u, 0u, 0u);
  return 0;
}
`;

const VERIFY_CONTRACT_1_1_H = `#ifndef _CHARGECRAFT_VERIFY_CONTRACT_1_1_H
#define _CHARGECRAFT_VERIFY_CONTRACT_1_1_H

#include <stdbool.h>
#include <stdint.h>

void gpio_init_outputs(void);
void gpio_set_status_led(bool on);
void gpio_set_fault_led(bool on);
void gpio_set_contactor_coil(bool on);

#endif
`;

const VERIFY_HARNESS_1_1_C = `#include <stdbool.h>
#include <stdint.h>
#include "verify_contract_1_1.h"

#define GPIO_DIR (*(volatile uint32_t *)0x40001000u)
#define GPIO_OUT (*(volatile uint32_t *)0x40001004u)

extern void __verify_report(uint32_t status, uint32_t scenario_id, uint32_t expected, uint32_t actual);
extern void __verify_scenario_pass(uint32_t scenario_id);

static void assert_eq(uint32_t scenario_id, uint32_t expected, uint32_t actual) {
  if (actual != expected) {
    __verify_report(1u, scenario_id, expected, actual);
  }
}

int verify_main(void) {
  /* Scenario 1: DIR output setup (Pins 0,1,2 = 1) while preserving adjacent bits */
  GPIO_DIR = 0x0000A5F0u;
  gpio_init_outputs();
  assert_eq(1u, 0x0000A5F7u, GPIO_DIR);
  __verify_scenario_pass(1u);

  /* Scenario 2: STATUS_LED (Pin 1) ON without clobbering adjacent bits */
  GPIO_OUT = 0x00005A08u;
  gpio_set_status_led(true);
  assert_eq(2u, 0x00005A0Au, GPIO_OUT);
  __verify_scenario_pass(2u);

  /* Scenario 3: STATUS_LED (Pin 1) OFF without clobbering adjacent bits */
  GPIO_OUT = 0x00005A0Fu;
  gpio_set_status_led(false);
  assert_eq(3u, 0x00005A0Du, GPIO_OUT);
  __verify_scenario_pass(3u);

  /* Scenario 4: FAULT_LED (Pin 2) ON without clobbering adjacent bits */
  GPIO_OUT = 0x00003C03u;
  gpio_set_fault_led(true);
  assert_eq(4u, 0x00003C07u, GPIO_OUT);
  __verify_scenario_pass(4u);

  /* Scenario 5: FAULT_LED (Pin 2) OFF without clobbering adjacent bits */
  GPIO_OUT = 0x00003C07u;
  gpio_set_fault_led(false);
  assert_eq(5u, 0x00003C03u, GPIO_OUT);
  __verify_scenario_pass(5u);

  /* Scenario 6: CONTACTOR_COIL (Pin 0) ON without clobbering adjacent bits */
  GPIO_OUT = 0x00007E06u;
  gpio_set_contactor_coil(true);
  assert_eq(6u, 0x00007E07u, GPIO_OUT);
  __verify_scenario_pass(6u);

  /* Scenario 7: CONTACTOR_COIL (Pin 0) OFF without clobbering adjacent bits */
  GPIO_OUT = 0x00007E07u;
  gpio_set_contactor_coil(false);
  assert_eq(7u, 0x00007E06u, GPIO_OUT);
  __verify_scenario_pass(7u);

  /* Scenario 8: Sequential bit-safe / BSRR toggle */
  GPIO_OUT = 0x0000A000u;
  gpio_set_status_led(true);
  assert_eq(8u, 0x0000A002u, GPIO_OUT);
  gpio_set_fault_led(true);
  assert_eq(8u, 0x0000A006u, GPIO_OUT);
  gpio_set_contactor_coil(true);
  assert_eq(8u, 0x0000A007u, GPIO_OUT);
  gpio_set_fault_led(false);
  assert_eq(8u, 0x0000A003u, GPIO_OUT);
  gpio_set_status_led(false);
  assert_eq(8u, 0x0000A001u, GPIO_OUT);
  gpio_set_contactor_coil(false);
  assert_eq(8u, 0x0000A000u, GPIO_OUT);
  __verify_scenario_pass(8u);

  __verify_report(0u, 8u, 0u, 0u);
  return 0;
}
`;

const VERIFY_CONTRACT_1_2_H = `#ifndef _CHARGECRAFT_VERIFY_CONTRACT_1_2_H
#define _CHARGECRAFT_VERIFY_CONTRACT_1_2_H

#include <stdbool.h>
#include <stdint.h>

bool gpio_read_aux(void);

#endif
`;

const VERIFY_HARNESS_1_2_C = `#include <stdbool.h>
#include <stdint.h>
#include "verify_contract_1_2.h"

#define GPIO_DIR (*(volatile uint32_t *)0x40001000u)
#define GPIO_OUT (*(volatile uint32_t *)0x40001004u)

extern void __verify_report(uint32_t status, uint32_t scenario_id, uint32_t expected, uint32_t actual);
extern void __verify_set_aux(uint32_t on);
extern void __verify_scenario_pass(uint32_t scenario_id);

static void assert_bool(uint32_t scenario_id, bool expected, bool actual) {
  if (actual != expected) {
    __verify_report(1u, scenario_id, expected ? 1u : 0u, actual ? 1u : 0u);
  }
}

int verify_main(void) {
  /* Scenario 1: AUX LOW (0) while output pins 0..2 are HIGH (must not confuse Pin 0..2 with Pin 8) */
  GPIO_DIR = 0x00000007u;
  GPIO_OUT = 0x00000007u;
  __verify_set_aux(0u);
  assert_bool(1u, false, gpio_read_aux());
  __verify_scenario_pass(1u);

  /* Scenario 2: AUX HIGH (1) while output pins are LOW */
  GPIO_OUT = 0x00000000u;
  __verify_set_aux(1u);
  assert_bool(2u, true, gpio_read_aux());
  __verify_scenario_pass(2u);

  /* Scenario 3: AUX HIGH (1) while output pins 0..2 are HIGH */
  GPIO_OUT = 0x00000007u;
  __verify_set_aux(1u);
  assert_bool(3u, true, gpio_read_aux());
  __verify_scenario_pass(3u);

  /* Scenario 4: Real-time LOW <-> HIGH toggle tracking without stale caching */
  __verify_set_aux(0u);
  assert_bool(4u, false, gpio_read_aux());
  __verify_set_aux(1u);
  assert_bool(4u, true, gpio_read_aux());
  __verify_set_aux(0u);
  assert_bool(4u, false, gpio_read_aux());
  __verify_scenario_pass(4u);

  __verify_report(0u, 4u, 0u, 0u);
  return 0;
}
`;

const MCU_H = `#ifndef _CHARGECRAFT_MCU_H
#define _CHARGECRAFT_MCU_H

#include <stdint.h>

#define SYS_BASE      0x40000000UL
#define GPIO_BASE     0x40001000UL
#define UART0_BASE    0x40002000UL
#define ADC0_BASE     0x40003000UL
#define IRQ_CTRL_BASE 0x40004000UL
#define TIM0_BASE     0x40005000UL
#define EXTI_BASE     0x40006000UL
#define WDT_BASE      0x40007000UL
#define CAN0_BASE     0x40008000UL
#define PLC0_BASE     0x40009000UL

#define IRQ_NUM_TIM0  0U
#define IRQ_NUM_ADC0  1U
#define IRQ_NUM_EXTI  2U
#define IRQ_NUM_CAN0  3U
#define IRQ_NUM_PLC0  4U

typedef struct {
  volatile uint32_t RST_SR;
  volatile uint32_t CYCLE_LO;
  volatile uint32_t CYCLE_HI;
} SYS_TypeDef;

typedef struct {
  volatile uint32_t DIR;
  volatile uint32_t OUT;
  volatile uint32_t IN;
  volatile uint32_t BSRR;
} GPIO_TypeDef;

typedef struct {
  volatile uint32_t SR;
  volatile uint32_t TXDR;
} UART0_TypeDef;

typedef struct {
  volatile uint32_t CR;
  volatile uint32_t SR;
  volatile uint32_t DR;
} ADC0_TypeDef;

typedef struct {
  volatile uint32_t IER;
  volatile uint32_t IPR;
  volatile uint32_t PRIO0;
  volatile uint32_t GIE;
} IRQ_CTRL_TypeDef;

typedef struct {
  volatile uint32_t CR;
  volatile uint32_t PSC;
  volatile uint32_t ARR;
  volatile uint32_t CCR;
  volatile uint32_t SR;
  volatile uint32_t IER;
  volatile uint32_t CNT;
  volatile uint32_t IC_PERIOD;
  volatile uint32_t IC_HIGH;
  volatile uint32_t IC_SR;
} TIM0_TypeDef;

typedef struct {
  volatile uint32_t CR;
  volatile uint32_t SR;
  volatile uint32_t IER;
} EXTI_TypeDef;

typedef struct {
  volatile uint32_t KR;
  volatile uint32_t PR;
  volatile uint32_t RLR;
  volatile uint32_t SR;
} WDT_TypeDef;

typedef struct {
  volatile uint32_t CR;
  volatile uint32_t SR;
  volatile uint32_t IER;
  volatile uint32_t ISR;
  volatile uint32_t BTIM;
  volatile uint32_t FILT0_ID;
  volatile uint32_t FILT0_MASK;
  volatile uint32_t FILT1_ID;
  volatile uint32_t FILT1_MASK;
  volatile uint32_t FILT2_ID;
  volatile uint32_t FILT2_MASK;
  volatile uint32_t FILT3_ID;
  volatile uint32_t FILT3_MASK;
  uint32_t _RESERVED0[3];
  volatile uint32_t TX_ID;
  volatile uint32_t TX_DLC;
  volatile uint32_t TX_DATA[16];
  uint32_t _RESERVED1[2];
  volatile uint32_t RX_ID;
  volatile uint32_t RX_DLC;
  volatile uint32_t RX_DATA[16];
} CAN0_TypeDef;

#define CAN0_CR_EN          (1U << 0)
#define CAN0_CR_FDF         (1U << 1)
#define CAN0_CR_BRS         (1U << 2)
#define CAN0_CR_LOOPBACK    (1U << 3)

#define CAN0_SR_RXNE        (1U << 0)
#define CAN0_SR_TX_EMPTY    (1U << 1)
#define CAN0_SR_BUS_OFF     (1U << 2)
#define CAN0_SR_TX_FULL     (1U << 3)
#define CAN0_SR_ERR_CNT_SHIFT 16U
#define CAN0_SR_ERR_CNT_MASK  (0xFFU << CAN0_SR_ERR_CNT_SHIFT)

#define CAN0_IER_RXIE       (1U << 0)
#define CAN0_IER_TXIE       (1U << 1)
#define CAN0_IER_ERRIE      (1U << 2)

#define CAN0_ISR_RXIF       (1U << 0)
#define CAN0_ISR_TXIF       (1U << 1)
#define CAN0_ISR_ERRIF      (1U << 2)

#define CAN0_DLC_MASK       0x0FU
#define CAN0_DLC_FDF        (1U << 4)
#define CAN0_DLC_BRS        (1U << 5)
#define CAN0_FILT_EN        (1U << 31)

typedef struct {
  volatile uint32_t CR;
  volatile uint32_t SR;
  volatile uint32_t IER;
  volatile uint32_t ISR;
  volatile uint32_t MAC_LO;
  volatile uint32_t MAC_HI;
  volatile uint32_t TX_LEN;
  volatile uint32_t TX_FIFO;
  volatile uint32_t RX_LEN;
  volatile uint32_t RX_FIFO;
  volatile uint32_t NMK[4];
  volatile uint32_t NID[2];
  volatile uint32_t TCP_CMD;
  volatile uint32_t TCP_PEER_IP[4];
  volatile uint32_t TCP_PEER_PORT;
  volatile uint32_t TCP_TX_LEN;
  volatile uint32_t TCP_TX_FIFO;
  volatile uint32_t TCP_RX_LEN;
  volatile uint32_t TCP_RX_FIFO;
} PLC0_TypeDef;

#define PLC0_TCP_CMD_NONE    0U
#define PLC0_TCP_CMD_CONNECT 1U
#define PLC0_TCP_CMD_SEND    2U
#define PLC0_TCP_CMD_CLOSE   3U

#define PLC0_CR_EN          (1U << 0)
#define PLC0_CR_LOOPBACK    (1U << 1)

#define PLC0_SR_L2_RXNE     (1U << 0)
#define PLC0_SR_LINK_UP     (1U << 1)
#define PLC0_SR_TCP_CONN    (1U << 2)
#define PLC0_SR_TCP_RXNE    (1U << 3)
#define PLC0_SR_L2_TX_EMPTY (1U << 4)
#define PLC0_SR_L2_TX_FULL  (1U << 5)

#define PLC0_IER_L2_RXIE    (1U << 0)
#define PLC0_IER_L2_TXIE    (1U << 1)
#define PLC0_IER_LINK_IE    (1U << 2)

#define PLC0_ISR_L2_RXIF    (1U << 0)
#define PLC0_ISR_L2_TXIF    (1U << 1)
#define PLC0_ISR_LINK_IF    (1U << 2)

#define SYS      ((SYS_TypeDef *)SYS_BASE)
#define GPIO     ((GPIO_TypeDef *)GPIO_BASE)
#define UART0    ((UART0_TypeDef *)UART0_BASE)
#define ADC0     ((ADC0_TypeDef *)ADC0_BASE)
#define IRQ_CTRL ((IRQ_CTRL_TypeDef *)IRQ_CTRL_BASE)
#define TIM0     ((TIM0_TypeDef *)TIM0_BASE)
#define EXTI     ((EXTI_TypeDef *)EXTI_BASE)
#define WDT      ((WDT_TypeDef *)WDT_BASE)
#define CAN0     ((CAN0_TypeDef *)CAN0_BASE)
#define PLC0     ((PLC0_TypeDef *)PLC0_BASE)

static inline void __enable_irq(void) {
  IRQ_CTRL->GIE = 1u;
}

static inline void __disable_irq(void) {
  IRQ_CTRL->GIE = 0u;
}

#endif
`;

const CH1_CONTRACT_H = `#ifndef _CHARGECRAFT_CH1_CONTRACT_H
#define _CHARGECRAFT_CH1_CONTRACT_H

#include <stdbool.h>
#include <stdint.h>

void gpio_init_outputs(void);
void gpio_set_status_led(bool on);
void gpio_set_fault_led(bool on);
void gpio_set_contactor_coil(bool on);
bool gpio_read_aux(void);

void uart0_putc(char c);
void uart0_puts(const char *s);
void uart0_put_dec(int32_t v);

uint16_t adc0_read_raw(uint8_t ch);
int32_t adc0_read_cp_mv(void);
int32_t adc0_read_pp_mv(void);

bool post_run(void);

#endif
`;

const CH2_CONTRACT_H = `#ifndef _CHARGECRAFT_CH2_CONTRACT_H
#define _CHARGECRAFT_CH2_CONTRACT_H

#include <stdbool.h>
#include <stdint.h>

void tim0_init_pwm_1khz(uint16_t duty_permille);
void tim0_set_duty_permille(uint16_t duty_permille);
void tim0_set_dc_mode(bool low_level);
uint32_t tim0_get_tick_count(void);
void ISR_TIM0(void);

void cp_adc_sync_init(uint16_t duty_permille);
int32_t cp_adc_get_pos_peak_mv(void);
int32_t cp_adc_get_neg_peak_mv(void);
uint32_t cp_adc_get_sample_count(void);
void ISR_ADC0(void);

#endif
`;

const VERIFY_CONTRACT_1_3_H = `#ifndef _CHARGECRAFT_VERIFY_CONTRACT_1_3_H
#define _CHARGECRAFT_VERIFY_CONTRACT_1_3_H

#include <stdint.h>

void uart0_putc(char c);
void uart0_puts(const char *s);
void uart0_put_dec(int32_t v);

#endif
`;

const VERIFY_HARNESS_1_3_C = `#include <stdint.h>
#include "verify_contract_1_3.h"

extern void __verify_report(uint32_t status, uint32_t scenario_id, uint32_t expected, uint32_t actual);
extern uint32_t __verify_uart_len(void);
extern uint32_t __verify_uart_byte(uint32_t index);
extern void __verify_uart_clear(void);
extern void __verify_scenario_pass(uint32_t scenario_id);

static void assert_uart_str(uint32_t scenario_id, const char *expected) {
  uint32_t exp_len = 0u;
  while (expected[exp_len] != '\\0') {
    exp_len++;
  }
  uint32_t act_len = __verify_uart_len();
  if (act_len != exp_len) {
    __verify_report(1u, scenario_id, exp_len, act_len);
  }
  for (uint32_t i = 0u; i < exp_len; i++) {
    uint32_t exp_b = (uint8_t)expected[i];
    uint32_t act_b = __verify_uart_byte(i);
    if (act_b != exp_b) {
      __verify_report(1u, scenario_id, exp_b, act_b);
    }
  }
}

int verify_main(void) {
  /* Scenario 1: Back-to-back uart0_putc (forces UART0->SR TX_READY polling) */
  __verify_uart_clear();
  uart0_putc('A');
  uart0_putc('B');
  uart0_putc('C');
  assert_uart_str(1u, "ABC");
  __verify_scenario_pass(1u);

  /* Scenario 2: uart0_puts string + empty string */
  __verify_uart_clear();
  uart0_puts("");
  uart0_puts("EVSE:OK\\n");
  assert_uart_str(2u, "EVSE:OK\\n");
  __verify_scenario_pass(2u);

  /* Scenario 3: uart0_put_dec(0) */
  __verify_uart_clear();
  uart0_put_dec(0);
  assert_uart_str(3u, "0");
  __verify_scenario_pass(3u);

  /* Scenario 4: uart0_put_dec positive integer */
  __verify_uart_clear();
  uart0_put_dec(12345);
  assert_uart_str(4u, "12345");
  __verify_scenario_pass(4u);

  /* Scenario 5: uart0_put_dec negative integer & INT32_MIN */
  __verify_uart_clear();
  uart0_put_dec(-9876);
  uart0_putc(',');
  uart0_put_dec((int32_t)(-2147483647 - 1));
  assert_uart_str(5u, "-9876,-2147483648");
  __verify_scenario_pass(5u);

  __verify_report(0u, 5u, 0u, 0u);
  return 0;
}
`;

const VERIFY_CONTRACT_1_4_H = `#ifndef _CHARGECRAFT_VERIFY_CONTRACT_1_4_H
#define _CHARGECRAFT_VERIFY_CONTRACT_1_4_H

#include <stdint.h>

uint16_t adc0_read_raw(uint8_t ch);
int32_t adc0_read_cp_mv(void);
int32_t adc0_read_pp_mv(void);

#endif
`;

const VERIFY_HARNESS_1_4_C = `#include <stdint.h>
#include "verify_contract_1_4.h"

extern void __verify_report(uint32_t status, uint32_t scenario_id, uint32_t expected, uint32_t actual);
extern void __verify_set_cp_mv(int32_t mv);
extern void __verify_set_pp_mv(int32_t mv);
extern void __verify_scenario_pass(uint32_t scenario_id);

static void assert_i32_eq(uint32_t scenario_id, int32_t expected, int32_t actual) {
  if (actual != expected) {
    __verify_report(1u, scenario_id, (uint32_t)expected, (uint32_t)actual);
  }
}

int verify_main(void) {
  /* Scenario 1: Raw CH0 (+12V = 3548) & EOC polling (back-to-back voltage change) */
  __verify_set_cp_mv(12000);
  assert_i32_eq(1u, 3548, (int32_t)adc0_read_raw(0u));
  __verify_set_cp_mv(0);
  assert_i32_eq(1u, 2048, (int32_t)adc0_read_raw(0u));
  __verify_scenario_pass(1u);

  /* Scenario 2: CP bipolar mV scaling (+12V / +9V / +6V / 0V / -12V) */
  __verify_set_cp_mv(12000);
  assert_i32_eq(2u, 12000, adc0_read_cp_mv());
  __verify_set_cp_mv(9000);
  assert_i32_eq(2u, 9000, adc0_read_cp_mv());
  __verify_set_cp_mv(6000);
  assert_i32_eq(2u, 6000, adc0_read_cp_mv());
  __verify_set_cp_mv(0);
  assert_i32_eq(2u, 0, adc0_read_cp_mv());
  __verify_set_cp_mv(-12000);
  assert_i32_eq(2u, -12000, adc0_read_cp_mv());
  __verify_scenario_pass(2u);

  /* Scenario 3: PP unipolar mV scaling (3300 mV, 1980 mV, 726 mV, 0 mV) */
  __verify_set_pp_mv(3300);
  assert_i32_eq(3u, 3300, adc0_read_pp_mv());
  __verify_set_pp_mv(1980);
  assert_i32_eq(3u, 1980, adc0_read_pp_mv());
  __verify_set_pp_mv(726);
  assert_i32_eq(3u, 726, adc0_read_pp_mv());
  __verify_set_pp_mv(0);
  assert_i32_eq(3u, 0, adc0_read_pp_mv());
  __verify_scenario_pass(3u);

  /* Scenario 4: Unassigned channel returns 0 & CH0/CH1 isolation */
  __verify_set_cp_mv(9000);
  __verify_set_pp_mv(1320);
  assert_i32_eq(4u, 0, (int32_t)adc0_read_raw(2u));
  assert_i32_eq(4u, 9000, adc0_read_cp_mv());
  assert_i32_eq(4u, 1320, adc0_read_pp_mv());
  __verify_scenario_pass(4u);

  __verify_report(0u, 4u, 0u, 0u);
  return 0;
}
`;

const VERIFY_HARNESS_1_5_C = `#include <stdbool.h>
#include <stdint.h>
#include "ch1_contract.h"

#define HARNESS_GPIO_DIR (*(volatile uint32_t *)0x40001000u)
#define HARNESS_GPIO_OUT (*(volatile uint32_t *)0x40001004u)

extern void __verify_report(uint32_t status, uint32_t scenario_id, uint32_t expected, uint32_t actual);
extern void __verify_set_aux(uint32_t on);
extern uint32_t __verify_uart_len(void);
extern uint32_t __verify_uart_byte(uint32_t index);
extern void __verify_uart_clear(void);
extern void __verify_set_cp_mv(int32_t mv);
extern void __verify_set_pp_mv(int32_t mv);
extern void __verify_scenario_pass(uint32_t scenario_id);

static void assert_u32_eq(uint32_t scenario_id, uint32_t expected, uint32_t actual) {
  if (actual != expected) {
    __verify_report(1u, scenario_id, expected, actual);
  }
}

static void assert_i32_eq(uint32_t scenario_id, int32_t expected, int32_t actual) {
  if (actual != expected) {
    __verify_report(1u, scenario_id, (uint32_t)expected, (uint32_t)actual);
  }
}

static void assert_uart_eq(uint32_t scenario_id, const char *expected) {
  uint32_t exp_len = 0u;
  while (expected[exp_len] != '\\0') {
    exp_len++;
  }
  uint32_t actual_len = __verify_uart_len();
  if (actual_len != exp_len) {
    __verify_report(1u, scenario_id, exp_len, actual_len);
  }
  for (uint32_t i = 0u; i < exp_len; i++) {
    uint32_t ch = __verify_uart_byte(i);
    if (ch != (uint32_t)(uint8_t)expected[i]) {
      __verify_report(1u, scenario_id, (uint32_t)(uint8_t)expected[i], ch);
    }
  }
}

int verify_main(void) {
  /* Scenario 1 (1-1 cumulative): GPIO outputs & neighbor bit preservation */
  HARNESS_GPIO_DIR = (0xA0u << 16);
  gpio_init_outputs();
  assert_u32_eq(1u, (0xA0u << 16) | 0x7u, HARNESS_GPIO_DIR & 0xFFFF0007u);

  HARNESS_GPIO_OUT = 0x5500u;
  gpio_set_status_led(true);
  assert_u32_eq(1u, 0x5502u, HARNESS_GPIO_OUT);
  gpio_set_fault_led(true);
  assert_u32_eq(1u, 0x5506u, HARNESS_GPIO_OUT);
  gpio_set_contactor_coil(true);
  assert_u32_eq(1u, 0x5507u, HARNESS_GPIO_OUT);
  gpio_set_status_led(false);
  gpio_set_fault_led(false);
  gpio_set_contactor_coil(false);
  assert_u32_eq(1u, 0x5500u, HARNESS_GPIO_OUT);
  __verify_scenario_pass(1u);

  /* Scenario 2 (1-2 cumulative): gpio_read_aux() LOW/HIGH toggle */
  __verify_set_aux(0u);
  assert_u32_eq(2u, 0u, gpio_read_aux() ? 1u : 0u);
  __verify_set_aux(1u);
  assert_u32_eq(2u, 1u, gpio_read_aux() ? 1u : 0u);
  __verify_set_aux(0u);
  assert_u32_eq(2u, 0u, gpio_read_aux() ? 1u : 0u);
  __verify_scenario_pass(2u);

  /* Scenario 3 (1-3 cumulative): UART0 putc/puts/put_dec */
  __verify_uart_clear();
  uart0_puts("CH1:");
  uart0_put_dec(-42);
  uart0_putc('\\n');
  assert_uart_eq(3u, "CH1:-42\\n");
  __verify_scenario_pass(3u);

  /* Scenario 4 (1-4 cumulative): ADC0 CP/PP scaling & unassigned channel */
  __verify_set_cp_mv(9000);
  __verify_set_pp_mv(1980);
  assert_i32_eq(4u, 9000, adc0_read_cp_mv());
  assert_i32_eq(4u, 1980, adc0_read_pp_mv());
  assert_u32_eq(4u, 0u, (uint32_t)adc0_read_raw(2u));
  __verify_scenario_pass(4u);

  /* Scenario 5 (1-5 POST PASS): AUX=0, CP=+12V+-1V (12000, 11000, 13000) */
  __verify_set_aux(0u);
  __verify_set_cp_mv(12000);
  gpio_set_fault_led(true);
  gpio_set_contactor_coil(true);
  __verify_uart_clear();
  assert_u32_eq(5u, 1u, post_run() ? 1u : 0u);
  assert_u32_eq(5u, 0x2u, HARNESS_GPIO_OUT & 0x7u);
  assert_uart_eq(5u, "POST:PASS CP=12000\\n");

  __verify_set_cp_mv(11000);
  __verify_uart_clear();
  assert_u32_eq(5u, 1u, post_run() ? 1u : 0u);
  assert_uart_eq(5u, "POST:PASS CP=11000\\n");

  __verify_set_cp_mv(13000);
  __verify_uart_clear();
  assert_u32_eq(5u, 1u, post_run() ? 1u : 0u);
  assert_uart_eq(5u, "POST:PASS CP=13000\\n");
  __verify_scenario_pass(5u);

  /* Scenario 6 (1-5 POST FAIL): AUX=1 stuck relay detected */
  __verify_set_aux(1u);
  __verify_set_cp_mv(12000);
  gpio_set_status_led(true);
  gpio_set_contactor_coil(true);
  __verify_uart_clear();
  assert_u32_eq(6u, 0u, post_run() ? 1u : 0u);
  assert_u32_eq(6u, 0x4u, HARNESS_GPIO_OUT & 0x7u);
  assert_uart_eq(6u, "POST:FAIL AUX=1 CP=12000\\n");
  __verify_scenario_pass(6u);

  /* Scenario 7 (1-5 POST FAIL): CP out of +12V+-1V range */
  __verify_set_aux(0u);
  __verify_set_cp_mv(10992);
  gpio_set_status_led(true);
  __verify_uart_clear();
  assert_u32_eq(7u, 0u, post_run() ? 1u : 0u);
  assert_u32_eq(7u, 0x4u, HARNESS_GPIO_OUT & 0x7u);
  assert_uart_eq(7u, "POST:FAIL AUX=0 CP=10992\\n");

  __verify_set_cp_mv(13008);
  __verify_uart_clear();
  assert_u32_eq(7u, 0u, post_run() ? 1u : 0u);
  assert_uart_eq(7u, "POST:FAIL AUX=0 CP=13008\\n");

  __verify_set_cp_mv(-12000);
  __verify_uart_clear();
  assert_u32_eq(7u, 0u, post_run() ? 1u : 0u);
  assert_uart_eq(7u, "POST:FAIL AUX=0 CP=-12000\\n");
  __verify_scenario_pass(7u);

  __verify_report(0u, 7u, 0u, 0u);
  return 0;
}
`;

const VERIFY_CONTRACT_2_1_H = `#ifndef _CHARGECRAFT_VERIFY_CONTRACT_2_1_H
#define _CHARGECRAFT_VERIFY_CONTRACT_2_1_H

#include <stdint.h>

uint32_t prep_lab_get_cp_scale(void);
uint32_t prep_lab_get_baud_div(void);
uint32_t prep_lab_checksum(void);

#endif
`;

const VERIFY_HARNESS_2_1_C = `#include <stdint.h>
#include "verify_contract_2_1.h"

extern void __verify_report(uint32_t status, uint32_t scenario_id, uint32_t expected, uint32_t actual);
extern void __verify_scenario_pass(uint32_t scenario_id);

static void assert_u32_eq(uint32_t scenario_id, uint32_t expected, uint32_t actual) {
  if (expected != actual) {
    __verify_report(1u, scenario_id, expected, actual);
  }
}

int verify_main(void) {
  /* Scenario 1: Macro collision resolved (PREP_CP_SCALE_MV == 8u) */
  assert_u32_eq(1u, 8u, prep_lab_get_cp_scale());
  __verify_scenario_pass(1u);

  /* Scenario 2: Header guard & -I include path resolved (BoardPrepConfig.baud_div == 104u) */
  assert_u32_eq(2u, 104u, prep_lab_get_baud_div());
  __verify_scenario_pass(2u);

  /* Scenario 3: Combined checksum == 112u */
  assert_u32_eq(3u, 112u, prep_lab_checksum());
  __verify_scenario_pass(3u);

  __verify_report(0u, 3u, 0u, 0u);
  return 0;
}
`;

const VERIFY_CONTRACT_2_2_H = `#ifndef _CHARGECRAFT_VERIFY_CONTRACT_2_2_H
#define _CHARGECRAFT_VERIFY_CONTRACT_2_2_H

#include <stdint.h>

extern uint32_t g_hal_duplicate_flag;
extern uint32_t g_hal_status_count;

void hal_status_reset(void);
void hal_status_step(void);
uint32_t hal_status_get_count(void);
uint32_t hal_client_probe(void);

#endif
`;

const VERIFY_HARNESS_2_2_C = `#include <stdint.h>
#include "verify_contract_2_2.h"

extern void __verify_report(uint32_t status, uint32_t scenario_id, uint32_t expected, uint32_t actual);
extern void __verify_scenario_pass(uint32_t scenario_id);

static void assert_u32_eq(uint32_t scenario_id, uint32_t expected, uint32_t actual) {
  if (expected != actual) {
    __verify_report(1u, scenario_id, expected, actual);
  }
}

int verify_main(void) {
  /* Scenario 1: Reset clears internal & extern counters */
  hal_status_reset();
  assert_u32_eq(1u, 0u, hal_status_get_count());
  assert_u32_eq(1u, 0u, g_hal_status_count);
  __verify_scenario_pass(1u);

  /* Scenario 2: Step increments both getter and extern counter */
  hal_status_step();
  hal_status_step();
  hal_status_step();
  assert_u32_eq(2u, 3u, hal_status_get_count());
  assert_u32_eq(2u, 3u, g_hal_status_count);
  __verify_scenario_pass(2u);

  /* Scenario 3: Shared extern flag across split .c modules */
  assert_u32_eq(3u, 1u, hal_client_probe());
  assert_u32_eq(3u, 1u, g_hal_duplicate_flag);
  __verify_scenario_pass(3u);

  __verify_report(0u, 3u, 0u, 0u);
  return 0;
}
`;

const VERIFY_CONTRACT_B1_H = `#ifndef _CHARGECRAFT_VERIFY_CONTRACT_B1_H
#define _CHARGECRAFT_VERIFY_CONTRACT_B1_H

#include <stdint.h>

uint32_t b1_wait_sys_cycle_delta(uint32_t min_delta);

#endif
`;

const VERIFY_HARNESS_B1_C = `#include <stdint.h>
#include "verify_contract_b1.h"

extern void __verify_report(uint32_t status, uint32_t scenario_id, uint32_t expected, uint32_t actual);
extern void __verify_scenario_pass(uint32_t scenario_id);

int verify_main(void) {
  /* Scenario 1: Poll SYS->CYCLE_LO under -O2 without hanging */
  uint32_t delta = b1_wait_sys_cycle_delta(40u);
  if (delta < 40u) {
    __verify_report(1u, 1u, 40u, delta);
  }
  __verify_scenario_pass(1u);

  /* Scenario 2: Second poll succeeds deterministically */
  uint32_t delta2 = b1_wait_sys_cycle_delta(60u);
  if (delta2 < 60u) {
    __verify_report(1u, 2u, 60u, delta2);
  }
  __verify_scenario_pass(2u);

  __verify_report(0u, 2u, 0u, 0u);
  return 0;
}
`;

const VERIFY_CONTRACT_B3_H = `#ifndef _CHARGECRAFT_VERIFY_CONTRACT_B3_H
#define _CHARGECRAFT_VERIFY_CONTRACT_B3_H

#include "b3_filter_lab.h"

void b3_filter_init(B3FilterState *state, float init_current_a, float init_temp_c);
void b3_filter_step(B3FilterState *state, uint16_t raw_current_adc, uint16_t raw_temp_adc);

#endif
`;

const VERIFY_HARNESS_B3_C = `#include <stdint.h>
#include <mcu.h>
#include "verify_contract_b3.h"

extern void __verify_report(uint32_t status, uint32_t scenario_id, uint32_t expected, uint32_t actual);
extern void __verify_scenario_pass(uint32_t scenario_id);

#define B3_CYCLE_BUDGET 30000u

int verify_main(void) {
  B3FilterState st;
  b3_filter_init(&st, 0.0f, 25.0f);

  /* 64-sample step response: 800 * 0.02 = 16.0 A, (1400 - 500) * 0.05 = 45.0 C */
  uint32_t start_cyc = SYS->CYCLE_LO;
  for (uint32_t i = 0u; i < 64u; ++i) {
    b3_filter_step(&st, 800u, 1400u);
  }
  uint32_t end_cyc = SYS->CYCLE_LO;
  uint32_t elapsed = end_cyc - start_cyc;

  /* Scenario 1: Filter convergence accuracy */
  if (st.current_a < 15.8f || st.current_a > 16.2f) {
    __verify_report(1u, 1u, 16000u, (uint32_t)(st.current_a * 1000.0f));
  }
  if (st.temp_c < 44.5f || st.temp_c > 45.5f) {
    __verify_report(1u, 1u, 45000u, (uint32_t)(st.temp_c * 1000.0f));
  }
  __verify_scenario_pass(1u);

  /* Scenario 2: Cycle budget (Soft-Float or double promotion exceeds 30,000 cycles) */
  if (elapsed > B3_CYCLE_BUDGET) {
    __verify_report(1u, 2u, B3_CYCLE_BUDGET, elapsed);
  }
  __verify_scenario_pass(2u);

  __verify_report(0u, 2u, 0u, elapsed);
  return 0;
}
`;

const VERIFY_CONTRACT_2_3_H = `#ifndef _CHARGECRAFT_VERIFY_CONTRACT_2_3_H
#define _CHARGECRAFT_VERIFY_CONTRACT_2_3_H

#include <stdbool.h>
#include <stdint.h>

void tim0_init_pwm_1khz(uint16_t duty_permille);
void tim0_set_duty_permille(uint16_t duty_permille);
void tim0_set_dc_mode(bool low_level);
uint32_t tim0_get_tick_count(void);
void ISR_TIM0(void);

#endif
`;

const VERIFY_HARNESS_2_3_C = `#include <stdbool.h>
#include <stdint.h>
#include "verify_contract_2_3.h"

#define SYS_CYCLE_LO  (*(volatile uint32_t *)0x40000004u)
#define ADC0_CR       (*(volatile uint32_t *)0x40003000u)
#define ADC0_SR       (*(volatile uint32_t *)0x40003004u)
#define ADC0_DR       (*(volatile uint32_t *)0x40003008u)
#define IRQ_CTRL_IER  (*(volatile uint32_t *)0x40004000u)
#define IRQ_CTRL_GIE  (*(volatile uint32_t *)0x4000400Cu)
#define TIM0_CR       (*(volatile uint32_t *)0x40005000u)
#define TIM0_PSC      (*(volatile uint32_t *)0x40005004u)
#define TIM0_ARR      (*(volatile uint32_t *)0x40005008u)
#define TIM0_CCR      (*(volatile uint32_t *)0x4000500Cu)
#define TIM0_CNT      (*(volatile uint32_t *)0x40005018u)

extern void __verify_report(uint32_t status, uint32_t scenario_id, uint32_t expected, uint32_t actual);
extern void __verify_scenario_pass(uint32_t scenario_id);

static void assert_eq(uint32_t scenario_id, uint32_t expected, uint32_t actual) {
  if (actual != expected) {
    __verify_report(1u, scenario_id, expected, actual);
  }
}

static void wait_cycles(uint32_t cycles) {
  uint32_t start = SYS_CYCLE_LO;
  while ((SYS_CYCLE_LO - start) < cycles) {
  }
}

static int32_t sample_cp_mv_sync(void) {
  ADC0_CR = 0x10u; /* CH0 (CP) | START */
  while ((ADC0_SR & 1u) == 0u) {
  }
  int32_t raw = (int32_t)(ADC0_DR & 0x0FFFu);
  return (raw - 2048) * 8;
}

static void wait_cnt_range(uint32_t min_cnt, uint32_t max_cnt) {
  for (;;) {
    uint32_t c = TIM0_CNT;
    if (c >= min_cnt && c <= max_cnt) {
      return;
    }
  }
}

int verify_main(void) {
  /* Scenario 1: TIM0 1kHz config (PSC=9, ARR=1000, EN|PWM_EN) & 50% initial duty */
  tim0_init_pwm_1khz(500u);
  assert_eq(1u, 9u, TIM0_PSC);
  assert_eq(1u, 1000u, TIM0_ARR);
  assert_eq(1u, 500u, TIM0_CCR);
  assert_eq(1u, 0x3u, TIM0_CR & 0x3u);
  assert_eq(1u, 1u, IRQ_CTRL_IER & 1u);
  assert_eq(1u, 1u, IRQ_CTRL_GIE & 1u);
  __verify_scenario_pass(1u);

  /* Scenario 2: 1kHz periodic ISR_TIM0 tick count (no missed IRQ or infinite W1C re-entry) */
  uint32_t t0 = tim0_get_tick_count();
  wait_cycles(35000u); /* 3.5 ms -> 3 or 4 ticks */
  uint32_t t1 = tim0_get_tick_count();
  uint32_t delta1 = t1 - t0;
  if (delta1 < 2u || delta1 > 5u) {
    __verify_report(1u, 2u, 3u, delta1);
  }
  wait_cycles(20000u); /* +2.0 ms -> 1 to 3 more ticks */
  uint32_t t2 = tim0_get_tick_count();
  uint32_t delta2 = t2 - t1;
  if (delta2 < 1u || delta2 > 3u) {
    __verify_report(1u, 2u, 2u, delta2);
  }
  __verify_scenario_pass(2u);

  /* Scenario 3: Duty precision (25% = 250, 80% = 800, 50% = 500) & CP PWM polarity */
  tim0_set_duty_permille(250u);
  assert_eq(3u, 250u, TIM0_CCR);
  wait_cnt_range(50u, 180u);
  int32_t cp_hi_25 = sample_cp_mv_sync();
  if (cp_hi_25 < 11000) {
    __verify_report(1u, 3u, 12000u, (uint32_t)cp_hi_25);
  }
  wait_cnt_range(350u, 850u);
  int32_t cp_lo_25 = sample_cp_mv_sync();
  if (cp_lo_25 > -11000) {
    __verify_report(1u, 3u, (uint32_t)(-12000), (uint32_t)cp_lo_25);
  }

  tim0_set_duty_permille(800u);
  assert_eq(3u, 800u, TIM0_CCR);
  wait_cnt_range(600u, 740u);
  int32_t cp_hi_80 = sample_cp_mv_sync();
  if (cp_hi_80 < 11000) {
    __verify_report(1u, 3u, 12000u, (uint32_t)cp_hi_80);
  }
  wait_cnt_range(850u, 960u);
  int32_t cp_lo_80 = sample_cp_mv_sync();
  if (cp_lo_80 > -11000) {
    __verify_report(1u, 3u, (uint32_t)(-12000), (uint32_t)cp_lo_80);
  }
  __verify_scenario_pass(3u);

  /* Scenario 4: DC (+12V/-12V) <-> PWM mode switching */
  tim0_set_dc_mode(false);
  assert_eq(4u, 0u, TIM0_CR & 0x2u);
  int32_t dc_pos = sample_cp_mv_sync();
  if (dc_pos < 11000) {
    __verify_report(1u, 4u, 12000u, (uint32_t)dc_pos);
  }

  tim0_set_dc_mode(true);
  assert_eq(4u, 0u, TIM0_CR & 0x2u);
  int32_t dc_neg = sample_cp_mv_sync();
  if (dc_neg > -11000) {
    __verify_report(1u, 4u, (uint32_t)(-12000), (uint32_t)dc_neg);
  }

  tim0_init_pwm_1khz(500u);
  assert_eq(4u, 0x3u, TIM0_CR & 0x3u);
  __verify_scenario_pass(4u);

  __verify_report(0u, 4u, 0u, 0u);
  return 0;
}
`;

const VERIFY_CONTRACT_2_4_H = `#ifndef _CHARGECRAFT_VERIFY_CONTRACT_2_4_H
#define _CHARGECRAFT_VERIFY_CONTRACT_2_4_H

#include <stdint.h>

void cp_adc_sync_init(uint16_t duty_permille);
int32_t cp_adc_get_pos_peak_mv(void);
int32_t cp_adc_get_neg_peak_mv(void);
uint32_t cp_adc_get_sample_count(void);
void ISR_ADC0(void);

#endif
`;

const VERIFY_HARNESS_2_4_C = `#include <stdbool.h>
#include <stdint.h>
#include "verify_contract_2_4.h"

#define SYS_CYCLE_LO  (*(volatile uint32_t *)0x40000004u)
#define ADC0_CR       (*(volatile uint32_t *)0x40003000u)
#define IRQ_CTRL_IER  (*(volatile uint32_t *)0x40004000u)
#define IRQ_CTRL_GIE  (*(volatile uint32_t *)0x4000400Cu)
#define TIM0_CR       (*(volatile uint32_t *)0x40005000u)
#define TIM0_PSC      (*(volatile uint32_t *)0x40005004u)
#define TIM0_ARR      (*(volatile uint32_t *)0x40005008u)
#define TIM0_CCR      (*(volatile uint32_t *)0x4000500Cu)

#define VERIFY_SYSCALL_SET_CP_MV 5u
#define VERIFY_SYSCALL_SCENARIO_PASS 7u

static inline void __verify_report(uint32_t status, uint32_t scenario_id, uint32_t expected, uint32_t actual) {
  register uint32_t a0 __asm__("a0") = status;
  register uint32_t a1 __asm__("a1") = scenario_id;
  register uint32_t a2 __asm__("a2") = expected;
  register uint32_t a3 __asm__("a3") = actual;
  __asm__ volatile("ebreak" : : "r"(a0), "r"(a1), "r"(a2), "r"(a3) : "memory");
  for (;;) {}
}

static inline void __verify_set_cp_mv(int32_t mv) {
  register uint32_t a7 __asm__("a7") = VERIFY_SYSCALL_SET_CP_MV;
  register uint32_t a0 __asm__("a0") = (uint32_t)mv;
  __asm__ volatile("ecall" : : "r"(a7), "r"(a0) : "memory");
}

static inline void __verify_scenario_pass(uint32_t scenario_id) {
  register uint32_t a7 __asm__("a7") = VERIFY_SYSCALL_SCENARIO_PASS;
  register uint32_t a0 __asm__("a0") = scenario_id;
  __asm__ volatile("ecall" : : "r"(a7), "r"(a0) : "memory");
}

static void assert_eq(uint32_t scenario_id, uint32_t expected, uint32_t actual) {
  if (expected != actual) {
    __verify_report(1u, scenario_id, expected, actual);
  }
}

static void wait_cycles(uint32_t cycles) {
  uint32_t start = SYS_CYCLE_LO;
  while ((uint32_t)(SYS_CYCLE_LO - start) < cycles) {
  }
}

int verify_main(void) {
  /* Scenario 1: TIM0 TRGO + ADC0 TRIG_SRC=01, EOCIE=1, IRQ_CTRL ADC0 enabled */
  __verify_set_cp_mv(9000);
  cp_adc_sync_init(250u);
  assert_eq(1u, 9u, TIM0_PSC);
  assert_eq(1u, 1000u, TIM0_ARR);
  assert_eq(1u, 250u, TIM0_CCR);
  assert_eq(1u, 0x3u, TIM0_CR & 0x3u);
  if ((TIM0_CR & (0x3u << 2)) == 0u) {
    __verify_report(1u, 1u, 1u, 0u);
  }
  assert_eq(1u, 1u, (ADC0_CR >> 6) & 0x3u);
  assert_eq(1u, 1u, (ADC0_CR >> 5) & 0x1u);
  assert_eq(1u, 1u, (IRQ_CTRL_IER >> 1) & 0x1u);
  assert_eq(1u, 1u, IRQ_CTRL_GIE & 0x1u);
  __verify_scenario_pass(1u);

  /* Scenario 2: Periodic ISR_ADC0 triggers without software START */
  uint32_t c0 = cp_adc_get_sample_count();
  wait_cycles(35000u); /* 3.5 ms -> multiple TRGO-driven ADC0 samples */
  uint32_t c1 = cp_adc_get_sample_count();
  uint32_t delta = c1 - c0;
  if (delta < 3u || delta > 10u) {
    __verify_report(1u, 2u, 6u, delta);
  }
  __verify_scenario_pass(2u);

  /* Scenario 3: +9V EV state (25% duty) peak separation (+9000mV / -12000mV) */
  int32_t pos9 = cp_adc_get_pos_peak_mv();
  int32_t neg9 = cp_adc_get_neg_peak_mv();
  if (pos9 < 8700 || pos9 > 9300) {
    __verify_report(1u, 3u, 9000u, (uint32_t)pos9);
  }
  if (neg9 < -12300 || neg9 > -11700) {
    __verify_report(1u, 3u, (uint32_t)(-12000), (uint32_t)neg9);
  }
  __verify_scenario_pass(3u);

  /* Scenario 4: +6V EV state (50% duty) dynamic peak tracking (+6000mV / -12000mV) */
  __verify_set_cp_mv(6000);
  cp_adc_sync_init(500u);
  wait_cycles(25000u); /* 2.5 ms */
  int32_t pos6 = cp_adc_get_pos_peak_mv();
  int32_t neg6 = cp_adc_get_neg_peak_mv();
  if (pos6 < 5700 || pos6 > 6300) {
    __verify_report(1u, 4u, 6000u, (uint32_t)pos6);
  }
  if (neg6 < -12300 || neg6 > -11700) {
    __verify_report(1u, 4u, (uint32_t)(-12000), (uint32_t)neg6);
  }
  __verify_scenario_pass(4u);

  __verify_report(0u, 4u, 0u, 0u);
  return 0;
}
`;

const VERIFY_HARNESS_2_5_C = `#include <stdbool.h>
#include <stdint.h>
#include "ch2_contract.h"

#define SYS_CYCLE_LO  (*(volatile uint32_t *)0x40000004u)
#define ADC0_CR       (*(volatile uint32_t *)0x40003000u)
#define ADC0_SR       (*(volatile uint32_t *)0x40003004u)
#define ADC0_DR       (*(volatile uint32_t *)0x40003008u)
#define IRQ_CTRL_IER  (*(volatile uint32_t *)0x40004000u)
#define IRQ_CTRL_GIE  (*(volatile uint32_t *)0x4000400Cu)
#define TIM0_CR       (*(volatile uint32_t *)0x40005000u)
#define TIM0_PSC      (*(volatile uint32_t *)0x40005004u)
#define TIM0_ARR      (*(volatile uint32_t *)0x40005008u)
#define TIM0_CCR      (*(volatile uint32_t *)0x4000500Cu)

#define VERIFY_SYSCALL_SET_CP_MV 5u
#define VERIFY_SYSCALL_SCENARIO_PASS 7u

static inline void __verify_report(uint32_t status, uint32_t scenario_id, uint32_t expected, uint32_t actual) {
  register uint32_t a0 __asm__("a0") = status;
  register uint32_t a1 __asm__("a1") = scenario_id;
  register uint32_t a2 __asm__("a2") = expected;
  register uint32_t a3 __asm__("a3") = actual;
  __asm__ volatile("ebreak" : : "r"(a0), "r"(a1), "r"(a2), "r"(a3) : "memory");
  for (;;) {}
}

static inline void __verify_set_cp_mv(int32_t mv) {
  register uint32_t a7 __asm__("a7") = VERIFY_SYSCALL_SET_CP_MV;
  register uint32_t a0 __asm__("a0") = (uint32_t)mv;
  __asm__ volatile("ecall" : : "r"(a7), "r"(a0) : "memory");
}

static inline void __verify_scenario_pass(uint32_t scenario_id) {
  register uint32_t a7 __asm__("a7") = VERIFY_SYSCALL_SCENARIO_PASS;
  register uint32_t a0 __asm__("a0") = scenario_id;
  __asm__ volatile("ecall" : : "r"(a7), "r"(a0) : "memory");
}

static void assert_eq(uint32_t scenario_id, uint32_t expected, uint32_t actual) {
  if (expected != actual) {
    __verify_report(1u, scenario_id, expected, actual);
  }
}

static void wait_cycles(uint32_t cycles) {
  uint32_t start = SYS_CYCLE_LO;
  while ((uint32_t)(SYS_CYCLE_LO - start) < cycles) {
  }
}

static int32_t sample_cp_mv_sync(void) {
  ADC0_CR = (1u << 4); /* START=1, CH=0 */
  while ((ADC0_SR & 1u) == 0u) {
  }
  uint32_t raw = ADC0_DR & 0x0FFFu;
  return ((int32_t)raw - 2048) * 8;
}

int verify_main(void) {
  /* Scenario 1 (2-3 cumulative): TIM0 1 kHz PWM & ISR_TIM0 periodic ticks */
  __verify_set_cp_mv(12000);
  tim0_init_pwm_1khz(500u);
  assert_eq(1u, 9u, TIM0_PSC);
  assert_eq(1u, 1000u, TIM0_ARR);
  assert_eq(1u, 500u, TIM0_CCR);
  assert_eq(1u, 0x3u, TIM0_CR & 0x3u);
  assert_eq(1u, 1u, IRQ_CTRL_IER & 0x1u);
  assert_eq(1u, 1u, IRQ_CTRL_GIE & 0x1u);

  uint32_t t0 = tim0_get_tick_count();
  wait_cycles(30000u);
  uint32_t t1 = tim0_get_tick_count();
  uint32_t tick_delta = t1 - t0;
  if (tick_delta < 2u || tick_delta > 4u) {
    __verify_report(1u, 1u, 3u, tick_delta);
  }
  __verify_scenario_pass(1u);

  /* Scenario 2 (2-3 cumulative): Duty precision & DC (+12V/-12V) mode switching */
  tim0_set_duty_permille(250u);
  assert_eq(2u, 250u, TIM0_CCR);
  tim0_set_dc_mode(false);
  assert_eq(2u, 0u, TIM0_CR & 0x2u);
  int32_t dc_pos = sample_cp_mv_sync();
  if (dc_pos < 11000) {
    __verify_report(1u, 2u, 12000u, (uint32_t)dc_pos);
  }
  tim0_set_dc_mode(true);
  assert_eq(2u, 0u, TIM0_CR & 0x2u);
  int32_t dc_neg = sample_cp_mv_sync();
  if (dc_neg > -11000) {
    __verify_report(1u, 2u, (uint32_t)(-12000), (uint32_t)dc_neg);
  }
  __verify_scenario_pass(2u);

  /* Scenario 3 (2-4 cumulative): TIM0 TRGO -> ADC0 hardware trigger & ISR_ADC0 */
  __verify_set_cp_mv(9000);
  cp_adc_sync_init(250u);
  if ((TIM0_CR & (0x3u << 2)) == 0u) {
    __verify_report(1u, 3u, 1u, 0u);
  }
  assert_eq(3u, 1u, (ADC0_CR >> 6) & 0x3u);
  assert_eq(3u, 1u, (ADC0_CR >> 5) & 0x1u);
  assert_eq(3u, 1u, (IRQ_CTRL_IER >> 1) & 0x1u);
  assert_eq(3u, 1u, IRQ_CTRL_GIE & 0x1u);

  uint32_t c0 = cp_adc_get_sample_count();
  wait_cycles(35000u);
  uint32_t c1 = cp_adc_get_sample_count();
  uint32_t sample_delta = c1 - c0;
  if (sample_delta < 3u || sample_delta > 10u) {
    __verify_report(1u, 3u, 6u, sample_delta);
  }
  __verify_scenario_pass(3u);

  /* Scenario 4 (2-4 cumulative): +9V EV state peak separation (5us settling avoided) */
  int32_t pos9 = cp_adc_get_pos_peak_mv();
  int32_t neg9 = cp_adc_get_neg_peak_mv();
  if (pos9 < 8700 || pos9 > 9300) {
    __verify_report(1u, 4u, 9000u, (uint32_t)pos9);
  }
  if (neg9 < -12300 || neg9 > -11700) {
    __verify_report(1u, 4u, (uint32_t)(-12000), (uint32_t)neg9);
  }
  __verify_scenario_pass(4u);

  /* Scenario 5 (2-5 integrated): +6V dynamic tracking + live duty update */
  __verify_set_cp_mv(6000);
  cp_adc_sync_init(500u);
  wait_cycles(25000u);
  int32_t pos6 = cp_adc_get_pos_peak_mv();
  int32_t neg6 = cp_adc_get_neg_peak_mv();
  if (pos6 < 5700 || pos6 > 6300) {
    __verify_report(1u, 5u, 6000u, (uint32_t)pos6);
  }
  if (neg6 < -12300 || neg6 > -11700) {
    __verify_report(1u, 5u, (uint32_t)(-12000), (uint32_t)neg6);
  }
  tim0_set_duty_permille(800u);
  assert_eq(5u, 800u, TIM0_CCR);
  __verify_scenario_pass(5u);

  __verify_report(0u, 5u, 0u, 0u);
  return 0;
}
`;

const LINKER_LD = `ENTRY(_start)

MEMORY
{
  FLASH (rx)  : ORIGIN = 0x08000000, LENGTH = 256K
  RAM   (rwx) : ORIGIN = 0x20000000, LENGTH = 64K
}

_stack_top = ORIGIN(RAM) + LENGTH(RAM);

SECTIONS
{
  .text : ALIGN(4)
  {
    KEEP(*(.text.startup))
    *(.text*)
    *(.rodata*)
    *(.srodata*)
  } > FLASH

  _sidata = LOADADDR(.data);

  .data : ALIGN(4)
  {
    _sdata = .;
    *(.data*)
    *(.sdata*)
    . = ALIGN(4);
    _edata = .;
  } > RAM AT > FLASH

  .bss (NOLOAD) : ALIGN(4)
  {
    __bss_start = .;
    *(.bss*)
    *(.sbss*)
    *(COMMON)
    . = ALIGN(4);
    __bss_end = .;
  } > RAM
}
`;

export const SYSTEM_OVERLAY_FILES: Record<string, string> = {
  'system/include/stdint.h': STDINT_H,
  'system/include/stdbool.h': STDBOOL_H,
  'system/include/stddef.h': STDDEF_H,
  'system/include/limits.h': LIMITS_H,
  'system/include/float.h': FLOAT_H,
  'system/include/math.h': MATH_H,
  'system/crt0.s': CRT0_S,
  'system/crt0_verify.s': CRT0_VERIFY_S,
  'system/verify_contract_0_1.h': VERIFY_CONTRACT_0_1_H,
  'system/verify_harness_0_1.c': VERIFY_HARNESS_0_1_C,
  'system/verify_contract_1_1_bitmask.h': VERIFY_CONTRACT_1_1_BITMASK_H,
  'system/verify_harness_1_1_bitmask.c': VERIFY_HARNESS_1_1_BITMASK_C,
  'system/verify_contract_1_1.h': VERIFY_CONTRACT_1_1_H,
  'system/verify_harness_1_1.c': VERIFY_HARNESS_1_1_C,
  'system/verify_contract_1_2.h': VERIFY_CONTRACT_1_2_H,
  'system/verify_harness_1_2.c': VERIFY_HARNESS_1_2_C,
  'system/verify_contract_1_3.h': VERIFY_CONTRACT_1_3_H,
  'system/verify_harness_1_3.c': VERIFY_HARNESS_1_3_C,
  'system/verify_contract_1_4.h': VERIFY_CONTRACT_1_4_H,
  'system/verify_harness_1_4.c': VERIFY_HARNESS_1_4_C,
  'system/verify_harness_1_5.c': VERIFY_HARNESS_1_5_C,
  'system/verify_contract_2_1.h': VERIFY_CONTRACT_2_1_H,
  'system/verify_harness_2_1.c': VERIFY_HARNESS_2_1_C,
  'system/verify_contract_2_2.h': VERIFY_CONTRACT_2_2_H,
  'system/verify_harness_2_2.c': VERIFY_HARNESS_2_2_C,
  'system/verify_contract_b1.h': VERIFY_CONTRACT_B1_H,
  'system/verify_harness_b1.c': VERIFY_HARNESS_B1_C,
  'system/verify_contract_b3.h': VERIFY_CONTRACT_B3_H,
  'system/verify_harness_b3.c': VERIFY_HARNESS_B3_C,
  'system/verify_contract_2_3.h': VERIFY_CONTRACT_2_3_H,
  'system/verify_harness_2_3.c': VERIFY_HARNESS_2_3_C,
  'system/verify_contract_2_4.h': VERIFY_CONTRACT_2_4_H,
  'system/verify_harness_2_4.c': VERIFY_HARNESS_2_4_C,
  'system/verify_harness_2_5.c': VERIFY_HARNESS_2_5_C,
  'system/linker.ld': LINKER_LD,
};

import { getStagePolicy, type StageOverlayTier } from '../curriculum/stagePolicyCatalog';

const OVERLAY_TIER_RANK: Record<StageOverlayTier, number> = {
  base: 0,
  ch1_contract: 1,
  ch2_contract: 2,
  ch7_v2g: 3,
};

function hasOverlayTier(stageId: string | undefined, minTier: StageOverlayTier): boolean {
  return OVERLAY_TIER_RANK[getStagePolicy(stageId).overlayTier] >= OVERLAY_TIER_RANK[minTier];
}

export const BUILD_STAGE_2_OVERLAY_FILES: Record<string, string> = {
  'system/include/mcu.h': MCU_H,
  'system/include/ch1_contract.h': CH1_CONTRACT_H,
};

export const CH2_OVERLAY_FILES: Record<string, string> = {
  'system/include/ch2_contract.h': CH2_CONTRACT_H,
};

export function getStageRank(stageId?: string): number {
  return getStagePolicy(stageId).rank;
}

export function isBuildStage2(stageId?: string): boolean {
  return hasOverlayTier(stageId, 'ch1_contract');
}

export function hasAdc0AnalogStage(stageId?: string): boolean {
  return getStagePolicy(stageId).rank >= getStagePolicy('1-5').rank;
}

const V2G_EXI_H = `#ifndef _CHARGECRAFT_V2G_EXI_H
#define _CHARGECRAFT_V2G_EXI_H

#include <stdint.h>

/* W3C EXI Distinguishing Header Byte (ISO 15118-2 XSD Schema Binding) */
#define V2G_EXI_HEADER_BYTE 0x80U

typedef enum {
  V2G_MSG_SUPPORTED_APP_PROTOCOL_REQ = 0x01U,
  V2G_MSG_SUPPORTED_APP_PROTOCOL_RES = 0x02U,
  V2G_MSG_SESSION_SETUP_REQ          = 0x10U,
  V2G_MSG_SESSION_SETUP_RES          = 0x11U,
  V2G_MSG_SERVICE_DISCOVERY_REQ      = 0x20U,
  V2G_MSG_SERVICE_DISCOVERY_RES      = 0x21U,
  V2G_MSG_PAYMENT_SERVICE_SEL_REQ    = 0x30U,
  V2G_MSG_PAYMENT_SERVICE_SEL_RES    = 0x31U,
  V2G_MSG_AUTHORIZATION_REQ          = 0x40U,
  V2G_MSG_AUTHORIZATION_RES          = 0x41U,
  V2G_MSG_CHARGE_PARAM_DISCOVERY_REQ = 0x50U,
  V2G_MSG_CHARGE_PARAM_DISCOVERY_RES = 0x51U,
  V2G_MSG_CABLE_CHECK_REQ            = 0x60U,
  V2G_MSG_CABLE_CHECK_RES            = 0x61U,
  V2G_MSG_PRE_CHARGE_REQ             = 0x70U,
  V2G_MSG_PRE_CHARGE_RES             = 0x71U,
  V2G_MSG_POWER_DELIVERY_REQ         = 0x80U,
  V2G_MSG_POWER_DELIVERY_RES         = 0x81U,
  V2G_MSG_CURRENT_DEMAND_REQ         = 0x90U,
  V2G_MSG_CURRENT_DEMAND_RES         = 0x91U,
  V2G_MSG_WELDING_DETECTION_REQ      = 0xA0U,
  V2G_MSG_WELDING_DETECTION_RES      = 0xA1U,
  V2G_MSG_SESSION_STOP_REQ           = 0xB0U,
  V2G_MSG_SESSION_STOP_RES           = 0xB1U
} v2g_msg_type_t;

typedef enum {
  V2G_RC_OK                           = 0U,
  V2G_RC_OK_NEW_SESSION_ESTABLISHED   = 1U,
  V2G_RC_OK_OLD_SESSION_JOINED        = 2U,
  V2G_RC_FAILED                       = 10U,
  V2G_RC_FAILED_SEQUENCE_ERROR        = 11U,
  V2G_RC_FAILED_SERVICE_ID_INVALID    = 12U,
  V2G_RC_FAILED_UNKNOWN_SESSION       = 13U,
  V2G_RC_FAILED_PAYMENT_SEL_INVALID   = 14U,
  V2G_RC_FAILED_CHARGING_PROF_INVALID = 15U
} v2g_response_code_t;

typedef enum {
  V2G_SAP_RC_OK_NEGOTIATED       = 0U,
  V2G_SAP_RC_OK_MINOR_DEVIATION  = 1U,
  V2G_SAP_RC_FAILED_NO_NEG       = 2U
} v2g_sap_response_code_t;

typedef enum {
  V2G_PAYMENT_EIM = 0U,
  V2G_PAYMENT_PNC = 1U
} v2g_payment_option_t;

typedef enum {
  V2G_ETM_AC_SINGLE_PHASE = 0U,
  V2G_ETM_AC_THREE_PHASE  = 1U,
  V2G_ETM_DC_CORE         = 2U,
  V2G_ETM_DC_EXTENDED     = 3U
} v2g_energy_transfer_mode_t;

typedef enum {
  V2G_PROC_FINISHED = 0U,
  V2G_PROC_ONGOING  = 1U
} v2g_evse_processing_t;

typedef enum {
  V2G_CHARGE_PROGRESS_START       = 0U,
  V2G_CHARGE_PROGRESS_STOP        = 1U,
  V2G_CHARGE_PROGRESS_RENEGOTIATE = 2U
} v2g_charge_progress_t;

typedef enum {
  V2G_ISOLATION_INVALID = 0U,
  V2G_ISOLATION_VALID   = 1U,
  V2G_ISOLATION_WARNING = 2U,
  V2G_ISOLATION_FAULT   = 3U
} v2g_isolation_level_t;

typedef enum {
  V2G_EVSE_STATUS_NOT_READY            = 0U,
  V2G_EVSE_STATUS_READY                = 1U,
  V2G_EVSE_STATUS_SHUTDOWN             = 2U,
  V2G_EVSE_STATUS_UTILITY_INTERRUPT    = 3U,
  V2G_EVSE_STATUS_ISOLATION_MONITORING = 4U,
  V2G_EVSE_STATUS_EMERGENCY_SHUTDOWN   = 5U,
  V2G_EVSE_STATUS_MALFUNCTION          = 6U
} v2g_evse_status_code_t;

typedef enum {
  V2G_SESSION_TERMINATE = 0U,
  V2G_SESSION_PAUSE     = 1U
} v2g_charging_session_t;

typedef struct {
  uint8_t protocol_count;
  uint8_t version_major;
  uint8_t version_minor;
  uint8_t priority;
  uint32_t schema_id;
} v2g_supported_app_protocol_req_t;

typedef struct {
  uint8_t response_code;
  uint8_t schema_id;
} v2g_supported_app_protocol_res_t;

typedef struct {
  uint8_t evcc_id[6];
} v2g_session_setup_req_t;

typedef struct {
  uint8_t session_id[8];
  uint8_t response_code;
  uint8_t evse_id_len;
  char evse_id[16];
} v2g_session_setup_res_t;

typedef struct {
  uint8_t session_id[8];
  uint8_t service_scope_present;
  uint8_t service_category;
} v2g_service_discovery_req_t;

typedef struct {
  uint8_t session_id[8];
  uint8_t response_code;
  uint8_t payment_option_eim;
  uint8_t payment_option_pnc;
  uint16_t charge_service_id;
  uint8_t free_service;
  uint8_t supported_energy_transfer_mask;
} v2g_service_discovery_res_t;

typedef struct {
  uint8_t session_id[8];
  uint8_t selected_payment_option;
  uint16_t selected_service_id;
} v2g_payment_service_selection_req_t;

typedef struct {
  uint8_t session_id[8];
  uint8_t response_code;
} v2g_payment_service_selection_res_t;

typedef struct {
  uint8_t session_id[8];
  uint8_t gen_challenge_present;
} v2g_authorization_req_t;

typedef struct {
  uint8_t session_id[8];
  uint8_t response_code;
  uint8_t evse_processing;
} v2g_authorization_res_t;

typedef struct {
  uint8_t session_id[8];
  uint8_t requested_energy_transfer_mode;
  uint16_t ev_max_voltage_v;
  uint16_t ev_max_current_a;
  uint16_t ev_max_power_kw;
} v2g_charge_parameter_discovery_req_t;

typedef struct {
  uint8_t session_id[8];
  uint8_t response_code;
  uint8_t evse_processing;
  uint16_t evse_max_voltage_v;
  uint16_t evse_max_current_a;
  uint16_t evse_max_power_kw;
  uint16_t evse_min_voltage_v;
  uint16_t evse_min_current_a;
} v2g_charge_parameter_discovery_res_t;

static inline void _v2g_put_u16_be(uint8_t *p, uint16_t v) {
  p[0] = (uint8_t)((v >> 8) & 0xFFU);
  p[1] = (uint8_t)(v & 0xFFU);
}

static inline uint16_t _v2g_get_u16_be(const uint8_t *p) {
  return (uint16_t)(((uint16_t)p[0] << 8) | (uint16_t)p[1]);
}

static inline void _v2g_put_u32_be(uint8_t *p, uint32_t v) {
  p[0] = (uint8_t)((v >> 24) & 0xFFU);
  p[1] = (uint8_t)((v >> 16) & 0xFFU);
  p[2] = (uint8_t)((v >> 8) & 0xFFU);
  p[3] = (uint8_t)(v & 0xFFU);
}

static inline uint32_t _v2g_get_u32_be(const uint8_t *p) {
  return ((uint32_t)p[0] << 24) | ((uint32_t)p[1] << 16) |
         ((uint32_t)p[2] << 8) | (uint32_t)p[3];
}

static inline void _v2g_copy_bytes(uint8_t *dst, const uint8_t *src, uint32_t n) {
  for (uint32_t i = 0U; i < n; i++) {
    dst[i] = src[i];
  }
}

static inline int v2g_exi_decode_msg_type(const uint8_t *buf, uint32_t len, uint8_t *out_type) {
  if (!buf || !out_type || len < 2U || buf[0] != V2G_EXI_HEADER_BYTE) {
    return -1;
  }
  *out_type = buf[1];
  return 0;
}

static inline int v2g_exi_encode_supported_app_protocol_req(
    const v2g_supported_app_protocol_req_t *msg, uint8_t *out, uint32_t max_len) {
  if (!msg || !out || max_len < 10U) return -1;
  out[0] = V2G_EXI_HEADER_BYTE;
  out[1] = V2G_MSG_SUPPORTED_APP_PROTOCOL_REQ;
  out[2] = msg->protocol_count;
  out[3] = msg->version_major;
  out[4] = msg->version_minor;
  out[5] = msg->priority;
  _v2g_put_u32_be(&out[6], msg->schema_id);
  return 10;
}

static inline int v2g_exi_decode_supported_app_protocol_req(
    const uint8_t *buf, uint32_t len, v2g_supported_app_protocol_req_t *out) {
  if (!buf || !out || len < 10U || buf[0] != V2G_EXI_HEADER_BYTE ||
      buf[1] != V2G_MSG_SUPPORTED_APP_PROTOCOL_REQ) {
    return -1;
  }
  out->protocol_count = buf[2];
  out->version_major = buf[3];
  out->version_minor = buf[4];
  out->priority = buf[5];
  out->schema_id = _v2g_get_u32_be(&buf[6]);
  return 0;
}

static inline int v2g_exi_encode_supported_app_protocol_res(
    const v2g_supported_app_protocol_res_t *msg, uint8_t *out, uint32_t max_len) {
  if (!msg || !out || max_len < 4U) return -1;
  out[0] = V2G_EXI_HEADER_BYTE;
  out[1] = V2G_MSG_SUPPORTED_APP_PROTOCOL_RES;
  out[2] = msg->response_code;
  out[3] = msg->schema_id;
  return 4;
}

static inline int v2g_exi_decode_supported_app_protocol_res(
    const uint8_t *buf, uint32_t len, v2g_supported_app_protocol_res_t *out) {
  if (!buf || !out || len < 4U || buf[0] != V2G_EXI_HEADER_BYTE ||
      buf[1] != V2G_MSG_SUPPORTED_APP_PROTOCOL_RES) {
    return -1;
  }
  out->response_code = buf[2];
  out->schema_id = buf[3];
  return 0;
}

static inline int v2g_exi_encode_session_setup_req(
    const v2g_session_setup_req_t *msg, uint8_t *out, uint32_t max_len) {
  if (!msg || !out || max_len < 8U) return -1;
  out[0] = V2G_EXI_HEADER_BYTE;
  out[1] = V2G_MSG_SESSION_SETUP_REQ;
  _v2g_copy_bytes(&out[2], msg->evcc_id, 6U);
  return 8;
}

static inline int v2g_exi_decode_session_setup_req(
    const uint8_t *buf, uint32_t len, v2g_session_setup_req_t *out) {
  if (!buf || !out || len < 8U || buf[0] != V2G_EXI_HEADER_BYTE ||
      buf[1] != V2G_MSG_SESSION_SETUP_REQ) {
    return -1;
  }
  _v2g_copy_bytes(out->evcc_id, &buf[2], 6U);
  return 0;
}

static inline int v2g_exi_encode_session_setup_res(
    const v2g_session_setup_res_t *msg, uint8_t *out, uint32_t max_len) {
  uint32_t id_len = msg ? msg->evse_id_len : 0U;
  if (id_len > 16U) id_len = 16U;
  if (!msg || !out || max_len < 12U + id_len) return -1;
  out[0] = V2G_EXI_HEADER_BYTE;
  out[1] = V2G_MSG_SESSION_SETUP_RES;
  _v2g_copy_bytes(&out[2], msg->session_id, 8U);
  out[10] = msg->response_code;
  out[11] = (uint8_t)id_len;
  for (uint32_t i = 0U; i < id_len; i++) {
    out[12U + i] = (uint8_t)msg->evse_id[i];
  }
  return (int)(12U + id_len);
}

static inline int v2g_exi_decode_session_setup_res(
    const uint8_t *buf, uint32_t len, v2g_session_setup_res_t *out) {
  if (!buf || !out || len < 12U || buf[0] != V2G_EXI_HEADER_BYTE ||
      buf[1] != V2G_MSG_SESSION_SETUP_RES) {
    return -1;
  }
  uint32_t id_len = buf[11];
  if (id_len > 16U || len < 12U + id_len) return -1;
  _v2g_copy_bytes(out->session_id, &buf[2], 8U);
  out->response_code = buf[10];
  out->evse_id_len = (uint8_t)id_len;
  for (uint32_t i = 0U; i < 16U; i++) {
    out->evse_id[i] = (i < id_len) ? (char)buf[12U + i] : '\\0';
  }
  return 0;
}

static inline int v2g_exi_encode_service_discovery_req(
    const v2g_service_discovery_req_t *msg, uint8_t *out, uint32_t max_len) {
  if (!msg || !out || max_len < 12U) return -1;
  out[0] = V2G_EXI_HEADER_BYTE;
  out[1] = V2G_MSG_SERVICE_DISCOVERY_REQ;
  _v2g_copy_bytes(&out[2], msg->session_id, 8U);
  out[10] = msg->service_scope_present;
  out[11] = msg->service_category;
  return 12;
}

static inline int v2g_exi_decode_service_discovery_req(
    const uint8_t *buf, uint32_t len, v2g_service_discovery_req_t *out) {
  if (!buf || !out || len < 12U || buf[0] != V2G_EXI_HEADER_BYTE ||
      buf[1] != V2G_MSG_SERVICE_DISCOVERY_REQ) {
    return -1;
  }
  _v2g_copy_bytes(out->session_id, &buf[2], 8U);
  out->service_scope_present = buf[10];
  out->service_category = buf[11];
  return 0;
}

static inline int v2g_exi_encode_service_discovery_res(
    const v2g_service_discovery_res_t *msg, uint8_t *out, uint32_t max_len) {
  if (!msg || !out || max_len < 17U) return -1;
  out[0] = V2G_EXI_HEADER_BYTE;
  out[1] = V2G_MSG_SERVICE_DISCOVERY_RES;
  _v2g_copy_bytes(&out[2], msg->session_id, 8U);
  out[10] = msg->response_code;
  out[11] = msg->payment_option_eim;
  out[12] = msg->payment_option_pnc;
  _v2g_put_u16_be(&out[13], msg->charge_service_id);
  out[15] = msg->free_service;
  out[16] = msg->supported_energy_transfer_mask;
  return 17;
}

static inline int v2g_exi_decode_service_discovery_res(
    const uint8_t *buf, uint32_t len, v2g_service_discovery_res_t *out) {
  if (!buf || !out || len < 17U || buf[0] != V2G_EXI_HEADER_BYTE ||
      buf[1] != V2G_MSG_SERVICE_DISCOVERY_RES) {
    return -1;
  }
  _v2g_copy_bytes(out->session_id, &buf[2], 8U);
  out->response_code = buf[10];
  out->payment_option_eim = buf[11];
  out->payment_option_pnc = buf[12];
  out->charge_service_id = _v2g_get_u16_be(&buf[13]);
  out->free_service = buf[15];
  out->supported_energy_transfer_mask = buf[16];
  return 0;
}

static inline int v2g_exi_encode_payment_service_selection_req(
    const v2g_payment_service_selection_req_t *msg, uint8_t *out, uint32_t max_len) {
  if (!msg || !out || max_len < 13U) return -1;
  out[0] = V2G_EXI_HEADER_BYTE;
  out[1] = V2G_MSG_PAYMENT_SERVICE_SEL_REQ;
  _v2g_copy_bytes(&out[2], msg->session_id, 8U);
  out[10] = msg->selected_payment_option;
  _v2g_put_u16_be(&out[11], msg->selected_service_id);
  return 13;
}

static inline int v2g_exi_decode_payment_service_selection_req(
    const uint8_t *buf, uint32_t len, v2g_payment_service_selection_req_t *out) {
  if (!buf || !out || len < 13U || buf[0] != V2G_EXI_HEADER_BYTE ||
      buf[1] != V2G_MSG_PAYMENT_SERVICE_SEL_REQ) {
    return -1;
  }
  _v2g_copy_bytes(out->session_id, &buf[2], 8U);
  out->selected_payment_option = buf[10];
  out->selected_service_id = _v2g_get_u16_be(&buf[11]);
  return 0;
}

static inline int v2g_exi_encode_payment_service_selection_res(
    const v2g_payment_service_selection_res_t *msg, uint8_t *out, uint32_t max_len) {
  if (!msg || !out || max_len < 11U) return -1;
  out[0] = V2G_EXI_HEADER_BYTE;
  out[1] = V2G_MSG_PAYMENT_SERVICE_SEL_RES;
  _v2g_copy_bytes(&out[2], msg->session_id, 8U);
  out[10] = msg->response_code;
  return 11;
}

static inline int v2g_exi_decode_payment_service_selection_res(
    const uint8_t *buf, uint32_t len, v2g_payment_service_selection_res_t *out) {
  if (!buf || !out || len < 11U || buf[0] != V2G_EXI_HEADER_BYTE ||
      buf[1] != V2G_MSG_PAYMENT_SERVICE_SEL_RES) {
    return -1;
  }
  _v2g_copy_bytes(out->session_id, &buf[2], 8U);
  out->response_code = buf[10];
  return 0;
}

static inline int v2g_exi_encode_authorization_req(
    const v2g_authorization_req_t *msg, uint8_t *out, uint32_t max_len) {
  if (!msg || !out || max_len < 11U) return -1;
  out[0] = V2G_EXI_HEADER_BYTE;
  out[1] = V2G_MSG_AUTHORIZATION_REQ;
  _v2g_copy_bytes(&out[2], msg->session_id, 8U);
  out[10] = msg->gen_challenge_present;
  return 11;
}

static inline int v2g_exi_decode_authorization_req(
    const uint8_t *buf, uint32_t len, v2g_authorization_req_t *out) {
  if (!buf || !out || len < 11U || buf[0] != V2G_EXI_HEADER_BYTE ||
      buf[1] != V2G_MSG_AUTHORIZATION_REQ) {
    return -1;
  }
  _v2g_copy_bytes(out->session_id, &buf[2], 8U);
  out->gen_challenge_present = buf[10];
  return 0;
}

static inline int v2g_exi_encode_authorization_res(
    const v2g_authorization_res_t *msg, uint8_t *out, uint32_t max_len) {
  if (!msg || !out || max_len < 12U) return -1;
  out[0] = V2G_EXI_HEADER_BYTE;
  out[1] = V2G_MSG_AUTHORIZATION_RES;
  _v2g_copy_bytes(&out[2], msg->session_id, 8U);
  out[10] = msg->response_code;
  out[11] = msg->evse_processing;
  return 12;
}

static inline int v2g_exi_decode_authorization_res(
    const uint8_t *buf, uint32_t len, v2g_authorization_res_t *out) {
  if (!buf || !out || len < 12U || buf[0] != V2G_EXI_HEADER_BYTE ||
      buf[1] != V2G_MSG_AUTHORIZATION_RES) {
    return -1;
  }
  _v2g_copy_bytes(out->session_id, &buf[2], 8U);
  out->response_code = buf[10];
  out->evse_processing = buf[11];
  return 0;
}

static inline int v2g_exi_encode_charge_parameter_discovery_req(
    const v2g_charge_parameter_discovery_req_t *msg, uint8_t *out, uint32_t max_len) {
  if (!msg || !out || max_len < 17U) return -1;
  out[0] = V2G_EXI_HEADER_BYTE;
  out[1] = V2G_MSG_CHARGE_PARAM_DISCOVERY_REQ;
  _v2g_copy_bytes(&out[2], msg->session_id, 8U);
  out[10] = msg->requested_energy_transfer_mode;
  _v2g_put_u16_be(&out[11], msg->ev_max_voltage_v);
  _v2g_put_u16_be(&out[13], msg->ev_max_current_a);
  _v2g_put_u16_be(&out[15], msg->ev_max_power_kw);
  return 17;
}

static inline int v2g_exi_decode_charge_parameter_discovery_req(
    const uint8_t *buf, uint32_t len, v2g_charge_parameter_discovery_req_t *out) {
  if (!buf || !out || len < 17U || buf[0] != V2G_EXI_HEADER_BYTE ||
      buf[1] != V2G_MSG_CHARGE_PARAM_DISCOVERY_REQ) {
    return -1;
  }
  _v2g_copy_bytes(out->session_id, &buf[2], 8U);
  out->requested_energy_transfer_mode = buf[10];
  out->ev_max_voltage_v = _v2g_get_u16_be(&buf[11]);
  out->ev_max_current_a = _v2g_get_u16_be(&buf[13]);
  out->ev_max_power_kw = _v2g_get_u16_be(&buf[15]);
  return 0;
}

static inline int v2g_exi_encode_charge_parameter_discovery_res(
    const v2g_charge_parameter_discovery_res_t *msg, uint8_t *out, uint32_t max_len) {
  if (!msg || !out || max_len < 22U) return -1;
  out[0] = V2G_EXI_HEADER_BYTE;
  out[1] = V2G_MSG_CHARGE_PARAM_DISCOVERY_RES;
  _v2g_copy_bytes(&out[2], msg->session_id, 8U);
  out[10] = msg->response_code;
  out[11] = msg->evse_processing;
  _v2g_put_u16_be(&out[12], msg->evse_max_voltage_v);
  _v2g_put_u16_be(&out[14], msg->evse_max_current_a);
  _v2g_put_u16_be(&out[16], msg->evse_max_power_kw);
  _v2g_put_u16_be(&out[18], msg->evse_min_voltage_v);
  _v2g_put_u16_be(&out[20], msg->evse_min_current_a);
  return 22;
}

static inline int v2g_exi_decode_charge_parameter_discovery_res(
    const uint8_t *buf, uint32_t len, v2g_charge_parameter_discovery_res_t *out) {
  if (!buf || !out || len < 22U || buf[0] != V2G_EXI_HEADER_BYTE ||
      buf[1] != V2G_MSG_CHARGE_PARAM_DISCOVERY_RES) {
    return -1;
  }
  _v2g_copy_bytes(out->session_id, &buf[2], 8U);
  out->response_code = buf[10];
  out->evse_processing = buf[11];
  out->evse_max_voltage_v = _v2g_get_u16_be(&buf[12]);
  out->evse_max_current_a = _v2g_get_u16_be(&buf[14]);
  out->evse_max_power_kw = _v2g_get_u16_be(&buf[16]);
  out->evse_min_voltage_v = _v2g_get_u16_be(&buf[18]);
  out->evse_min_current_a = _v2g_get_u16_be(&buf[20]);
  return 0;
}

typedef struct {
  uint8_t session_id[8];
  uint8_t dc_ev_ready;
  uint8_t dc_ev_error_code;
  uint8_t ev_soc;
} v2g_cable_check_req_t;

typedef struct {
  uint8_t session_id[8];
  uint8_t response_code;
  uint8_t evse_processing;
  uint8_t evse_isolation_status;
  uint8_t evse_status_code;
} v2g_cable_check_res_t;

typedef struct {
  uint8_t session_id[8];
  uint8_t dc_ev_ready;
  uint8_t dc_ev_error_code;
  uint8_t ev_soc;
  uint16_t ev_target_voltage_v;
  uint16_t ev_target_current_a;
} v2g_pre_charge_req_t;

typedef struct {
  uint8_t session_id[8];
  uint8_t response_code;
  uint8_t evse_isolation_status;
  uint8_t evse_status_code;
  uint16_t evse_present_voltage_v;
} v2g_pre_charge_res_t;

typedef struct {
  uint8_t session_id[8];
  uint8_t charge_progress;
  uint8_t dc_ev_ready;
  uint8_t dc_ev_error_code;
  uint8_t ev_soc;
} v2g_power_delivery_req_t;

typedef struct {
  uint8_t session_id[8];
  uint8_t response_code;
  uint8_t evse_isolation_status;
  uint8_t evse_status_code;
} v2g_power_delivery_res_t;

typedef struct {
  uint8_t session_id[8];
  uint8_t dc_ev_ready;
  uint8_t dc_ev_error_code;
  uint8_t ev_soc;
  uint16_t ev_target_voltage_v;
  uint16_t ev_target_current_a;
  uint16_t ev_max_voltage_limit_v;
  uint16_t ev_max_current_limit_a;
  uint8_t charging_complete;
} v2g_current_demand_req_t;

typedef struct {
  uint8_t session_id[8];
  uint8_t response_code;
  uint8_t evse_isolation_status;
  uint8_t evse_status_code;
  uint16_t evse_present_voltage_v;
  uint16_t evse_present_current_a;
  uint8_t evse_current_limit_achieved;
  uint8_t evse_voltage_limit_achieved;
  uint8_t evse_power_limit_achieved;
} v2g_current_demand_res_t;

typedef struct {
  uint8_t session_id[8];
  uint8_t dc_ev_ready;
  uint8_t dc_ev_error_code;
  uint8_t ev_soc;
} v2g_welding_detection_req_t;

typedef struct {
  uint8_t session_id[8];
  uint8_t response_code;
  uint8_t evse_isolation_status;
  uint8_t evse_status_code;
  uint16_t evse_present_voltage_v;
} v2g_welding_detection_res_t;

typedef struct {
  uint8_t session_id[8];
  uint8_t charging_session;
} v2g_session_stop_req_t;

typedef struct {
  uint8_t session_id[8];
  uint8_t response_code;
} v2g_session_stop_res_t;

static inline int v2g_exi_encode_cable_check_req(
    const v2g_cable_check_req_t *msg, uint8_t *out, uint32_t max_len) {
  if (!msg || !out || max_len < 13U) return -1;
  out[0] = V2G_EXI_HEADER_BYTE;
  out[1] = V2G_MSG_CABLE_CHECK_REQ;
  _v2g_copy_bytes(&out[2], msg->session_id, 8U);
  out[10] = msg->dc_ev_ready;
  out[11] = msg->dc_ev_error_code;
  out[12] = msg->ev_soc;
  return 13;
}

static inline int v2g_exi_decode_cable_check_req(
    const uint8_t *buf, uint32_t len, v2g_cable_check_req_t *out) {
  if (!buf || !out || len < 13U || buf[0] != V2G_EXI_HEADER_BYTE ||
      buf[1] != V2G_MSG_CABLE_CHECK_REQ) {
    return -1;
  }
  _v2g_copy_bytes(out->session_id, &buf[2], 8U);
  out->dc_ev_ready = buf[10];
  out->dc_ev_error_code = buf[11];
  out->ev_soc = buf[12];
  return 0;
}

static inline int v2g_exi_encode_cable_check_res(
    const v2g_cable_check_res_t *msg, uint8_t *out, uint32_t max_len) {
  if (!msg || !out || max_len < 14U) return -1;
  out[0] = V2G_EXI_HEADER_BYTE;
  out[1] = V2G_MSG_CABLE_CHECK_RES;
  _v2g_copy_bytes(&out[2], msg->session_id, 8U);
  out[10] = msg->response_code;
  out[11] = msg->evse_processing;
  out[12] = msg->evse_isolation_status;
  out[13] = msg->evse_status_code;
  return 14;
}

static inline int v2g_exi_decode_cable_check_res(
    const uint8_t *buf, uint32_t len, v2g_cable_check_res_t *out) {
  if (!buf || !out || len < 14U || buf[0] != V2G_EXI_HEADER_BYTE ||
      buf[1] != V2G_MSG_CABLE_CHECK_RES) {
    return -1;
  }
  _v2g_copy_bytes(out->session_id, &buf[2], 8U);
  out->response_code = buf[10];
  out->evse_processing = buf[11];
  out->evse_isolation_status = buf[12];
  out->evse_status_code = buf[13];
  return 0;
}

static inline int v2g_exi_encode_pre_charge_req(
    const v2g_pre_charge_req_t *msg, uint8_t *out, uint32_t max_len) {
  if (!msg || !out || max_len < 17U) return -1;
  out[0] = V2G_EXI_HEADER_BYTE;
  out[1] = V2G_MSG_PRE_CHARGE_REQ;
  _v2g_copy_bytes(&out[2], msg->session_id, 8U);
  out[10] = msg->dc_ev_ready;
  out[11] = msg->dc_ev_error_code;
  out[12] = msg->ev_soc;
  _v2g_put_u16_be(&out[13], msg->ev_target_voltage_v);
  _v2g_put_u16_be(&out[15], msg->ev_target_current_a);
  return 17;
}

static inline int v2g_exi_decode_pre_charge_req(
    const uint8_t *buf, uint32_t len, v2g_pre_charge_req_t *out) {
  if (!buf || !out || len < 17U || buf[0] != V2G_EXI_HEADER_BYTE ||
      buf[1] != V2G_MSG_PRE_CHARGE_REQ) {
    return -1;
  }
  _v2g_copy_bytes(out->session_id, &buf[2], 8U);
  out->dc_ev_ready = buf[10];
  out->dc_ev_error_code = buf[11];
  out->ev_soc = buf[12];
  out->ev_target_voltage_v = _v2g_get_u16_be(&buf[13]);
  out->ev_target_current_a = _v2g_get_u16_be(&buf[15]);
  return 0;
}

static inline int v2g_exi_encode_pre_charge_res(
    const v2g_pre_charge_res_t *msg, uint8_t *out, uint32_t max_len) {
  if (!msg || !out || max_len < 15U) return -1;
  out[0] = V2G_EXI_HEADER_BYTE;
  out[1] = V2G_MSG_PRE_CHARGE_RES;
  _v2g_copy_bytes(&out[2], msg->session_id, 8U);
  out[10] = msg->response_code;
  out[11] = msg->evse_isolation_status;
  out[12] = msg->evse_status_code;
  _v2g_put_u16_be(&out[13], msg->evse_present_voltage_v);
  return 15;
}

static inline int v2g_exi_decode_pre_charge_res(
    const uint8_t *buf, uint32_t len, v2g_pre_charge_res_t *out) {
  if (!buf || !out || len < 15U || buf[0] != V2G_EXI_HEADER_BYTE ||
      buf[1] != V2G_MSG_PRE_CHARGE_RES) {
    return -1;
  }
  _v2g_copy_bytes(out->session_id, &buf[2], 8U);
  out->response_code = buf[10];
  out->evse_isolation_status = buf[11];
  out->evse_status_code = buf[12];
  out->evse_present_voltage_v = _v2g_get_u16_be(&buf[13]);
  return 0;
}

static inline int v2g_exi_encode_power_delivery_req(
    const v2g_power_delivery_req_t *msg, uint8_t *out, uint32_t max_len) {
  if (!msg || !out || max_len < 14U) return -1;
  out[0] = V2G_EXI_HEADER_BYTE;
  out[1] = V2G_MSG_POWER_DELIVERY_REQ;
  _v2g_copy_bytes(&out[2], msg->session_id, 8U);
  out[10] = msg->charge_progress;
  out[11] = msg->dc_ev_ready;
  out[12] = msg->dc_ev_error_code;
  out[13] = msg->ev_soc;
  return 14;
}

static inline int v2g_exi_decode_power_delivery_req(
    const uint8_t *buf, uint32_t len, v2g_power_delivery_req_t *out) {
  if (!buf || !out || len < 14U || buf[0] != V2G_EXI_HEADER_BYTE ||
      buf[1] != V2G_MSG_POWER_DELIVERY_REQ) {
    return -1;
  }
  _v2g_copy_bytes(out->session_id, &buf[2], 8U);
  out->charge_progress = buf[10];
  out->dc_ev_ready = buf[11];
  out->dc_ev_error_code = buf[12];
  out->ev_soc = buf[13];
  return 0;
}

static inline int v2g_exi_encode_power_delivery_res(
    const v2g_power_delivery_res_t *msg, uint8_t *out, uint32_t max_len) {
  if (!msg || !out || max_len < 13U) return -1;
  out[0] = V2G_EXI_HEADER_BYTE;
  out[1] = V2G_MSG_POWER_DELIVERY_RES;
  _v2g_copy_bytes(&out[2], msg->session_id, 8U);
  out[10] = msg->response_code;
  out[11] = msg->evse_isolation_status;
  out[12] = msg->evse_status_code;
  return 13;
}

static inline int v2g_exi_decode_power_delivery_res(
    const uint8_t *buf, uint32_t len, v2g_power_delivery_res_t *out) {
  if (!buf || !out || len < 13U || buf[0] != V2G_EXI_HEADER_BYTE ||
      buf[1] != V2G_MSG_POWER_DELIVERY_RES) {
    return -1;
  }
  _v2g_copy_bytes(out->session_id, &buf[2], 8U);
  out->response_code = buf[10];
  out->evse_isolation_status = buf[11];
  out->evse_status_code = buf[12];
  return 0;
}

static inline int v2g_exi_encode_current_demand_req(
    const v2g_current_demand_req_t *msg, uint8_t *out, uint32_t max_len) {
  if (!msg || !out || max_len < 22U) return -1;
  out[0] = V2G_EXI_HEADER_BYTE;
  out[1] = V2G_MSG_CURRENT_DEMAND_REQ;
  _v2g_copy_bytes(&out[2], msg->session_id, 8U);
  out[10] = msg->dc_ev_ready;
  out[11] = msg->dc_ev_error_code;
  out[12] = msg->ev_soc;
  _v2g_put_u16_be(&out[13], msg->ev_target_voltage_v);
  _v2g_put_u16_be(&out[15], msg->ev_target_current_a);
  _v2g_put_u16_be(&out[17], msg->ev_max_voltage_limit_v);
  _v2g_put_u16_be(&out[19], msg->ev_max_current_limit_a);
  out[21] = msg->charging_complete;
  return 22;
}

static inline int v2g_exi_decode_current_demand_req(
    const uint8_t *buf, uint32_t len, v2g_current_demand_req_t *out) {
  if (!buf || !out || len < 22U || buf[0] != V2G_EXI_HEADER_BYTE ||
      buf[1] != V2G_MSG_CURRENT_DEMAND_REQ) {
    return -1;
  }
  _v2g_copy_bytes(out->session_id, &buf[2], 8U);
  out->dc_ev_ready = buf[10];
  out->dc_ev_error_code = buf[11];
  out->ev_soc = buf[12];
  out->ev_target_voltage_v = _v2g_get_u16_be(&buf[13]);
  out->ev_target_current_a = _v2g_get_u16_be(&buf[15]);
  out->ev_max_voltage_limit_v = _v2g_get_u16_be(&buf[17]);
  out->ev_max_current_limit_a = _v2g_get_u16_be(&buf[19]);
  out->charging_complete = buf[21];
  return 0;
}

static inline int v2g_exi_encode_current_demand_res(
    const v2g_current_demand_res_t *msg, uint8_t *out, uint32_t max_len) {
  if (!msg || !out || max_len < 20U) return -1;
  out[0] = V2G_EXI_HEADER_BYTE;
  out[1] = V2G_MSG_CURRENT_DEMAND_RES;
  _v2g_copy_bytes(&out[2], msg->session_id, 8U);
  out[10] = msg->response_code;
  out[11] = msg->evse_isolation_status;
  out[12] = msg->evse_status_code;
  _v2g_put_u16_be(&out[13], msg->evse_present_voltage_v);
  _v2g_put_u16_be(&out[15], msg->evse_present_current_a);
  out[17] = msg->evse_current_limit_achieved;
  out[18] = msg->evse_voltage_limit_achieved;
  out[19] = msg->evse_power_limit_achieved;
  return 20;
}

static inline int v2g_exi_decode_current_demand_res(
    const uint8_t *buf, uint32_t len, v2g_current_demand_res_t *out) {
  if (!buf || !out || len < 20U || buf[0] != V2G_EXI_HEADER_BYTE ||
      buf[1] != V2G_MSG_CURRENT_DEMAND_RES) {
    return -1;
  }
  _v2g_copy_bytes(out->session_id, &buf[2], 8U);
  out->response_code = buf[10];
  out->evse_isolation_status = buf[11];
  out->evse_status_code = buf[12];
  out->evse_present_voltage_v = _v2g_get_u16_be(&buf[13]);
  out->evse_present_current_a = _v2g_get_u16_be(&buf[15]);
  out->evse_current_limit_achieved = buf[17];
  out->evse_voltage_limit_achieved = buf[18];
  out->evse_power_limit_achieved = buf[19];
  return 0;
}

static inline int v2g_exi_encode_welding_detection_req(
    const v2g_welding_detection_req_t *msg, uint8_t *out, uint32_t max_len) {
  if (!msg || !out || max_len < 13U) return -1;
  out[0] = V2G_EXI_HEADER_BYTE;
  out[1] = V2G_MSG_WELDING_DETECTION_REQ;
  _v2g_copy_bytes(&out[2], msg->session_id, 8U);
  out[10] = msg->dc_ev_ready;
  out[11] = msg->dc_ev_error_code;
  out[12] = msg->ev_soc;
  return 13;
}

static inline int v2g_exi_decode_welding_detection_req(
    const uint8_t *buf, uint32_t len, v2g_welding_detection_req_t *out) {
  if (!buf || !out || len < 13U || buf[0] != V2G_EXI_HEADER_BYTE ||
      buf[1] != V2G_MSG_WELDING_DETECTION_REQ) {
    return -1;
  }
  _v2g_copy_bytes(out->session_id, &buf[2], 8U);
  out->dc_ev_ready = buf[10];
  out->dc_ev_error_code = buf[11];
  out->ev_soc = buf[12];
  return 0;
}

static inline int v2g_exi_encode_welding_detection_res(
    const v2g_welding_detection_res_t *msg, uint8_t *out, uint32_t max_len) {
  if (!msg || !out || max_len < 15U) return -1;
  out[0] = V2G_EXI_HEADER_BYTE;
  out[1] = V2G_MSG_WELDING_DETECTION_RES;
  _v2g_copy_bytes(&out[2], msg->session_id, 8U);
  out[10] = msg->response_code;
  out[11] = msg->evse_isolation_status;
  out[12] = msg->evse_status_code;
  _v2g_put_u16_be(&out[13], msg->evse_present_voltage_v);
  return 15;
}

static inline int v2g_exi_decode_welding_detection_res(
    const uint8_t *buf, uint32_t len, v2g_welding_detection_res_t *out) {
  if (!buf || !out || len < 15U || buf[0] != V2G_EXI_HEADER_BYTE ||
      buf[1] != V2G_MSG_WELDING_DETECTION_RES) {
    return -1;
  }
  _v2g_copy_bytes(out->session_id, &buf[2], 8U);
  out->response_code = buf[10];
  out->evse_isolation_status = buf[11];
  out->evse_status_code = buf[12];
  out->evse_present_voltage_v = _v2g_get_u16_be(&buf[13]);
  return 0;
}

static inline int v2g_exi_encode_session_stop_req(
    const v2g_session_stop_req_t *msg, uint8_t *out, uint32_t max_len) {
  if (!msg || !out || max_len < 11U) return -1;
  out[0] = V2G_EXI_HEADER_BYTE;
  out[1] = V2G_MSG_SESSION_STOP_REQ;
  _v2g_copy_bytes(&out[2], msg->session_id, 8U);
  out[10] = msg->charging_session;
  return 11;
}

static inline int v2g_exi_decode_session_stop_req(
    const uint8_t *buf, uint32_t len, v2g_session_stop_req_t *out) {
  if (!buf || !out || len < 11U || buf[0] != V2G_EXI_HEADER_BYTE ||
      buf[1] != V2G_MSG_SESSION_STOP_REQ) {
    return -1;
  }
  _v2g_copy_bytes(out->session_id, &buf[2], 8U);
  out->charging_session = buf[10];
  return 0;
}

static inline int v2g_exi_encode_session_stop_res(
    const v2g_session_stop_res_t *msg, uint8_t *out, uint32_t max_len) {
  if (!msg || !out || max_len < 11U) return -1;
  out[0] = V2G_EXI_HEADER_BYTE;
  out[1] = V2G_MSG_SESSION_STOP_RES;
  _v2g_copy_bytes(&out[2], msg->session_id, 8U);
  out[10] = msg->response_code;
  return 11;
}

static inline int v2g_exi_decode_session_stop_res(
    const uint8_t *buf, uint32_t len, v2g_session_stop_res_t *out) {
  if (!buf || !out || len < 11U || buf[0] != V2G_EXI_HEADER_BYTE ||
      buf[1] != V2G_MSG_SESSION_STOP_RES) {
    return -1;
  }
  _v2g_copy_bytes(out->session_id, &buf[2], 8U);
  out->response_code = buf[10];
  return 0;
}

#endif
`;

export function hasCh2ContractStage(stageId?: string): boolean {
  return hasOverlayTier(stageId, 'ch2_contract');
}

export const CH7_V2G_OVERLAY_FILES: Record<string, string> = {
  'system/include/v2g_exi.h': V2G_EXI_H,
};

export function getSystemOverlayFilesForStage(stageId?: string): Record<string, string> {
  const tierRank = OVERLAY_TIER_RANK[getStagePolicy(stageId).overlayTier];
  if (tierRank === 0) {
    return SYSTEM_OVERLAY_FILES;
  }
  return {
    ...SYSTEM_OVERLAY_FILES,
    ...(tierRank >= OVERLAY_TIER_RANK.ch1_contract ? BUILD_STAGE_2_OVERLAY_FILES : {}),
    ...(tierRank >= OVERLAY_TIER_RANK.ch2_contract ? CH2_OVERLAY_FILES : {}),
    ...(tierRank >= OVERLAY_TIER_RANK.ch7_v2g ? CH7_V2G_OVERLAY_FILES : {}),
  };
}

const PUBLIC_SYSTEM_HEADER_PREFIX = 'system/include/';

/**
 * Returns true only for public system headers (`system/include/*.h`),
 * excluding internal verification harnesses (`verify_*`), startup assembly, and linker scripts.
 */
export function isPublicSystemHeaderPath(filePath: string): boolean {
  if (!filePath.startsWith(PUBLIC_SYSTEM_HEADER_PREFIX) || !filePath.endsWith('.h')) {
    return false;
  }
  const fileName = filePath.slice(PUBLIC_SYSTEM_HEADER_PREFIX.length);
  if (!fileName || fileName.includes('/') || fileName.includes('..') || fileName.startsWith('verify_')) {
    return false;
  }
  return true;
}

/**
 * Returns only public system headers (`system/include/*.h`) available at the given stage.
 */
export function getPublicSystemHeadersForStage(stageId?: string): Record<string, string> {
  const overlay = getSystemOverlayFilesForStage(stageId);
  const headers: Record<string, string> = {};
  for (const [filePath, content] of Object.entries(overlay)) {
    if (isPublicSystemHeaderPath(filePath)) {
      headers[filePath] = content;
    }
  }
  return headers;
}

export interface ResolvedEditorFile {
  content: string | null;
  isPublicSystemHeader: boolean;
}

/**
 * Resolves editor file content and read-only public-system-header status from
 * either the stage's public system headers or player VFS files.
 */
export function resolveEditorFile(
  filePath: string,
  playerFiles: readonly { path: string; content: string }[],
  publicSystemHeaders: Record<string, string>,
): ResolvedEditorFile {
  if (isPublicSystemHeaderPath(filePath)) {
    return {
      content: publicSystemHeaders[filePath] ?? null,
      isPublicSystemHeader: true,
    };
  }
  return {
    content: playerFiles.find((f) => f.path === filePath)?.content ?? null,
    isPublicSystemHeader: false,
  };
}
