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
export const IRQ_NUM_CAN0 = 3;
export const IRQ_NUM_PLC0 = 4;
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

export const CAN0_BASE = 0x40008000;
export const CAN0_CR_OFFSET = 0x00;
export const CAN0_SR_OFFSET = 0x04;
export const CAN0_IER_OFFSET = 0x08;
export const CAN0_ISR_OFFSET = 0x0c;
export const CAN0_BTIM_OFFSET = 0x10;
export const CAN0_FILT0_ID_OFFSET = 0x14;
export const CAN0_FILT0_MASK_OFFSET = 0x18;
export const CAN0_FILT1_ID_OFFSET = 0x1c;
export const CAN0_FILT1_MASK_OFFSET = 0x20;
export const CAN0_FILT2_ID_OFFSET = 0x24;
export const CAN0_FILT2_MASK_OFFSET = 0x28;
export const CAN0_FILT3_ID_OFFSET = 0x2c;
export const CAN0_FILT3_MASK_OFFSET = 0x30;
export const CAN0_TX_ID_OFFSET = 0x40;
export const CAN0_TX_DLC_OFFSET = 0x44;
export const CAN0_TX_DATA_OFFSET = 0x48;
export const CAN0_RX_ID_OFFSET = 0x90;
export const CAN0_RX_DLC_OFFSET = 0x94;
export const CAN0_RX_DATA_OFFSET = 0x98;

export const CAN0_CR_EN = 1 << 0;
export const CAN0_CR_FDF = 1 << 1;
export const CAN0_CR_BRS = 1 << 2;
export const CAN0_CR_LOOPBACK = 1 << 3;

export const CAN0_SR_RXNE = 1 << 0;
export const CAN0_SR_TX_EMPTY = 1 << 1;
export const CAN0_SR_BUS_OFF = 1 << 2;
export const CAN0_SR_TX_FULL = 1 << 3;
export const CAN0_SR_ERR_CNT_SHIFT = 16;
export const CAN0_SR_ERR_CNT_MASK = 0xff << CAN0_SR_ERR_CNT_SHIFT;

export const CAN0_IER_RXIE = 1 << 0;
export const CAN0_IER_TXIE = 1 << 1;
export const CAN0_IER_ERRIE = 1 << 2;

export const CAN0_ISR_RXIF = 1 << 0;
export const CAN0_ISR_TXIF = 1 << 1;
export const CAN0_ISR_ERRIF = 1 << 2;

export const CAN0_DLC_MASK = 0x0f;
export const CAN0_DLC_FDF = 1 << 4;
export const CAN0_DLC_BRS = 1 << 5;
export const CAN0_FILT_EN = 1 << 31;

export const CAN0_TX_FIFO_CAPACITY = 4;
export const CAN0_RX_FIFO_CAPACITY = 8;
export const CAN0_TX_FRAME_CYCLES = 500;

export const PLC0_BASE = 0x40009000;
export const PLC0_CR_OFFSET = 0x00;
export const PLC0_SR_OFFSET = 0x04;
export const PLC0_IER_OFFSET = 0x08;
export const PLC0_ISR_OFFSET = 0x0c;
export const PLC0_MAC_LO_OFFSET = 0x10;
export const PLC0_MAC_HI_OFFSET = 0x14;
export const PLC0_TX_LEN_OFFSET = 0x18;
export const PLC0_TX_FIFO_OFFSET = 0x1c;
export const PLC0_RX_LEN_OFFSET = 0x20;
export const PLC0_RX_FIFO_OFFSET = 0x24;
export const PLC0_NMK0_OFFSET = 0x28;
export const PLC0_NMK1_OFFSET = 0x2c;
export const PLC0_NMK2_OFFSET = 0x30;
export const PLC0_NMK3_OFFSET = 0x34;
export const PLC0_NID0_OFFSET = 0x38;
export const PLC0_NID1_OFFSET = 0x3c;
export const PLC0_TCP_CMD_OFFSET = 0x40;
export const PLC0_TCP_PEER_IP0_OFFSET = 0x44;
export const PLC0_TCP_PEER_IP1_OFFSET = 0x48;
export const PLC0_TCP_PEER_IP2_OFFSET = 0x4c;
export const PLC0_TCP_PEER_IP3_OFFSET = 0x50;
export const PLC0_TCP_PEER_PORT_OFFSET = 0x54;
export const PLC0_TCP_TX_LEN_OFFSET = 0x58;
export const PLC0_TCP_TX_FIFO_OFFSET = 0x5c;
export const PLC0_TCP_RX_LEN_OFFSET = 0x60;
export const PLC0_TCP_RX_FIFO_OFFSET = 0x64;

export const PLC0_TCP_CMD_NONE = 0;
export const PLC0_TCP_CMD_CONNECT = 1;
export const PLC0_TCP_CMD_SEND = 2;
export const PLC0_TCP_CMD_CLOSE = 3;

export const PLC0_MAX_TCP_LEN = 1460;

export const PLC0_CR_EN = 1 << 0;
export const PLC0_CR_LOOPBACK = 1 << 1;

export const PLC0_SR_L2_RXNE = 1 << 0;
export const PLC0_SR_LINK_UP = 1 << 1;
export const PLC0_SR_TCP_CONN = 1 << 2;
export const PLC0_SR_TCP_RXNE = 1 << 3;
export const PLC0_SR_L2_TX_EMPTY = 1 << 4;
export const PLC0_SR_L2_TX_FULL = 1 << 5;

export const PLC0_IER_L2_RXIE = 1 << 0;
export const PLC0_IER_L2_TXIE = 1 << 1;
export const PLC0_IER_LINK_IE = 1 << 2;

export const PLC0_ISR_L2_RXIF = 1 << 0;
export const PLC0_ISR_L2_TXIF = 1 << 1;
export const PLC0_ISR_LINK_IF = 1 << 2;

export const PLC0_MIN_FRAME_LEN = 60;
export const PLC0_MAX_FRAME_LEN = 1518;
export const PLC0_TX_FIFO_CAPACITY = 4;
export const PLC0_RX_FIFO_CAPACITY = 8;
export const PLC0_TX_FRAME_CYCLES = 500;
export const PLC0_DEFAULT_MAC_LO = 0x00000001;
export const PLC0_DEFAULT_MAC_HI = 0x000002cc;
