import {
  resolveAddressToLocation,
  type LineTableEntry,
  type ParsedElf,
} from '../build/ElfParser';
import {
  CYCLES_PER_MS,
  FLASH_BASE,
  FLASH_END,
  SRAM_BASE,
  SRAM_END,
} from './MemoryMap';
import { PeripheralBus } from './Peripherals';
import { Rv32imCore, type HardFaultKind } from './Rv32imCore';

export type SimulationStatus = 'idle' | 'running' | 'paused' | 'halted' | 'fault';

export interface HardFaultInfo {
  kind: HardFaultKind;
  pc: number;
  faultAddress: number;
  reason: string;
  file: string | null;
  line: number | null;
  column: number | null;
}

export interface SimulationSnapshot {
  status: SimulationStatus;
  cycleCount: number;
  elapsedMs: number;
  gpioDir: number;
  gpioOut: number;
  gpioIn: number;
  contactorCoilOn: boolean;
  statusLedOn: boolean;
  faultLedOn: boolean;
  auxInputOn: boolean;
  hardFault: HardFaultInfo | null;
}

export interface StepResult {
  status: SimulationStatus;
  cyclesExecuted: number;
  hardFault: HardFaultInfo | null;
}

function formatFaultReason(kind: HardFaultKind, faultAddress: number): string {
  const hexAddr = `0x${(faultAddress >>> 0).toString(16).padStart(8, '0')}`;
  switch (kind) {
    case 'unmapped_access':
      return `HardFault: 미매핑 또는 NULL 영역(${hexAddr}) 접근`;
    case 'flash_write':
      return `HardFault: 읽기 전용 Flash 영역(${hexAddr}) 쓰기 금지 위반`;
    case 'sram_exec':
      return `HardFault: 실행 불가(NX) SRAM 영역(${hexAddr}) 명령어 페치`;
    case 'unmapped_fetch':
      return `HardFault: 유효하지 않은 명령어 주소(${hexAddr}) 페치`;
    case 'misaligned_fetch':
      return `HardFault: 정렬되지 않은 명령어 주소(${hexAddr}) 페치`;
    case 'mmio_unmapped':
      return `HardFault: 미할당 MMIO 오프셋(${hexAddr}) 접근`;
    case 'mmio_unaligned':
      return `HardFault: 32비트 워드 정렬되지 않은 MMIO(${hexAddr}) 접근`;
    case 'illegal_instruction':
      return `HardFault: 잘못된 RISC-V 명령어(PC=${hexAddr})`;
  }
}

export class SimulationSession {
  private readonly peripherals = new PeripheralBus();
  private readonly core = new Rv32imCore(this.peripherals);
  private loadedElf: ParsedElf | null = null;
  private lineTable: readonly LineTableEntry[] = [];
  private status: SimulationStatus = 'idle';

  loadElf(elf: ParsedElf): void {
    this.loadedElf = elf;
    this.lineTable = elf.lineTable;
    this.core.clearMemory();

    for (const seg of elf.segments) {
      if (seg.data.length === 0) {
        continue;
      }
      const paddr = seg.paddr >>> 0;
      if (paddr >= FLASH_BASE && paddr + seg.data.length <= FLASH_END) {
        this.core.flashBytes.set(seg.data, paddr - FLASH_BASE);
      } else if (paddr >= SRAM_BASE && paddr + seg.data.length <= SRAM_END) {
        this.core.sramBytes.set(seg.data, paddr - SRAM_BASE);
      }
    }

    this.reset();
  }

  reset(): void {
    this.peripherals.reset();
    if (!this.loadedElf) {
      this.core.reset(FLASH_BASE);
      this.status = 'idle';
      return;
    }
    this.core.reset(this.loadedElf.entryPoint);
    this.status = 'paused';
  }

  setAuxInput(on: boolean): void {
    this.peripherals.setAuxInput(on);
  }

  hasLoadedElf(): boolean {
    return this.loadedElf !== null;
  }

  step(maxCycles: number): StepResult {
    if (!this.loadedElf) {
      return { status: 'idle', cyclesExecuted: 0, hardFault: null };
    }
    if (this.status === 'halted' || this.status === 'fault') {
      return {
        status: this.status,
        cyclesExecuted: 0,
        hardFault: this.buildHardFaultInfo(),
      };
    }

    const outcome = this.core.step(maxCycles);
    this.status = outcome.status;
    const hardFault = outcome.status === 'fault' ? this.buildHardFaultInfo() : null;
    return {
      status: this.status,
      cyclesExecuted: outcome.cyclesExecuted,
      hardFault,
    };
  }

  getSnapshot(): SimulationSnapshot {
    const pins = this.peripherals.getTestbedPins();
    return {
      status: this.status,
      cycleCount: this.core.cycleCount,
      elapsedMs: this.core.cycleCount / CYCLES_PER_MS,
      gpioDir: this.peripherals.gpio.dir >>> 0,
      gpioOut: this.peripherals.gpio.out >>> 0,
      gpioIn: this.peripherals.gpio.readIn(),
      contactorCoilOn: pins.contactorCoilOn,
      statusLedOn: pins.statusLedOn,
      faultLedOn: pins.faultLedOn,
      auxInputOn: pins.auxInputOn,
      hardFault: this.buildHardFaultInfo(),
    };
  }

  private buildHardFaultInfo(): HardFaultInfo | null {
    if (this.core.faultKind === null) {
      return null;
    }
    const loc = resolveAddressToLocation(this.lineTable, this.core.faultPc);
    return {
      kind: this.core.faultKind,
      pc: this.core.faultPc,
      faultAddress: this.core.faultAddress,
      reason: formatFaultReason(this.core.faultKind, this.core.faultAddress),
      file: loc?.file ?? null,
      line: loc?.line ?? null,
      column: loc?.column ?? null,
    };
  }
}
