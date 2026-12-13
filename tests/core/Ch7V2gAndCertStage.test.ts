import { describe, expect, it } from 'vitest';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import { VerificationRunner } from '../../src/core/simulation/VerificationRunner';
import { getSystemOverlayFilesForStage } from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { createCh7V2gGoldenProject } from '../fixtures/ch7GoldenFirmware';

describe('Ch 7 Stage 7-2 (PLC0 TCP + <v2g_exi.h>) & ch7-cert', () => {
  it('passes all 7-2 verification scenarios (EIM negotiation, FAILED safe close, 2000 ms timeout, AC non-regression)', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();
    const project = createCh7V2gGoldenProject();

    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('7-2'),
      playerFiles: project.playerFiles,
    });
    const build = await engine.buildVerify(vfs, '7-2', project.buildConfig);
    expect(build.ok, build.ok ? '' : build.rawLog).toBe(true);
    if (!build.ok) return;

    const session = new SimulationSession();
    const verify = runner.runStage(session, build.elf, '7-2');
    expect(
      verify.passed,
      `${JSON.stringify(verify.failureDiagnostic)} v2g=${JSON.stringify(verify.snapshot.seccV2gState)}`,
    ).toBe(true);
    expect(verify.scenarios.every((s) => s.status === 'passed')).toBe(true);
  }, 60_000);

  it('passes all ch7-cert verification scenarios (SLAC->SDP->V2G full stack, crosstalk+SDP loss, timeout, AC non-regression)', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();
    const project = createCh7V2gGoldenProject();

    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('ch7-cert'),
      playerFiles: project.playerFiles,
    });
    const build = await engine.buildVerify(vfs, 'ch7-cert', project.buildConfig);
    expect(build.ok, build.ok ? '' : build.rawLog).toBe(true);
    if (!build.ok) return;

    const verify = runner.runStage(new SimulationSession(), build.elf, 'ch7-cert');
    expect(
      verify.passed,
      `${JSON.stringify(verify.failureDiagnostic)} v2g=${JSON.stringify(verify.snapshot.seccV2gState)}`,
    ).toBe(true);
    expect(verify.scenarios.every((s) => s.status === 'passed')).toBe(true);
  }, 60_000);

  it('rejects 7-2 firmware that does not close TCP socket on V2G_EVCC_Msg_Timeout', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();
    const project = createCh7V2gGoldenProject();

    const brokenFiles = project.playerFiles.map((f) =>
      f.path === 'src/v2g.c'
        ? {
            ...f,
            content: f.content.replace('v2g_close_with_error();', '/* no close */'),
            mtimeSeq: f.mtimeSeq + 1,
          }
        : f,
    );
    // Replace the timeout call specifically (last occurrence)
    const idx = brokenFiles.findIndex((f) => f.path === 'src/v2g.c');
    const orig = project.playerFiles[idx]!.content;
    const lastIdx = orig.lastIndexOf('v2g_close_with_error();');
    brokenFiles[idx] = {
      ...brokenFiles[idx]!,
      content: `${orig.slice(0, lastIdx)}/* skip timeout close */${orig.slice(lastIdx + 'v2g_close_with_error();'.length)}`,
    };

    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('7-2'),
      playerFiles: brokenFiles,
    });
    const build = await engine.buildVerify(vfs, '7-2', project.buildConfig);
    expect(build.ok, build.ok ? '' : build.rawLog).toBe(true);
    if (!build.ok) return;

    const verify = runner.runStage(new SimulationSession(), build.elf, '7-2');
    expect(verify.passed).toBe(false);
    expect(verify.failedScenarioId).toBe(3);
  }, 60_000);
});
