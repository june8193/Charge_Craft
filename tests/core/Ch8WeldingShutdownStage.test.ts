import { describe, expect, it } from 'vitest';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import { VerificationRunner } from '../../src/core/simulation/VerificationRunner';
import { getSystemOverlayFilesForStage } from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { createCh8ShutdownGoldenProject } from '../fixtures/ch8GoldenFirmware';

describe('Ch 8 Stage 8-3 (No-Load <5A, WeldingDetection <60V, Emergency Shutdown <50ms & Fault Latch)', () => {
  it('passes all 8-3 verification scenarios with the golden firmware', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();
    const project = createCh8ShutdownGoldenProject();

    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('8-3'),
      playerFiles: project.playerFiles,
    });
    const build = await engine.buildVerify(vfs, '8-3', project.buildConfig);
    expect(build.ok, build.ok ? '' : build.rawLog).toBe(true);
    if (!build.ok) return;

    const session = new SimulationSession();
    const verify = runner.runStage(session, build.elf, '8-3');
    expect(
      verify.passed,
      `${JSON.stringify(verify.failureDiagnostic)} v2g=${JSON.stringify(verify.snapshot.seccV2gState)}`,
    ).toBe(true);
    expect(verify.scenarios).toHaveLength(7);
    expect(verify.scenarios.every((s) => s.status === 'passed')).toBe(true);
  }, 180_000);

  it('rejects 8-3 firmware that opens S2/DC relay while current >= 5A', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();
    const project = createCh8ShutdownGoldenProject();

    const brokenFiles = project.playerFiles.map((f) =>
      f.path === 'src/v2g.c'
        ? {
            ...f,
            content: f.content.replace(
              'if (pack_current_01a < 50 && pack_current_01a > -50)',
              'if (1u /* hot relay open without waiting for <5A */)',
            ),
            mtimeSeq: f.mtimeSeq + 1,
          }
        : f,
    );
    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('8-3'),
      playerFiles: brokenFiles,
    });
    const build = await engine.buildVerify(vfs, '8-3', project.buildConfig);
    expect(build.ok, build.ok ? '' : build.rawLog).toBe(true);
    if (!build.ok) return;

    const verify = runner.runStage(new SimulationSession(), build.elf, '8-3');
    expect(verify.passed).toBe(false);
  }, 60_000);

  it('rejects 8-3 firmware that unlocks the inlet while HV bus voltage >= 60V', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();
    const project = createCh8ShutdownGoldenProject();

    const brokenFiles = project.playerFiles.map((f) =>
      f.path === 'src/v2g.c'
        ? {
            ...f,
            content: f.content.replace(
              'if (s_evse_present_v < 60u)',
              'if (1u /* premature unlock before <60V */)',
            ),
            mtimeSeq: f.mtimeSeq + 1,
          }
        : f,
    );
    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('8-3'),
      playerFiles: brokenFiles,
    });
    const build = await engine.buildVerify(vfs, '8-3', project.buildConfig);
    expect(build.ok, build.ok ? '' : build.rawLog).toBe(true);
    if (!build.ok) return;

    const verify = runner.runStage(new SimulationSession(), build.elf, '8-3');
    expect(verify.passed).toBe(false);
  }, 60_000);
});
