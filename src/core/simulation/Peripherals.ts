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
  IRQ_NUM_EXTI,
  IRQ_NUM_TIM0,
  PERIPHERAL_WINDOW_SIZE,
  PIN_CONTACTOR_AUX,
  PIN_CONTACTOR_COIL,
  PIN_FAULT_LED,
  PIN_INLET_LOCK_CMD,
  PIN_INLET_LOCK_FB,
  PIN_S2_SWITCH,
  PIN_STATUS_LED,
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

export class PeripheralBus {
  private readonly sys = new SysPeripheral();
  private readonly gpio = new GpioPeripheral();
  private readonly uart0 = new Uart0Peripheral();
  private readonly adc0 = new Adc0Peripheral();
  private readonly irqCtrl = new IrqCtrlPeripheral();
  private readonly tim0 = new Tim0Peripheral();
  private readonly exti = new ExtiPeripheral();
  private readonly wdt = new WdtPeripheral();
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
