import { describe, expect, it } from 'vitest';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import { SYSTEM_OVERLAY_FILES } from '../../src/core/starter/systemOverlay';
import { STAGE_1_1_BIT_UTILS_H } from '../../src/core/starter/starterFiles';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import {
  InProcessSimulationTransport,
  SimulationClient,
  WorkerSimulationTransport,
} from '../../src/renderer/simulation/SimulationClient';
import {
  packSimulationFrameDelta,
  type SimulationWorkerCommand,
  type SimulationWorkerEvent,
} from '../../src/core/simulation/SimulationProtocol';
import { SimulationSession, type SimulationSnapshot } from '../../src/core/simulation/SimulationSession';
import { createDefaultSeccV2gState } from '../../src/core/simulation/SeccV2gModel';
import type { VerificationResult } from '../../src/core/simulation/VerificationRunner';

const SIMPLE_MAIN_C = `#include <stdint.h>
#define GPIO_DIR  (*(volatile uint32_t *)0x40001000u)
#define GPIO_BSRR (*(volatile uint32_t *)0x4000100Cu)
int main(void) {
  GPIO_DIR = 0x7u;
  GPIO_BSRR = (1u << 1);
  while (1) {}
  return 0;
}
`;

describe('SimulationClient correlated background verification', () => {
  it('runs verifyElfBackground asynchronously via InProcessSimulationTransport without disturbing active session state', async () => {
    const vfs = new WorkspaceVfs({
      overlayFiles: SYSTEM_OVERLAY_FILES,
      playerFiles: [
        { path: 'include/bit_utils.h', content: STAGE_1_1_BIT_UTILS_H, mtimeSeq: 1 },
        { path: 'src/main.c', content: SIMPLE_MAIN_C, mtimeSeq: 2 },
      ],
    });
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const mainBuild = await engine.build(vfs);
    if (!mainBuild.ok) throw new Error(mainBuild.rawLog);
    const verifyBuild = await engine.buildVerify(vfs, '1-1');
    if (!verifyBuild.ok) throw new Error(verifyBuild.rawLog);

    const client = new SimulationClient(new InProcessSimulationTransport());
    const frameEvents: number[] = [];
    client.subscribe((snap) => {
      frameEvents.push(snap.cycleCount);
    });

    client.loadElf(mainBuild.elf);
    client.stepInstruction();
    const frameCountBefore = frameEvents.length;

    const result = await client.verifyElfBackground(verifyBuild.elf, '1-1');
    expect(result.stageId).toBe('1-1');
    expect(typeof result.passed).toBe('boolean');
    // Background verification must not emit frame updates on the interactive session
    expect(frameEvents.length).toBe(frameCountBefore);

    client.dispose();
  });

  it('correlates out-of-order verify_background_result events by requestId in WorkerSimulationTransport', async () => {
    const posted: SimulationWorkerCommand[] = [];
    const fakeWorker = {
      onmessage: null as ((event: MessageEvent<SimulationWorkerEvent>) => void) | null,
      postMessage(cmd: SimulationWorkerCommand) {
        posted.push(cmd);
      },
      terminate() {},
    } as unknown as Worker;

    const client = new SimulationClient(new WorkerSimulationTransport(fakeWorker));
    const dummyElf = { entryPoint: 0, sections: [], symbols: [], lineTable: [] } as never;

    const p1 = client.verifyElfBackground(dummyElf, '1-1');
    const p2 = client.verifyElfBackground(dummyElf, '1-2');

    expect(posted).toHaveLength(2);
    const cmd1 = posted[0] as Extract<SimulationWorkerCommand, { type: 'verify_background' }>;
    const cmd2 = posted[1] as Extract<SimulationWorkerCommand, { type: 'verify_background' }>;
    expect(cmd1.type).toBe('verify_background');
    expect(cmd2.type).toBe('verify_background');
    expect(cmd1.requestId).not.toBe(cmd2.requestId);

    const res2 = { stageId: '1-2', passed: true, scenarios: [] } as unknown as VerificationResult;
    const res1 = { stageId: '1-1', passed: false, scenarios: [] } as unknown as VerificationResult;

    // Deliver out of order: cmd2 first, then cmd1
    fakeWorker.onmessage!({
      data: { type: 'verify_background_result', requestId: cmd2.requestId, result: res2 },
    } as MessageEvent<SimulationWorkerEvent>);
    fakeWorker.onmessage!({
      data: { type: 'verify_background_result', requestId: cmd1.requestId, result: res1 },
    } as MessageEvent<SimulationWorkerEvent>);

    await expect(p1).resolves.toBe(res1);
    await expect(p2).resolves.toBe(res2);

    client.dispose();
  });

  it('delivers seccV2gState, seccSdpState, plc0TcpPeerIp, and plc0TcpPeerPort through SimulationClient via InProcessSimulationTransport', () => {
    const client = new SimulationClient(new InProcessSimulationTransport());
    const received: SimulationSnapshot[] = [];
    client.subscribe((snap) => {
      received.push(snap);
    });

    client.applyTestbedStimulus({ seccSdpEnabled: true, seccV2gEnabled: true });

    const latest = received[received.length - 1]!;
    expect(latest.seccSdpState).toBeDefined();
    expect(latest.seccSdpState?.sdpResponseCount).toBe(0);
    expect(latest.seccV2gState).toBeDefined();
    expect(latest.seccV2gState?.phase).toBe('DISCONNECTED');
    expect(latest.plc0TcpPeerIp).toEqual([0, 0, 0, 0]);
    expect(latest.plc0TcpPeerPort).toBe(0);

    client.dispose();
  });

  it('delivers V2G/SDP/TCP telemetry intact across WorkerSimulationTransport with structuredClone', () => {
    const fakeWorker = {
      onmessage: null as ((event: MessageEvent<SimulationWorkerEvent>) => void) | null,
      postMessage() {},
      terminate() {},
    } as unknown as Worker;

    const client = new SimulationClient(new WorkerSimulationTransport(fakeWorker));
    let received: SimulationSnapshot | null = null;
    client.subscribe((snap) => {
      received = snap;
    });

    const baseSnap = new SimulationSession().getSnapshot();
    const expectedSdp = {
      sdpRequestCount: 2,
      sdpResponseCount: 2,
      ndpReplyCount: 1,
      rejectedCount: 0,
      faults: { dropSdpResOnce: false, injectBadInverseVersionOnce: false },
    };
    const baseV2g = createDefaultSeccV2gState();
    const expectedV2g = {
      ...baseV2g,
      phase: 'PRE_CHARGE' as const,
      tcpConnected: true,
      sessionIdHex: 'AABBCCDDEEFF0011',
      requestCount: 10,
      responseCount: 10,
      chargeParamsReady: true,
      cableCheckFinished: true,
      dcBusVoltageV: 398,
      dcBusCurrentA: 42,
      isolationStatus: 'VALID' as const,
    };
    const delta = packSimulationFrameDelta({
      ...baseSnap,
      plc0TcpPeerIp: [0xfe800000, 0, 0x021122ff, 0xfe334455],
      plc0TcpPeerPort: 15118,
      seccSdpState: expectedSdp,
      seccV2gState: expectedV2g,
    });
    const transferred = structuredClone(delta, {
      transfer: [delta.scopeBuffer, delta.analogScopeBuffer],
    });
    fakeWorker.onmessage!({
      data: { type: 'frame', delta: transferred },
    } as MessageEvent<SimulationWorkerEvent>);

    expect(received).not.toBeNull();
    expect(received!.seccSdpState).toEqual(expectedSdp);
    expect(received!.seccV2gState).toEqual(expectedV2g);
    expect(received!.plc0TcpPeerIp).toEqual([0xfe800000, 0, 0x021122ff, 0xfe334455]);
    expect(received!.plc0TcpPeerPort).toBe(15118);

    client.dispose();
  });

  it('sends single apply_testbed_stimulus and apply_stage_preset commands over SimulationTransport', () => {
    const posted: SimulationWorkerCommand[] = [];
    const fakeWorker = {
      onmessage: null as ((event: MessageEvent<SimulationWorkerEvent>) => void) | null,
      postMessage(cmd: SimulationWorkerCommand) {
        posted.push(cmd);
      },
      terminate() {},
    } as unknown as Worker;

    const workerClient = new SimulationClient(new WorkerSimulationTransport(fakeWorker));
    workerClient.applyStagePreset('8-1', { '4-1': { status: 'cleared' } });
    workerClient.applyTestbedStimulus({
      cpMv: 6000,
      diodeShort: true,
      seccV2gFaults: { responseDelayMs: 2500 },
    });

    expect(posted).toEqual([
      {
        type: 'apply_stage_preset',
        stageId: '8-1',
        stageProgress: { '4-1': { status: 'cleared' } },
      },
      {
        type: 'apply_testbed_stimulus',
        patch: {
          cpMv: 6000,
          diodeShort: true,
          seccV2gFaults: { responseDelayMs: 2500 },
        },
      },
    ]);
    workerClient.dispose();

    const inProcessClient = new SimulationClient(new InProcessSimulationTransport());
    let latest: SimulationSnapshot | null = null;
    inProcessClient.subscribe((snap) => {
      latest = snap;
    });
    inProcessClient.applyStagePreset('7-2');
    inProcessClient.applyTestbedStimulus({
      seccV2gFaults: { injectFailedResponseAt: 'Authorization' },
      tempC: 95,
    });
    expect(latest!.evccInletMode).toBe(true);
    expect(latest!.seccSdpState).toBeDefined();
    expect(latest!.seccV2gState?.faults.injectFailedResponseAt).toBe('Authorization');
    expect(latest!.tempC).toBe(95);
    inProcessClient.dispose();
  });
});
