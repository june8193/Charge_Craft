import {
  GPIO_BASE,
  GPIO_BSRR_OFFSET,
  GPIO_DIR_OFFSET,
  GPIO_IN_OFFSET,
  GPIO_OUT_OFFSET,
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

export class PeripheralBus {
  private readonly sys = new SysPeripheral();
  private readonly gpio = new GpioPeripheral();
  private readonly uart0 = new Uart0Peripheral();
  private onGpioWrite?: () => void;

  setOnGpioWrite(cb?: () => void): void {
    this.onGpioWrite = cb;
  }

  setOnUartTx(cb?: (byte: number, cycle: number) => void): void {
    this.uart0.setOnTxByte(cb);
  }

  reset(): void {
    this.sys.reset();
    this.gpio.reset();
    this.uart0.reset();
  }

  setCycleCount(cycles: number): void {
    this.sys.setCycleCount(cycles);
    this.uart0.setCycleCount(cycles);
  }

  setAuxInput(on: boolean): void {
    this.gpio.setExternalPin(PIN_CONTACTOR_AUX, on);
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
