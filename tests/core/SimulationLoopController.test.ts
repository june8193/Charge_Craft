import { describe, expect, it } from 'vitest';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import { SYSTEM_OVERLAY_FILES } from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { SimulationLoopController } from '../../src/core/simulation/SimulationLoopController';
import {
  packSimulationFrameDelta,
  unpackSimulationFrameDelta,
} from '../../src/core/simulation/SimulationProtocol';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import { createDefaultSeccV2gState } from '../../src/core/simulation/SeccV2gModel';

describe('SimulationLoopController & 60Hz Transferable FrameDelta', () => {
  it('streams 60Hz SimulationFrameDelta with Transferable scope buffers for while(1) firmware and supports speed/pause/reset/aux', async () => {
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
    expect(loadedDelta.snapshot.status).toBe('paused');
    expect(loadedDelta.scopeBuffer).toBeInstanceOf(ArrayBuffer);
    expect(loadedDelta.analogScopeBuffer).toBeInstanceOf(ArrayBuffer);

    controller.handleCommand({ type: 'run' });
    const frame1 = controller.tickFrame(16);
    const snap1 = unpackSimulationFrameDelta(frame1);
    expect(snap1.status).toBe('running');
    expect(snap1.cycleCount).toBe(160_000); // 16ms * 10,000 cycles/ms
    expect(snap1.elapsedMs).toBeCloseTo(16, 4);
    expect(snap1.statusLedOn).toBe(true);
    expect(snap1.contactorCoilOn).toBe(false);

    // Toggle Aux input and speed 2x
    controller.handleCommand({ type: 'apply_testbed_stimulus', patch: { auxOn: true } });
    controller.handleCommand({ type: 'set_speed', speed: 2 });
    const frame2 = controller.tickFrame(16);
    const snap2 = unpackSimulationFrameDelta(frame2);
    expect(snap2.cycleCount).toBe(160_000 + 320_000);
    expect(snap2.contactorCoilOn).toBe(true);
    expect(snap2.auxInputOn).toBe(true);

    // Pause -> tickFrame does not advance cycles
    controller.handleCommand({ type: 'pause' });
    const pausedFrame = controller.tickFrame(16);
    expect(pausedFrame.snapshot.cycleCount).toBe(snap2.cycleCount);
    expect(pausedFrame.snapshot.status).toBe('paused');

    // Reset -> cycleCount back to 0
    const resetFrame = controller.handleCommand({ type: 'reset' });
    expect(resetFrame.snapshot.cycleCount).toBe(0);
    expect(resetFrame.snapshot.status).toBe('paused');
  });

  it('preserves seccV2gState, seccSdpState, plc0TcpPeerIp, plc0TcpPeerPort and transferable scope buffers across frame pack/structuredClone/unpack', () => {
    const baseSnapshot = new SimulationSession().getSnapshot();
    const seccSdpState = {
      sdpRequestCount: 3,
      sdpResponseCount: 2,
      ndpReplyCount: 1,
      rejectedCount: 1,
      faults: {
        dropSdpResOnce: true,
        injectBadInverseVersionOnce: false,
      },
    };
    const baseV2g = createDefaultSeccV2gState();
    const seccV2gState = {
      ...baseV2g,
      phase: 'CURRENT_DEMAND' as const,
      tcpConnected: true,
      sessionIdHex: '1511820000000042',
      requestCount: 12,
      responseCount: 11,
      chargeParamsReady: true,
      cableCheckFinished: true,
      dcBusVoltageV: 420,
      dcBusCurrentA: 85,
      isolationStatus: 'VALID' as const,
      faults: {
        ...baseV2g.faults,
        responseDelayMs: 2500,
        injectFailedResponseAt: 'Authorization' as const,
        prechargeStall: true,
      },
    };
    const plc0TcpPeerIp = [0xfe800000, 0x00000000, 0x021122ff, 0xfe334455];
    const plc0TcpPeerPort = 15118;

    const scopeBuffer = new Uint8Array([0x01, 0x03, 0x02, 0x07]).buffer;
    const analogScopeBuffer = new Int16Array([-12000, 9000, 700, 750]).buffer;

    const delta = packSimulationFrameDelta(
      {
        ...baseSnapshot,
        plc0TcpPeerIp,
        plc0TcpPeerPort,
        seccSdpState,
        seccV2gState,
      },
      'running',
      {
        frameStartCycle: 100,
        frameEndCycle: 500,
        scopeBuffer,
        analogScopeBuffer,
      },
    );

    const cloned = structuredClone(delta, {
      transfer: [delta.scopeBuffer, delta.analogScopeBuffer],
    });
    expect(delta.scopeBuffer.byteLength).toBe(0);
    expect(delta.analogScopeBuffer.byteLength).toBe(0);
    expect(cloned.scopeBuffer.byteLength).toBe(4);
    expect(cloned.analogScopeBuffer.byteLength).toBe(8);
    expect(Array.from(new Uint8Array(cloned.scopeBuffer))).toEqual([0x01, 0x03, 0x02, 0x07]);
    expect(Array.from(new Int16Array(cloned.analogScopeBuffer))).toEqual([-12000, 9000, 700, 750]);

    const unpacked = unpackSimulationFrameDelta(cloned);
    expect(unpacked.seccSdpState).toEqual(seccSdpState);
    expect(unpacked.seccV2gState).toEqual(seccV2gState);
    expect(unpacked.plc0TcpPeerIp).toEqual(plc0TcpPeerIp);
    expect(unpacked.plc0TcpPeerPort).toBe(plc0TcpPeerPort);
    expect(unpacked.watchVariables).toEqual([]);
  });

  it('applies unified testbed stimulus patches and stage presets via handleCommand', () => {
    const controller = new SimulationLoopController();

    const presetDelta = controller.handleCommand({
      type: 'apply_stage_preset',
      stageId: '8-1',
    });
    expect(presetDelta.snapshot.evccInletMode).toBe(true);
    expect(presetDelta.snapshot.evCpVoltageMv).toBe(9000);
    expect(presetDelta.snapshot.evseCpPwmDutyPermille).toBe(533);
    expect(presetDelta.snapshot.vehicleCanState).toBeDefined();
    expect(presetDelta.snapshot.seccSlacState).toBeDefined();
    expect(presetDelta.snapshot.seccSdpState).toBeDefined();
    expect(presetDelta.snapshot.seccV2gState).toBeDefined();

    const patchDelta = controller.handleCommand({
      type: 'apply_testbed_stimulus',
      patch: {
        diodeShort: true,
        rcdTrip: true,
        relayWelded: true,
        inletLockStall: true,
        currentMa: 40_000,
        tempC: 95,
        vehicleCanE2eFaults: { corruptCrc: true },
        seccSlacFaults: { crosstalkEnabled: true },
        seccV2gFaults: { responseDelayMs: 2500, insulationFault: true },
      },
    });
    expect(patchDelta.snapshot.diodeShort).toBe(true);
    expect(patchDelta.snapshot.rcdTripped).toBe(true);
    expect(patchDelta.snapshot.relayWelded).toBe(true);
    expect(patchDelta.snapshot.inletLockStalled).toBe(true);
    expect(patchDelta.snapshot.currentMa).toBe(40_000);
    expect(patchDelta.snapshot.tempC).toBe(95);
    expect(patchDelta.snapshot.vehicleCanState?.e2eFaults?.corruptCrc).toBe(true);
    expect(patchDelta.snapshot.seccSlacState?.faults.crosstalkEnabled).toBe(true);
    expect(patchDelta.snapshot.seccV2gState?.faults.responseDelayMs).toBe(2500);
    expect(patchDelta.snapshot.seccV2gState?.faults.insulationFault).toBe(true);

    const resetPresetDelta = controller.handleCommand({
      type: 'apply_stage_preset',
      stageId: '1-1',
    });
    expect(resetPresetDelta.snapshot.evccInletMode).toBe(false);
    expect(resetPresetDelta.snapshot.evCpVoltageMv).toBe(12000);
    expect(resetPresetDelta.snapshot.evseCpPwmDutyPermille).toBeNull();
    expect(resetPresetDelta.snapshot.vehicleCanState).toBeUndefined();
    expect(resetPresetDelta.snapshot.seccSlacState).toBeUndefined();
    expect(resetPresetDelta.snapshot.seccSdpState).toBeUndefined();
    expect(resetPresetDelta.snapshot.seccV2gState).toBeUndefined();
  });
});
