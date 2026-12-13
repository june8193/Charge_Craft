export const CPU_CLOCK_HZ = 10_000_000;
export const CYCLES_PER_MS = CPU_CLOCK_HZ / 1000;

export const FLASH_BASE = 0x08000000;
export const FLASH_SIZE = 256 * 1024;
export const FLASH_END = FLASH_BASE + FLASH_SIZE;

export const SRAM_BASE = 0x20000000;
export const SRAM_SIZE = 64 * 1024;
export const SRAM_END = SRAM_BASE + SRAM_SIZE;

export const MMIO_BASE = 0x40000000;
export const MMIO_SIZE = 64 * 1024;
export const MMIO_END = MMIO_BASE + MMIO_SIZE;

export const SYS_BASE = 0x40000000;
export const SYS_RST_SR_OFFSET = 0x00;
export const SYS_CYCLE_LO_OFFSET = 0x04;
export const SYS_CYCLE_HI_OFFSET = 0x08;
export const SYS_RST_SR_POR = 1 << 0;
export const SYS_RST_SR_WDT = 1 << 1;

export const GPIO_BASE = 0x40001000;
export const GPIO_DIR_OFFSET = 0x00;
export const GPIO_OUT_OFFSET = 0x04;
export const GPIO_IN_OFFSET = 0x08;
export const GPIO_BSRR_OFFSET = 0x0c;

export const UART0_BASE = 0x40002000;
export const UART0_SR_OFFSET = 0x00;
export const UART0_TXDR_OFFSET = 0x04;
export const UART0_TX_BUSY_CYCLES = 100;

export const ADC0_BASE = 0x40003000;
export const ADC0_CR_OFFSET = 0x00;
export const ADC0_SR_OFFSET = 0x04;
export const ADC0_DR_OFFSET = 0x08;
export const ADC0_CONVERSION_CYCLES = 50;
export const ADC0_CH_CP = 0;
export const ADC0_CH_PP = 1;
export const ADC0_CH_CURRENT = 2;
export const ADC0_CH_TEMP = 3;
export const DEFAULT_CURRENT_MA = 0;
export const DEFAULT_TEMP_C = 25;
export const ADC0_CR_START = 1 << 4;
export const ADC0_CR_EOCIE = 1 << 5;
export const ADC0_CR_TRIG_SRC_SHIFT = 6;
export const ADC0_CR_TRIG_SRC_MASK = 0x3 << ADC0_CR_TRIG_SRC_SHIFT;
export const ADC0_CR_TRIG_SRC_SW = 0 << ADC0_CR_TRIG_SRC_SHIFT;
export const ADC0_CR_TRIG_SRC_TIM0_TRGO = 1 << ADC0_CR_TRIG_SRC_SHIFT;
export const DEFAULT_CP_VOLTAGE_MV = 12000;
export const DEFAULT_PP_VOLTAGE_MV = 3300;

export const IRQ_CTRL_BASE = 0x40004000;
export const IRQ_CTRL_IER_OFFSET = 0x00;
export const IRQ_CTRL_IPR_OFFSET = 0x04;
export const IRQ_CTRL_PRIO0_OFFSET = 0x08;
export const IRQ_CTRL_GIE_OFFSET = 0x0c;
export const IRQ_NUM_TIM0 = 0;
export const IRQ_NUM_ADC0 = 1;
export const IRQ_NUM_EXTI = 2;
export const IRQ_COUNT = 8;

export const EXTI_BASE = 0x40006000;
export const EXTI_CR_OFFSET = 0x00;
export const EXTI_SR_OFFSET = 0x04;
export const EXTI_IER_OFFSET = 0x08;
export const EXTI_CR_EN = 1 << 0;
export const EXTI_CR_RISING = 1 << 1;
export const EXTI_CR_FALLING = 1 << 2;
export const EXTI_SR_RCD = 1 << 0;
export const EXTI_IER_RCD = 1 << 0;

export const WDT_BASE = 0x40007000;
export const WDT_KR_OFFSET = 0x00;
export const WDT_PR_OFFSET = 0x04;
export const WDT_RLR_OFFSET = 0x08;
export const WDT_SR_OFFSET = 0x0c;
export const WDT_KR_UNLOCK = 0x5555;
export const WDT_KR_KICK = 0xaaaa;
export const WDT_KR_ENABLE = 0xcccc;
export const WDT_SR_EN = 1 << 0;
export const WDT_SR_UNLOCKED = 1 << 1;

export const TIM0_BASE = 0x40005000;
export const TIM0_CR_OFFSET = 0x00;
export const TIM0_PSC_OFFSET = 0x04;
export const TIM0_ARR_OFFSET = 0x08;
export const TIM0_CCR_OFFSET = 0x0c;
export const TIM0_SR_OFFSET = 0x10;
export const TIM0_IER_OFFSET = 0x14;
export const TIM0_CNT_OFFSET = 0x18;
export const TIM0_IC_PERIOD_OFFSET = 0x1c;
export const TIM0_IC_HIGH_OFFSET = 0x20;
export const TIM0_IC_SR_OFFSET = 0x24;

export const TIM0_CR_EN = 1 << 0;
export const TIM0_CR_PWM_EN = 1 << 1;
export const TIM0_CR_TRGO_SHIFT = 2;
export const TIM0_CR_TRGO_MASK = 0x3 << TIM0_CR_TRGO_SHIFT;
export const TIM0_CR_TRGO_DISABLED = 0 << TIM0_CR_TRGO_SHIFT;
export const TIM0_CR_TRGO_UPDATE = 1 << TIM0_CR_TRGO_SHIFT;
export const TIM0_CR_TRGO_COMPARE = 2 << TIM0_CR_TRGO_SHIFT;
export const TIM0_CR_TRGO_BOTH = 3 << TIM0_CR_TRGO_SHIFT;
export const TIM0_CR_DC_LOW = 1 << 4;
export const TIM0_SR_UIF = 1 << 0;
export const TIM0_SR_CCIF = 1 << 1;
export const TIM0_IER_UIE = 1 << 0;
export const TIM0_IER_CCIE = 1 << 1;
export const TIM0_IC_SR_CAP_FLAG = 1 << 0;

export const CP_LOW_VOLTAGE_MV = -12000;
export const CP_SETTLING_CYCLES = 50;

export const PERIPHERAL_WINDOW_SIZE = 0x100;

export const PIN_CONTACTOR_COIL = 0;
export const PIN_S2_SWITCH = 0;
export const PIN_STATUS_LED = 1;
export const PIN_FAULT_LED = 2;
export const PIN_INLET_LOCK_CMD = 3;
export const PIN_CONTACTOR_AUX = 8;
export const PIN_INLET_LOCK_FB = 8;
export const CONTACTOR_DELAY_CYCLES = 200_000;
export const INLET_LOCK_DELAY_CYCLES = 200_000;
