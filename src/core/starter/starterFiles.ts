export const STAGE_1_1_STARTER_MAIN_C = `#include <stdint.h>
#include <stdbool.h>

// Virtual MCU MMIO Base Addresses (Stage 1-1: GPIO)
// Refer to Datasheet -> Virtual MCU Datasheet for register offsets.

void gpio_init_outputs(void) {
  // TODO: Configure Pin 0 (CONTACTOR_COIL), Pin 1 (STATUS_LED), Pin 2 (FAULT_LED) as outputs
}

void gpio_set_status_led(bool on) {
  (void)on;
  // TODO: Set or clear Pin 1 without clobbering adjacent bits
}

void gpio_set_fault_led(bool on) {
  (void)on;
  // TODO: Set or clear Pin 2 without clobbering adjacent bits
}

void gpio_set_contactor_coil(bool on) {
  (void)on;
  // TODO: Set or clear Pin 0 without clobbering adjacent bits
}

int main(void) {
  gpio_init_outputs();
  while (1) {
    gpio_set_status_led(true);
  }
  return 0;
}
`;

export const STARTER_FILES: Record<string, string> = {
  'src/main.c': STAGE_1_1_STARTER_MAIN_C,
};

export const SYSTEM_OVERLAY_FILES: Record<string, string> = {
  'system/crt0.s': '/* Read-only Freestanding CRT0 stub (RV32IM) */\n',
  'system/linker.ld': '/* Read-only Flash 256K / SRAM 64K linker script */\n',
};
