import { describe, expect, it } from 'vitest';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import { SYSTEM_OVERLAY_FILES } from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { SimulationLoopController } from '../../src/core/simulation/SimulationLoopController';
import { unpackSimulationFrameDelta } from '../../src/core/simulation/SimulationProtocol';

describe('SimulationLoopController & 60Hz Transferable FrameDelta', () => {
  it('streams 60Hz SimulationFrameDelta with Transferable telemetryBuffer for while(1) firmware and supports speed/pause/reset/aux', async () => {
    const vfs = new WorkspaceVfs({
      overlayFiles: SYSTEM_OVERLAY_FILES,
      playerFiles: [
        {
          path: 'src/main.c',
          mtimeSeq: 1,
          content: `#include <stdint.h>
#define GPIO_DIR  (*(volatile uint32_t *)0x40001000u)
#define GPIO_BSRR (*(volatile uint32_t *)0x4000100Cu)
#define GPIO_IN   (*(volatile uint32_t *)0x40001008u)

int main(void) {
  GPIO_DIR = 0x7u;
  GPIO_BSRR = (1u << 1); // STATUS_LED ON
  while (1) {
    if ((GPIO_IN >> 8) & 1u) {
      GPIO_BSRR = (1u << 0);
    } else {
      GPIO_BSRR = (1u << (16 + 0));
    }
  }
  return 0;
}
`,
        },
      ],
    });
    const buildResult = await new BuildEngine(new NativeCompilerToolchain()).build(vfs);
    if (!buildResult.ok) {
      throw new Error(buildResult.rawLog);
    }

    const controller = new SimulationLoopController();
    const loadedDelta = controller.handleCommand({ type: 'load_elf', elf: buildResult.elf });
    expect(loadedDelta.status).toBe('paused');
    expect(loadedDelta.telemetryBuffer).toBeInstanceOf(ArrayBuffer);
    expect(loadedDelta.telemetryBuffer.byteLength).toBe(16);

    controller.handleCommand({ type: 'run' });
    const frame1 = controller.tickFrame(16);
    const snap1 = unpackSimulationFrameDelta(frame1);
    expect(snap1.status).toBe('running');
    expect(snap1.cycleCount).toBe(160_000); // 16ms * 10,000 cycles/ms
    expect(snap1.elapsedMs).toBeCloseTo(16, 4);
    expect(snap1.statusLedOn).toBe(true);
    expect(snap1.contactorCoilOn).toBe(false);

    // Toggle Aux input and speed 2x
    controller.handleCommand({ type: 'set_aux_input', on: true });
    controller.handleCommand({ type: 'set_speed', speed: 2 });
    const frame2 = controller.tickFrame(16);
    const snap2 = unpackSimulationFrameDelta(frame2);
    expect(snap2.cycleCount).toBe(160_000 + 320_000);
    expect(snap2.contactorCoilOn).toBe(true);
    expect(snap2.auxInputOn).toBe(true);

    // Pause -> tickFrame does not advance cycles
    controller.handleCommand({ type: 'pause' });
    const pausedFrame = controller.tickFrame(16);
    expect(pausedFrame.cycleCount).toBe(snap2.cycleCount);
    expect(pausedFrame.status).toBe('paused');

    // Reset -> cycleCount back to 0
    const resetFrame = controller.handleCommand({ type: 'reset' });
    expect(resetFrame.cycleCount).toBe(0);
    expect(resetFrame.status).toBe('paused');
  });
});
