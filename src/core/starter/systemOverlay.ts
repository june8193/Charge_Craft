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

function buildCrt0Assembly(
  entrySymbol: string,
  targetCall: string,
  extraAfterCall = '',
  extraFunctions = '',
): string {
  return `.section .text.startup, "ax", @progbits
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

  call ${targetCall}
${extraAfterCall}
5:
  ebreak
  j 5b
.size ${entrySymbol}, . - ${entrySymbol}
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
`,
);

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

  /* Scenario 2: STATUS_LED (Pin 1) ON without clobbering adjacent bits */
  GPIO_OUT = 0x00005A08u;
  gpio_set_status_led(true);
  assert_eq(2u, 0x00005A0Au, GPIO_OUT);

  /* Scenario 3: STATUS_LED (Pin 1) OFF without clobbering adjacent bits */
  GPIO_OUT = 0x00005A0Fu;
  gpio_set_status_led(false);
  assert_eq(3u, 0x00005A0Du, GPIO_OUT);

  /* Scenario 4: FAULT_LED (Pin 2) ON without clobbering adjacent bits */
  GPIO_OUT = 0x00003C03u;
  gpio_set_fault_led(true);
  assert_eq(4u, 0x00003C07u, GPIO_OUT);

  /* Scenario 5: FAULT_LED (Pin 2) OFF without clobbering adjacent bits */
  GPIO_OUT = 0x00003C07u;
  gpio_set_fault_led(false);
  assert_eq(5u, 0x00003C03u, GPIO_OUT);

  /* Scenario 6: CONTACTOR_COIL (Pin 0) ON without clobbering adjacent bits */
  GPIO_OUT = 0x00007E06u;
  gpio_set_contactor_coil(true);
  assert_eq(6u, 0x00007E07u, GPIO_OUT);

  /* Scenario 7: CONTACTOR_COIL (Pin 0) OFF without clobbering adjacent bits */
  GPIO_OUT = 0x00007E07u;
  gpio_set_contactor_coil(false);
  assert_eq(7u, 0x00007E06u, GPIO_OUT);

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

  /* Scenario 2: AUX HIGH (1) while output pins are LOW */
  GPIO_OUT = 0x00000000u;
  __verify_set_aux(1u);
  assert_bool(2u, true, gpio_read_aux());

  /* Scenario 3: AUX HIGH (1) while output pins 0..2 are HIGH */
  GPIO_OUT = 0x00000007u;
  __verify_set_aux(1u);
  assert_bool(3u, true, gpio_read_aux());

  /* Scenario 4: Real-time LOW <-> HIGH toggle tracking without stale caching */
  __verify_set_aux(0u);
  assert_bool(4u, false, gpio_read_aux());
  __verify_set_aux(1u);
  assert_bool(4u, true, gpio_read_aux());
  __verify_set_aux(0u);
  assert_bool(4u, false, gpio_read_aux());

  __verify_report(0u, 4u, 0u, 0u);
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
  'system/crt0.s': CRT0_S,
  'system/crt0_verify.s': CRT0_VERIFY_S,
  'system/verify_contract_1_1.h': VERIFY_CONTRACT_1_1_H,
  'system/verify_harness_1_1.c': VERIFY_HARNESS_1_1_C,
  'system/verify_contract_1_2.h': VERIFY_CONTRACT_1_2_H,
  'system/verify_harness_1_2.c': VERIFY_HARNESS_1_2_C,
  'system/linker.ld': LINKER_LD,
};
