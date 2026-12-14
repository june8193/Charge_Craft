import { describe, expect, it } from 'vitest';
import {
  applyStageStarterFiles,
  ensureStage4Makefile,
} from '../../src/core/build/BuildConfig';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import { CurriculumRegistry } from '../../src/core/curriculum/CurriculumRegistry';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import { VerificationRunner } from '../../src/core/simulation/VerificationRunner';
import { getSystemOverlayFilesForStage } from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { createCh6GoldenProject } from '../fixtures/ch6GoldenFirmware';
import { createB5GoldenProject, createCh7GoldenProject } from '../fixtures/ch7GoldenFirmware';

describe('Ch 7 Stage 7-1 (IPv6/UDP SDP) & Bonus B5 (Ring Buffer ISR)', () => {
  it('passes all 7-1 verification scenarios (SDP extraction, bad inverse-version guard, retry, AC non-regression)', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();
    const project = createCh7GoldenProject();

    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('7-1'),
      playerFiles: project.playerFiles,
    });
    const build = await engine.buildVerify(vfs, '7-1', project.buildConfig);
    expect(build.ok, build.ok ? '' : build.rawLog).toBe(true);
    if (!build.ok) return;

    const verify = runner.runStage(new SimulationSession(), build.elf, '7-1');
    expect(
      verify.passed,
      `${JSON.stringify(verify.failureDiagnostic)} snap=${JSON.stringify({
        plc0Cr: verify.snapshot.plc0Cr,
        plc0Sr: verify.snapshot.plc0Sr,
        seccSlac: verify.snapshot.seccSlacState,
        seccSdp: verify.snapshot.seccSdpState,
        hardFault: verify.snapshot.hardFault,
      })}`,
    ).toBe(true);
    expect(verify.scenarios.every((s) => s.status === 'passed')).toBe(true);
  }, 60_000);

  it('rejects 7-1 firmware that accepts invalid V2GTP inverse version (0x01, 0x01)', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();
    const project = createCh7GoldenProject();

    const brokenFiles = project.playerFiles.map((f) =>
      f.path === 'src/sdp.c'
        ? {
            ...f,
            content: f.content.replace('rx[63] != 0xFEu', '0'),
            mtimeSeq: f.mtimeSeq + 1,
          }
        : f,
    );

    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('7-1'),
      playerFiles: brokenFiles,
    });
    const build = await engine.buildVerify(vfs, '7-1', project.buildConfig);
    expect(build.ok, build.ok ? '' : build.rawLog).toBe(true);
    if (!build.ok) return;

    const verify = runner.runStage(new SimulationSession(), build.elf, '7-1');
    expect(verify.passed).toBe(false);
    expect(verify.failedScenarioId).toBe(2);
  }, 60_000);

  it('passes B5 64-frame burst ISR ring buffer verification with 0 loss and 0 corruption', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();
    const project = createB5GoldenProject();

    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('b5'),
      playerFiles: project.playerFiles,
    });
    const build = await engine.buildVerify(vfs, 'b5', project.buildConfig);
    expect(build.ok, build.ok ? '' : build.rawLog).toBe(true);
    if (!build.ok) return;

    const verify = runner.runStage(new SimulationSession(), build.elf, 'b5');
    expect(
      verify.passed,
      `${JSON.stringify(verify.failureDiagnostic)} snap=${JSON.stringify({
        plc0Cr: verify.snapshot.plc0Cr,
        plc0Sr: verify.snapshot.plc0Sr,
        plc0Ier: verify.snapshot.plc0Ier,
        plc0Isr: verify.snapshot.plc0Isr,
        irqIer: verify.snapshot.irqCtrlIer,
        irqIpr: verify.snapshot.irqCtrlIpr,
        irqGie: verify.snapshot.irqCtrlGie,
        hardFault: verify.snapshot.hardFault,
      })}`,
    ).toBe(true);
  }, 60_000);

  it('fails B5 when using buggy starter ring buffer without ISR_PLC0 drain', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const runner = new VerificationRunner();
    const registry = new CurriculumRegistry();
    const ch6 = createCh6GoldenProject({ slacInitiator: true });
    const b5Stage = registry.getStage('b5')!;
    const injected = applyStageStarterFiles(ch6.playerFiles, ch6.buildConfig, b5Stage.starterFiles);
    const starterWithLink = injected.playerFiles.map((f) =>
      f.path === 'Makefile'
        ? {
            ...f,
            content: f.content.replace(/^(OBJS\s*:=.*)$/m, '$1 build/src/b5_ringbuf_lab.o'),
            mtimeSeq: f.mtimeSeq + 1,
          }
        : f,
    );
    const ensured = ensureStage4Makefile(starterWithLink, 'b5', injected.buildConfig);
    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('b5'),
      playerFiles: ensured.playerFiles,
    });
    const build = await engine.buildVerify(vfs, 'b5', injected.buildConfig);
    expect(build.ok, build.ok ? '' : build.rawLog).toBe(true);
    if (!build.ok) return;

    const verify = runner.runStage(new SimulationSession(), build.elf, 'b5');
    expect(verify.passed).toBe(false);
  }, 60_000);
});
