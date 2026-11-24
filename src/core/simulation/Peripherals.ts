import {
  ADC0_BASE,
  ADC0_CH_CP,
  ADC0_CH_PP,
  ADC0_CONVERSION_CYCLES,
  ADC0_CR_OFFSET,
  ADC0_DR_OFFSET,
  ADC0_SR_OFFSET,
  DEFAULT_CP_VOLTAGE_MV,
  DEFAULT_PP_VOLTAGE_MV,
  GPIO_BASE,
  GPIO_BSRR_OFFSET,
  GPIO_DIR_OFFSET,
  GPIO_IN_OFFSET,
  GPIO_OUT_OFFSET,
  IRQ_COUNT,
  IRQ_CTRL_BASE,
  IRQ_CTRL_GIE_OFFSET,
  IRQ_CTRL_IER_OFFSET,
  IRQ_CTRL_IPR_OFFSET,
  IRQ_CTRL_PRIO0_OFFSET,
  PERIPHERAL_WINDOW_SIZE,
  PIN_CONTACTOR_AUX,
  PIN_CONTACTOR_COIL,
  PIN_FAULT_LED,
  PIN_STATUS_LED,
  SYS_BASE,
  SYS_CYCLE_HI_OFFSET,
  SYS_CYCLE_LO_OFFSET,
  SYS_RST_SR_OFFSET,
  UART0_BASE,
  UART0_SR_OFFSET,
  UART0_TX_BUSY_CYCLES,
  UART0_TXDR_OFFSET,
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
  private rstSr = 1; // POR bit 0 = 1
  private cycleLo = 0;
  private cycleHi = 0;

  reset(): void {
    this.rstSr = 1;
    this.cycleLo = 0;
    this.cycleHi = 0;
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
  private onEoc?: (cycle: number) => void;

  setOnEoc(cb?: (cycle: number) => void): void {
    this.onEoc = cb;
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

  private sampleChannel(ch: number): number {
    if (ch === ADC0_CH_CP) {
      return clamp12Bit(this.cpVoltageMv / 8 + 2048);
    }
    if (ch === ADC0_CH_PP) {
      return clamp12Bit(this.ppVoltageMv);
    }
    return 0;
  }

  private evaluateConversion(): void {
    if (this.converting && this.currentCycle >= this.conversionDoneCycle) {
      this.converting = false;
      this.eoc = true;
      this.dr = this.sampleChannel(this.cr & 0x0f);
      this.onEoc?.(this.currentCycle);
    }
  }

  getRegisterSnapshot(): { cr: number; sr: number; dr: number } {
    this.evaluateConversion();
    return {
      cr: this.cr & 0x0f,
      sr: this.eoc ? 1 : 0,
      dr: this.dr & 0x0fff,
    };
  }

  read(offset: number): MmioReadResult {
    switch (offset) {
      case ADC0_CR_OFFSET:
        return { ok: true, value: this.cr & 0x0f };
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
        this.cr = uval & 0x0f;
        if ((uval & (1 << 4)) !== 0) {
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

export class PeripheralBus {
  private readonly sys = new SysPeripheral();
  private readonly gpio = new GpioPeripheral();
  private readonly uart0 = new Uart0Peripheral();
  private readonly adc0 = new Adc0Peripheral();
  private readonly irqCtrl = new IrqCtrlPeripheral();
  private onGpioWrite?: () => void;

  setOnGpioWrite(cb?: () => void): void {
    this.onGpioWrite = cb;
  }

  setOnUartTx(cb?: (byte: number, cycle: number) => void): void {
    this.uart0.setOnTxByte(cb);
  }

  setOnAdc0Eoc(cb?: (cycle: number) => void): void {
    this.adc0.setOnEoc(cb);
  }

  reset(): void {
    this.sys.reset();
    this.gpio.reset();
    this.uart0.reset();
    this.adc0.reset();
    this.irqCtrl.reset();
  }

  raiseIrq(irqNum: number): void {
    this.irqCtrl.raiseIrq(irqNum);
  }

  getHighestPendingIrq(activePriority: number | null): PendingIrq | null {
    return this.irqCtrl.getHighestPendingIrq(activePriority);
  }

  setCycleCount(cycles: number): void {
    this.sys.setCycleCount(cycles);
    this.uart0.setCycleCount(cycles);
    this.adc0.setCycleCount(cycles);
  }

  setAuxInput(on: boolean): void {
    this.gpio.setExternalPin(PIN_CONTACTOR_AUX, on);
  }

  setCpVoltageMv(mv: number): void {
    this.adc0.setCpVoltageMv(mv);
  }

  setPpVoltageMv(mv: number): void {
    this.adc0.setPpVoltageMv(mv);
  }

  getCpVoltageMv(): number {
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

  getTestbedPins(): {
    contactorCoilOn: boolean;
    statusLedOn: boolean;
    faultLedOn: boolean;
    auxInputOn: boolean;
  } {
    return {
      contactorCoilOn: this.gpio.isOutputPinHigh(PIN_CONTACTOR_COIL),
      statusLedOn: this.gpio.isOutputPinHigh(PIN_STATUS_LED),
      faultLedOn: this.gpio.isOutputPinHigh(PIN_FAULT_LED),
      auxInputOn: this.gpio.isExternalPinHigh(PIN_CONTACTOR_AUX),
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
      this.onGpioWrite?.();
    }
    return ok;
  }
}
