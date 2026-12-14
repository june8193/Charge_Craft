import { describe, expect, it } from 'vitest';
import type { BuildConfiguration } from '../../src/core/build/BuildConfig';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import { CurriculumRegistry } from '../../src/core/curriculum/CurriculumRegistry';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import { VerificationRunner, type VerificationResult } from '../../src/core/simulation/VerificationRunner';
import { getSystemOverlayFilesForStage } from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs, type PlayerFileRecord } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { createCh8ShutdownGoldenProject } from '../fixtures/ch8GoldenFirmware';
import { buildGoldenFixtureForStage } from '../fixtures/goldenStageFixtures';

async function buildAndVerifyCh8Cert(
  playerFiles: readonly PlayerFileRecord[],
  buildConfig?: BuildConfiguration,
): Promise<VerificationResult | null> {
  const engine = new BuildEngine(new NativeCompilerToolchain());
  const runner = new VerificationRunner();
  const vfs = new WorkspaceVfs({
    overlayFiles: getSystemOverlayFilesForStage('ch8-cert'),
    playerFiles: [...playerFiles],
  });
  const build = await engine.buildVerify(vfs, 'ch8-cert', buildConfig);
  expect(build.ok, build.ok ? '' : build.rawLog).toBe(true);
  if (!build.ok) return null;
  return runner.runStage(new SimulationSession(), build.elf, 'ch8-cert');
}

describe('Ch 8 Final EVCC Master Cert (ch8-cert: AC Slow + DC Fast Unified Verification)', () => {
  it('passes all ch8-cert scenarios (AC full cycle, DC full cycle, crosstalk SLAC+SDP, CAN-FD E2E fault, <60V unlock interlock) with a single ELF', async () => {
    const registry = new CurriculumRegistry();
    const project = buildGoldenFixtureForStage('ch8-cert', registry);

    const verify = await buildAndVerifyCh8Cert(project.playerFiles, project.buildConfig);
    expect(verify).not.toBeNull();
    if (!verify) return;

    expect(
      verify.passed,
      `${JSON.stringify(verify.failureDiagnostic)} v2g=${JSON.stringify(verify.snapshot.seccV2gState)}`,
    ).toBe(true);
    expect(verify.scenarios).toHaveLength(5);
    expect(verify.scenarios.every((s) => s.status === 'passed')).toBe(true);
  }, 120_000);

  it('rejects ch8-cert firmware that breaks AC slow charging (CP 10~96% EVCC_OBC_Cmd)', async () => {
    const project = createCh8ShutdownGoldenProject();
    const brokenFiles = project.playerFiles.map((f) =>
      f.path === 'src/main.c'
        ? {
            ...f,
            content: f.content.replace(
              'dbc_encode_evcc_obc_cmd(tx_bytes, allow_ac, allow_ac ? target_curr : 0u);',
              'dbc_encode_evcc_obc_cmd(tx_bytes, false, 0u);',
            ),
            mtimeSeq: f.mtimeSeq + 1,
          }
        : f,
    );

    const verify = await buildAndVerifyCh8Cert(brokenFiles, project.buildConfig);
    expect(verify).not.toBeNull();
    if (!verify) return;

    expect(verify.passed).toBe(false);
    expect(verify.failedScenarioId).toBe(1);
  }, 120_000);

  it('rejects ch8-cert firmware that unlocks the inlet while HV bus voltage >= 60V', async () => {
    const project = createCh8ShutdownGoldenProject();
    const brokenFiles = project.playerFiles.map((f) =>
      f.path === 'src/v2g.c'
        ? {
            ...f,
            content: f.content.replace(
              'if (s_evse_present_v < 60u) {',
              'if (s_evse_present_v < 500u) {',
            ),
            mtimeSeq: f.mtimeSeq + 1,
          }
        : f,
    );

    const verify = await buildAndVerifyCh8Cert(brokenFiles, project.buildConfig);
    expect(verify).not.toBeNull();
    if (!verify) return;

    expect(verify.passed).toBe(false);
    expect(verify.failedScenarioId).toBe(5);
  }, 120_000);
});
