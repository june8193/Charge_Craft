import {
  ADC0_BASE,
  ADC0_CR_OFFSET,
  ADC0_DR_OFFSET,
  ADC0_SR_OFFSET,
  CAN0_BASE,
  CAN0_BTIM_OFFSET,
  CAN0_CR_OFFSET,
  CAN0_FILT0_ID_OFFSET,
  CAN0_FILT0_MASK_OFFSET,
  CAN0_FILT1_ID_OFFSET,
  CAN0_FILT1_MASK_OFFSET,
  CAN0_FILT2_ID_OFFSET,
  CAN0_FILT2_MASK_OFFSET,
  CAN0_FILT3_ID_OFFSET,
  CAN0_FILT3_MASK_OFFSET,
  CAN0_IER_OFFSET,
  CAN0_ISR_OFFSET,
  CAN0_RX_DLC_OFFSET,
  CAN0_RX_ID_OFFSET,
  CAN0_SR_OFFSET,
  CAN0_SR_TX_EMPTY,
  CAN0_TX_DLC_OFFSET,
  CAN0_TX_ID_OFFSET,
  EXTI_BASE,
  EXTI_CR_OFFSET,
  EXTI_IER_OFFSET,
  EXTI_SR_OFFSET,
  GPIO_BASE,
  GPIO_BSRR_OFFSET,
  GPIO_DIR_OFFSET,
  GPIO_IN_OFFSET,
  GPIO_OUT_OFFSET,
  IRQ_CTRL_BASE,
  IRQ_CTRL_GIE_OFFSET,
  IRQ_CTRL_IER_OFFSET,
  IRQ_CTRL_IPR_OFFSET,
  IRQ_CTRL_PRIO0_OFFSET,
  PLC0_BASE,
  PLC0_CR_OFFSET,
  PLC0_DEFAULT_MAC_HI,
  PLC0_DEFAULT_MAC_LO,
  PLC0_IER_OFFSET,
  PLC0_ISR_OFFSET,
  PLC0_MAC_HI_OFFSET,
  PLC0_MAC_LO_OFFSET,
  PLC0_NID0_OFFSET,
  PLC0_NID1_OFFSET,
  PLC0_NMK0_OFFSET,
  PLC0_NMK1_OFFSET,
  PLC0_NMK2_OFFSET,
  PLC0_NMK3_OFFSET,
  PLC0_RX_FIFO_OFFSET,
  PLC0_RX_LEN_OFFSET,
  PLC0_SR_L2_TX_EMPTY,
  PLC0_SR_OFFSET,
  PLC0_TCP_CMD_OFFSET,
  PLC0_TCP_PEER_IP0_OFFSET,
  PLC0_TCP_PEER_IP1_OFFSET,
  PLC0_TCP_PEER_IP2_OFFSET,
  PLC0_TCP_PEER_IP3_OFFSET,
  PLC0_TCP_PEER_PORT_OFFSET,
  PLC0_TCP_RX_FIFO_OFFSET,
  PLC0_TCP_RX_LEN_OFFSET,
  PLC0_TCP_TX_FIFO_OFFSET,
  PLC0_TCP_TX_LEN_OFFSET,
  PLC0_TX_FIFO_OFFSET,
  PLC0_TX_LEN_OFFSET,
  SYS_BASE,
  SYS_CYCLE_HI_OFFSET,
  SYS_CYCLE_LO_OFFSET,
  SYS_RST_SR_OFFSET,
  SYS_RST_SR_POR,
  TIM0_ARR_OFFSET,
  TIM0_BASE,
  TIM0_CCR_OFFSET,
  TIM0_CNT_OFFSET,
  TIM0_CR_OFFSET,
  TIM0_IC_HIGH_OFFSET,
  TIM0_IC_PERIOD_OFFSET,
  TIM0_IC_SR_OFFSET,
  TIM0_IER_OFFSET,
  TIM0_PSC_OFFSET,
  TIM0_SR_OFFSET,
  UART0_BASE,
  UART0_SR_OFFSET,
  UART0_TXDR_OFFSET,
  WDT_BASE,
  WDT_KR_OFFSET,
  WDT_PR_OFFSET,
  WDT_RLR_OFFSET,
  WDT_SR_OFFSET,
} from './MemoryMap';

export type MmioPeripheralId =
  | 'SYS'
  | 'GPIO'
  | 'UART0'
  | 'ADC0'
  | 'IRQ_CTRL'
  | 'TIM0'
  | 'EXTI'
  | 'WDT'
  | 'CAN0'
  | 'PLC0';

export type MmioAccessMode = 'R' | 'W' | 'RW' | 'R/W1C';

export interface MmioBitfieldDescriptor {
  readonly bits: string;
  readonly name: string;
  readonly resetValue: string;
  readonly access?: MmioAccessMode;
}

interface RawMmioRegisterSpec {
  readonly id: string;
  readonly peripheral: MmioPeripheralId;
  readonly name: string;
  readonly baseAddress: number;
  readonly offset: number;
  readonly access: MmioAccessMode;
  readonly resetValue: number;
  readonly bitfields: readonly MmioBitfieldDescriptor[];
}

/**
 * Declarative catalog of all scalar public MMIO registers across Ch 0-8 peripherals.
 * Multi-word payload buffer windows (CAN0_TX_DATA[0..15] at +0x48 and
 * CAN0_RX_DATA[0..15] at +0x98) are intentionally excluded because they are
 * 64-byte FIFO data windows rather than scalar snapshot registers.
 */
const RAW_MMIO_REGISTER_SPECS = [
  // SYS (0x4000_0000)
  {
    id: 'SYS_RST_SR',
    peripheral: 'SYS',
    name: 'RST_SR',
    baseAddress: SYS_BASE,
    offset: SYS_RST_SR_OFFSET,
    access: 'R/W1C',
    resetValue: SYS_RST_SR_POR,
    bitfields: [
      { bits: '1', name: 'WDT_FLAG', resetValue: '0' },
      { bits: '0', name: 'POR_FLAG', resetValue: '1' },
    ],
  },
  {
    id: 'SYS_CYCLE_LO',
    peripheral: 'SYS',
    name: 'CYCLE_LO',
    baseAddress: SYS_BASE,
    offset: SYS_CYCLE_LO_OFFSET,
    access: 'R',
    resetValue: 0,
    bitfields: [{ bits: '31:0', name: 'CYCLE_LO', resetValue: '0' }],
  },
  {
    id: 'SYS_CYCLE_HI',
    peripheral: 'SYS',
    name: 'CYCLE_HI',
    baseAddress: SYS_BASE,
    offset: SYS_CYCLE_HI_OFFSET,
    access: 'R',
    resetValue: 0,
    bitfields: [{ bits: '31:0', name: 'CYCLE_HI', resetValue: '0' }],
  },

  // GPIO (0x4000_1000)
  {
    id: 'GPIO_DIR',
    peripheral: 'GPIO',
    name: 'DIR',
    baseAddress: GPIO_BASE,
    offset: GPIO_DIR_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [
      { bits: '15:9', name: 'P15_9', resetValue: '0' },
      { bits: '8', name: 'P8', resetValue: '0' },
      { bits: '7:3', name: 'P7_3', resetValue: '0' },
      { bits: '2', name: 'P2', resetValue: '0' },
      { bits: '1', name: 'P1', resetValue: '0' },
      { bits: '0', name: 'P0', resetValue: '0' },
    ],
  },
  {
    id: 'GPIO_OUT',
    peripheral: 'GPIO',
    name: 'OUT',
    baseAddress: GPIO_BASE,
    offset: GPIO_OUT_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [
      { bits: '15:3', name: 'P15_3', resetValue: '0' },
      { bits: '2', name: 'P2', resetValue: '0' },
      { bits: '1', name: 'P1', resetValue: '0' },
      { bits: '0', name: 'P0', resetValue: '0' },
    ],
  },
  {
    id: 'GPIO_IN',
    peripheral: 'GPIO',
    name: 'IN',
    baseAddress: GPIO_BASE,
    offset: GPIO_IN_OFFSET,
    access: 'R',
    resetValue: 0,
    bitfields: [
      { bits: '15:9', name: 'P15_9', resetValue: '0' },
      { bits: '8', name: 'P8', resetValue: '0' },
      { bits: '7:3', name: 'P7_3', resetValue: '0' },
      { bits: '2', name: 'P2', resetValue: '0' },
      { bits: '1', name: 'P1', resetValue: '0' },
      { bits: '0', name: 'P0', resetValue: '0' },
    ],
  },
  {
    id: 'GPIO_BSRR',
    peripheral: 'GPIO',
    name: 'BSRR',
    baseAddress: GPIO_BASE,
    offset: GPIO_BSRR_OFFSET,
    access: 'W',
    resetValue: 0,
    bitfields: [
      { bits: '31:16', name: 'BR', resetValue: '0' },
      { bits: '15:0', name: 'BS', resetValue: '0' },
    ],
  },

  // UART0 (0x4000_2000)
  {
    id: 'UART0_SR',
    peripheral: 'UART0',
    name: 'SR',
    baseAddress: UART0_BASE,
    offset: UART0_SR_OFFSET,
    access: 'R',
    resetValue: 1,
    bitfields: [{ bits: '0', name: 'TX_READY', resetValue: '1' }],
  },
  {
    id: 'UART0_TXDR',
    peripheral: 'UART0',
    name: 'TXDR',
    baseAddress: UART0_BASE,
    offset: UART0_TXDR_OFFSET,
    access: 'W',
    resetValue: 0,
    bitfields: [{ bits: '7:0', name: 'DATA', resetValue: '0' }],
  },

  // ADC0 (0x4000_3000)
  {
    id: 'ADC0_CR',
    peripheral: 'ADC0',
    name: 'CR',
    baseAddress: ADC0_BASE,
    offset: ADC0_CR_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [
      { bits: '7:6', name: 'TRIG_SRC', resetValue: '0' },
      { bits: '5', name: 'EOCIE', resetValue: '0' },
      { bits: '4', name: 'START', resetValue: '0', access: 'W' },
      { bits: '3:0', name: 'CH_SEL', resetValue: '0' },
    ],
  },
  {
    id: 'ADC0_SR',
    peripheral: 'ADC0',
    name: 'SR',
    baseAddress: ADC0_BASE,
    offset: ADC0_SR_OFFSET,
    access: 'R',
    resetValue: 0,
    bitfields: [{ bits: '0', name: 'EOC', resetValue: '0' }],
  },
  {
    id: 'ADC0_DR',
    peripheral: 'ADC0',
    name: 'DR',
    baseAddress: ADC0_BASE,
    offset: ADC0_DR_OFFSET,
    access: 'R',
    resetValue: 0,
    bitfields: [{ bits: '11:0', name: 'DATA', resetValue: '0' }],
  },

  // IRQ_CTRL (0x4000_4000)
  {
    id: 'IRQ_CTRL_IER',
    peripheral: 'IRQ_CTRL',
    name: 'IER',
    baseAddress: IRQ_CTRL_BASE,
    offset: IRQ_CTRL_IER_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [
      { bits: '4', name: 'PLC0', resetValue: '0' },
      { bits: '3', name: 'CAN0', resetValue: '0' },
      { bits: '2', name: 'EXTI', resetValue: '0' },
      { bits: '1', name: 'ADC0', resetValue: '0' },
      { bits: '0', name: 'TIM0', resetValue: '0' },
    ],
  },
  {
    id: 'IRQ_CTRL_IPR',
    peripheral: 'IRQ_CTRL',
    name: 'IPR',
    baseAddress: IRQ_CTRL_BASE,
    offset: IRQ_CTRL_IPR_OFFSET,
    access: 'R/W1C',
    resetValue: 0,
    bitfields: [
      { bits: '4', name: 'PLC0', resetValue: '0' },
      { bits: '3', name: 'CAN0', resetValue: '0' },
      { bits: '2', name: 'EXTI', resetValue: '0' },
      { bits: '1', name: 'ADC0', resetValue: '0' },
      { bits: '0', name: 'TIM0', resetValue: '0' },
    ],
  },
  {
    id: 'IRQ_CTRL_PRIO0',
    peripheral: 'IRQ_CTRL',
    name: 'PRIO0',
    baseAddress: IRQ_CTRL_BASE,
    offset: IRQ_CTRL_PRIO0_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [
      { bits: '19:16', name: 'PLC0', resetValue: '0' },
      { bits: '15:12', name: 'CAN0', resetValue: '0' },
      { bits: '11:8', name: 'EXTI', resetValue: '0' },
      { bits: '7:4', name: 'ADC0', resetValue: '0' },
      { bits: '3:0', name: 'TIM0', resetValue: '0' },
    ],
  },
  {
    id: 'IRQ_CTRL_GIE',
    peripheral: 'IRQ_CTRL',
    name: 'GIE',
    baseAddress: IRQ_CTRL_BASE,
    offset: IRQ_CTRL_GIE_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [{ bits: '0', name: 'GIE', resetValue: '0' }],
  },

  // TIM0 (0x4000_5000)
  {
    id: 'TIM0_CR',
    peripheral: 'TIM0',
    name: 'CR',
    baseAddress: TIM0_BASE,
    offset: TIM0_CR_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [
      { bits: '4', name: 'DC_LOW', resetValue: '0' },
      { bits: '3:2', name: 'TRGO_MODE', resetValue: '0' },
      { bits: '1', name: 'PWM_EN', resetValue: '0' },
      { bits: '0', name: 'EN', resetValue: '0' },
    ],
  },
  {
    id: 'TIM0_PSC',
    peripheral: 'TIM0',
    name: 'PSC',
    baseAddress: TIM0_BASE,
    offset: TIM0_PSC_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [{ bits: '15:0', name: 'PSC', resetValue: '0' }],
  },
  {
    id: 'TIM0_ARR',
    peripheral: 'TIM0',
    name: 'ARR',
    baseAddress: TIM0_BASE,
    offset: TIM0_ARR_OFFSET,
    access: 'RW',
    resetValue: 1000,
    bitfields: [{ bits: '15:0', name: 'ARR', resetValue: '1000' }],
  },
  {
    id: 'TIM0_CCR',
    peripheral: 'TIM0',
    name: 'CCR',
    baseAddress: TIM0_BASE,
    offset: TIM0_CCR_OFFSET,
    access: 'RW',
    resetValue: 500,
    bitfields: [{ bits: '15:0', name: 'CCR', resetValue: '500' }],
  },
  {
    id: 'TIM0_SR',
    peripheral: 'TIM0',
    name: 'SR',
    baseAddress: TIM0_BASE,
    offset: TIM0_SR_OFFSET,
    access: 'R/W1C',
    resetValue: 0,
    bitfields: [
      { bits: '1', name: 'CCIF', resetValue: '0' },
      { bits: '0', name: 'UIF', resetValue: '0' },
    ],
  },
  {
    id: 'TIM0_IER',
    peripheral: 'TIM0',
    name: 'IER',
    baseAddress: TIM0_BASE,
    offset: TIM0_IER_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [
      { bits: '1', name: 'CCIE', resetValue: '0' },
      { bits: '0', name: 'UIE', resetValue: '0' },
    ],
  },
  {
    id: 'TIM0_CNT',
    peripheral: 'TIM0',
    name: 'CNT',
    baseAddress: TIM0_BASE,
    offset: TIM0_CNT_OFFSET,
    access: 'R',
    resetValue: 0,
    bitfields: [{ bits: '15:0', name: 'CNT', resetValue: '0' }],
  },
  {
    id: 'TIM0_IC_PERIOD',
    peripheral: 'TIM0',
    name: 'IC_PERIOD',
    baseAddress: TIM0_BASE,
    offset: TIM0_IC_PERIOD_OFFSET,
    access: 'R',
    resetValue: 0,
    bitfields: [{ bits: '31:0', name: 'IC_PERIOD', resetValue: '0' }],
  },
  {
    id: 'TIM0_IC_HIGH',
    peripheral: 'TIM0',
    name: 'IC_HIGH',
    baseAddress: TIM0_BASE,
    offset: TIM0_IC_HIGH_OFFSET,
    access: 'R',
    resetValue: 0,
    bitfields: [{ bits: '31:0', name: 'IC_HIGH', resetValue: '0' }],
  },
  {
    id: 'TIM0_IC_SR',
    peripheral: 'TIM0',
    name: 'IC_SR',
    baseAddress: TIM0_BASE,
    offset: TIM0_IC_SR_OFFSET,
    access: 'R/W1C',
    resetValue: 0,
    bitfields: [{ bits: '0', name: 'CAP_FLAG', resetValue: '0' }],
  },

  // EXTI (0x4000_6000)
  {
    id: 'EXTI_CR',
    peripheral: 'EXTI',
    name: 'CR',
    baseAddress: EXTI_BASE,
    offset: EXTI_CR_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [
      { bits: '2', name: 'FALLING', resetValue: '0' },
      { bits: '1', name: 'RISING', resetValue: '0' },
      { bits: '0', name: 'EN', resetValue: '0' },
    ],
  },
  {
    id: 'EXTI_SR',
    peripheral: 'EXTI',
    name: 'SR',
    baseAddress: EXTI_BASE,
    offset: EXTI_SR_OFFSET,
    access: 'R/W1C',
    resetValue: 0,
    bitfields: [{ bits: '0', name: 'RCD', resetValue: '0' }],
  },
  {
    id: 'EXTI_IER',
    peripheral: 'EXTI',
    name: 'IER',
    baseAddress: EXTI_BASE,
    offset: EXTI_IER_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [{ bits: '0', name: 'RCD_IE', resetValue: '0' }],
  },

  // WDT (0x4000_7000)
  {
    id: 'WDT_KR',
    peripheral: 'WDT',
    name: 'KR',
    baseAddress: WDT_BASE,
    offset: WDT_KR_OFFSET,
    access: 'W',
    resetValue: 0,
    bitfields: [{ bits: '15:0', name: 'KEY', resetValue: '0' }],
  },
  {
    id: 'WDT_PR',
    peripheral: 'WDT',
    name: 'PR',
    baseAddress: WDT_BASE,
    offset: WDT_PR_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [{ bits: '15:0', name: 'PR', resetValue: '0' }],
  },
  {
    id: 'WDT_RLR',
    peripheral: 'WDT',
    name: 'RLR',
    baseAddress: WDT_BASE,
    offset: WDT_RLR_OFFSET,
    access: 'RW',
    resetValue: 0x0fff,
    bitfields: [{ bits: '15:0', name: 'RLR', resetValue: '4095' }],
  },
  {
    id: 'WDT_SR',
    peripheral: 'WDT',
    name: 'SR',
    baseAddress: WDT_BASE,
    offset: WDT_SR_OFFSET,
    access: 'R',
    resetValue: 0,
    bitfields: [
      { bits: '1', name: 'UNLOCKED', resetValue: '0' },
      { bits: '0', name: 'EN', resetValue: '0' },
    ],
  },

  // CAN0 (0x4000_8000)
  {
    id: 'CAN0_CR',
    peripheral: 'CAN0',
    name: 'CR',
    baseAddress: CAN0_BASE,
    offset: CAN0_CR_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [
      { bits: '3', name: 'LOOPBACK', resetValue: '0' },
      { bits: '2', name: 'BRS', resetValue: '0' },
      { bits: '1', name: 'FDF', resetValue: '0' },
      { bits: '0', name: 'EN', resetValue: '0' },
    ],
  },
  {
    id: 'CAN0_SR',
    peripheral: 'CAN0',
    name: 'SR',
    baseAddress: CAN0_BASE,
    offset: CAN0_SR_OFFSET,
    access: 'R',
    resetValue: CAN0_SR_TX_EMPTY,
    bitfields: [
      { bits: '23:16', name: 'ERR_CNT', resetValue: '0' },
      { bits: '3', name: 'TX_FULL', resetValue: '0' },
      { bits: '2', name: 'BUS_OFF', resetValue: '0' },
      { bits: '1', name: 'TX_EMPTY', resetValue: '1' },
      { bits: '0', name: 'RXNE', resetValue: '0' },
    ],
  },
  {
    id: 'CAN0_IER',
    peripheral: 'CAN0',
    name: 'IER',
    baseAddress: CAN0_BASE,
    offset: CAN0_IER_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [
      { bits: '2', name: 'ERRIE', resetValue: '0' },
      { bits: '1', name: 'TXIE', resetValue: '0' },
      { bits: '0', name: 'RXIE', resetValue: '0' },
    ],
  },
  {
    id: 'CAN0_ISR',
    peripheral: 'CAN0',
    name: 'ISR',
    baseAddress: CAN0_BASE,
    offset: CAN0_ISR_OFFSET,
    access: 'R/W1C',
    resetValue: 0,
    bitfields: [
      { bits: '2', name: 'ERRIF', resetValue: '0' },
      { bits: '1', name: 'TXIF', resetValue: '0' },
      { bits: '0', name: 'RXIF', resetValue: '0' },
    ],
  },
  {
    id: 'CAN0_BTIM',
    peripheral: 'CAN0',
    name: 'BTIM',
    baseAddress: CAN0_BASE,
    offset: CAN0_BTIM_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [{ bits: '31:0', name: 'BTIM', resetValue: '0' }],
  },
  {
    id: 'CAN0_FILT0_ID',
    peripheral: 'CAN0',
    name: 'FILT0_ID',
    baseAddress: CAN0_BASE,
    offset: CAN0_FILT0_ID_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [{ bits: '10:0', name: 'ID', resetValue: '0' }],
  },
  {
    id: 'CAN0_FILT0_MASK',
    peripheral: 'CAN0',
    name: 'FILT0_MASK',
    baseAddress: CAN0_BASE,
    offset: CAN0_FILT0_MASK_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [
      { bits: '31', name: 'FILT_EN', resetValue: '0' },
      { bits: '10:0', name: 'MASK', resetValue: '0' },
    ],
  },
  {
    id: 'CAN0_FILT1_ID',
    peripheral: 'CAN0',
    name: 'FILT1_ID',
    baseAddress: CAN0_BASE,
    offset: CAN0_FILT1_ID_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [{ bits: '10:0', name: 'ID', resetValue: '0' }],
  },
  {
    id: 'CAN0_FILT1_MASK',
    peripheral: 'CAN0',
    name: 'FILT1_MASK',
    baseAddress: CAN0_BASE,
    offset: CAN0_FILT1_MASK_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [
      { bits: '31', name: 'FILT_EN', resetValue: '0' },
      { bits: '10:0', name: 'MASK', resetValue: '0' },
    ],
  },
  {
    id: 'CAN0_FILT2_ID',
    peripheral: 'CAN0',
    name: 'FILT2_ID',
    baseAddress: CAN0_BASE,
    offset: CAN0_FILT2_ID_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [{ bits: '10:0', name: 'ID', resetValue: '0' }],
  },
  {
    id: 'CAN0_FILT2_MASK',
    peripheral: 'CAN0',
    name: 'FILT2_MASK',
    baseAddress: CAN0_BASE,
    offset: CAN0_FILT2_MASK_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [
      { bits: '31', name: 'FILT_EN', resetValue: '0' },
      { bits: '10:0', name: 'MASK', resetValue: '0' },
    ],
  },
  {
    id: 'CAN0_FILT3_ID',
    peripheral: 'CAN0',
    name: 'FILT3_ID',
    baseAddress: CAN0_BASE,
    offset: CAN0_FILT3_ID_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [{ bits: '10:0', name: 'ID', resetValue: '0' }],
  },
  {
    id: 'CAN0_FILT3_MASK',
    peripheral: 'CAN0',
    name: 'FILT3_MASK',
    baseAddress: CAN0_BASE,
    offset: CAN0_FILT3_MASK_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [
      { bits: '31', name: 'FILT_EN', resetValue: '0' },
      { bits: '10:0', name: 'MASK', resetValue: '0' },
    ],
  },
  {
    id: 'CAN0_TX_ID',
    peripheral: 'CAN0',
    name: 'TX_ID',
    baseAddress: CAN0_BASE,
    offset: CAN0_TX_ID_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [{ bits: '10:0', name: 'TX_ID', resetValue: '0' }],
  },
  {
    id: 'CAN0_TX_DLC',
    peripheral: 'CAN0',
    name: 'TX_DLC',
    baseAddress: CAN0_BASE,
    offset: CAN0_TX_DLC_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [
      { bits: '5', name: 'BRS', resetValue: '0' },
      { bits: '4', name: 'FDF', resetValue: '0' },
      { bits: '3:0', name: 'DLC', resetValue: '0' },
    ],
  },
  {
    id: 'CAN0_RX_ID',
    peripheral: 'CAN0',
    name: 'RX_ID',
    baseAddress: CAN0_BASE,
    offset: CAN0_RX_ID_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [{ bits: '10:0', name: 'RX_ID', resetValue: '0', access: 'R' }],
  },
  {
    id: 'CAN0_RX_DLC',
    peripheral: 'CAN0',
    name: 'RX_DLC',
    baseAddress: CAN0_BASE,
    offset: CAN0_RX_DLC_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [
      { bits: '5', name: 'BRS', resetValue: '0', access: 'R' },
      { bits: '4', name: 'FDF', resetValue: '0', access: 'R' },
      { bits: '3:0', name: 'DLC', resetValue: '0', access: 'R' },
    ],
  },

  // PLC0 (0x4000_9000) — L2 & TCP Socket Offload
  {
    id: 'PLC0_CR',
    peripheral: 'PLC0',
    name: 'CR',
    baseAddress: PLC0_BASE,
    offset: PLC0_CR_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [
      { bits: '1', name: 'LOOPBACK', resetValue: '0' },
      { bits: '0', name: 'EN', resetValue: '0' },
    ],
  },
  {
    id: 'PLC0_SR',
    peripheral: 'PLC0',
    name: 'SR',
    baseAddress: PLC0_BASE,
    offset: PLC0_SR_OFFSET,
    access: 'R',
    resetValue: PLC0_SR_L2_TX_EMPTY,
    bitfields: [
      { bits: '5', name: 'L2_TX_FULL', resetValue: '0' },
      { bits: '4', name: 'L2_TX_EMPTY', resetValue: '1' },
      { bits: '3', name: 'TCP_RXNE', resetValue: '0' },
      { bits: '2', name: 'TCP_CONN', resetValue: '0' },
      { bits: '1', name: 'LINK_UP', resetValue: '0' },
      { bits: '0', name: 'L2_RXNE', resetValue: '0' },
    ],
  },
  {
    id: 'PLC0_IER',
    peripheral: 'PLC0',
    name: 'IER',
    baseAddress: PLC0_BASE,
    offset: PLC0_IER_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [
      { bits: '2', name: 'LINK_IE', resetValue: '0' },
      { bits: '1', name: 'L2_TXIE', resetValue: '0' },
      { bits: '0', name: 'L2_RXIE', resetValue: '0' },
    ],
  },
  {
    id: 'PLC0_ISR',
    peripheral: 'PLC0',
    name: 'ISR',
    baseAddress: PLC0_BASE,
    offset: PLC0_ISR_OFFSET,
    access: 'R/W1C',
    resetValue: 0,
    bitfields: [
      { bits: '2', name: 'LINK_IF', resetValue: '0' },
      { bits: '1', name: 'L2_TXIF', resetValue: '0' },
      { bits: '0', name: 'L2_RXIF', resetValue: '0' },
    ],
  },
  {
    id: 'PLC0_MAC_LO',
    peripheral: 'PLC0',
    name: 'MAC_LO',
    baseAddress: PLC0_BASE,
    offset: PLC0_MAC_LO_OFFSET,
    access: 'RW',
    resetValue: PLC0_DEFAULT_MAC_LO,
    bitfields: [{ bits: '31:0', name: 'MAC_LO', resetValue: '0x00000001' }],
  },
  {
    id: 'PLC0_MAC_HI',
    peripheral: 'PLC0',
    name: 'MAC_HI',
    baseAddress: PLC0_BASE,
    offset: PLC0_MAC_HI_OFFSET,
    access: 'RW',
    resetValue: PLC0_DEFAULT_MAC_HI,
    bitfields: [{ bits: '15:0', name: 'MAC_HI', resetValue: '0x02cc' }],
  },
  {
    id: 'PLC0_TX_LEN',
    peripheral: 'PLC0',
    name: 'TX_LEN',
    baseAddress: PLC0_BASE,
    offset: PLC0_TX_LEN_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [{ bits: '15:0', name: 'TX_LEN', resetValue: '0' }],
  },
  {
    id: 'PLC0_TX_FIFO',
    peripheral: 'PLC0',
    name: 'TX_FIFO',
    baseAddress: PLC0_BASE,
    offset: PLC0_TX_FIFO_OFFSET,
    access: 'W',
    resetValue: 0,
    bitfields: [{ bits: '31:0', name: 'DATA', resetValue: '0' }],
  },
  {
    id: 'PLC0_RX_LEN',
    peripheral: 'PLC0',
    name: 'RX_LEN',
    baseAddress: PLC0_BASE,
    offset: PLC0_RX_LEN_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [{ bits: '15:0', name: 'RX_LEN', resetValue: '0', access: 'R' }],
  },
  {
    id: 'PLC0_RX_FIFO',
    peripheral: 'PLC0',
    name: 'RX_FIFO',
    baseAddress: PLC0_BASE,
    offset: PLC0_RX_FIFO_OFFSET,
    access: 'R',
    resetValue: 0,
    bitfields: [{ bits: '31:0', name: 'DATA', resetValue: '0' }],
  },
  {
    id: 'PLC0_NMK0',
    peripheral: 'PLC0',
    name: 'NMK0',
    baseAddress: PLC0_BASE,
    offset: PLC0_NMK0_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [{ bits: '31:0', name: 'NMK0', resetValue: '0' }],
  },
  {
    id: 'PLC0_NMK1',
    peripheral: 'PLC0',
    name: 'NMK1',
    baseAddress: PLC0_BASE,
    offset: PLC0_NMK1_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [{ bits: '31:0', name: 'NMK1', resetValue: '0' }],
  },
  {
    id: 'PLC0_NMK2',
    peripheral: 'PLC0',
    name: 'NMK2',
    baseAddress: PLC0_BASE,
    offset: PLC0_NMK2_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [{ bits: '31:0', name: 'NMK2', resetValue: '0' }],
  },
  {
    id: 'PLC0_NMK3',
    peripheral: 'PLC0',
    name: 'NMK3',
    baseAddress: PLC0_BASE,
    offset: PLC0_NMK3_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [{ bits: '31:0', name: 'NMK3', resetValue: '0' }],
  },
  {
    id: 'PLC0_NID0',
    peripheral: 'PLC0',
    name: 'NID0',
    baseAddress: PLC0_BASE,
    offset: PLC0_NID0_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [{ bits: '31:0', name: 'NID0', resetValue: '0' }],
  },
  {
    id: 'PLC0_NID1',
    peripheral: 'PLC0',
    name: 'NID1',
    baseAddress: PLC0_BASE,
    offset: PLC0_NID1_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [{ bits: '23:0', name: 'NID1', resetValue: '0' }],
  },
  {
    id: 'PLC0_TCP_CMD',
    peripheral: 'PLC0',
    name: 'TCP_CMD',
    baseAddress: PLC0_BASE,
    offset: PLC0_TCP_CMD_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [{ bits: '31:0', name: 'CMD', resetValue: '0' }],
  },
  {
    id: 'PLC0_TCP_PEER_IP0',
    peripheral: 'PLC0',
    name: 'TCP_PEER_IP0',
    baseAddress: PLC0_BASE,
    offset: PLC0_TCP_PEER_IP0_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [{ bits: '31:0', name: 'IP0', resetValue: '0' }],
  },
  {
    id: 'PLC0_TCP_PEER_IP1',
    peripheral: 'PLC0',
    name: 'TCP_PEER_IP1',
    baseAddress: PLC0_BASE,
    offset: PLC0_TCP_PEER_IP1_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [{ bits: '31:0', name: 'IP1', resetValue: '0' }],
  },
  {
    id: 'PLC0_TCP_PEER_IP2',
    peripheral: 'PLC0',
    name: 'TCP_PEER_IP2',
    baseAddress: PLC0_BASE,
    offset: PLC0_TCP_PEER_IP2_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [{ bits: '31:0', name: 'IP2', resetValue: '0' }],
  },
  {
    id: 'PLC0_TCP_PEER_IP3',
    peripheral: 'PLC0',
    name: 'TCP_PEER_IP3',
    baseAddress: PLC0_BASE,
    offset: PLC0_TCP_PEER_IP3_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [{ bits: '31:0', name: 'IP3', resetValue: '0' }],
  },
  {
    id: 'PLC0_TCP_PEER_PORT',
    peripheral: 'PLC0',
    name: 'TCP_PEER_PORT',
    baseAddress: PLC0_BASE,
    offset: PLC0_TCP_PEER_PORT_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [{ bits: '15:0', name: 'PORT', resetValue: '0' }],
  },
  {
    id: 'PLC0_TCP_TX_LEN',
    peripheral: 'PLC0',
    name: 'TCP_TX_LEN',
    baseAddress: PLC0_BASE,
    offset: PLC0_TCP_TX_LEN_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [{ bits: '15:0', name: 'TX_LEN', resetValue: '0' }],
  },
  {
    id: 'PLC0_TCP_TX_FIFO',
    peripheral: 'PLC0',
    name: 'TCP_TX_FIFO',
    baseAddress: PLC0_BASE,
    offset: PLC0_TCP_TX_FIFO_OFFSET,
    access: 'W',
    resetValue: 0,
    bitfields: [{ bits: '31:0', name: 'DATA', resetValue: '0' }],
  },
  {
    id: 'PLC0_TCP_RX_LEN',
    peripheral: 'PLC0',
    name: 'TCP_RX_LEN',
    baseAddress: PLC0_BASE,
    offset: PLC0_TCP_RX_LEN_OFFSET,
    access: 'RW',
    resetValue: 0,
    bitfields: [{ bits: '15:0', name: 'RX_LEN', resetValue: '0', access: 'R' }],
  },
  {
    id: 'PLC0_TCP_RX_FIFO',
    peripheral: 'PLC0',
    name: 'TCP_RX_FIFO',
    baseAddress: PLC0_BASE,
    offset: PLC0_TCP_RX_FIFO_OFFSET,
    access: 'R',
    resetValue: 0,
    bitfields: [{ bits: '31:0', name: 'DATA', resetValue: '0' }],
  },
] as const satisfies readonly RawMmioRegisterSpec[];

export type MmioRegisterId = (typeof RAW_MMIO_REGISTER_SPECS)[number]['id'];

export interface MmioRegisterDescriptor {
  readonly index: number;
  readonly id: MmioRegisterId;
  readonly peripheral: MmioPeripheralId;
  readonly name: string;
  readonly label: string;
  readonly baseAddress: number;
  readonly offset: number;
  readonly address: number;
  readonly addressKey: string;
  readonly access: MmioAccessMode;
  readonly resetValue: number;
  readonly bitfields: readonly MmioBitfieldDescriptor[];
}

function formatMmioAddressKey(address: number): string {
  const hex = (address >>> 0).toString(16).toUpperCase().padStart(8, '0');
  return `0x${hex.slice(0, 4)}_${hex.slice(4)}`;
}

export const MMIO_REGISTER_CATALOG: readonly MmioRegisterDescriptor[] = Object.freeze(
  RAW_MMIO_REGISTER_SPECS.map((spec, index): MmioRegisterDescriptor => {
    const address = (spec.baseAddress + spec.offset) >>> 0;
    return Object.freeze({
      index,
      id: spec.id,
      peripheral: spec.peripheral,
      name: spec.name,
      label: `${spec.peripheral}->${spec.name}`,
      baseAddress: spec.baseAddress >>> 0,
      offset: spec.offset >>> 0,
      address,
      addressKey: formatMmioAddressKey(address),
      access: spec.access,
      resetValue: spec.resetValue >>> 0,
      bitfields: Object.freeze(spec.bitfields.map((bf) => Object.freeze({ ...bf }))),
    });
  }),
);

export const MMIO_REGISTER_COUNT = MMIO_REGISTER_CATALOG.length;

const mutableIndexMap = {} as Record<MmioRegisterId, number>;
for (const reg of MMIO_REGISTER_CATALOG) {
  mutableIndexMap[reg.id] = reg.index;
}
export const MMIO_REGISTER_INDEX: Readonly<Record<MmioRegisterId, number>> =
  Object.freeze(mutableIndexMap);

const MMIO_RESET_VALUES = new Uint32Array(MMIO_REGISTER_COUNT);
for (const reg of MMIO_REGISTER_CATALOG) {
  MMIO_RESET_VALUES[reg.index] = reg.resetValue;
}

export function assertMmioRegisterBlockRange(target: Uint32Array, offset = 0): void {
  if (!Number.isInteger(offset) || offset < 0 || offset + MMIO_REGISTER_COUNT > target.length) {
    throw new RangeError(
      `MMIO register block slice [${offset}, ${offset + MMIO_REGISTER_COUNT}) exceeds buffer length ${target.length}`,
    );
  }
}

export function resetMmioRegisterBlock(target: Uint32Array, offset = 0): void {
  assertMmioRegisterBlockRange(target, offset);
  target.set(MMIO_RESET_VALUES, offset);
}

export function createMmioRegisterBlock(): Uint32Array {
  const block = new Uint32Array(MMIO_REGISTER_COUNT);
  block.set(MMIO_RESET_VALUES);
  return block;
}
