import {
  ADC0_BASE,
  ADC0_CH_CP,
  ADC0_CH_CURRENT,
  ADC0_CH_PP,
  ADC0_CH_TEMP,
  ADC0_CONVERSION_CYCLES,
  ADC0_CR_EOCIE,
  ADC0_CR_OFFSET,
  ADC0_CR_START,
  ADC0_CR_TRIG_SRC_MASK,
  ADC0_CR_TRIG_SRC_TIM0_TRGO,
  ADC0_DR_OFFSET,
  ADC0_SR_OFFSET,
  CAN0_BASE,
  CAN0_BTIM_OFFSET,
  CAN0_CR_BRS,
  CAN0_CR_EN,
  CAN0_CR_FDF,
  CAN0_CR_LOOPBACK,
  CAN0_CR_OFFSET,
  CAN0_DLC_BRS,
  CAN0_DLC_FDF,
  CAN0_DLC_MASK,
  CAN0_FILT_EN,
  CAN0_FILT0_ID_OFFSET,
  CAN0_FILT3_MASK_OFFSET,
  CAN0_IER_ERRIE,
  CAN0_IER_OFFSET,
  CAN0_IER_RXIE,
  CAN0_IER_TXIE,
  CAN0_ISR_ERRIF,
  CAN0_ISR_OFFSET,
  CAN0_ISR_RXIF,
  CAN0_ISR_TXIF,
  CAN0_RX_DATA_OFFSET,
  CAN0_RX_DLC_OFFSET,
  CAN0_RX_FIFO_CAPACITY,
  CAN0_RX_ID_OFFSET,
  CAN0_SR_BUS_OFF,
  CAN0_SR_ERR_CNT_SHIFT,
  CAN0_SR_OFFSET,
  CAN0_SR_RXNE,
  CAN0_SR_TX_EMPTY,
  CAN0_SR_TX_FULL,
  CAN0_TX_DATA_OFFSET,
  CAN0_TX_DLC_OFFSET,
  CAN0_TX_FIFO_CAPACITY,
  CAN0_TX_FRAME_CYCLES,
  CAN0_TX_ID_OFFSET,
  CONTACTOR_DELAY_CYCLES,
  CP_LOW_VOLTAGE_MV,
  CP_SETTLING_CYCLES,
  DEFAULT_CP_VOLTAGE_MV,
  DEFAULT_CURRENT_MA,
  DEFAULT_PP_VOLTAGE_MV,
  DEFAULT_TEMP_C,
  EXTI_BASE,
  EXTI_CR_EN,
  EXTI_CR_FALLING,
  EXTI_CR_OFFSET,
  EXTI_CR_RISING,
  EXTI_IER_OFFSET,
  EXTI_SR_OFFSET,
  EXTI_SR_RCD,
  GPIO_BASE,
  GPIO_BSRR_OFFSET,
  GPIO_DIR_OFFSET,
  GPIO_IN_OFFSET,
  GPIO_OUT_OFFSET,
  INLET_LOCK_DELAY_CYCLES,
  IRQ_COUNT,
  IRQ_CTRL_BASE,
  IRQ_CTRL_GIE_OFFSET,
  IRQ_CTRL_IER_OFFSET,
  IRQ_CTRL_IPR_OFFSET,
  IRQ_CTRL_PRIO0_OFFSET,
  IRQ_NUM_ADC0,
  IRQ_NUM_CAN0,
  IRQ_NUM_EXTI,
  IRQ_NUM_PLC0,
  IRQ_NUM_TIM0,
  PERIPHERAL_WINDOW_SIZE,
  PIN_CONTACTOR_AUX,
  PIN_CONTACTOR_COIL,
  PIN_FAULT_LED,
  PIN_INLET_LOCK_CMD,
  PIN_INLET_LOCK_FB,
  PIN_S2_SWITCH,
  PIN_STATUS_LED,
  PLC0_BASE,
  PLC0_CR_EN,
  PLC0_CR_LOOPBACK,
  PLC0_CR_OFFSET,
  PLC0_DEFAULT_MAC_HI,
  PLC0_DEFAULT_MAC_LO,
  PLC0_IER_L2_RXIE,
  PLC0_IER_L2_TXIE,
  PLC0_IER_LINK_IE,
  PLC0_IER_OFFSET,
  PLC0_ISR_L2_RXIF,
  PLC0_ISR_L2_TXIF,
  PLC0_ISR_LINK_IF,
  PLC0_ISR_OFFSET,
  PLC0_MAC_HI_OFFSET,
  PLC0_MAC_LO_OFFSET,
  PLC0_MAX_FRAME_LEN,
  PLC0_MAX_TCP_LEN,
  PLC0_MIN_FRAME_LEN,
  PLC0_NID0_OFFSET,
  PLC0_NID1_OFFSET,
  PLC0_NMK0_OFFSET,
  PLC0_NMK3_OFFSET,
  PLC0_RX_FIFO_CAPACITY,
  PLC0_RX_FIFO_OFFSET,
  PLC0_RX_LEN_OFFSET,
  PLC0_SR_L2_RXNE,
  PLC0_SR_L2_TX_EMPTY,
  PLC0_SR_L2_TX_FULL,
  PLC0_SR_LINK_UP,
  PLC0_SR_OFFSET,
  PLC0_SR_TCP_CONN,
  PLC0_SR_TCP_RXNE,
  PLC0_TCP_CMD_CLOSE,
  PLC0_TCP_CMD_CONNECT,
  PLC0_TCP_CMD_OFFSET,
  PLC0_TCP_CMD_SEND,
  PLC0_TCP_PEER_IP0_OFFSET,
  PLC0_TCP_PEER_IP3_OFFSET,
  PLC0_TCP_PEER_PORT_OFFSET,
  PLC0_TCP_RX_FIFO_OFFSET,
  PLC0_TCP_RX_LEN_OFFSET,
  PLC0_TCP_TX_FIFO_OFFSET,
  PLC0_TCP_TX_LEN_OFFSET,
  PLC0_TX_FIFO_CAPACITY,
  PLC0_TX_FIFO_OFFSET,
  PLC0_TX_FRAME_CYCLES,
  PLC0_TX_LEN_OFFSET,
  SYS_BASE,
  SYS_CYCLE_HI_OFFSET,
  SYS_CYCLE_LO_OFFSET,
  SYS_RST_SR_OFFSET,
  SYS_RST_SR_POR,
  SYS_RST_SR_WDT,
  TIM0_ARR_OFFSET,
  TIM0_BASE,
  TIM0_CCR_OFFSET,
  TIM0_CNT_OFFSET,
  TIM0_CR_DC_LOW,
  TIM0_CR_EN,
  TIM0_CR_OFFSET,
  TIM0_CR_PWM_EN,
  TIM0_CR_TRGO_BOTH,
  TIM0_CR_TRGO_COMPARE,
  TIM0_CR_TRGO_MASK,
  TIM0_CR_TRGO_UPDATE,
  TIM0_IC_HIGH_OFFSET,
  TIM0_IC_PERIOD_OFFSET,
  TIM0_IC_SR_CAP_FLAG,
  TIM0_IC_SR_OFFSET,
  TIM0_IER_OFFSET,
  TIM0_PSC_OFFSET,
  TIM0_SR_CCIF,
  TIM0_SR_OFFSET,
  TIM0_SR_UIF,
  UART0_BASE,
  UART0_SR_OFFSET,
  UART0_TX_BUSY_CYCLES,
  UART0_TXDR_OFFSET,
  WDT_BASE,
  WDT_KR_ENABLE,
  WDT_KR_KICK,
  WDT_KR_OFFSET,
  WDT_KR_UNLOCK,
  WDT_PR_OFFSET,
  WDT_RLR_OFFSET,
  WDT_SR_EN,
  WDT_SR_OFFSET,
  WDT_SR_UNLOCKED,
} from './MemoryMap';

export interface MmioReadResult {
  ok: boolean;
  value: number;
}

interface MmioDevice {
  read(offset: number): MmioReadResult;
  write(offset: number, value: number): boolean;
}

export class SysPeripheral {
  private rstSr = SYS_RST_SR_POR; // POR bit 0 = 1
  private cycleLo = 0;
  private cycleHi = 0;

  reset(): void {
    this.rstSr = SYS_RST_SR_POR;
    this.cycleLo = 0;
    this.cycleHi = 0;
  }

  setWatchdogReset(): void {
    this.rstSr = SYS_RST_SR_WDT;
  }

  setCycleCount(cycles: number): void {
    const lo = cycles >>> 0;
    const hi = Math.floor(cycles / 0x100000000) >>> 0;
    this.cycleLo = lo;
    this.cycleHi = hi;
  }

  getRegisterSnapshot(): { rstSr: number; cycleLo: number; cycleHi: number } {
    return {
      rstSr: this.rstSr >>> 0,
      cycleLo: this.cycleLo >>> 0,
      cycleHi: this.cycleHi >>> 0,
    };
  }

  read(offset: number): MmioReadResult {
    switch (offset) {
      case SYS_RST_SR_OFFSET:
        return { ok: true, value: this.rstSr };
      case SYS_CYCLE_LO_OFFSET:
        return { ok: true, value: this.cycleLo };
      case SYS_CYCLE_HI_OFFSET:
        return { ok: true, value: this.cycleHi };
      default:
        return { ok: false, value: 0 };
    }
  }

  write(offset: number, value: number): boolean {
    if (offset === SYS_RST_SR_OFFSET) {
      // R/W1C: writing 1 clears the corresponding bit
      this.rstSr = (this.rstSr & ~(value >>> 0)) >>> 0;
      return true;
    }
    // CYCLE_LO and CYCLE_HI are read-only; ignore writes or fault?
    // Spec: CYCLE_LO (R), CYCLE_HI (R). Let's treat unmapped offsets as fault and RO writes as ignored or fault.
    return offset === SYS_CYCLE_LO_OFFSET || offset === SYS_CYCLE_HI_OFFSET;
  }
}

export class GpioPeripheral {
  private dir = 0;
  private out = 0;
  private externalInputs = 0;

  reset(): void {
    this.dir = 0;
    this.out = 0;
    // Note: externalInputs (e.g. Aux switch) is physical board state, preserved unless reset by testbed
  }

  setExternalPin(pin: number, high: boolean): void {
    const mask = 1 << pin;
    if (high) {
      this.externalInputs = (this.externalInputs | mask) >>> 0;
    } else {
      this.externalInputs = (this.externalInputs & ~mask) >>> 0;
    }
  }

  isOutputPinHigh(pin: number): boolean {
    const mask = 1 << pin;
    return (this.dir & this.out & mask) !== 0;
  }

  isExternalPinHigh(pin: number): boolean {
    return (this.externalInputs & (1 << pin)) !== 0;
  }

  getRegisterSnapshot(): { dir: number; out: number; in: number } {
    return {
      dir: this.dir >>> 0,
      out: this.out >>> 0,
      in: this.readIn(),
    };
  }

  readIn(): number {
    return ((this.out & this.dir) | (this.externalInputs & ~this.dir)) >>> 0;
  }

  read(offset: number): MmioReadResult {
    switch (offset) {
      case GPIO_DIR_OFFSET:
        return { ok: true, value: this.dir };
      case GPIO_OUT_OFFSET:
        return { ok: true, value: this.out };
      case GPIO_IN_OFFSET:
        return { ok: true, value: this.readIn() };
      case GPIO_BSRR_OFFSET:
        return { ok: true, value: 0 };
      default:
        return { ok: false, value: 0 };
    }
  }

  write(offset: number, value: number): boolean {
    const uval = value >>> 0;
    switch (offset) {
      case GPIO_DIR_OFFSET:
        this.dir = uval;
        return true;
      case GPIO_OUT_OFFSET:
        this.out = uval;
        return true;
      case GPIO_IN_OFFSET:
        // IN is read-only
        return true;
      case GPIO_BSRR_OFFSET: {
        const setMask = uval & 0xffff;
        const resetMask = (uval >>> 16) & 0xffff;
        // Set has priority over Reset if both bits are set simultaneously
        this.out = ((this.out & ~resetMask) | setMask) >>> 0;
        return true;
      }
      default:
        return false;
    }
  }
}

export class Uart0Peripheral implements MmioDevice {
  private currentCycle = 0;
  private txBusyUntilCycle = 0;
  private onTxByte?: (byte: number, cycle: number) => void;

  setOnTxByte(cb?: (byte: number, cycle: number) => void): void {
    this.onTxByte = cb;
  }

  reset(): void {
    this.currentCycle = 0;
    this.txBusyUntilCycle = 0;
  }

  setCycleCount(cycles: number): void {
    this.currentCycle = cycles;
  }

  isTxReady(): boolean {
    return this.currentCycle >= this.txBusyUntilCycle;
  }

  getRegisterSnapshot(): { sr: number } {
    return {
      sr: this.isTxReady() ? 1 : 0,
    };
  }

  read(offset: number): MmioReadResult {
    switch (offset) {
      case UART0_SR_OFFSET:
        return { ok: true, value: this.isTxReady() ? 1 : 0 };
      case UART0_TXDR_OFFSET:
        return { ok: true, value: 0 };
      default:
        return { ok: false, value: 0 };
    }
  }

  write(offset: number, value: number): boolean {
    switch (offset) {
      case UART0_SR_OFFSET:
        // SR is read-only
        return true;
      case UART0_TXDR_OFFSET: {
        if (!this.isTxReady()) {
          // Drop byte if firmware writes while TX_READY == 0
          return true;
        }
        const byte = value & 0xff;
        this.txBusyUntilCycle = this.currentCycle + UART0_TX_BUSY_CYCLES;
        this.onTxByte?.(byte, this.currentCycle);
        return true;
      }
      default:
        return false;
    }
  }
}

function clamp12Bit(value: number): number {
  return Math.max(0, Math.min(4095, Math.round(value)));
}

export class Adc0Peripheral implements MmioDevice {
  private cr = 0;
  private eoc = false;
  private dr = 0;
  private currentCycle = 0;
  private converting = false;
  private conversionDoneCycle = 0;
  private cpVoltageMv = DEFAULT_CP_VOLTAGE_MV;
  private ppVoltageMv = DEFAULT_PP_VOLTAGE_MV;
  private currentMa = DEFAULT_CURRENT_MA;
  private tempC = DEFAULT_TEMP_C;
  private onEoc?: (cycle: number) => void;
  private onIrqActive?: () => void;
  private cpVoltageProvider?: () => number;

  setOnEoc(cb?: (cycle: number) => void): void {
    this.onEoc = cb;
  }

  setOnIrqActive(cb?: () => void): void {
    this.onIrqActive = cb;
  }

  setCpVoltageProvider(provider?: () => number): void {
    this.cpVoltageProvider = provider;
  }

  triggerFromTim0(triggerCycle: number): void {
    if (
      (this.cr & ADC0_CR_TRIG_SRC_MASK) === ADC0_CR_TRIG_SRC_TIM0_TRGO &&
      !this.converting
    ) {
      this.eoc = false;
      this.converting = true;
      this.conversionDoneCycle = triggerCycle + ADC0_CONVERSION_CYCLES;
    }
  }

  reset(): void {
    this.cr = 0;
    this.eoc = false;
    this.dr = 0;
    this.currentCycle = 0;
    this.converting = false;
    this.conversionDoneCycle = 0;
    // Physical CP/PP voltages are preserved across MCU reset
  }

  setCycleCount(cycles: number): void {
    this.currentCycle = cycles;
    this.evaluateConversion();
  }

  setCpVoltageMv(mv: number): void {
    this.cpVoltageMv = Math.round(mv);
  }

  setPpVoltageMv(mv: number): void {
    this.ppVoltageMv = Math.round(mv);
  }

  getCpVoltageMv(): number {
    return this.cpVoltageMv;
  }

  getPpVoltageMv(): number {
    return this.ppVoltageMv;
  }

  setCurrentMa(ma: number): void {
    this.currentMa = Math.max(0, Math.round(ma));
  }

  getCurrentMa(): number {
    return this.currentMa;
  }

  setTempC(tempC: number): void {
    this.tempC = Math.round(tempC);
  }

  getTempC(): number {
    return this.tempC;
  }

  private sampleChannel(ch: number): number {
    if (ch === ADC0_CH_CP) {
      const effectiveCp = this.cpVoltageProvider ? this.cpVoltageProvider() : this.cpVoltageMv;
      return clamp12Bit(effectiveCp / 8 + 2048);
    }
    if (ch === ADC0_CH_PP) {
      return clamp12Bit(this.ppVoltageMv);
    }
    if (ch === ADC0_CH_CURRENT) {
      return clamp12Bit(this.currentMa / 20);
    }
    if (ch === ADC0_CH_TEMP) {
      return clamp12Bit(this.tempC * 20 + 500);
    }
    return 0;
  }

  private evaluateConversion(): void {
    if (this.converting && this.currentCycle >= this.conversionDoneCycle) {
      this.converting = false;
      this.eoc = true;
      this.dr = this.sampleChannel(this.cr & 0x0f);
      this.onEoc?.(this.currentCycle);
      if ((this.cr & ADC0_CR_EOCIE) !== 0) {
        this.onIrqActive?.();
      }
    }
  }

  getRegisterSnapshot(): { cr: number; sr: number; dr: number } {
    this.evaluateConversion();
    return {
      cr: this.cr & 0xef,
      sr: this.eoc ? 1 : 0,
      dr: this.dr & 0x0fff,
    };
  }

  read(offset: number): MmioReadResult {
    switch (offset) {
      case ADC0_CR_OFFSET:
        return { ok: true, value: this.cr & 0xef };
      case ADC0_SR_OFFSET:
        this.evaluateConversion();
        return { ok: true, value: this.eoc ? 1 : 0 };
      case ADC0_DR_OFFSET: {
        this.evaluateConversion();
        const value = this.dr & 0x0fff;
        this.eoc = false;
        return { ok: true, value };
      }
      default:
        return { ok: false, value: 0 };
    }
  }

  write(offset: number, value: number): boolean {
    const uval = value >>> 0;
    switch (offset) {
      case ADC0_CR_OFFSET:
        this.cr = uval & 0xef;
        if ((uval & ADC0_CR_START) !== 0) {
          this.eoc = false;
          this.converting = true;
          this.conversionDoneCycle = this.currentCycle + ADC0_CONVERSION_CYCLES;
        }
        return true;
      case ADC0_SR_OFFSET:
      case ADC0_DR_OFFSET:
        // SR and DR are read-only
        return true;
      default:
        return false;
    }
  }
}

export interface PendingIrq {
  irq: number;
  priority: number;
}

export class IrqCtrlPeripheral implements MmioDevice {
  private ier = 0;
  private ipr = 0;
  private prio0 = 0;
  private gie = 0;

  reset(): void {
    this.ier = 0;
    this.ipr = 0;
    this.prio0 = 0;
    this.gie = 0;
  }

  raiseIrq(irqNum: number): void {
    if (irqNum < 0 || irqNum >= IRQ_COUNT) {
      return;
    }
    this.ipr = (this.ipr | (1 << irqNum)) >>> 0;
  }

  getPriority(irqNum: number): number {
    if (irqNum < 0 || irqNum >= IRQ_COUNT) {
      return 15;
    }
    return (this.prio0 >>> (irqNum * 4)) & 0x0f;
  }

  getHighestPendingIrq(activePriority: number | null): PendingIrq | null {
    if ((this.gie & 1) === 0) {
      return null;
    }
    const activeMask = (this.ier & this.ipr) >>> 0;
    if (activeMask === 0) {
      return null;
    }
    let best: PendingIrq | null = null;
    for (let irq = 0; irq < IRQ_COUNT; irq++) {
      if (((activeMask >>> irq) & 1) === 0) {
        continue;
      }
      const priority = this.getPriority(irq);
      if (activePriority !== null && priority >= activePriority) {
        continue;
      }
      if (best === null || priority < best.priority) {
        best = { irq, priority };
      }
    }
    return best;
  }

  getRegisterSnapshot(): { ier: number; ipr: number; prio0: number; gie: number } {
    return {
      ier: this.ier >>> 0,
      ipr: this.ipr >>> 0,
      prio0: this.prio0 >>> 0,
      gie: this.gie >>> 0,
    };
  }

  read(offset: number): MmioReadResult {
    switch (offset) {
      case IRQ_CTRL_IER_OFFSET:
        return { ok: true, value: this.ier >>> 0 };
      case IRQ_CTRL_IPR_OFFSET:
        return { ok: true, value: this.ipr >>> 0 };
      case IRQ_CTRL_PRIO0_OFFSET:
        return { ok: true, value: this.prio0 >>> 0 };
      case IRQ_CTRL_GIE_OFFSET:
        return { ok: true, value: this.gie >>> 0 };
      default:
        return { ok: false, value: 0 };
    }
  }

  write(offset: number, value: number): boolean {
    const uval = value >>> 0;
    switch (offset) {
      case IRQ_CTRL_IER_OFFSET:
        this.ier = uval;
        return true;
      case IRQ_CTRL_IPR_OFFSET:
        // RW1C: writing 1 clears corresponding pending bit
        this.ipr = (this.ipr & ~uval) >>> 0;
        return true;
      case IRQ_CTRL_PRIO0_OFFSET:
        this.prio0 = uval;
        return true;
      case IRQ_CTRL_GIE_OFFSET:
        this.gie = uval & 1;
        return true;
      default:
        return false;
    }
  }
}

function computeCpSettlingVoltageMv(fromMv: number, toMv: number, elapsedCycles: number): number {
  if (elapsedCycles <= 0) {
    return fromMv;
  }
  if (elapsedCycles >= CP_SETTLING_CYCLES) {
    return toMv;
  }
  const delta = toMv - fromMv;
  if (elapsedCycles < 20) {
    return Math.round(fromMv + (delta * elapsedCycles) / 20);
  }
  // Deterministic damped ringing during 2..5 us (cycles 20..49)
  let ringRatio = 0;
  if (elapsedCycles < 30) {
    const phase = 1 - Math.abs(elapsedCycles - 25) / 5;
    ringRatio = 0.16 * phase;
  } else if (elapsedCycles < 40) {
    const phase = 1 - Math.abs(elapsedCycles - 35) / 5;
    ringRatio = -0.1 * phase;
  } else {
    const phase = 1 - Math.abs(elapsedCycles - 45) / 5;
    ringRatio = 0.05 * phase;
  }
  return Math.round(toMv + delta * ringRatio);
}

export class Tim0Peripheral implements MmioDevice {
  private cr = 0;
  private psc = 0;
  private arr = 1000;
  private ccr = 500;
  private sr = 0;
  private ier = 0;
  private cnt = 0;
  private icPeriod = 0;
  private icHigh = 0;
  private icSr = 0;
  private externalPeriodCycles = 10_000;
  private externalDutyPermille: number | null = null;
  private externalPhaseCycles = 0;
  private pscCounter = 0;
  private lastCycle = 0;
  private lastEdgeCycle = -CP_SETTLING_CYCLES;
  private lastEdgeFromHigh = true;
  private hasEdgeTransition = false;
  private onIrqActive?: () => void;
  private onStateChange?: (cycle: number) => void;
  private onTrgo?: (cycle: number) => void;

  setExternalCpPwmDutyPermille(dutyPermille: number | null, periodCycles = 10_000): void {
    this.externalDutyPermille = dutyPermille;
    this.externalPeriodCycles = Math.max(1, Math.round(periodCycles));
  }

  setOnIrqActive(cb?: () => void): void {
    this.onIrqActive = cb;
  }

  setOnStateChange(cb?: (cycle: number) => void): void {
    this.onStateChange = cb;
  }

  setOnTrgo(cb?: (cycle: number) => void): void {
    this.onTrgo = cb;
  }

  reset(): void {
    this.cr = 0;
    this.psc = 0;
    this.arr = 1000;
    this.ccr = 500;
    this.sr = 0;
    this.ier = 0;
    this.cnt = 0;
    this.icPeriod = 0;
    this.icHigh = 0;
    this.icSr = 0;
    this.externalPhaseCycles = 0;
    this.pscCounter = 0;
    this.lastCycle = 0;
    this.lastEdgeCycle = -CP_SETTLING_CYCLES;
    this.lastEdgeFromHigh = true;
    this.hasEdgeTransition = false;
  }

  private checkIrq(): void {
    if ((this.sr & this.ier) !== 0) {
      this.onIrqActive?.();
    }
  }

  private stepOneTick(cycle: number): void {
    const period = Math.max(1, this.arr);
    const prevHigh = this.isPwmHigh();
    const nextCnt = this.cnt + 1;
    const updateHit = nextCnt >= period;
    if (updateHit) {
      this.cnt = 0;
      this.sr = (this.sr | TIM0_SR_UIF) & 0x03;
    } else {
      this.cnt = nextCnt;
    }
    const compareHit = this.cnt === this.ccr;
    if (compareHit) {
      this.sr = (this.sr | TIM0_SR_CCIF) & 0x03;
    }
    this.checkIrq();
    const trgoMode = this.cr & TIM0_CR_TRGO_MASK;
    const shouldTrgo =
      (trgoMode === TIM0_CR_TRGO_UPDATE && updateHit) ||
      (trgoMode === TIM0_CR_TRGO_COMPARE && compareHit) ||
      (trgoMode === TIM0_CR_TRGO_BOTH && (updateHit || compareHit));
    if (shouldTrgo) {
      this.onTrgo?.(cycle);
    }
    if ((this.cr & TIM0_CR_PWM_EN) !== 0 && this.isPwmHigh() !== prevHigh) {
      this.lastEdgeCycle = cycle;
      this.lastEdgeFromHigh = prevHigh;
      this.hasEdgeTransition = true;
      this.onStateChange?.(cycle);
    }
  }

  setCycleCount(cycles: number): void {
    if (cycles <= this.lastCycle) {
      this.lastCycle = cycles;
      this.checkIrq();
      return;
    }
    if ((this.cr & TIM0_CR_EN) === 0) {
      this.lastCycle = cycles;
      this.checkIrq();
      return;
    }
    const delta = cycles - this.lastCycle;
    const baseCycle = this.lastCycle;
    if (
      (this.cr & TIM0_CR_PWM_EN) === 0 &&
      this.externalDutyPermille !== null &&
      this.externalDutyPermille > 0 &&
      this.externalDutyPermille < 1000
    ) {
      this.externalPhaseCycles += delta;
      if (this.externalPhaseCycles >= this.externalPeriodCycles) {
        this.externalPhaseCycles %= this.externalPeriodCycles;
        this.icPeriod = this.externalPeriodCycles;
        this.icHigh = Math.round((this.externalPeriodCycles * this.externalDutyPermille) / 1000);
        this.icSr = (this.icSr | TIM0_IC_SR_CAP_FLAG) & 0x01;
      }
    }
    for (let i = 1; i <= delta; i++) {
      const current = baseCycle + i;
      this.lastCycle = current;
      this.pscCounter++;
      if (this.pscCounter > this.psc) {
        this.pscCounter = 0;
        this.stepOneTick(current);
      } else {
        this.checkIrq();
      }
      if ((this.cr & TIM0_CR_PWM_EN) !== 0 && this.hasEdgeTransition) {
        const elapsed = current - this.lastEdgeCycle;
        if (
          elapsed > 0 &&
          elapsed <= CP_SETTLING_CYCLES &&
          (elapsed % 5 === 0 || elapsed === CP_SETTLING_CYCLES)
        ) {
          this.onStateChange?.(current);
        }
      }
    }
  }

  isPwmHigh(): boolean {
    if (this.ccr === 0) {
      return false;
    }
    const period = Math.max(1, this.arr);
    if (this.ccr >= period) {
      return true;
    }
    return this.cnt < this.ccr;
  }

  getEffectiveCpVoltageMv(baseCpMv: number, diodeShort = false): number {
    if ((this.cr & TIM0_CR_PWM_EN) === 0) {
      return (this.cr & TIM0_CR_DC_LOW) !== 0 ? CP_LOW_VOLTAGE_MV : baseCpMv;
    }
    if (baseCpMv === 0) {
      return 0;
    }
    if (baseCpMv < 0) {
      return CP_LOW_VOLTAGE_MV;
    }
    const highMv = baseCpMv;
    const lowMv = diodeShort ? highMv : CP_LOW_VOLTAGE_MV;
    const targetMv = this.isPwmHigh() ? highMv : lowMv;
    if (this.hasEdgeTransition) {
      const elapsed = this.lastCycle - this.lastEdgeCycle;
      if (elapsed >= 0 && elapsed < CP_SETTLING_CYCLES) {
        const fromMv = this.lastEdgeFromHigh ? highMv : lowMv;
        return computeCpSettlingVoltageMv(fromMv, targetMv, elapsed);
      }
    }
    return targetMv;
  }

  getRegisterSnapshot(): {
    cr: number;
    psc: number;
    arr: number;
    ccr: number;
    sr: number;
    ier: number;
    cnt: number;
    icPeriod: number;
    icHigh: number;
    icSr: number;
  } {
    return {
      cr: this.cr >>> 0,
      psc: this.psc >>> 0,
      arr: this.arr >>> 0,
      ccr: this.ccr >>> 0,
      sr: this.sr >>> 0,
      ier: this.ier >>> 0,
      cnt: this.cnt >>> 0,
      icPeriod: this.icPeriod >>> 0,
      icHigh: this.icHigh >>> 0,
      icSr: this.icSr >>> 0,
    };
  }

  read(offset: number): MmioReadResult {
    switch (offset) {
      case TIM0_CR_OFFSET:
        return { ok: true, value: this.cr >>> 0 };
      case TIM0_PSC_OFFSET:
        return { ok: true, value: this.psc >>> 0 };
      case TIM0_ARR_OFFSET:
        return { ok: true, value: this.arr >>> 0 };
      case TIM0_CCR_OFFSET:
        return { ok: true, value: this.ccr >>> 0 };
      case TIM0_SR_OFFSET:
        return { ok: true, value: this.sr >>> 0 };
      case TIM0_IER_OFFSET:
        return { ok: true, value: this.ier >>> 0 };
      case TIM0_CNT_OFFSET:
        return { ok: true, value: this.cnt >>> 0 };
      case TIM0_IC_PERIOD_OFFSET:
        return { ok: true, value: this.icPeriod >>> 0 };
      case TIM0_IC_HIGH_OFFSET:
        return { ok: true, value: this.icHigh >>> 0 };
      case TIM0_IC_SR_OFFSET:
        return { ok: true, value: this.icSr >>> 0 };
      default:
        return { ok: false, value: 0 };
    }
  }

  write(offset: number, value: number): boolean {
    const uval = value >>> 0;
    switch (offset) {
      case TIM0_CR_OFFSET:
        this.cr = uval & 0x1f;
        if ((this.cr & TIM0_CR_EN) === 0) {
          this.pscCounter = 0;
        }
        this.onStateChange?.(this.lastCycle);
        return true;
      case TIM0_PSC_OFFSET:
        this.psc = uval & 0xffff;
        this.pscCounter = 0;
        return true;
      case TIM0_ARR_OFFSET:
        this.arr = uval & 0xffff;
        this.onStateChange?.(this.lastCycle);
        return true;
      case TIM0_CCR_OFFSET:
        this.ccr = uval & 0xffff;
        this.onStateChange?.(this.lastCycle);
        return true;
      case TIM0_SR_OFFSET:
        this.sr = (this.sr & ~uval) & 0x03;
        return true;
      case TIM0_IER_OFFSET:
        this.ier = uval & 0x03;
        this.checkIrq();
        return true;
      case TIM0_CNT_OFFSET:
        return true;
      case TIM0_IC_SR_OFFSET:
        this.icSr = (this.icSr & ~uval) & 0x01;
        return true;
      default:
        return false;
    }
  }
}

export class ExtiPeripheral implements MmioDevice {
  private cr = 0;
  private sr = 0;
  private ier = 0;
  private rcdInput = false;
  private onIrqActive?: () => void;

  setOnIrqActive(cb?: () => void): void {
    this.onIrqActive = cb;
  }

  reset(): void {
    this.cr = 0;
    this.sr = 0;
    this.ier = 0;
    this.rcdInput = false;
  }

  private checkIrq(): void {
    if ((this.sr & this.ier) !== 0) {
      this.onIrqActive?.();
    }
  }

  setRcdInput(tripped: boolean): void {
    const prev = this.rcdInput;
    this.rcdInput = tripped;
    if (tripped === prev || (this.cr & EXTI_CR_EN) === 0) {
      return;
    }
    const rising = !prev && tripped && (this.cr & EXTI_CR_RISING) !== 0;
    const falling = prev && !tripped && (this.cr & EXTI_CR_FALLING) !== 0;
    if (rising || falling) {
      this.sr = (this.sr | EXTI_SR_RCD) & 0x01;
      this.checkIrq();
    }
  }

  isRcdTripped(): boolean {
    return this.rcdInput;
  }

  getRegisterSnapshot(): { cr: number; sr: number; ier: number } {
    return {
      cr: this.cr >>> 0,
      sr: this.sr >>> 0,
      ier: this.ier >>> 0,
    };
  }

  read(offset: number): MmioReadResult {
    switch (offset) {
      case EXTI_CR_OFFSET:
        return { ok: true, value: this.cr >>> 0 };
      case EXTI_SR_OFFSET:
        return { ok: true, value: this.sr >>> 0 };
      case EXTI_IER_OFFSET:
        return { ok: true, value: this.ier >>> 0 };
      default:
        return { ok: false, value: 0 };
    }
  }

  write(offset: number, value: number): boolean {
    const uval = value >>> 0;
    switch (offset) {
      case EXTI_CR_OFFSET:
        this.cr = uval & 0x07;
        return true;
      case EXTI_SR_OFFSET:
        this.sr = (this.sr & ~uval) & 0x01;
        return true;
      case EXTI_IER_OFFSET:
        this.ier = uval & 0x01;
        this.checkIrq();
        return true;
      default:
        return false;
    }
  }
}

export class WdtPeripheral implements MmioDevice {
  private pr = 0;
  private rlr = 0x0fff;
  private enabled = false;
  private unlocked = false;
  private counter = 0x0fff;
  private pscCounter = 0;
  private lastCycle = 0;
  private onTimeout?: () => void;

  setOnTimeout(cb?: () => void): void {
    this.onTimeout = cb;
  }

  reset(currentCycle = 0): void {
    this.pr = 0;
    this.rlr = 0x0fff;
    this.enabled = false;
    this.unlocked = false;
    this.counter = 0x0fff;
    this.pscCounter = 0;
    this.lastCycle = currentCycle;
  }

  setCycleCount(cycles: number): void {
    if (cycles <= this.lastCycle) {
      this.lastCycle = cycles;
      return;
    }
    if (!this.enabled) {
      this.lastCycle = cycles;
      return;
    }
    const delta = cycles - this.lastCycle;
    this.lastCycle = cycles;
    const div = this.pr + 1;
    const totalPsc = this.pscCounter + delta;
    const ticks = Math.floor(totalPsc / div);
    this.pscCounter = totalPsc % div;
    if (ticks <= 0) {
      return;
    }
    if (ticks >= this.counter) {
      this.counter = 0;
      this.enabled = false;
      this.onTimeout?.();
    } else {
      this.counter -= ticks;
    }
  }

  getRegisterSnapshot(): { pr: number; rlr: number; sr: number } {
    const sr = (this.enabled ? WDT_SR_EN : 0) | (this.unlocked ? WDT_SR_UNLOCKED : 0);
    return {
      pr: this.pr >>> 0,
      rlr: this.rlr >>> 0,
      sr: sr >>> 0,
    };
  }

  read(offset: number): MmioReadResult {
    switch (offset) {
      case WDT_KR_OFFSET:
        return { ok: true, value: 0 };
      case WDT_PR_OFFSET:
        return { ok: true, value: this.pr >>> 0 };
      case WDT_RLR_OFFSET:
        return { ok: true, value: this.rlr >>> 0 };
      case WDT_SR_OFFSET:
        return { ok: true, value: this.getRegisterSnapshot().sr };
      default:
        return { ok: false, value: 0 };
    }
  }

  write(offset: number, value: number): boolean {
    const uval = value >>> 0;
    switch (offset) {
      case WDT_KR_OFFSET: {
        const key = uval & 0xffff;
        if (key === WDT_KR_UNLOCK) {
          this.unlocked = true;
        } else if (key === WDT_KR_ENABLE) {
          this.enabled = true;
          this.unlocked = false;
          this.counter = Math.max(1, this.rlr);
          this.pscCounter = 0;
        } else if (key === WDT_KR_KICK && this.enabled) {
          this.counter = Math.max(1, this.rlr);
          this.pscCounter = 0;
        }
        return true;
      }
      case WDT_PR_OFFSET:
        if (this.unlocked || !this.enabled) {
          this.pr = uval & 0xffff;
        }
        return true;
      case WDT_RLR_OFFSET:
        if (this.unlocked || !this.enabled) {
          this.rlr = uval & 0xffff;
        }
        return true;
      case WDT_SR_OFFSET:
        return true;
      default:
        return false;
    }
  }
}

const CAN_FD_DLC_LENGTHS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 12, 16, 20, 24, 32, 48, 64] as const;

export function canDlcToBytes(dlc: number, fdf = true): number {
  const d = dlc & CAN0_DLC_MASK;
  if (!fdf) {
    return Math.min(d, 8);
  }
  return CAN_FD_DLC_LENGTHS[d] ?? 64;
}

export interface CanFdFrame {
  id: number;
  dlc: number;
  fdf: boolean;
  brs: boolean;
  data: Uint8Array;
}

export interface Can0RegisterSnapshot {
  cr: number;
  sr: number;
  ier: number;
  isr: number;
  btim: number;
  filt0Id: number;
  filt0Mask: number;
  filt1Id: number;
  filt1Mask: number;
  filt2Id: number;
  filt2Mask: number;
  filt3Id: number;
  filt3Mask: number;
  txId: number;
  txDlc: number;
  rxId: number;
  rxDlc: number;
}

export class Can0Peripheral implements MmioDevice {
  private cr = 0;
  private ier = 0;
  private isr = 0;
  private btim = 0;
  private readonly filters: Array<{ id: number; mask: number }> = [
    { id: 0, mask: 0 },
    { id: 0, mask: 0 },
    { id: 0, mask: 0 },
    { id: 0, mask: 0 },
  ];
  private txId = 0;
  private txDlc = 0;
  private readonly txData = new Uint32Array(16);
  private readonly txFifo: CanFdFrame[] = [];
  private readonly rxFifo: CanFdFrame[] = [];
  private txDrainReadyCycle: number | null = null;
  private lastCycle = 0;
  private busOff = false;
  private errCnt = 0;
  private onIrqActive?: () => void;
  private onTxFrame?: (frame: CanFdFrame, cycle: number) => void;
  private onRxFrame?: (frame: CanFdFrame, cycle: number) => void;

  setOnIrqActive(cb?: () => void): void {
    this.onIrqActive = cb;
  }

  setOnTxFrame(cb?: (frame: CanFdFrame, cycle: number) => void): void {
    this.onTxFrame = cb;
  }

  setOnRxFrame(cb?: (frame: CanFdFrame, cycle: number) => void): void {
    this.onRxFrame = cb;
  }

  reset(): void {
    this.cr = 0;
    this.ier = 0;
    this.isr = 0;
    this.btim = 0;
    for (const f of this.filters) {
      f.id = 0;
      f.mask = 0;
    }
    this.txId = 0;
    this.txDlc = 0;
    this.txData.fill(0);
    this.txFifo.length = 0;
    this.rxFifo.length = 0;
    this.txDrainReadyCycle = null;
    this.lastCycle = 0;
    this.busOff = false;
    this.errCnt = 0;
  }

  setCycleCount(cycles: number): void {
    this.lastCycle = cycles;
    while (
      this.txFifo.length > 0 &&
      !this.busOff &&
      (this.cr & CAN0_CR_EN) !== 0 &&
      this.txDrainReadyCycle !== null &&
      cycles >= this.txDrainReadyCycle
    ) {
      const frame = this.txFifo.shift()!;
      if ((this.cr & CAN0_CR_LOOPBACK) !== 0) {
        this.enqueueRxFrame(frame, cycles);
      } else {
        this.onTxFrame?.(frame, cycles);
      }
      if (this.txFifo.length > 0) {
        this.txDrainReadyCycle += CAN0_TX_FRAME_CYCLES;
      } else {
        this.txDrainReadyCycle = null;
        this.isr = (this.isr | CAN0_ISR_TXIF) >>> 0;
        if ((this.ier & CAN0_IER_TXIE) !== 0) {
          this.onIrqActive?.();
        }
      }
    }
  }

  setBusOff(busOff: boolean, errCnt = busOff ? 255 : 0): void {
    this.busOff = busOff;
    this.errCnt = Math.max(0, Math.min(255, Math.trunc(errCnt)));
    if (busOff) {
      this.isr = (this.isr | CAN0_ISR_ERRIF) >>> 0;
      if ((this.ier & CAN0_IER_ERRIE) !== 0) {
        this.onIrqActive?.();
      }
    }
  }

  private matchesFilter(id: number): boolean {
    const stdId = id & 0x7ff;
    for (const f of this.filters) {
      const active = (f.mask & CAN0_FILT_EN) !== 0 || (f.mask & 0x7ff) !== 0 || (f.id & 0x7ff) !== 0;
      if (!active) {
        continue;
      }
      const mask = f.mask & 0x7ff;
      const filtId = f.id & 0x7ff;
      if ((stdId & mask) === (filtId & mask)) {
        return true;
      }
    }
    return false;
  }

  enqueueRxFrame(frame: CanFdFrame, cycle = this.lastCycle): boolean {
    if ((this.cr & CAN0_CR_EN) === 0 || this.busOff) {
      return false;
    }
    if (!this.matchesFilter(frame.id)) {
      return false;
    }
    if (this.rxFifo.length >= CAN0_RX_FIFO_CAPACITY) {
      return false;
    }
    const byteLen = canDlcToBytes(frame.dlc, frame.fdf);
    const data = new Uint8Array(byteLen);
    data.set(frame.data.subarray(0, byteLen));
    const stored: CanFdFrame = {
      id: frame.id & 0x7ff,
      dlc: frame.dlc & CAN0_DLC_MASK,
      fdf: frame.fdf,
      brs: frame.brs,
      data,
    };
    this.rxFifo.push(stored);
    this.isr = (this.isr | CAN0_ISR_RXIF) >>> 0;
    if ((this.ier & CAN0_IER_RXIE) !== 0) {
      this.onIrqActive?.();
    }
    this.onRxFrame?.(stored, cycle);
    return true;
  }

  private getStatusRegister(): number {
    let sr = 0;
    if (this.rxFifo.length > 0) {
      sr |= CAN0_SR_RXNE;
    }
    if (this.txFifo.length === 0) {
      sr |= CAN0_SR_TX_EMPTY;
    }
    if (this.busOff) {
      sr |= CAN0_SR_BUS_OFF;
    }
    if (this.txFifo.length >= CAN0_TX_FIFO_CAPACITY) {
      sr |= CAN0_SR_TX_FULL;
    }
    sr |= (this.errCnt & 0xff) << CAN0_SR_ERR_CNT_SHIFT;
    return sr >>> 0;
  }

  private getHeadRxDlcReg(): number {
    const head = this.rxFifo[0];
    if (!head) {
      return 0;
    }
    return (
      ((head.dlc & CAN0_DLC_MASK) |
        (head.fdf ? CAN0_DLC_FDF : 0) |
        (head.brs ? CAN0_DLC_BRS : 0)) >>>
      0
    );
  }

  private getHeadRxWord(wordIdx: number): number {
    const head = this.rxFifo[0];
    if (!head) {
      return 0;
    }
    const base = wordIdx * 4;
    const b0 = head.data[base] ?? 0;
    const b1 = head.data[base + 1] ?? 0;
    const b2 = head.data[base + 2] ?? 0;
    const b3 = head.data[base + 3] ?? 0;
    return ((b0 | (b1 << 8) | (b2 << 16) | (b3 << 24)) >>> 0);
  }

  private resolveFilterSlot(offset: number): { bank: { id: number; mask: number }; isId: boolean } | null {
    if (
      offset < CAN0_FILT0_ID_OFFSET ||
      offset > CAN0_FILT3_MASK_OFFSET ||
      (offset - CAN0_FILT0_ID_OFFSET) % 4 !== 0
    ) {
      return null;
    }
    const wordIdx = (offset - CAN0_FILT0_ID_OFFSET) >>> 2;
    return {
      bank: this.filters[wordIdx >>> 1]!,
      isId: (wordIdx & 1) === 0,
    };
  }

  getRegisterSnapshot(): Can0RegisterSnapshot {
    return {
      cr: this.cr >>> 0,
      sr: this.getStatusRegister(),
      ier: this.ier >>> 0,
      isr: this.isr >>> 0,
      btim: this.btim >>> 0,
      filt0Id: this.filters[0].id >>> 0,
      filt0Mask: this.filters[0].mask >>> 0,
      filt1Id: this.filters[1].id >>> 0,
      filt1Mask: this.filters[1].mask >>> 0,
      filt2Id: this.filters[2].id >>> 0,
      filt2Mask: this.filters[2].mask >>> 0,
      filt3Id: this.filters[3].id >>> 0,
      filt3Mask: this.filters[3].mask >>> 0,
      txId: this.txId >>> 0,
      txDlc: this.txDlc >>> 0,
      rxId: (this.rxFifo[0]?.id ?? 0) >>> 0,
      rxDlc: this.getHeadRxDlcReg(),
    };
  }

  read(offset: number): MmioReadResult {
    switch (offset) {
      case CAN0_CR_OFFSET:
        return { ok: true, value: this.cr >>> 0 };
      case CAN0_SR_OFFSET:
        return { ok: true, value: this.getStatusRegister() };
      case CAN0_IER_OFFSET:
        return { ok: true, value: this.ier >>> 0 };
      case CAN0_ISR_OFFSET:
        return { ok: true, value: this.isr >>> 0 };
      case CAN0_BTIM_OFFSET:
        return { ok: true, value: this.btim >>> 0 };
      case CAN0_TX_ID_OFFSET:
        return { ok: true, value: this.txId >>> 0 };
      case CAN0_TX_DLC_OFFSET:
        return { ok: true, value: this.txDlc >>> 0 };
      case CAN0_RX_ID_OFFSET:
        return { ok: true, value: (this.rxFifo[0]?.id ?? 0) >>> 0 };
      case CAN0_RX_DLC_OFFSET:
        return { ok: true, value: this.getHeadRxDlcReg() };
      default: {
        const filtSlot = this.resolveFilterSlot(offset);
        if (filtSlot) {
          return { ok: true, value: (filtSlot.isId ? filtSlot.bank.id : filtSlot.bank.mask) >>> 0 };
        }
        if (offset >= CAN0_TX_DATA_OFFSET && offset < CAN0_TX_DATA_OFFSET + 64 && (offset - CAN0_TX_DATA_OFFSET) % 4 === 0) {
          const idx = (offset - CAN0_TX_DATA_OFFSET) >>> 2;
          return { ok: true, value: (this.txData[idx] ?? 0) >>> 0 };
        }
        if (offset >= CAN0_RX_DATA_OFFSET && offset < CAN0_RX_DATA_OFFSET + 64 && (offset - CAN0_RX_DATA_OFFSET) % 4 === 0) {
          const idx = (offset - CAN0_RX_DATA_OFFSET) >>> 2;
          return { ok: true, value: this.getHeadRxWord(idx) };
        }
        return { ok: false, value: 0 };
      }
    }
  }

  write(offset: number, value: number): boolean {
    const uval = value >>> 0;
    switch (offset) {
      case CAN0_CR_OFFSET: {
        const wasEnabled = (this.cr & CAN0_CR_EN) !== 0;
        this.cr = uval & 0x0f;
        const isEnabled = (this.cr & CAN0_CR_EN) !== 0;
        if (!wasEnabled && isEnabled) {
          this.busOff = false;
          this.errCnt = 0;
        }
        return true;
      }
      case CAN0_SR_OFFSET:
        return true;
      case CAN0_IER_OFFSET:
        this.ier = uval & 0x07;
        return true;
      case CAN0_ISR_OFFSET:
        this.isr = (this.isr & ~uval) >>> 0;
        return true;
      case CAN0_BTIM_OFFSET:
        this.btim = uval;
        return true;
      case CAN0_TX_ID_OFFSET:
        this.txId = uval & 0x7ff;
        return true;
      case CAN0_TX_DLC_OFFSET: {
        this.txDlc = uval;
        if ((this.cr & CAN0_CR_EN) === 0 || this.busOff) {
          return true;
        }
        if (this.txFifo.length >= CAN0_TX_FIFO_CAPACITY) {
          return true;
        }
        const dlc = uval & CAN0_DLC_MASK;
        const fdf = (uval & CAN0_DLC_FDF) !== 0 || (this.cr & CAN0_CR_FDF) !== 0;
        const brs = (uval & CAN0_DLC_BRS) !== 0 || (this.cr & CAN0_CR_BRS) !== 0;
        const byteLen = canDlcToBytes(dlc, fdf);
        const data = new Uint8Array(byteLen);
        for (let i = 0; i < byteLen; i++) {
          const w = this.txData[i >>> 2] ?? 0;
          data[i] = (w >>> ((i & 3) * 8)) & 0xff;
        }
        this.txFifo.push({
          id: this.txId & 0x7ff,
          dlc,
          fdf,
          brs,
          data,
        });
        if (this.txDrainReadyCycle === null) {
          this.txDrainReadyCycle = this.lastCycle + CAN0_TX_FRAME_CYCLES;
        }
        return true;
      }
      case CAN0_RX_ID_OFFSET:
      case CAN0_RX_DLC_OFFSET:
        if (this.rxFifo.length > 0) {
          this.rxFifo.shift();
        }
        return true;
      default: {
        const filtSlot = this.resolveFilterSlot(offset);
        if (filtSlot) {
          if (filtSlot.isId) {
            filtSlot.bank.id = uval;
          } else {
            filtSlot.bank.mask = uval;
          }
          return true;
        }
        if (offset >= CAN0_TX_DATA_OFFSET && offset < CAN0_TX_DATA_OFFSET + 64 && (offset - CAN0_TX_DATA_OFFSET) % 4 === 0) {
          const idx = (offset - CAN0_TX_DATA_OFFSET) >>> 2;
          this.txData[idx] = uval;
          return true;
        }
        return false;
      }
    }
  }
}

export interface Plc0Frame {
  data: Uint8Array;
}

export interface Plc0RegisterSnapshot {
  cr: number;
  sr: number;
  ier: number;
  isr: number;
  macLo: number;
  macHi: number;
  txLen: number;
  rxLen: number;
  nmk0: number;
  nmk1: number;
  nmk2: number;
  nmk3: number;
  nid0: number;
  nid1: number;
  tcpPeerIp: readonly number[];
  tcpPeerPort: number;
  tcpConnected: boolean;
  tcpTxLen: number;
  tcpRxLen: number;
}

export class Plc0Peripheral implements MmioDevice {
  private cr = 0;
  private ier = 0;
  private isr = 0;
  private macLo = PLC0_DEFAULT_MAC_LO;
  private macHi = PLC0_DEFAULT_MAC_HI;
  private readonly nmk = new Uint32Array(4);
  private readonly nid = new Uint32Array(2);
  private tcpCmd = 0;
  private readonly tcpPeerIp = new Uint32Array(4);
  private tcpPeerPort = 0;
  private tcpConnected = false;
  private tcpTxTargetLen = 0;
  private tcpTxWordCursor = 0;
  private readonly tcpTxStaging = new Uint8Array(PLC0_MAX_TCP_LEN);
  private tcpTxReadyPayload: Uint8Array | null = null;
  private readonly tcpRxQueue: Uint8Array[] = [];
  private tcpRxWordCursor = 0;
  private linkUp = true;
  private txTargetLen = 0;
  private txWordCursor = 0;
  private readonly txStaging = new Uint8Array(PLC0_MAX_FRAME_LEN);
  private readonly txFifo: Plc0Frame[] = [];
  private readonly rxFifo: Plc0Frame[] = [];
  private rxWordCursor = 0;
  private txDrainReadyCycle: number | null = null;
  private lastCycle = 0;
  private onIrqActive?: () => void;
  private onTxFrame?: (frame: Plc0Frame, cycle: number) => void;
  private onRxFrame?: (frame: Plc0Frame, cycle: number) => void;
  private onTcpConnect?: (peerIp: readonly number[], peerPort: number, cycle: number) => boolean | void;
  private onTcpTxPayload?: (payload: Uint8Array, cycle: number) => void;
  private onTcpClose?: (cycle: number) => void;

  setOnIrqActive(cb?: () => void): void {
    this.onIrqActive = cb;
  }

  setOnTxFrame(cb?: (frame: Plc0Frame, cycle: number) => void): void {
    this.onTxFrame = cb;
  }

  setOnRxFrame(cb?: (frame: Plc0Frame, cycle: number) => void): void {
    this.onRxFrame = cb;
  }

  setOnTcpConnect(cb?: (peerIp: readonly number[], peerPort: number, cycle: number) => boolean | void): void {
    this.onTcpConnect = cb;
  }

  setOnTcpTxPayload(cb?: (payload: Uint8Array, cycle: number) => void): void {
    this.onTcpTxPayload = cb;
  }

  setOnTcpClose(cb?: (cycle: number) => void): void {
    this.onTcpClose = cb;
  }

  reset(): void {
    this.cr = 0;
    this.ier = 0;
    this.isr = 0;
    this.macLo = PLC0_DEFAULT_MAC_LO;
    this.macHi = PLC0_DEFAULT_MAC_HI;
    this.nmk.fill(0);
    this.nid.fill(0);
    this.tcpCmd = 0;
    this.tcpPeerIp.fill(0);
    this.tcpPeerPort = 0;
    this.tcpConnected = false;
    this.tcpTxTargetLen = 0;
    this.tcpTxWordCursor = 0;
    this.tcpTxStaging.fill(0);
    this.tcpTxReadyPayload = null;
    this.tcpRxQueue.length = 0;
    this.tcpRxWordCursor = 0;
    this.linkUp = true;
    this.txTargetLen = 0;
    this.txWordCursor = 0;
    this.txStaging.fill(0);
    this.txFifo.length = 0;
    this.rxFifo.length = 0;
    this.rxWordCursor = 0;
    this.txDrainReadyCycle = null;
    this.lastCycle = 0;
  }

  setLinkUp(up: boolean): void {
    if (this.linkUp === up) return;
    this.linkUp = up;
    if (!up && this.tcpConnected) {
      this.closeTcpSocket(this.lastCycle);
    }
    this.isr = (this.isr | PLC0_ISR_LINK_IF) >>> 0;
    if ((this.ier & PLC0_IER_LINK_IE) !== 0) {
      this.onIrqActive?.();
    }
  }

  setCycleCount(cycles: number): void {
    this.lastCycle = cycles;
    while (
      this.txFifo.length > 0 &&
      (this.cr & PLC0_CR_EN) !== 0 &&
      this.txDrainReadyCycle !== null &&
      cycles >= this.txDrainReadyCycle
    ) {
      const frame = this.txFifo.shift()!;
      if ((this.cr & PLC0_CR_LOOPBACK) !== 0) {
        this.enqueueRxFrame(frame, cycles);
      } else {
        this.onTxFrame?.(frame, cycles);
      }
      if (this.txFifo.length > 0) {
        this.txDrainReadyCycle += PLC0_TX_FRAME_CYCLES;
      } else {
        this.txDrainReadyCycle = null;
        this.isr = (this.isr | PLC0_ISR_L2_TXIF) >>> 0;
        if ((this.ier & PLC0_IER_L2_TXIE) !== 0) {
          this.onIrqActive?.();
        }
      }
    }
  }

  enqueueRxFrame(frame: Plc0Frame, cycle: number): boolean {
    if ((this.cr & PLC0_CR_EN) === 0 || this.rxFifo.length >= PLC0_RX_FIFO_CAPACITY) {
      return false;
    }
    if (frame.data.length < PLC0_MIN_FRAME_LEN || frame.data.length > PLC0_MAX_FRAME_LEN) {
      return false;
    }
    const copy: Plc0Frame = {
      data: new Uint8Array(frame.data),
    };
    this.rxFifo.push(copy);
    this.onRxFrame?.(copy, cycle);
    this.isr = (this.isr | PLC0_ISR_L2_RXIF) >>> 0;
    if ((this.ier & PLC0_IER_L2_RXIE) !== 0) {
      this.onIrqActive?.();
    }
    return true;
  }

  enqueueTcpRxPayload(payload: Uint8Array): boolean {
    if ((this.cr & PLC0_CR_EN) === 0 || !this.tcpConnected) {
      return false;
    }
    if (payload.length === 0 || payload.length > PLC0_MAX_TCP_LEN) {
      return false;
    }
    if (this.tcpRxQueue.length >= PLC0_RX_FIFO_CAPACITY) {
      return false;
    }
    this.tcpRxQueue.push(new Uint8Array(payload));
    return true;
  }

  private closeTcpSocket(cycle: number): void {
    const wasConnected = this.tcpConnected;
    this.tcpConnected = false;
    this.tcpTxTargetLen = 0;
    this.tcpTxWordCursor = 0;
    this.tcpTxReadyPayload = null;
    this.tcpRxQueue.length = 0;
    this.tcpRxWordCursor = 0;
    if (wasConnected) {
      this.onTcpClose?.(cycle);
    }
  }

  private computeSr(): number {
    let sr = 0;
    if (this.rxFifo.length > 0) {
      sr |= PLC0_SR_L2_RXNE;
    }
    if ((this.cr & PLC0_CR_EN) !== 0 && this.linkUp) {
      sr |= PLC0_SR_LINK_UP;
    }
    if ((this.cr & PLC0_CR_EN) !== 0 && this.linkUp && this.tcpConnected) {
      sr |= PLC0_SR_TCP_CONN;
    }
    if (this.tcpRxQueue.length > 0) {
      sr |= PLC0_SR_TCP_RXNE;
    }
    if (this.txFifo.length === 0) {
      sr |= PLC0_SR_L2_TX_EMPTY;
    }
    if (this.txFifo.length >= PLC0_TX_FIFO_CAPACITY) {
      sr |= PLC0_SR_L2_TX_FULL;
    }
    return sr >>> 0;
  }

  private readWordFromQueue(queue: { length: number; [0]?: Uint8Array; shift(): unknown }, cursor: number): { word: number; nextCursor: number } {
    const head = queue[0];
    if (!head) {
      return { word: 0, nextCursor: cursor };
    }
    const byteBase = cursor * 4;
    const b0 = head[byteBase] ?? 0;
    const b1 = head[byteBase + 1] ?? 0;
    const b2 = head[byteBase + 2] ?? 0;
    const b3 = head[byteBase + 3] ?? 0;
    const word = (b0 | (b1 << 8) | (b2 << 16) | (b3 << 24)) >>> 0;
    const nextCursor = cursor + 1;
    if (nextCursor * 4 >= head.length) {
      queue.shift();
      return { word, nextCursor: 0 };
    }
    return { word, nextCursor };
  }

  private writeWordToStaging(staging: Uint8Array, wordCursor: number, targetLen: number, uval: number): number {
    const byteBase = wordCursor * 4;
    if (byteBase < targetLen) {
      staging[byteBase] = uval & 0xff;
      if (byteBase + 1 < targetLen) staging[byteBase + 1] = (uval >>> 8) & 0xff;
      if (byteBase + 2 < targetLen) staging[byteBase + 2] = (uval >>> 16) & 0xff;
      if (byteBase + 3 < targetLen) staging[byteBase + 3] = (uval >>> 24) & 0xff;
    }
    return wordCursor + 1;
  }

  private readTcpRxWord(): number {
    const res = this.readWordFromQueue(this.tcpRxQueue, this.tcpRxWordCursor);
    this.tcpRxWordCursor = res.nextCursor;
    return res.word;
  }

  private readRxWord(): number {
    if (this.rxFifo.length === 0) {
      return 0;
    }
    const head = this.rxFifo[0]!;
    const byteBase = this.rxWordCursor * 4;
    const b0 = head.data[byteBase] ?? 0;
    const b1 = head.data[byteBase + 1] ?? 0;
    const b2 = head.data[byteBase + 2] ?? 0;
    const b3 = head.data[byteBase + 3] ?? 0;
    const word = (b0 | (b1 << 8) | (b2 << 16) | (b3 << 24)) >>> 0;
    this.rxWordCursor += 1;
    if (this.rxWordCursor * 4 >= head.data.length) {
      this.rxFifo.shift();
      this.rxWordCursor = 0;
    }
    return word;
  }

  getRegisterSnapshot(): Plc0RegisterSnapshot {
    return {
      cr: this.cr >>> 0,
      sr: this.computeSr(),
      ier: this.ier >>> 0,
      isr: this.isr >>> 0,
      macLo: this.macLo >>> 0,
      macHi: this.macHi >>> 0,
      txLen: this.txTargetLen >>> 0,
      rxLen: (this.rxFifo.length > 0 ? this.rxFifo[0]!.data.length : 0) >>> 0,
      nmk0: this.nmk[0]! >>> 0,
      nmk1: this.nmk[1]! >>> 0,
      nmk2: this.nmk[2]! >>> 0,
      nmk3: this.nmk[3]! >>> 0,
      nid0: this.nid[0]! >>> 0,
      nid1: this.nid[1]! >>> 0,
      tcpPeerIp: [
        this.tcpPeerIp[0]! >>> 0,
        this.tcpPeerIp[1]! >>> 0,
        this.tcpPeerIp[2]! >>> 0,
        this.tcpPeerIp[3]! >>> 0,
      ],
      tcpPeerPort: this.tcpPeerPort >>> 0,
      tcpConnected: this.tcpConnected,
      tcpTxLen: this.tcpTxTargetLen >>> 0,
      tcpRxLen: (this.tcpRxQueue.length > 0 ? this.tcpRxQueue[0]!.length : 0) >>> 0,
    };
  }

  read(offset: number): MmioReadResult {
    switch (offset) {
      case PLC0_CR_OFFSET:
        return { ok: true, value: this.cr >>> 0 };
      case PLC0_SR_OFFSET:
        return { ok: true, value: this.computeSr() };
      case PLC0_IER_OFFSET:
        return { ok: true, value: this.ier >>> 0 };
      case PLC0_ISR_OFFSET:
        return { ok: true, value: this.isr >>> 0 };
      case PLC0_MAC_LO_OFFSET:
        return { ok: true, value: this.macLo >>> 0 };
      case PLC0_MAC_HI_OFFSET:
        return { ok: true, value: this.macHi >>> 0 };
      case PLC0_TX_LEN_OFFSET:
        return { ok: true, value: this.txTargetLen >>> 0 };
      case PLC0_TX_FIFO_OFFSET:
        return { ok: true, value: 0 };
      case PLC0_RX_LEN_OFFSET:
        return { ok: true, value: (this.rxFifo.length > 0 ? this.rxFifo[0]!.data.length : 0) >>> 0 };
      case PLC0_RX_FIFO_OFFSET:
        return { ok: true, value: this.readRxWord() };
      case PLC0_NID0_OFFSET:
        return { ok: true, value: this.nid[0]! >>> 0 };
      case PLC0_NID1_OFFSET:
        return { ok: true, value: this.nid[1]! >>> 0 };
      case PLC0_TCP_CMD_OFFSET:
        return { ok: true, value: this.tcpCmd >>> 0 };
      case PLC0_TCP_PEER_PORT_OFFSET:
        return { ok: true, value: this.tcpPeerPort >>> 0 };
      case PLC0_TCP_TX_LEN_OFFSET:
        return { ok: true, value: this.tcpTxTargetLen >>> 0 };
      case PLC0_TCP_TX_FIFO_OFFSET:
        return { ok: true, value: 0 };
      case PLC0_TCP_RX_LEN_OFFSET:
        return { ok: true, value: (this.tcpRxQueue.length > 0 ? this.tcpRxQueue[0]!.length : 0) >>> 0 };
      case PLC0_TCP_RX_FIFO_OFFSET:
        return { ok: true, value: this.readTcpRxWord() };
      default:
        if (offset >= PLC0_NMK0_OFFSET && offset <= PLC0_NMK3_OFFSET && (offset - PLC0_NMK0_OFFSET) % 4 === 0) {
          return { ok: true, value: this.nmk[(offset - PLC0_NMK0_OFFSET) >>> 2]! >>> 0 };
        }
        if (
          offset >= PLC0_TCP_PEER_IP0_OFFSET &&
          offset <= PLC0_TCP_PEER_IP3_OFFSET &&
          (offset - PLC0_TCP_PEER_IP0_OFFSET) % 4 === 0
        ) {
          return { ok: true, value: this.tcpPeerIp[(offset - PLC0_TCP_PEER_IP0_OFFSET) >>> 2]! >>> 0 };
        }
        return { ok: false, value: 0 };
    }
  }

  write(offset: number, value: number): boolean {
    const uval = value >>> 0;
    switch (offset) {
      case PLC0_CR_OFFSET: {
        const wasEnabled = (this.cr & PLC0_CR_EN) !== 0;
        this.cr = uval;
        const isEnabled = (this.cr & PLC0_CR_EN) !== 0;
        if (wasEnabled && !isEnabled) {
          this.txTargetLen = 0;
          this.txWordCursor = 0;
          this.txFifo.length = 0;
          this.rxFifo.length = 0;
          this.rxWordCursor = 0;
          this.txDrainReadyCycle = null;
          this.closeTcpSocket(this.lastCycle);
        }
        return true;
      }
      case PLC0_SR_OFFSET:
        return true;
      case PLC0_IER_OFFSET:
        this.ier = uval & (PLC0_IER_L2_RXIE | PLC0_IER_L2_TXIE | PLC0_IER_LINK_IE);
        return true;
      case PLC0_ISR_OFFSET:
        this.isr = (this.isr & ~uval) >>> 0;
        return true;
      case PLC0_MAC_LO_OFFSET:
        this.macLo = uval;
        return true;
      case PLC0_MAC_HI_OFFSET:
        this.macHi = uval & 0xffff;
        return true;
      case PLC0_TX_LEN_OFFSET:
        if (uval >= PLC0_MIN_FRAME_LEN && uval <= PLC0_MAX_FRAME_LEN) {
          this.txTargetLen = uval;
          this.txWordCursor = 0;
          this.txStaging.fill(0);
        } else {
          this.txTargetLen = 0;
          this.txWordCursor = 0;
        }
        return true;
      case PLC0_TX_FIFO_OFFSET: {
        if (this.txTargetLen < PLC0_MIN_FRAME_LEN || this.txTargetLen > PLC0_MAX_FRAME_LEN) {
          return true;
        }
        this.txWordCursor = this.writeWordToStaging(this.txStaging, this.txWordCursor, this.txTargetLen, uval);
        if (this.txWordCursor * 4 >= this.txTargetLen) {
          if ((this.cr & PLC0_CR_EN) !== 0 && this.txFifo.length < PLC0_TX_FIFO_CAPACITY) {
            this.txFifo.push({
              data: this.txStaging.slice(0, this.txTargetLen),
            });
            if (this.txDrainReadyCycle === null) {
              this.txDrainReadyCycle = this.lastCycle + PLC0_TX_FRAME_CYCLES;
            }
          }
          this.txTargetLen = 0;
          this.txWordCursor = 0;
        }
        return true;
      }
      case PLC0_RX_LEN_OFFSET:
        if (this.rxFifo.length > 0) {
          this.rxFifo.shift();
          this.rxWordCursor = 0;
        }
        return true;
      case PLC0_RX_FIFO_OFFSET:
        return true;
      case PLC0_NID0_OFFSET:
        this.nid[0] = uval;
        return true;
      case PLC0_NID1_OFFSET:
        this.nid[1] = uval & 0x00ffffff;
        return true;
      case PLC0_TCP_CMD_OFFSET:
        this.tcpCmd = uval;
        if (uval === PLC0_TCP_CMD_CONNECT) {
          if ((this.cr & PLC0_CR_EN) !== 0 && this.linkUp && this.tcpPeerPort > 0) {
            const accepted = this.onTcpConnect?.(Array.from(this.tcpPeerIp), this.tcpPeerPort, this.lastCycle);
            if (accepted !== false) {
              this.tcpConnected = true;
            }
          }
        } else if (uval === PLC0_TCP_CMD_SEND) {
          if ((this.cr & PLC0_CR_EN) !== 0 && this.linkUp && this.tcpConnected && this.tcpTxReadyPayload) {
            const payload = this.tcpTxReadyPayload;
            this.tcpTxReadyPayload = null;
            this.tcpTxTargetLen = 0;
            this.tcpTxWordCursor = 0;
            this.onTcpTxPayload?.(payload, this.lastCycle);
          }
        } else if (uval === PLC0_TCP_CMD_CLOSE) {
          this.closeTcpSocket(this.lastCycle);
        }
        return true;
      case PLC0_TCP_PEER_PORT_OFFSET:
        this.tcpPeerPort = uval & 0xffff;
        return true;
      case PLC0_TCP_TX_LEN_OFFSET:
        if (uval >= 1 && uval <= PLC0_MAX_TCP_LEN) {
          this.tcpTxTargetLen = uval;
          this.tcpTxWordCursor = 0;
          this.tcpTxStaging.fill(0);
          this.tcpTxReadyPayload = null;
        } else {
          this.tcpTxTargetLen = 0;
          this.tcpTxWordCursor = 0;
          this.tcpTxReadyPayload = null;
        }
        return true;
      case PLC0_TCP_TX_FIFO_OFFSET: {
        if (this.tcpTxTargetLen < 1 || this.tcpTxTargetLen > PLC0_MAX_TCP_LEN) {
          return true;
        }
        this.tcpTxWordCursor = this.writeWordToStaging(
          this.tcpTxStaging,
          this.tcpTxWordCursor,
          this.tcpTxTargetLen,
          uval,
        );
        if (this.tcpTxWordCursor * 4 >= this.tcpTxTargetLen) {
          this.tcpTxReadyPayload = this.tcpTxStaging.slice(0, this.tcpTxTargetLen);
        }
        return true;
      }
      case PLC0_TCP_RX_LEN_OFFSET:
        if (this.tcpRxQueue.length > 0) {
          this.tcpRxQueue.shift();
          this.tcpRxWordCursor = 0;
        }
        return true;
      case PLC0_TCP_RX_FIFO_OFFSET:
        return true;
      default:
        if (offset >= PLC0_NMK0_OFFSET && offset <= PLC0_NMK3_OFFSET && (offset - PLC0_NMK0_OFFSET) % 4 === 0) {
          this.nmk[(offset - PLC0_NMK0_OFFSET) >>> 2] = uval;
          return true;
        }
        if (
          offset >= PLC0_TCP_PEER_IP0_OFFSET &&
          offset <= PLC0_TCP_PEER_IP3_OFFSET &&
          (offset - PLC0_TCP_PEER_IP0_OFFSET) % 4 === 0
        ) {
          this.tcpPeerIp[(offset - PLC0_TCP_PEER_IP0_OFFSET) >>> 2] = uval;
          return true;
        }
        return false;
    }
  }
}

export class PeripheralBus {
  private readonly sys = new SysPeripheral();
  private readonly gpio = new GpioPeripheral();
  private readonly uart0 = new Uart0Peripheral();
  private readonly adc0 = new Adc0Peripheral();
  private readonly irqCtrl = new IrqCtrlPeripheral();
  private readonly tim0 = new Tim0Peripheral();
  private readonly exti = new ExtiPeripheral();
  private readonly wdt = new WdtPeripheral();
  private readonly can0 = new Can0Peripheral();
  private readonly plc0 = new Plc0Peripheral();
  private onGpioWrite?: () => void;
  private onWatchdogTimeout?: () => void;
  private onContactorStateChange?: () => void;
  private onCpVoltageChange?: (cycle: number, cpMv: number, ppMv: number) => void;
  private lastCycleCount = -1;
  private lastNotifiedCpMv = DEFAULT_CP_VOLTAGE_MV;
  private diodeShort = false;
  private glitchStartCycle = -1;
  private glitchEndCycle = -1;
  private glitchMv = 0;
  private contactorMainClosed = false;
  private contactorTransitionActive = false;
  private contactorTargetClosed = false;
  private contactorTransitionDoneCycle = 0;
  private relayWelded = false;
  private evccInletMode = false;
  private evseCpPwmDutyPermille: number | null = null;
  private evseCpPwmPeriodCycles = 10_000;
  private inletLocked = false;
  private inletLockTransitionActive = false;
  private inletLockTarget = false;
  private inletLockTransitionDoneCycle = 0;
  private inletLockStall = false;

  constructor() {
    this.adc0.setCpVoltageProvider(() => this.getCpVoltageMv());
    this.adc0.setOnIrqActive(() => this.irqCtrl.raiseIrq(IRQ_NUM_ADC0));
    this.tim0.setOnIrqActive(() => this.irqCtrl.raiseIrq(IRQ_NUM_TIM0));
    this.tim0.setOnStateChange((cycle) => this.notifyIfCpChanged(cycle));
    this.tim0.setOnTrgo((cycle) => this.adc0.triggerFromTim0(cycle));
    this.exti.setOnIrqActive(() => this.irqCtrl.raiseIrq(IRQ_NUM_EXTI));
    this.wdt.setOnTimeout(() => this.onWatchdogTimeout?.());
    this.can0.setOnIrqActive(() => this.irqCtrl.raiseIrq(IRQ_NUM_CAN0));
    this.plc0.setOnIrqActive(() => this.irqCtrl.raiseIrq(IRQ_NUM_PLC0));
  }

  private notifyIfCpChanged(cycle: number): void {
    const nextCp = this.getCpVoltageMv();
    if (nextCp !== this.lastNotifiedCpMv) {
      this.lastNotifiedCpMv = nextCp;
      this.onCpVoltageChange?.(cycle, nextCp, this.adc0.getPpVoltageMv());
    }
  }

  setOnGpioWrite(cb?: () => void): void {
    this.onGpioWrite = cb;
  }

  setOnCpVoltageChange(cb?: (cycle: number, cpMv: number, ppMv: number) => void): void {
    this.onCpVoltageChange = cb;
  }

  setOnUartTx(cb?: (byte: number, cycle: number) => void): void {
    this.uart0.setOnTxByte(cb);
  }

  setOnAdc0Eoc(cb?: (cycle: number) => void): void {
    this.adc0.setOnEoc(cb);
  }

  setOnWatchdogTimeout(cb?: () => void): void {
    this.onWatchdogTimeout = cb;
  }

  setOnContactorStateChange(cb?: () => void): void {
    this.onContactorStateChange = cb;
  }

  private scheduleContactorFromCoil(currentCycle: number): void {
    if (this.evccInletMode) {
      this.scheduleInletLockFromCmd(currentCycle);
      return;
    }
    const coilOn = this.gpio.isOutputPinHigh(PIN_CONTACTOR_COIL);
    if (this.contactorTransitionActive) {
      if (coilOn === this.contactorMainClosed) {
        this.contactorTransitionActive = false;
      } else if (coilOn !== this.contactorTargetClosed) {
        this.contactorTargetClosed = coilOn;
        this.contactorTransitionDoneCycle = Math.max(0, currentCycle) + CONTACTOR_DELAY_CYCLES;
      }
      return;
    }
    if (coilOn !== this.contactorMainClosed) {
      this.contactorTargetClosed = coilOn;
      this.contactorTransitionActive = true;
      this.contactorTransitionDoneCycle = Math.max(0, currentCycle) + CONTACTOR_DELAY_CYCLES;
    }
  }

  private scheduleInletLockFromCmd(currentCycle: number): void {
    const cmdOn = this.gpio.isOutputPinHigh(PIN_INLET_LOCK_CMD);
    if (this.inletLockTransitionActive) {
      if (cmdOn === this.inletLocked && !this.inletLockStall) {
        this.inletLockTransitionActive = false;
      } else if (cmdOn !== this.inletLockTarget) {
        this.inletLockTarget = cmdOn;
        this.inletLockTransitionDoneCycle = Math.max(0, currentCycle) + INLET_LOCK_DELAY_CYCLES;
      }
      return;
    }
    if (cmdOn !== this.inletLocked || (cmdOn && this.inletLockStall)) {
      this.inletLockTarget = cmdOn;
      this.inletLockTransitionActive = true;
      this.inletLockTransitionDoneCycle = Math.max(0, currentCycle) + INLET_LOCK_DELAY_CYCLES;
    }
  }

  private applyEffectiveAux(): void {
    if (this.evccInletMode) {
      const fbOn = this.inletLockStall ? false : this.inletLocked;
      this.gpio.setExternalPin(PIN_INLET_LOCK_FB, fbOn);
      return;
    }
    const auxOn = this.relayWelded ? true : this.contactorMainClosed;
    this.gpio.setExternalPin(PIN_CONTACTOR_AUX, auxOn);
  }

  private resetCorePeripherals(wdtCycle: number): void {
    this.gpio.reset();
    this.uart0.reset();
    this.adc0.reset();
    this.irqCtrl.reset();
    this.tim0.reset();
    this.exti.reset();
    this.wdt.reset(wdtCycle);
    this.can0.reset();
    this.plc0.reset();
  }

  reset(): void {
    this.sys.reset();
    this.resetCorePeripherals(0);
    this.lastCycleCount = -1;
    this.glitchStartCycle = -1;
    this.glitchEndCycle = -1;
    this.contactorMainClosed = false;
    this.contactorTransitionActive = false;
    this.contactorTargetClosed = false;
    this.contactorTransitionDoneCycle = 0;
    this.relayWelded = false;
    this.inletLocked = false;
    this.inletLockTransitionActive = false;
    this.inletLockTarget = false;
    this.inletLockTransitionDoneCycle = 0;
    this.inletLockStall = false;
    this.lastNotifiedCpMv = this.getCpVoltageMv();
  }

  watchdogReset(currentCycle: number): void {
    this.sys.setWatchdogReset();
    this.sys.setCycleCount(currentCycle);
    this.resetCorePeripherals(currentCycle);
    this.lastCycleCount = currentCycle;
    this.scheduleContactorFromCoil(currentCycle);
    this.lastNotifiedCpMv = this.getCpVoltageMv();
  }

  raiseIrq(irqNum: number): void {
    this.irqCtrl.raiseIrq(irqNum);
  }

  getHighestPendingIrq(activePriority: number | null): PendingIrq | null {
    return this.irqCtrl.getHighestPendingIrq(activePriority);
  }

  setCycleCount(cycles: number): void {
    if (cycles === this.lastCycleCount) {
      return;
    }
    this.lastCycleCount = cycles;
    this.sys.setCycleCount(cycles);
    this.uart0.setCycleCount(cycles);
    this.tim0.setCycleCount(cycles);
    this.adc0.setCycleCount(cycles);
    this.wdt.setCycleCount(cycles);
    this.can0.setCycleCount(cycles);
    this.plc0.setCycleCount(cycles);
    if (this.contactorTransitionActive && cycles >= this.contactorTransitionDoneCycle) {
      this.contactorTransitionActive = false;
      this.contactorMainClosed = this.contactorTargetClosed;
      this.applyEffectiveAux();
      this.onContactorStateChange?.();
    }
    if (this.inletLockTransitionActive && cycles >= this.inletLockTransitionDoneCycle) {
      this.inletLockTransitionActive = false;
      this.inletLocked = this.inletLockStall ? false : this.inletLockTarget;
      this.applyEffectiveAux();
      this.onContactorStateChange?.();
    }
    this.notifyIfCpChanged(cycles);
  }

  setEvccInletMode(enabled: boolean): void {
    this.evccInletMode = enabled;
    if (enabled) {
      this.applyEffectiveAux();
      this.notifyIfCpChanged(Math.max(0, this.lastCycleCount));
    }
  }

  isEvccInletMode(): boolean {
    return this.evccInletMode;
  }

  setEvseCpPwmDutyPermille(dutyPermille: number | null, periodCycles = 10_000): void {
    this.evseCpPwmDutyPermille = dutyPermille;
    this.evseCpPwmPeriodCycles = Math.max(1, Math.round(periodCycles));
    this.tim0.setExternalCpPwmDutyPermille(dutyPermille, this.evseCpPwmPeriodCycles);
    this.notifyIfCpChanged(Math.max(0, this.lastCycleCount));
  }

  getEvseCpPwmDutyPermille(): number | null {
    return this.evseCpPwmDutyPermille;
  }

  setInletLockStall(stalled: boolean): void {
    this.inletLockStall = stalled;
    if (stalled) {
      this.inletLocked = false;
    }
    if (this.evccInletMode) {
      this.applyEffectiveAux();
      this.onContactorStateChange?.();
    }
  }

  isInletLockStalled(): boolean {
    return this.inletLockStall;
  }

  isInletLocked(): boolean {
    return this.inletLocked;
  }

  setAuxInput(on: boolean): void {
    this.gpio.setExternalPin(PIN_CONTACTOR_AUX, this.relayWelded ? true : on);
  }

  setRelayWelded(welded: boolean): void {
    this.relayWelded = welded;
    this.applyEffectiveAux();
    this.onContactorStateChange?.();
  }

  isRelayWelded(): boolean {
    return this.relayWelded;
  }

  isContactorClosed(): boolean {
    return this.contactorMainClosed;
  }

  setCpVoltageMv(mv: number): void {
    this.adc0.setCpVoltageMv(mv);
    this.lastNotifiedCpMv = this.getCpVoltageMv();
  }

  setPpVoltageMv(mv: number): void {
    this.adc0.setPpVoltageMv(mv);
  }

  setCurrentMa(ma: number): void {
    this.adc0.setCurrentMa(ma);
  }

  getCurrentMa(): number {
    return this.adc0.getCurrentMa();
  }

  setTempC(tempC: number): void {
    this.adc0.setTempC(tempC);
  }

  getTempC(): number {
    return this.adc0.getTempC();
  }

  setDiodeShort(shorted: boolean): void {
    this.diodeShort = shorted;
    this.notifyIfCpChanged(Math.max(0, this.lastCycleCount));
  }

  isDiodeShort(): boolean {
    return this.diodeShort;
  }

  injectCpGlitch(glitchMv: number, durationCycles: number, startCycle?: number): void {
    const current = Math.max(0, this.lastCycleCount);
    const start = startCycle ?? current;
    const duration = Math.max(1, Math.round(durationCycles));
    this.glitchStartCycle = start;
    this.glitchEndCycle = start + duration;
    this.glitchMv = Math.round(glitchMv);
    this.notifyIfCpChanged(current);
  }

  isCpGlitchActive(): boolean {
    if (this.glitchEndCycle <= this.glitchStartCycle) {
      return false;
    }
    const current = Math.max(0, this.lastCycleCount);
    return current >= this.glitchStartCycle && current < this.glitchEndCycle;
  }

  getCpVoltageMv(): number {
    if (this.isCpGlitchActive()) {
      return this.glitchMv;
    }
    if (this.evccInletMode && (this.tim0.getRegisterSnapshot().cr & TIM0_CR_PWM_EN) === 0) {
      let highMv = this.adc0.getCpVoltageMv();
      if (highMv === 9000 && this.gpio.isOutputPinHigh(PIN_S2_SWITCH)) {
        highMv = 6000;
      }
      if (highMv <= 0) {
        return highMv;
      }
      const duty = this.evseCpPwmDutyPermille;
      if (duty === null || duty >= 1000) {
        return highMv;
      }
      if (duty <= 0) {
        return CP_LOW_VOLTAGE_MV;
      }
      const pos = Math.max(0, this.lastCycleCount) % this.evseCpPwmPeriodCycles;
      const highCycles = Math.round((this.evseCpPwmPeriodCycles * duty) / 1000);
      const lowMv = this.diodeShort ? highMv : CP_LOW_VOLTAGE_MV;
      return pos < highCycles ? highMv : lowMv;
    }
    return this.tim0.getEffectiveCpVoltageMv(this.adc0.getCpVoltageMv(), this.diodeShort);
  }

  getBaseCpVoltageMv(): number {
    return this.adc0.getCpVoltageMv();
  }

  getPpVoltageMv(): number {
    return this.adc0.getPpVoltageMv();
  }

  getGpioRegisters(): { dir: number; out: number; in: number } {
    return this.gpio.getRegisterSnapshot();
  }

  getSysRegisters(): { rstSr: number; cycleLo: number; cycleHi: number } {
    return this.sys.getRegisterSnapshot();
  }

  getUart0Registers(): { sr: number } {
    return this.uart0.getRegisterSnapshot();
  }

  getAdc0Registers(): { cr: number; sr: number; dr: number } {
    return this.adc0.getRegisterSnapshot();
  }

  getIrqCtrlRegisters(): { ier: number; ipr: number; prio0: number; gie: number } {
    return this.irqCtrl.getRegisterSnapshot();
  }

  setRcdTrip(tripped: boolean): void {
    this.exti.setRcdInput(tripped);
  }

  isRcdTripped(): boolean {
    return this.exti.isRcdTripped();
  }

  getExtiRegisters(): { cr: number; sr: number; ier: number } {
    return this.exti.getRegisterSnapshot();
  }

  getWdtRegisters(): { pr: number; rlr: number; sr: number } {
    return this.wdt.getRegisterSnapshot();
  }

  injectCanRxFrame(frame: CanFdFrame): boolean {
    return this.can0.enqueueRxFrame(frame, Math.max(0, this.lastCycleCount));
  }

  setCanBusOff(busOff: boolean, errCnt = busOff ? 255 : 0): void {
    this.can0.setBusOff(busOff, errCnt);
  }

  setOnCanTxFrame(cb?: (frame: CanFdFrame, cycle: number) => void): void {
    this.can0.setOnTxFrame(cb);
  }

  setOnCanRxFrame(cb?: (frame: CanFdFrame, cycle: number) => void): void {
    this.can0.setOnRxFrame(cb);
  }

  getCan0Registers(): Can0RegisterSnapshot {
    return this.can0.getRegisterSnapshot();
  }

  injectPlcRxFrame(frame: Plc0Frame): boolean {
    return this.plc0.enqueueRxFrame(frame, Math.max(0, this.lastCycleCount));
  }

  setPlcLinkUp(up: boolean): void {
    this.plc0.setLinkUp(up);
  }

  setOnPlcTxFrame(cb?: (frame: Plc0Frame, cycle: number) => void): void {
    this.plc0.setOnTxFrame(cb);
  }

  setOnPlcRxFrame(cb?: (frame: Plc0Frame, cycle: number) => void): void {
    this.plc0.setOnRxFrame(cb);
  }

  injectPlcTcpRxPayload(payload: Uint8Array): boolean {
    return this.plc0.enqueueTcpRxPayload(payload);
  }

  setOnPlcTcpConnect(cb?: (peerIp: readonly number[], peerPort: number, cycle: number) => boolean | void): void {
    this.plc0.setOnTcpConnect(cb);
  }

  setOnPlcTcpTxPayload(cb?: (payload: Uint8Array, cycle: number) => void): void {
    this.plc0.setOnTcpTxPayload(cb);
  }

  setOnPlcTcpClose(cb?: (cycle: number) => void): void {
    this.plc0.setOnTcpClose(cb);
  }

  getPlc0Registers(): Plc0RegisterSnapshot {
    return this.plc0.getRegisterSnapshot();
  }

  getTim0Registers(): {
    cr: number;
    psc: number;
    arr: number;
    ccr: number;
    sr: number;
    ier: number;
    cnt: number;
    icPeriod: number;
    icHigh: number;
    icSr: number;
  } {
    return this.tim0.getRegisterSnapshot();
  }

  getTestbedPins(): {
    contactorCoilOn: boolean;
    contactorClosed: boolean;
    s2SwitchOn: boolean;
    inletLockCmdOn: boolean;
    inletLocked: boolean;
    inletLockStalled: boolean;
    statusLedOn: boolean;
    faultLedOn: boolean;
    auxInputOn: boolean;
    relayWelded: boolean;
  } {
    return {
      contactorCoilOn: this.gpio.isOutputPinHigh(PIN_CONTACTOR_COIL),
      contactorClosed: this.contactorMainClosed,
      s2SwitchOn: this.gpio.isOutputPinHigh(PIN_S2_SWITCH),
      inletLockCmdOn: this.gpio.isOutputPinHigh(PIN_INLET_LOCK_CMD),
      inletLocked: this.inletLocked,
      inletLockStalled: this.inletLockStall,
      statusLedOn: this.gpio.isOutputPinHigh(PIN_STATUS_LED),
      faultLedOn: this.gpio.isOutputPinHigh(PIN_FAULT_LED),
      auxInputOn: this.gpio.isExternalPinHigh(PIN_CONTACTOR_AUX),
      relayWelded: this.relayWelded,
    };
  }

  private resolveDevice(addr: number): { device: MmioDevice; offset: number } | null {
    const uaddr = addr >>> 0;
    if (uaddr >= SYS_BASE && uaddr < SYS_BASE + PERIPHERAL_WINDOW_SIZE) {
      return { device: this.sys, offset: uaddr - SYS_BASE };
    }
    if (uaddr >= GPIO_BASE && uaddr < GPIO_BASE + PERIPHERAL_WINDOW_SIZE) {
      return { device: this.gpio, offset: uaddr - GPIO_BASE };
    }
    if (uaddr >= UART0_BASE && uaddr < UART0_BASE + PERIPHERAL_WINDOW_SIZE) {
      return { device: this.uart0, offset: uaddr - UART0_BASE };
    }
    if (uaddr >= ADC0_BASE && uaddr < ADC0_BASE + PERIPHERAL_WINDOW_SIZE) {
      return { device: this.adc0, offset: uaddr - ADC0_BASE };
    }
    if (uaddr >= IRQ_CTRL_BASE && uaddr < IRQ_CTRL_BASE + PERIPHERAL_WINDOW_SIZE) {
      return { device: this.irqCtrl, offset: uaddr - IRQ_CTRL_BASE };
    }
    if (uaddr >= TIM0_BASE && uaddr < TIM0_BASE + PERIPHERAL_WINDOW_SIZE) {
      return { device: this.tim0, offset: uaddr - TIM0_BASE };
    }
    if (uaddr >= EXTI_BASE && uaddr < EXTI_BASE + PERIPHERAL_WINDOW_SIZE) {
      return { device: this.exti, offset: uaddr - EXTI_BASE };
    }
    if (uaddr >= WDT_BASE && uaddr < WDT_BASE + PERIPHERAL_WINDOW_SIZE) {
      return { device: this.wdt, offset: uaddr - WDT_BASE };
    }
    if (uaddr >= CAN0_BASE && uaddr < CAN0_BASE + PERIPHERAL_WINDOW_SIZE) {
      return { device: this.can0, offset: uaddr - CAN0_BASE };
    }
    if (uaddr >= PLC0_BASE && uaddr < PLC0_BASE + PERIPHERAL_WINDOW_SIZE) {
      return { device: this.plc0, offset: uaddr - PLC0_BASE };
    }
    return null;
  }

  read32(addr: number): MmioReadResult {
    const target = this.resolveDevice(addr);
    return target ? target.device.read(target.offset) : { ok: false, value: 0 };
  }

  write32(addr: number, value: number): boolean {
    const target = this.resolveDevice(addr);
    if (!target) {
      return false;
    }
    const ok = target.device.write(target.offset, value);
    if (ok && target.device === this.gpio) {
      this.scheduleContactorFromCoil(Math.max(0, this.lastCycleCount));
      this.onGpioWrite?.();
    }
    return ok;
  }
}
