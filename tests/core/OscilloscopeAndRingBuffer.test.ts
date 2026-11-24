import { describe, expect, it } from 'vitest';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import {
  SCOPE_CH_COIL,
  SCOPE_CH_STATUS,
  unpackScopeBuffer,
} from '../../src/core/simulation/OscilloscopeTrace';
import { SimulationLoopController } from '../../src/core/simulation/SimulationLoopController';
import { formatWatchValue, SimulationSession } from '../../src/core/simulation/SimulationSession';
import { SYSTEM_OVERLAY_FILES } from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';

async function compileTestFirmware(code: string) {
  const vfs = new WorkspaceVfs({
    overlayFiles: SYSTEM_OVERLAY_FILES,
    playerFiles: [{ path: 'src/main.c', content: code, mtimeSeq: 1 }],
  });
  const result = await new BuildEngine(new NativeCompilerToolchain()).build(vfs);
  if (!result.ok) {
    throw new Error(result.rawLog);
  }
  return result.elf;
}

describe('Oscilloscope Min-Max Peak-Preserving Decimation & Snapshot RingBuffer', () => {
  it('preserves a ~5 us (50-cycle) CONTACTOR_COIL pulse inside a 16ms (160,000-cycle) decimated frame', async () => {
    const elf = await compileTestFirmware(`#include <stdint.h>
#define GPIO_DIR  (*(volatile uint32_t *)0x40001000u)
#define GPIO_BSRR (*(volatile uint32_t *)0x4000100Cu)

int main(void) {
  GPIO_DIR = 0x7u;
  GPIO_BSRR = (1u << 1); // STATUS_LED steady ON
  for (volatile int i = 0; i < 200; i++) {} // wait into frame
  GPIO_BSRR = (1u << 0); // COIL ON
  for (volatile int i = 0; i < 6; i++) {}   // ~5 us pulse (~50 cycles)
  GPIO_BSRR = (1u << 16); // COIL OFF
  while (1) {}
  return 0;
}
`);

    const controller = new SimulationLoopController();
    controller.handleCommand({ type: 'load_elf', elf });
    controller.handleCommand({ type: 'run' });

    const frame = controller.tickFrame(16);
    expect(frame.scopeBuffer).toBeInstanceOf(ArrayBuffer);
    expect(frame.scopeFrameStartCycle).toBe(0);
    expect(frame.scopeFrameEndCycle).toBe(160_000);

    const unpacked = unpackScopeBuffer(frame.scopeBuffer);
    expect(unpacked.bucketCount).toBeGreaterThan(0);

    // At least one bucket must capture the brief COIL peak in maxMasks while minMasks stays 0
    let sawCoilPeak = false;
    let sawSteadyStatus = false;
    for (let i = 0; i < unpacked.bucketCount; i++) {
      const minM = unpacked.minMasks[i]!;
      const maxM = unpacked.maxMasks[i]!;
      if ((maxM & SCOPE_CH_COIL) !== 0 && (minM & SCOPE_CH_COIL) === 0) {
        sawCoilPeak = true;
      }
      if ((minM & SCOPE_CH_STATUS) !== 0 && (maxM & SCOPE_CH_STATUS) !== 0) {
        sawSteadyStatus = true;
      }
    }

    expect(sawCoilPeak).toBe(true);
    expect(sawSteadyStatus).toBe(true);
  });

  it('records GPIO/stop snapshots in Zero-GC ring buffer and preserves live head on read-only cursor lookup + resume', async () => {
    const elf = await compileTestFirmware(`#include <stdint.h>
#define GPIO_DIR (*(volatile uint32_t *)0x40001000u)
#define GPIO_OUT (*(volatile uint32_t *)0x40001004u)

volatile uint32_t g_phase = 1u;

int main(void) {
  GPIO_DIR = 0x7u;
  GPIO_OUT = 0x2u; // line 9: STATUS_LED ON while g_phase == 1
  for (volatile int i = 0; i < 20; i++) {}
  g_phase = 2u;
  GPIO_OUT = 0x4u; // line 12: FAULT_LED ON while g_phase == 2
  while (1) {}     // line 13: breakpoint target
  return 0;
}
`);

    const session = new SimulationSession();
    session.loadElf(elf);
    session.setBreakpoints([{ file: 'src/main.c', line: 13 }]);

    const stepRes = session.step(50_000);
    expect(stepRes.status).toBe('paused');
    expect(stepRes.stopReason).toBe('breakpoint');

    const headSnapshot = session.getSnapshot();
    expect(headSnapshot.location?.line).toBe(13);
    expect(headSnapshot.gpioOut).toBe(0x4);
    const headPhase = headSnapshot.watchVariables.find((w) => w.name === 'g_phase')!;
    expect(formatWatchValue(headPhase, 'uint')).toBe('2');

    const history = session.getSnapshotHistoryMeta();
    expect(history.count).toBeGreaterThanOrEqual(2);
    expect(history.minCycle).toBeLessThan(headSnapshot.cycleCount);

    // Query an earlier snapshot when GPIO_OUT became 0x2 (before line 12)
    const pastEntries = session.listSnapshotSummaries();
    const firstLedEntry = pastEntries.find((e) => (e.gpioOut & 0x7) === 0x2);
    expect(firstLedEntry).toBeDefined();

    const pastSnap = session.getSnapshotAtCycle(firstLedEntry!.cycleCount);
    expect(pastSnap).not.toBeNull();
    expect(pastSnap!.gpioOut).toBe(0x2);
    expect(pastSnap!.location?.line).toBe(9);
    const pastPhase = pastSnap!.watchVariables.find((w) => w.name === 'g_phase')!;
    expect(formatWatchValue(pastPhase, 'uint')).toBe('1');

    // Live head MUST remain completely unchanged after read-only cursor query
    const headAfterQuery = session.getSnapshot();
    expect(headAfterQuery.cycleCount).toBe(headSnapshot.cycleCount);
    expect(headAfterQuery.pc).toBe(headSnapshot.pc);
    expect(headAfterQuery.gpioOut).toBe(0x4);

    // Stepping after querying past snapshot resumes from live head, not pastCycle
    const nextStep = session.stepInstruction();
    expect(nextStep.cyclesExecuted).toBe(1);
    expect(session.getSnapshot().cycleCount).toBe(headSnapshot.cycleCount + 1);
  });
});
