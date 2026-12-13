import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const E2E_NATIVE_TESTS = [
  'tests/core/All22StagesGoldenRegression.test.ts',
  'tests/core/BuildActionPlan.test.ts',
  'tests/core/BuildConfigAndMakeFpu.test.ts',
  'tests/core/BuildEngine.test.ts',
  'tests/core/BuildEngineStage31Verify.test.ts',
  'tests/core/BuildStage4Ssot.test.ts',
  'tests/core/Ch3CertificationAndRegression.test.ts',
  'tests/core/Ch3CpAndPpStages.test.ts',
  'tests/core/Ch3MakefileAndB2.test.ts',
  'tests/core/Ch4B3FloatAndFpu.test.ts',
  'tests/core/Ch4SafetyStagesAndCert.test.ts',
  'tests/core/Ch5StateMachineAndFinalCert.test.ts',
  'tests/core/DebuggerSession.test.ts',
  'tests/core/IrqCtrlAndInterrupts.test.ts',
  'tests/core/MakefileBuildEngine.test.ts',
  'tests/core/OscilloscopeAndRingBuffer.test.ts',
  'tests/core/PhysicalPinVerification.test.ts',
  'tests/core/Rv32fE2eAndIsr.test.ts',
  'tests/core/SafetyPeripherals.test.ts',
  'tests/core/SimulationLoopController.test.ts',
  'tests/core/SimulationSession.test.ts',
  'tests/core/Tim0PwmAndInterrupts.test.ts',
  'tests/core/Tim0TrgoAdc0Settling.test.ts',
  'tests/core/VerificationBuild.test.ts',
  'tests/core/VerificationRunner.test.ts',
  'tests/core/WorkspaceCampaignSession.test.ts',
  'tests/main/buildVerifyProgressIpc.test.ts',
  'tests/main/CompilerToolchain.test.ts',
  'tests/main/stageSeedBuilder.test.ts',
  'tests/renderer/BuildPipelineStage4.test.tsx',
  'tests/renderer/DebuggerWorkflow.test.tsx',
  'tests/renderer/HomeScreenLaunch.test.tsx',
  'tests/renderer/HomeScreenSaveManager.test.tsx',
  'tests/renderer/MakefileEditorAndQuickFix.test.tsx',
  'tests/renderer/MultiFileEditorAndTearOff.test.tsx',
  'tests/renderer/OscilloscopeWorkflow.test.tsx',
  'tests/renderer/SandboxTestbed.test.tsx',
  'tests/renderer/SimulationClient.test.ts',
  'tests/renderer/SpotlightWalkthrough.test.tsx',
  'tests/renderer/StageGoalDialogWorkflow.test.tsx',
  'tests/renderer/VerifyFeedbackWorkflow.test.tsx',
  'tests/renderer/VerifyWorkflow.test.tsx',
];

const BUILD_ISOLATION_TESTS = ['tests/promo/promoBuildIsolation.test.ts'];

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'node',
    setupFiles: ['./tests/setup.ts'],
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['tests/**/*.test.{ts,tsx}'],
          exclude: [...E2E_NATIVE_TESTS, ...BUILD_ISOLATION_TESTS],
          testTimeout: 15_000,
        },
      },
      {
        extends: true,
        test: {
          name: 'e2e',
          include: E2E_NATIVE_TESTS,
          testTimeout: 30_000,
        },
      },
      {
        extends: true,
        test: {
          name: 'build-isolation',
          include: BUILD_ISOLATION_TESTS,
        },
      },
    ],
  },
});
