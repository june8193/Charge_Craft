import { describe, expect, it } from 'vitest';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import { SYSTEM_OVERLAY_FILES } from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';

async function compileC(mainC: string) {
  const vfs = new WorkspaceVfs({
    overlayFiles: SYSTEM_OVERLAY_FILES,
    playerFiles: [{ path: 'src/main.c', content: mainC, mtimeSeq: 1 }],
  });
  const engine = new BuildEngine(new NativeCompilerToolchain());
  const result = await engine.build(vfs);
  if (!result.ok) {
    throw new Error(`Build failed: ${result.rawLog}`);
  }
  return result.elf;
}

describe('SimulationSession (RV32IM + Memory Protection + SYS/GPIO + Testbed)', () => {
  it('loads RV32IM ELF (.data/.bss) and executes integer + M-extension instructions deterministically at 10 MHz (CPI=1)', async () => {
    const elf = await compileC(`#include <stdint.h>
#define SYS_RST_SR   (*(volatile uint32_t *)0x40000000u)
#define SYS_CYCLE_LO (*(volatile uint32_t *)0x40000004u)
#define SYS_CYCLE_HI (*(volatile uint32_t *)0x40000008u)
#define GPIO_DIR     (*(volatile uint32_t *)0x40001000u)
#define GPIO_OUT     (*(volatile uint32_t *)0x40001004u)

volatile uint32_t initialized_val = 7;
volatile uint32_t zero_bss_val;
volatile uint32_t result_slot = 0;

int main(void) {
  uint32_t rst = SYS_RST_SR;
  // Clear POR bit 0 via W1C
  SYS_RST_SR = 1u;
  uint32_t rst_after = SYS_RST_SR;

  int32_t a = (int32_t)initialized_val; // 7
  int32_t b = (int32_t)zero_bss_val;    // 0
  int32_t mul_res = a * 6;               // 42
  int32_t div_res = mul_res / 5;         // 8
  int32_t rem_res = mul_res % 5;         // 2
  result_slot = (uint32_t)(mul_res + div_res + rem_res + b + rst + rst_after);

  GPIO_DIR = 0x7u;
  GPIO_OUT = result_slot; // 42 + 8 + 2 + 0 + 1 + 0 = 53 (0x35)
  uint32_t c_lo = SYS_CYCLE_LO;
  (void)c_lo;
  return 0;
}
`);

    const session = new SimulationSession();
    session.loadElf(elf);

    const outcome = session.step(5000);
    expect(outcome.status).toBe('halted'); // crt0 hits ebreak after main returns
    expect(outcome.cyclesExecuted).toBeGreaterThan(0);
    expect(outcome.cyclesExecuted).toBeLessThan(5000);

    const frame = session.getSnapshot();
    expect(frame.cycleCount).toBe(outcome.cyclesExecuted);
    expect(frame.elapsedMs).toBeCloseTo(frame.cycleCount / 10_000, 6);
    // 53 = 0b110101 -> masked by DIR=0x7 -> output pins 0x5 (Pin 0=1, Pin 1=0, Pin 2=1)
    expect(frame.gpioDir).toBe(0x7);
    expect(frame.gpioOut).toBe(53);
    expect(frame.contactorCoilOn).toBe(true); // Pin 0
    expect(frame.statusLedOn).toBe(false);    // Pin 1
    expect(frame.faultLedOn).toBe(true);      // Pin 2
  });

  it('implements GPIO DIR, OUT, IN, atomic BSRR (Set wins over Reset), and Pin 8 Aux input lockstep', async () => {
    const elf = await compileC(`#include <stdint.h>
#define GPIO_DIR  (*(volatile uint32_t *)0x40001000u)
#define GPIO_OUT  (*(volatile uint32_t *)0x40001004u)
#define GPIO_IN   (*(volatile uint32_t *)0x40001008u)
#define GPIO_BSRR (*(volatile uint32_t *)0x4000100Cu)

int main(void) {
  // Pin 0, 1, 2 outputs; Pin 8 input
  GPIO_DIR = (1u << 0) | (1u << 1) | (1u << 2);
  // Set Pin 1 and Pin 2 via BSRR
  GPIO_BSRR = (1u << 1) | (1u << 2);
  // Simultaneously set and reset Pin 1 (Set must win), and reset Pin 2
  GPIO_BSRR = (1u << 1) | (1u << (16 + 1)) | (1u << (16 + 2));
  // Verify BSRR reads as 0
  uint32_t bsrr_read = GPIO_BSRR;
  if (bsrr_read != 0u) {
    GPIO_OUT = 0u;
    return 1;
  }

  // Mirror Aux input (Pin 8) onto Contactor Coil (Pin 0) in a loop
  while (1) {
    uint32_t aux = (GPIO_IN >> 8) & 1u;
    if (aux) {
      GPIO_BSRR = (1u << 0);
    } else {
      GPIO_BSRR = (1u << (16 + 0));
    }
  }
  return 0;
}
`);

    const session = new SimulationSession();
    session.loadElf(elf);
    session.step(500);

    let snap = session.getSnapshot();
    expect(snap.status).toBe('running');
    expect(snap.statusLedOn).toBe(true);   // Pin 1: Set won over simultaneous Reset
    expect(snap.faultLedOn).toBe(false);   // Pin 2: Reset
    expect(snap.contactorCoilOn).toBe(false);
    expect(snap.auxInputOn).toBe(false);

    // Toggle Aux input high -> Pin 8 reflected in GPIO_IN and mirrored to Pin 0
    session.applyTestbedStimulus({ auxOn: true });
    session.step(200);
    snap = session.getSnapshot();
    expect(snap.auxInputOn).toBe(true);
    expect((snap.gpioIn & (1 << 8)) !== 0).toBe(true);
    expect(snap.contactorCoilOn).toBe(true);
  });

  it('traps with HardFault and resolves .debug_line file:line on NULL/unmapped, Flash write, SRAM exec, and unmapped MMIO', async () => {
    // 1. NULL / unmapped dereference
    const nullElf = await compileC(`#include <stdint.h>
int main(void) {
  volatile uint32_t *bad = (volatile uint32_t *)0x00000100u;
  *bad = 0x1234u; // line 4
  return 0;
}
`);
    const s1 = new SimulationSession();
    s1.loadElf(nullElf);
    const r1 = s1.step(2000);
    expect(r1.status).toBe('fault');
    expect(r1.hardFault?.kind).toBe('unmapped_access');
    expect(r1.hardFault?.faultAddress).toBe(0x00000100);
    expect(r1.hardFault?.file).toContain('src/main.c');
    expect(r1.hardFault?.line).toBe(4);

    // 2. Flash write
    const flashWriteElf = await compileC(`#include <stdint.h>
int main(void) {
  volatile uint32_t *flash = (volatile uint32_t *)0x08001000u;
  *flash = 0xdeadbeefu; // line 4
  return 0;
}
`);
    const s2 = new SimulationSession();
    s2.loadElf(flashWriteElf);
    const r2 = s2.step(2000);
    expect(r2.status).toBe('fault');
    expect(r2.hardFault?.kind).toBe('flash_write');
    expect(r2.hardFault?.faultAddress).toBe(0x08001000);
    expect(r2.hardFault?.line).toBe(4);

    // 3. SRAM execution fetch
    const sramExecElf = await compileC(`#include <stdint.h>
int main(void) {
  void (*fn)(void) = (void (*)(void))0x20000100u;
  fn(); // line 4
  return 0;
}
`);
    const s3 = new SimulationSession();
    s3.loadElf(sramExecElf);
    const r3 = s3.step(2000);
    expect(r3.status).toBe('fault');
    expect(r3.hardFault?.kind).toBe('sram_exec');
    expect(r3.hardFault?.faultAddress).toBe(0x20000100);

    // 4. Unmapped MMIO offset
    const mmioElf = await compileC(`#include <stdint.h>
int main(void) {
  volatile uint32_t *bad_mmio = (volatile uint32_t *)0x40009990u;
  uint32_t v = *bad_mmio; // line 4
  return (int)v;
}
`);
    const s4 = new SimulationSession();
    s4.loadElf(mmioElf);
    const r4 = s4.step(2000);
    expect(r4.status).toBe('fault');
    expect(r4.hardFault?.kind).toBe('mmio_unmapped');
    expect(r4.hardFault?.faultAddress).toBe(0x40009990);
    expect(r4.hardFault?.line).toBe(4);
  });

  it('implements UART0 (0x4000_2000) with 100-cycle TX_READY busy, byte drop on unpolled write, and UART_TX scope marker', async () => {
    const uartElf = await compileC(`#include <stdint.h>
#define UART0_SR   (*(volatile uint32_t *)0x40002000u)
#define UART0_TXDR (*(volatile uint32_t *)0x40002004u)

volatile uint32_t initial_sr = 0;
volatile uint32_t busy_sr = 99;
volatile uint32_t txdr_readback = 99;
volatile uint32_t ready_again_sr = 0;

int main(void) {
  initial_sr = UART0_SR;
  txdr_readback = UART0_TXDR;

  // Write 'A', then immediately write 'X' without polling SR -> 'X' must be dropped
  UART0_TXDR = 'A';
  busy_sr = UART0_SR;
  UART0_TXDR = 'X';

  // Poll until TX_READY == 1 (~100 cycles), then write 'B'
  while ((UART0_SR & 1u) == 0u) {}
  ready_again_sr = UART0_SR;
  UART0_TXDR = 'B';

  while ((UART0_SR & 1u) == 0u) {}
  return 0;
}
`);

    const session = new SimulationSession();
    session.loadElf(uartElf);
    session.beginScopeFrame();
    const res = session.step(5000);
    const scopeFrame = session.finishScopeFrame();

    expect(res.status).toBe('halted');
    expect(session.getUartOutput()).toBe('AB');

    const watch = session.getWatchVariables();
    const byName = new Map(watch.map((w) => [w.name, w.rawBytes[0] ?? 0]));
    expect(byName.get('initial_sr')).toBe(1);
    expect(byName.get('txdr_readback')).toBe(0);
    expect(byName.get('busy_sr')).toBe(0);
    expect(byName.get('ready_again_sr')).toBe(1);

    const { unpackScopeBuffer, SCOPE_CH_UART_TX } = await import(
      '../../src/core/simulation/OscilloscopeTrace'
    );
    const unpacked = unpackScopeBuffer(scopeFrame.scopeBuffer);
    let sawUartMarker = false;
    for (let i = 0; i < unpacked.bucketCount; i++) {
      if ((unpacked.maxMasks[i]! & SCOPE_CH_UART_TX) !== 0) {
        sawUartMarker = true;
        break;
      }
    }
    expect(sawUartMarker).toBe(true);
  });

  it('implements ADC0 (0x4000_3000) with ~50-cycle EOC delay, DR read clearing EOC, CH0/CH1/unassigned scaling, and 60Hz analog scope buckets', async () => {
    const adcElf = await compileC(`
#include <stdint.h>

#define ADC0_CR (*(volatile uint32_t *)0x40003000u)
#define ADC0_SR (*(volatile uint32_t *)0x40003004u)
#define ADC0_DR (*(volatile uint32_t *)0x40003008u)

volatile uint32_t sr_initial = 99;
volatile uint32_t sr_immediate = 99;
volatile uint32_t cr_after_start = 99;
volatile uint32_t sr_after_dr_read = 99;
volatile uint32_t cp_pos12_raw = 0;
volatile uint32_t cp_neg12_raw = 0;
volatile uint32_t pp_raw = 0;
volatile uint32_t unmapped_ch_raw = 99;

static uint16_t read_adc(uint8_t ch) {
  ADC0_CR = (uint32_t)(ch & 0x0Fu) | (1u << 4);
  while ((ADC0_SR & 1u) == 0u) {}
  return (uint16_t)(ADC0_DR & 0x0FFFu);
}

int main(void) {
  sr_initial = ADC0_SR;

  // Start CH0 conversion, check immediate SR (must be 0) and CR (START bit auto-cleared)
  ADC0_CR = (1u << 4) | 0u;
  sr_immediate = ADC0_SR;
  cr_after_start = ADC0_CR;
  while ((ADC0_SR & 1u) == 0u) {}
  cp_pos12_raw = ADC0_DR & 0x0FFFu;
  sr_after_dr_read = ADC0_SR;

  // Unassigned channel 2 must return 0
  unmapped_ch_raw = read_adc(2u);

  // Read PP (CH1)
  pp_raw = read_adc(1u);

  // Read CP again (testbed will be at +12V or updated)
  cp_neg12_raw = read_adc(0u);

  return 0;
}
`);

    const session = new SimulationSession();
    session.loadElf(adcElf);
    session.applyTestbedStimulus({ cpMv: 12000, ppMv: 1980 });
    session.beginScopeFrame();

    // Run partway, switch CP to -12V mid-frame to verify Min-Max analog peak preservation
    const part1 = session.step(300);
    expect(part1.status).toBe('running');
    session.applyTestbedStimulus({ cpMv: -12000 });
    const part2 = session.step(5000);
    const scopeFrame = session.finishScopeFrame();

    expect(part2.status).toBe('halted');

    const watch = session.getWatchVariables();
    const readU32 = (name: string) => {
      const entry = watch.find((w) => w.name === name);
      if (!entry) return -1;
      return (
        ((entry.rawBytes[0] ?? 0) |
          ((entry.rawBytes[1] ?? 0) << 8) |
          ((entry.rawBytes[2] ?? 0) << 16) |
          ((entry.rawBytes[3] ?? 0) << 24)) >>>
        0
      );
    };

    expect(readU32('sr_initial')).toBe(0);
    expect(readU32('sr_immediate')).toBe(0);
    expect(readU32('cr_after_start')).toBe(0);
    expect(readU32('sr_after_dr_read')).toBe(0);
    expect(readU32('cp_pos12_raw')).toBe(3548); // 2048 + 12000/8
    expect(readU32('unmapped_ch_raw')).toBe(0);
    expect(readU32('pp_raw')).toBe(1980);
    expect(readU32('cp_neg12_raw')).toBe(548); // 2048 - 12000/8

    const snap = session.getSnapshot();
    expect(snap.cpVoltageMv).toBe(-12000);
    expect(snap.ppVoltageMv).toBe(1980);
    expect(snap.adc0Dr).toBe(548);

    const { buildLiveMmioRegisterMap } = await import('../../src/core/simulation/MmioBitfields');
    const regMap = buildLiveMmioRegisterMap(snap);
    expect(regMap['0x4000_3000']).toBe(0);
    expect(regMap['0x4000_3004']).toBe(0);
    expect(regMap['0x4000_3008']).toBe(548);

    const { unpackAnalogScopeBuffer } = await import('../../src/core/simulation/OscilloscopeTrace');
    const analog = unpackAnalogScopeBuffer(scopeFrame.analogScopeBuffer);
    expect(analog.bucketCount).toBeGreaterThan(0);
    let minCp = Infinity;
    let maxCp = -Infinity;
    for (let i = 0; i < analog.bucketCount; i++) {
      minCp = Math.min(minCp, analog.cpMinMv[i]!);
      maxCp = Math.max(maxCp, analog.cpMaxMv[i]!);
    }
    expect(minCp).toBe(-12000);
    expect(maxCp).toBe(12000);
  });
});
