import { describe, expect, it } from 'vitest';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import { VerificationRunner } from '../../src/core/simulation/VerificationRunner';
import { getSystemOverlayFilesForStage } from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { createCh8PreChargeGoldenProject } from '../fixtures/ch8GoldenFirmware';

describe('Ch 8 Stage 8-2 (PreCharge ±20V -> BMS Relay & CurrentDemand)', () => {
  it('passes all 8-2 verification scenarios (PreCharge ±20V, CurrentDemand live bridge, 7s timeout, AC non-regression)', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();
    const project = createCh8PreChargeGoldenProject();

    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('8-2'),
      playerFiles: project.playerFiles,
    });
    const build = await engine.buildVerify(vfs, '8-2', project.buildConfig);
    expect(build.ok, build.ok ? '' : build.rawLog).toBe(true);
    if (!build.ok) return;

    const session = new SimulationSession();
    const verify = runner.runStage(session, build.elf, '8-2');
    expect(
      verify.passed,
      `${JSON.stringify(verify.failureDiagnostic)} v2g=${JSON.stringify(verify.snapshot.seccV2gState)}`,
    ).toBe(true);
    expect(verify.scenarios.every((s) => s.status === 'passed')).toBe(true);
  }, 120_000);

  it('rejects 8-2 firmware that commands DcRelayReq = CLOSE before |V_EVSE - V_Bat| <= 20V', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();
    const project = createCh8PreChargeGoldenProject();

    const brokenFiles = project.playerFiles.map((f) =>
      f.path === 'src/v2g.c'
        ? {
            ...f,
            content: f.content.replace('diff_v <= 20u', '1u /* premature relay close */'),
            mtimeSeq: f.mtimeSeq + 1,
          }
        : f,
    );
    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('8-2'),
      playerFiles: brokenFiles,
    });
    const build = await engine.buildVerify(vfs, '8-2', project.buildConfig);
    expect(build.ok, build.ok ? '' : build.rawLog).toBe(true);
    if (!build.ok) return;

    const verify = runner.runStage(new SimulationSession(), build.elf, '8-2');
    expect(verify.passed).toBe(false);
  }, 60_000);
});
