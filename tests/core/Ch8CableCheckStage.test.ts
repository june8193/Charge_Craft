import { describe, expect, it } from 'vitest';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import { VerificationRunner } from '../../src/core/simulation/VerificationRunner';
import { getSystemOverlayFilesForStage } from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { createCh8CableCheckGoldenProject } from '../fixtures/ch8GoldenFirmware';

describe('Ch 8 Stage 8-1 (Inlet Lock & 500V CableCheck)', () => {
  it('passes all 8-1 verification scenarios (normal CableCheck, BMS relay closed block, insulation fault abort, AC non-regression)', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();
    const project = createCh8CableCheckGoldenProject();

    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('8-1'),
      playerFiles: project.playerFiles,
    });
    const build = await engine.buildVerify(vfs, '8-1', project.buildConfig);
    expect(build.ok, build.ok ? '' : build.rawLog).toBe(true);
    if (!build.ok) return;

    const session = new SimulationSession();
    const verify = runner.runStage(session, build.elf, '8-1');
    expect(
      verify.passed,
      `${JSON.stringify(verify.failureDiagnostic)} v2g=${JSON.stringify(verify.snapshot.seccV2gState)}`,
    ).toBe(true);
    expect(verify.scenarios.every((s) => s.status === 'passed')).toBe(true);
  }, 60_000);

  it('rejects 8-1 firmware that ignores BMS DcRelayState == CLOSED before CableCheck', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();
    const project = createCh8CableCheckGoldenProject();

    const brokenFiles = project.playerFiles.map((f) =>
      f.path === 'src/main.c'
        ? {
            ...f,
            content: f.content.replace('bms.dc_relay_state == 0u', '1u /* ignore relay */'),
            mtimeSeq: f.mtimeSeq + 1,
          }
        : f,
    );
    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('8-1'),
      playerFiles: brokenFiles,
    });
    const build = await engine.buildVerify(vfs, '8-1', project.buildConfig);
    expect(build.ok, build.ok ? '' : build.rawLog).toBe(true);
    if (!build.ok) return;

    const verify = runner.runStage(new SimulationSession(), build.elf, '8-1');
    expect(verify.passed).toBe(false);
  }, 60_000);
});
