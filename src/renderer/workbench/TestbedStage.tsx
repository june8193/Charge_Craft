import { useState } from 'react';
import { getStageCapabilities } from '../../core/curriculum/stagePolicyCatalog';
import {
  CP_EV_STATES,
  PP_CABLE_STATES,
  decodeEvCpStateFromMv,
  decodePpCableStateFromMv,
} from '../../core/simulation/EvseTestbedModel';
import { TIM0_CR_DC_LOW, TIM0_CR_PWM_EN } from '../../core/simulation/MemoryMap';
import { SIMULATION_SPEED_OPTIONS } from '../../core/simulation/SimulationProtocol';
import type { SimulationSnapshot } from '../../core/simulation/SimulationSession';
import {
  createDefaultVehicleCanBusState,
  type VehicleCanE2eFaultConfig,
} from '../../core/simulation/VehicleCanBusModel';
import {
  createDefaultSeccSlacState,
  type SeccSlacFaultConfig,
} from '../../core/simulation/SeccSlacModel';
import {
  createDefaultSeccV2gState,
  type SeccV2gFaultConfig,
} from '../../core/simulation/SeccV2gModel';
import { TestbedPcbBoard } from './TestbedPcbBoard';
import { buildTestbedBoardViewModel } from './testbedBoardModel';
import { VerifyRegressionBanner } from './VerifyRegressionBanner';
import { VerifyScenarioList } from './VerifyScenarioList';
import {
  formatVerifyBuildStepLabel,
  formatVerifyButtonLabel,
  getScenarioPassCounts,
  type NextStageRecommendation,
  type VerifyBuildStepState,
  type VerifyFeedbackOutcome,
  type VerifyFeedbackState,
} from './verifyFeedbackModel';

const VCU_GEAR_LABELS = ['P', 'R', 'N', 'D'] as const;
const BMS_RELAY_LABELS = ['OPEN', 'CLOSED', 'WELDED'] as const;
const OBC_STATE_LABELS = ['OFF', 'READY', 'CHARGING', 'FAULT'] as const;
const E2E_FAULT_CONTROLS: readonly {
  key: 'corruptCrc' | 'freezeAc' | 'dropFrames';
  label: string;
  testId: string;
}[] = [
  { key: 'corruptCrc', label: 'E2E CRC Corrupt', testId: 'testbed-e2e-crc-toggle' },
  { key: 'freezeAc', label: 'E2E AC Freeze', testId: 'testbed-e2e-ac-freeze-toggle' },
  { key: 'dropFrames', label: 'E2E Frame Drop', testId: 'testbed-e2e-drop-toggle' },
];
const SLAC_FAULT_CONTROLS: readonly {
  key: keyof SeccSlacFaultConfig;
  label: string;
  testId: string;
}[] = [
  { key: 'crosstalkEnabled', label: 'Crosstalk (48 dB Neighbor)', testId: 'testbed-slac-fault-crosstalk' },
  { key: 'dropParmCnfOnce', label: 'Drop PARM.CNF Once', testId: 'testbed-slac-fault-drop-parm' },
  { key: 'dropAttenIndOnce', label: 'Drop ATTEN.IND Once', testId: 'testbed-slac-fault-drop-atten' },
];

function formatSignedDeci(value: number, unit: string): string {
  return `${(value / 10).toFixed(1)}${unit}`;
}

interface VoltagePreset {
  readonly label: string;
  readonly mv: number;
}

const CP_VOLTAGE_PRESETS: readonly VoltagePreset[] = CP_EV_STATES.filter(
  (s) => s.state !== 'invalid_3v',
).map((s) => ({ label: s.label, mv: s.mv }));

const CP_CH3_VOLTAGE_PRESETS: readonly VoltagePreset[] = CP_EV_STATES.map((s) => ({
  label: s.label,
  mv: s.mv,
}));

const PP_VOLTAGE_PRESETS: readonly VoltagePreset[] = PP_CABLE_STATES.filter(
  (p) => p.state !== 'invalid',
).map((p) => ({ label: p.label, mv: p.mv }));

const PP_CH3_VOLTAGE_PRESETS: readonly VoltagePreset[] = PP_CABLE_STATES.map((p) => ({
  label: p.label,
  mv: p.mv,
}));

const EVSE_CP_PWM_PRESETS: readonly { label: string; dutyPermille: number | null }[] = [
  { label: 'DC (No PWM)', dutyPermille: null },
  { label: '5% HLC', dutyPermille: 50 },
  { label: '16% (10A)', dutyPermille: 160 },
  { label: '25% (15A)', dutyPermille: 250 },
  { label: '53.3% (32A)', dutyPermille: 533 },
];

function formatInletLockBadge(snapshot: SimulationSnapshot): string {
  if (snapshot.inletLockStalled) {
    return 'INLET: STALL';
  }
  if (snapshot.inletLocked) {
    return 'INLET: LOCKED';
  }
  if (snapshot.inletLockCmdOn) {
    return 'INLET: LOCKING';
  }
  return 'INLET: UNLOCKED';
}

function formatStateBadge<T extends string>(
  mv: number,
  decode: (value: number) => T | null,
  specs: readonly { state: T; label: string }[],
): string {
  const decoded = decode(mv);
  if (!decoded) {
    return `${mv} mV`;
  }
  return specs.find((s) => s.state === decoded)?.label ?? `${mv} mV`;
}

function formatCpDutyBadge(snapshot: SimulationSnapshot): string {
  if ((snapshot.tim0Cr & TIM0_CR_PWM_EN) === 0) {
    return (snapshot.tim0Cr & TIM0_CR_DC_LOW) !== 0 ? 'DC -12V' : 'DC';
  }
  const arr = Math.max(1, snapshot.tim0Arr);
  const dutyPct = (snapshot.tim0Ccr / arr) * 100;
  return `PWM ${dutyPct.toFixed(1)}%`;
}

function VoltagePresetGroup({
  title,
  currentMv,
  readoutTestId,
  presetTestIdPrefix,
  presets,
  onSelect,
}: {
  title: string;
  currentMv: number;
  readoutTestId: string;
  presetTestIdPrefix: string;
  presets: readonly VoltagePreset[];
  onSelect?: (mv: number) => void;
}) {
  return (
    <div className="cc-preset-group">
      <div className="cc-preset-header">
        <span>{title}</span>
        <span className="cc-mono" data-testid={readoutTestId}>
          {currentMv} mV
        </span>
      </div>
      <div className="cc-preset-buttons">
        {presets.map((preset) => (
          <button
            key={preset.mv}
            type="button"
            className={`cc-preset-btn ${currentMv === preset.mv ? 'is-active' : ''}`}
            data-testid={`${presetTestIdPrefix}-${preset.mv}`}
            onClick={() => onSelect?.(preset.mv)}
          >
            {preset.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const VERIFY_ROLE_DESCRIPTION =
  '숨겨진 자동 채점 시나리오로 내 드라이버/함수를 검증하고 스테이지를 클리어합니다.';

const OUTCOME_BADGE_LABEL: Record<VerifyFeedbackOutcome, string> = {
  in_progress: 'VERIFYING',
  pass: 'PASS',
  fail: 'FAIL',
  build_error: 'BUILD ERROR',
};

const BUILD_STATUS_ICON: Record<VerifyBuildStepState['status'], string> = {
  pending: '○',
  running: '▸',
  passed: '✓',
  failed: '✕',
};

function getVerifyCardHeaderMeta(
  feedback: VerifyFeedbackState,
  passedCount: number,
  totalCount: number,
): {
  phase: 'building' | 'testing' | 'done';
  outcomeClass: string;
  badgeLabel: string;
  countLabel: string;
} {
  const phase = feedback.phase ?? (feedback.outcome === 'in_progress' ? 'testing' : 'done');
  const outcomeClass =
    feedback.outcome === 'build_error'
      ? 'build-error'
      : feedback.outcome === 'in_progress'
        ? 'in-progress'
        : feedback.outcome;

  if (phase === 'building') {
    return {
      phase,
      outcomeClass,
      badgeLabel: 'BUILDING',
      countLabel: '빌드 중…',
    };
  }
  if (phase === 'testing') {
    return {
      phase,
      outcomeClass,
      badgeLabel: 'TESTING',
      countLabel: `${passedCount}/${totalCount} 검증 중…`,
    };
  }
  return {
    phase,
    outcomeClass,
    badgeLabel: OUTCOME_BADGE_LABEL[feedback.outcome],
    countLabel: feedback.outcome === 'build_error' ? '빌드 오류' : `${passedCount}/${totalCount} 통과`,
  };
}

function VerifyFeedbackCard({
  feedback,
  recommendedNextStage,
  onNavigateToStage,
  onOpenTechTree,
  onOpenDiagnostics,
  onDismiss,
}: {
  feedback: VerifyFeedbackState;
  recommendedNextStage?: NextStageRecommendation | null;
  onNavigateToStage?: (stageId: string) => void;
  onOpenTechTree?: () => void;
  onOpenDiagnostics?: () => void;
  onDismiss?: () => void;
}) {
  const [hoveredTickLabel, setHoveredTickLabel] = useState<string | null>(null);
  const { passed: passedCount, total: totalCount } = getScenarioPassCounts(feedback.scenarios);
  const { phase, outcomeClass, badgeLabel, countLabel } = getVerifyCardHeaderMeta(
    feedback,
    passedCount,
    totalCount,
  );
  const buildStatus: VerifyBuildStepState['status'] =
    feedback.buildStep?.status ?? (feedback.outcome === 'build_error' ? 'failed' : 'passed');
  const buildPreviewLabel = feedback.buildStep
    ? `빌드: 펌웨어 빌드 (${formatVerifyBuildStepLabel(feedback.buildStep)})`
    : '빌드: 펌웨어 빌드';

  return (
    <section
      className={`cc-verify-feedback-card is-${outcomeClass}`}
      data-testid="testbed-verify-feedback-card"
      aria-label="Verify 결과 카드"
    >
      <div className="cc-verify-feedback-header">
        <div className="cc-verify-feedback-title-group">
          <span className={`cc-verify-feedback-badge cc-verify-status is-${outcomeClass}`}>
            {badgeLabel}
          </span>
          <span className="cc-verify-feedback-count">{countLabel}</span>
          {feedback.isStale && (
            <span
              className="cc-verify-feedback-stale-badge"
              data-testid="verify-feedback-stale-badge"
            >
              코드 수정됨 · 재검증 필요
            </span>
          )}
        </div>
        {onDismiss && (
          <button
            type="button"
            className="cc-verify-feedback-dismiss-btn"
            data-testid="verify-feedback-dismiss-btn"
            aria-label="결과 카드 닫기"
            title="결과 카드 닫기"
            onClick={onDismiss}
          >
            ×
          </button>
        )}
      </div>

      <div className="cc-verify-tick-section">
        <div
          className="cc-verify-tick-bar"
          role="list"
          aria-label="Verify 진행 틱 바"
          onMouseLeave={() => setHoveredTickLabel(null)}
        >
          <button
            type="button"
            className={`cc-verify-tick-cell is-build is-${buildStatus}`}
            data-testid="verify-tick-build"
            title={buildPreviewLabel}
            aria-label={buildPreviewLabel}
            onMouseEnter={() => setHoveredTickLabel(buildPreviewLabel)}
            onFocus={() => setHoveredTickLabel(buildPreviewLabel)}
            onBlur={() => setHoveredTickLabel(null)}
          >
            BUILD
          </button>
          {feedback.scenarios.map((scenario) => {
            const tickLabel = `#${scenario.id}: ${scenario.name}`;
            return (
              <button
                key={scenario.id}
                type="button"
                className={`cc-verify-tick-cell is-${scenario.status}`}
                data-testid={`verify-tick-scenario-${scenario.id}`}
                title={tickLabel}
                aria-label={tickLabel}
                onMouseEnter={() => setHoveredTickLabel(tickLabel)}
                onFocus={() => setHoveredTickLabel(tickLabel)}
                onBlur={() => setHoveredTickLabel(null)}
              >
                #{scenario.id}
              </button>
            );
          })}
        </div>
        <div className="cc-verify-tick-preview" data-testid="verify-tick-preview">
          {hoveredTickLabel ?? '항목에 마우스를 올리거나 포커스하면 시나리오 이름이 표시됩니다.'}
        </div>
      </div>

      {feedback.buildStep && (
        <div
          className={`cc-verify-build-row is-${feedback.buildStep.status}`}
          data-testid="verify-feedback-build-row"
        >
          <span className="cc-verify-build-row-left">
            <span className="cc-verify-build-row-icon" aria-hidden="true">
              {BUILD_STATUS_ICON[feedback.buildStep.status]}
            </span>
            <span>펌웨어 빌드</span>
          </span>
          <span className="cc-verify-build-row-label">
            {formatVerifyBuildStepLabel(feedback.buildStep)}
          </span>
        </div>
      )}

      {feedback.outcome === 'build_error' ? (
        <div
          className="cc-verify-feedback-build-error"
          data-testid="verify-feedback-build-error-summary"
        >
          {feedback.buildErrorSummary}
        </div>
      ) : (
        <VerifyScenarioList
          scenarios={feedback.scenarios}
          className="cc-verify-feedback-scenarios"
          testIdPrefix="verify-feedback-scenario"
          showFailureSummary
        />
      )}

      {feedback.outcome === 'pass' && (
        <VerifyRegressionBanner
          regressedStageIds={feedback.regressedStageIds}
          testIdPrefix="verify-feedback"
          onNavigateToStage={onNavigateToStage}
          onOpenTechTree={onOpenTechTree}
        />
      )}

      {phase === 'done' && (
        <div className="cc-verify-feedback-actions">
          {feedback.outcome === 'pass' ? (
            <>
              {recommendedNextStage && onNavigateToStage && (
                <button
                  type="button"
                  className="cc-sandbox-btn is-primary"
                  data-testid="verify-feedback-next-stage-btn"
                  onClick={() => onNavigateToStage(recommendedNextStage.id)}
                >
                  다음: {recommendedNextStage.id} →
                </button>
              )}
              {onOpenTechTree && (
                <button
                  type="button"
                  className="cc-sandbox-btn"
                  data-testid="verify-feedback-tech-tree-btn"
                  onClick={onOpenTechTree}
                >
                  테크 트리
                </button>
              )}
            </>
          ) : (
            onOpenDiagnostics && (
              <button
                type="button"
                className="cc-sandbox-btn"
                data-testid="verify-feedback-diag-btn"
                onClick={onOpenDiagnostics}
              >
                {feedback.outcome === 'build_error' ? '진단 패널 보기' : '진단 보기'}
              </button>
            )
          )}
        </div>
      )}
    </section>
  );
}

interface TestbedStageProps {
  stageId?: string;
  stageProgress?: Record<string, { status?: string }>;
  onCollapse?: () => void;
  snapshot: SimulationSnapshot;
  isSnapshotCursorActive?: boolean;
  speed: number;
  isBuilding: boolean;
  isVerifying: boolean;
  onRun: () => void;
  onPause: () => void;
  onReset: () => void;
  onVerify: () => void;
  onChangeSpeed: (speed: number) => void;
  onToggleAux: () => void;
  onSetCpVoltage?: (mv: number) => void;
  onSetPpVoltage?: (mv: number) => void;
  onSetDiodeShort?: (shorted: boolean) => void;
  onInjectCpGlitch?: (mv: number, durationCycles: number) => void;
  onSetRcdTrip?: (tripped: boolean) => void;
  onSetRelayWelded?: (welded: boolean) => void;
  onSetInletLockStall?: (stalled: boolean) => void;
  onSetEvseCpPwmDuty?: (dutyPermille: number | null) => void;
  onSetCurrentMa?: (ma: number) => void;
  onSetTempC?: (tempC: number) => void;
  onSetVehicleCanE2eFaults?: (faults: Partial<VehicleCanE2eFaultConfig>) => void;
  onSetSeccSlacFaults?: (faults: Partial<SeccSlacFaultConfig>) => void;
  onSetSeccV2gFaults?: (faults: Partial<SeccV2gFaultConfig>) => void;
  verifyFeedback?: VerifyFeedbackState | null;
  recommendedNextStage?: NextStageRecommendation | null;
  onNavigateToStage?: (stageId: string) => void;
  onOpenTechTree?: () => void;
  onOpenDiagnostics?: () => void;
  onDismissVerifyFeedback?: () => void;
}

function formatTcpPeerEndpoint(ip: readonly number[] | undefined, port: number | undefined): string {
  const effectivePort = port ?? 0;
  if (!ip || ip.length < 4 || effectivePort <= 0) {
    return 'NONE';
  }
  const hextets: string[] = [];
  for (let i = 0; i < 4; i++) {
    const word = ip[i]! >>> 0;
    hextets.push(((word >>> 16) & 0xffff).toString(16));
    hextets.push((word & 0xffff).toString(16));
  }
  return `${hextets.join(':')}:${effectivePort}`;
}

export function TestbedStage({
  stageId = '1-1',
  stageProgress,
  onCollapse,
  snapshot,
  isSnapshotCursorActive = false,
  speed,
  isBuilding,
  isVerifying,
  onRun,
  onPause,
  onReset,
  onVerify,
  onChangeSpeed,
  onToggleAux,
  onSetCpVoltage,
  onSetPpVoltage,
  onSetDiodeShort,
  onInjectCpGlitch,
  onSetRcdTrip,
  onSetRelayWelded,
  onSetInletLockStall,
  onSetEvseCpPwmDuty,
  onSetCurrentMa,
  onSetTempC,
  onSetVehicleCanE2eFaults,
  onSetSeccSlacFaults,
  onSetSeccV2gFaults,
  verifyFeedback = null,
  recommendedNextStage = null,
  onNavigateToStage,
  onOpenTechTree,
  onOpenDiagnostics,
  onDismissVerifyFeedback,
}: TestbedStageProps) {
  const [showUsageGuide, setShowUsageGuide] = useState(false);
  const isRunning = snapshot.status === 'running';
  const capabilities = getStageCapabilities({ activeStageId: stageId, stageProgress });
  const showAnalogPresets = capabilities.analogPresetsUnlocked;
  const showEvseFaultControls = capabilities.evseFaultControlsUnlocked;
  const showVehicleCanCards = capabilities.canMonitorUnlocked;
  const showSeccSlacControls = capabilities.seccSlacControlsUnlocked;
  const showSeccSdpTelemetry = capabilities.seccSdpEnabled;
  const showSeccV2gControls = capabilities.seccV2gControlsUnlocked;
  const showDcHvBusControls = capabilities.dcHvBusControlsUnlocked;
  const vehicleCan = snapshot.vehicleCanState ?? createDefaultVehicleCanBusState();
  const seccSlac = snapshot.seccSlacState ?? createDefaultSeccSlacState();
  const seccSdp = snapshot.seccSdpState;
  const tcpPeerEndpoint = formatTcpPeerEndpoint(snapshot.plc0TcpPeerIp, snapshot.plc0TcpPeerPort);
  const seccV2g = snapshot.seccV2gState ?? createDefaultSeccV2gState();
  const currentMa = snapshot.currentMa ?? 0;
  const tempC = snapshot.tempC ?? 25;
  const isOvercurrent = currentMa > 32000;
  const isOvertemp = tempC >= 85;
  const cpPresets = showEvseFaultControls ? CP_CH3_VOLTAGE_PRESETS : CP_VOLTAGE_PRESETS;
  const ppPresets = showEvseFaultControls ? PP_CH3_VOLTAGE_PRESETS : PP_VOLTAGE_PRESETS;
  const boardViewModel = buildTestbedBoardViewModel(snapshot, stageId, {
    speed,
    isSnapshotCursorActive,
  });

  const boardContent = (
    <div className="cc-testbed-board">
      <div className="cc-testbed-header">
        <div className="cc-testbed-title-row">
          <span className="cc-badge">TESTBED // STAGE {stageId}</span>
          <div className="cc-testbed-header-actions">
            <button
              type="button"
              className={`cc-testbed-guide-btn ${showUsageGuide ? 'is-active' : ''}`}
              data-testid="testbed-usage-guide-toggle"
              aria-expanded={showUsageGuide}
              title="Sandbox Run과 Verify 사용법 보기"
              onClick={() => setShowUsageGuide((prev) => !prev)}
            >
              ? 사용법
            </button>
            <span className={`cc-sim-status is-${snapshot.status}`} data-testid="testbed-status">
              {snapshot.status.toUpperCase()}
            </span>
            {onCollapse && (
              <button
                type="button"
                className="cc-sidebar-collapse-btn"
                data-testid="right-sidebar-collapse-btn"
                aria-label="Collapse Testbed"
                title="Testbed 접기"
                onClick={onCollapse}
              >
                ›
              </button>
            )}
          </div>
        </div>
        <span>EVSE Virtual MCU Bench (RV32IM · 10 MHz)</span>
        <div className="cc-testbed-clock" data-testid="testbed-clock">
          10 MHz · {snapshot.elapsedMs.toFixed(2)} ms ({snapshot.cycleCount.toLocaleString()} cyc)
        </div>
      </div>

      {showUsageGuide && (
        <div className="cc-testbed-usage-guide" data-testid="testbed-usage-guide">
          <div className="cc-testbed-usage-guide-title">Testbed 2단계 사용 흐름</div>
          <ol className="cc-testbed-usage-guide-list">
            <li>
              <strong>Sandbox Run (실험실 실행):</strong> 내가 작성한 <code>main()</code>을 가상 MCU에서 자유롭게 실행해 LED, PCB 신호 흐름, 파형을 직접 관찰합니다.
            </li>
            <li>
              <strong>Verify (미션 채점 · 제출):</strong> {VERIFY_ROLE_DESCRIPTION}
            </li>
          </ol>
        </div>
      )}

            <div className="cc-sandbox-controls">
              <div className="cc-testbed-control-group is-sandbox" data-testid="testbed-sandbox-group">
                <span className="cc-testbed-group-label">실험실 실행 (Sandbox)</span>
                <div className="cc-testbed-group-buttons">
                  <button
                    type="button"
                    className="cc-sandbox-btn is-primary"
                    data-testid="sandbox-run-btn"
                    title="내가 작성한 main() 펌웨어를 가상 MCU에서 자유롭게 실행하며 LED·파형·상태를 관찰합니다."
                    disabled={isBuilding || isRunning || isVerifying}
                    onClick={onRun}
                  >
                    {isBuilding ? 'Building…' : 'Sandbox Run'}
                  </button>
                  <button
                    type="button"
                    className="cc-sandbox-btn"
                    data-testid="sandbox-pause-btn"
                    title="실행 중인 가상 MCU 시뮬레이션을 일시 정지해 현재 상태와 파형을 확인합니다."
                    disabled={!isRunning}
                    onClick={onPause}
                  >
                    Pause
                  </button>
                  <button
                    type="button"
                    className="cc-sandbox-btn"
                    data-testid="sandbox-reset-btn"
                    title="가상 MCU 클럭·레지스터·입출력을 초기 상태로 되돌립니다."
                    disabled={isBuilding || isVerifying}
                    onClick={onReset}
                  >
                    Reset
                  </button>
                  <label className="cc-speed-label" title="가상 MCU 시뮬레이션 실행 배속을 조절합니다.">
                    <span>Speed</span>
                    <select
                      className="cc-speed-select"
                      data-testid="sandbox-speed-select"
                      value={speed}
                      onChange={(e) => onChangeSpeed(Number(e.target.value))}
                    >
                      {SIMULATION_SPEED_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}x
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>

              <div className="cc-testbed-control-group is-verify" data-testid="testbed-verify-group">
                <span className="cc-testbed-group-label">미션 채점 · 제출 (Verify)</span>
                <div className="cc-testbed-group-buttons">
                  <button
                    type="button"
                    className="cc-sandbox-btn is-verify"
                    data-testid="verify-btn"
                    title={VERIFY_ROLE_DESCRIPTION}
                    disabled={isBuilding || isVerifying}
                    onClick={onVerify}
                  >
                    {formatVerifyButtonLabel(isVerifying, verifyFeedback)}
                  </button>
                </div>
              </div>
            </div>

            {verifyFeedback && !verifyFeedback.isInlineDismissed && (
              <VerifyFeedbackCard
                feedback={verifyFeedback}
                recommendedNextStage={recommendedNextStage}
                onNavigateToStage={onNavigateToStage}
                onOpenTechTree={onOpenTechTree}
                onOpenDiagnostics={onOpenDiagnostics}
                onDismiss={onDismissVerifyFeedback}
              />
            )}

            <TestbedPcbBoard viewModel={boardViewModel} onToggleAux={onToggleAux} />

            <div className="cc-testbed-leds">
              <div
                className={`cc-led-card ${snapshot.statusLedOn ? 'is-lit-green' : ''}`}
                data-testid="testbed-led-status"
                data-on={snapshot.statusLedOn}
              >
                <span className={`cc-led-dot ${snapshot.statusLedOn ? 'is-green' : 'is-off'}`} />
                <span>STATUS LED (Pin 1)</span>
              </div>
              <div
                className={`cc-led-card ${snapshot.faultLedOn ? 'is-lit-red' : ''}`}
                data-testid="testbed-led-fault"
                data-on={snapshot.faultLedOn}
              >
                <span className={`cc-led-dot ${snapshot.faultLedOn ? 'is-red' : 'is-off'}`} />
                <span>FAULT LED (Pin 2)</span>
              </div>
              <div
                className={`cc-led-card ${snapshot.contactorCoilOn ? 'is-lit-amber' : ''}`}
                data-testid="testbed-contactor-coil"
                data-on={snapshot.contactorCoilOn}
              >
                <span className={`cc-led-dot ${snapshot.contactorCoilOn ? 'is-amber' : 'is-off'}`} />
                <span>S2 SWITCH (Pin 0)</span>
              </div>
              <div
                className="cc-led-card cc-aux-card"
                data-testid="testbed-aux-indicator"
                data-on={snapshot.auxInputOn}
              >
                <span className={`cc-led-dot ${snapshot.auxInputOn ? 'is-cyan' : 'is-off'}`} />
                <span>INLET LOCK FB (Pin 8)</span>
                <button
                  type="button"
                  className={`cc-aux-toggle ${snapshot.auxInputOn ? 'is-active' : ''}`}
                  data-testid="testbed-aux-toggle"
                  aria-pressed={snapshot.auxInputOn}
                  onClick={onToggleAux}
                >
                  {snapshot.auxInputOn ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>

        {showAnalogPresets && (
          <div className="cc-analog-presets" data-testid="testbed-analog-presets">
            <VoltagePresetGroup
              title="CP VOLTAGE (CH0)"
              currentMv={snapshot.cpVoltageMv}
              readoutTestId="testbed-cp-readout"
              presetTestIdPrefix="testbed-cp-preset"
              presets={cpPresets}
              onSelect={onSetCpVoltage}
            />
            <VoltagePresetGroup
              title="PP VOLTAGE (CH1)"
              currentMv={snapshot.ppVoltageMv}
              readoutTestId="testbed-pp-readout"
              presetTestIdPrefix="testbed-pp-preset"
              presets={ppPresets}
              onSelect={onSetPpVoltage}
            />
          </div>
        )}

        {showEvseFaultControls && (
          <div className="cc-analog-presets" data-testid="testbed-evse-controls">
            <div className="cc-preset-group">
              <div className="cc-preset-header">
                <span>EVSE CP / PP STATE</span>
                <span className="cc-mono" data-testid="testbed-cp-state-badge">
                  {formatStateBadge(
                    snapshot.evCpVoltageMv ?? snapshot.cpVoltageMv,
                    decodeEvCpStateFromMv,
                    CP_EV_STATES,
                  )}
                </span>
                <span className="cc-mono" data-testid="testbed-cp-duty-badge">
                  {formatCpDutyBadge(snapshot)}
                </span>
                <span className="cc-mono" data-testid="testbed-pp-state-badge">
                  {formatStateBadge(snapshot.ppVoltageMv, decodePpCableStateFromMv, PP_CABLE_STATES)}
                </span>
                <span className="cc-mono" data-testid="testbed-inlet-lock-badge">
                  {formatInletLockBadge(snapshot)}
                </span>
                <span className="cc-mono" data-testid="testbed-s2-state-badge">
                  {(snapshot.s2SwitchOn ?? snapshot.contactorCoilOn) ? 'S2: CLOSED (C)' : 'S2: OPEN (B)'}
                </span>
              </div>
              <div className="cc-preset-buttons">
                {EVSE_CP_PWM_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    className={`cc-preset-btn ${
                      (snapshot.evseCpPwmDutyPermille ?? null) === preset.dutyPermille ? 'is-active' : ''
                    }`}
                    data-testid={`testbed-cp-pwm-preset-${preset.dutyPermille ?? 'dc'}`}
                    onClick={() => onSetEvseCpPwmDuty?.(preset.dutyPermille)}
                  >
                    {preset.label}
                  </button>
                ))}
                <button
                  type="button"
                  className={`cc-preset-btn ${snapshot.inletLockStalled ? 'is-active' : ''}`}
                  data-testid="testbed-inlet-stall-toggle"
                  aria-pressed={Boolean(snapshot.inletLockStalled)}
                  onClick={() => onSetInletLockStall?.(!snapshot.inletLockStalled)}
                >
                  Inlet Lock Stall: {snapshot.inletLockStalled ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  className={`cc-preset-btn ${snapshot.diodeShort ? 'is-active' : ''}`}
                  data-testid="testbed-diode-short-toggle"
                  aria-pressed={snapshot.diodeShort}
                  onClick={() => onSetDiodeShort?.(!snapshot.diodeShort)}
                >
                  D1 Diode Short: {snapshot.diodeShort ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  className={`cc-preset-btn ${snapshot.cpGlitchActive ? 'is-active' : ''}`}
                  data-testid="testbed-cp-glitch-btn"
                  onClick={() => onInjectCpGlitch?.(0, 500)}
                >
                  Inject CP Glitch (0V · 50µs)
                </button>
                <button
                  type="button"
                  className={`cc-preset-btn ${snapshot.rcdTripped ? 'is-active' : ''}`}
                  data-testid="testbed-rcd-trip-toggle"
                  aria-pressed={Boolean(snapshot.rcdTripped)}
                  onClick={() => onSetRcdTrip?.(!snapshot.rcdTripped)}
                >
                  RCD Trip: {snapshot.rcdTripped ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  className={`cc-preset-btn ${snapshot.relayWelded ? 'is-active' : ''}`}
                  data-testid="testbed-relay-weld-toggle"
                  aria-pressed={Boolean(snapshot.relayWelded)}
                  onClick={() => onSetRelayWelded?.(!snapshot.relayWelded)}
                >
                  Relay Weld: {snapshot.relayWelded ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  className={`cc-preset-btn ${isOvercurrent ? 'is-active' : ''}`}
                  data-testid="testbed-overcurrent-toggle"
                  aria-pressed={isOvercurrent}
                  onClick={() => onSetCurrentMa?.(isOvercurrent ? 0 : 40000)}
                >
                  Overcurrent: {isOvercurrent ? `${Math.round(currentMa / 1000)}A` : 'OFF'}
                </button>
                <button
                  type="button"
                  className={`cc-preset-btn ${isOvertemp ? 'is-active' : ''}`}
                  data-testid="testbed-overtemp-toggle"
                  aria-pressed={isOvertemp}
                  onClick={() => onSetTempC?.(isOvertemp ? 25 : 95)}
                >
                  Over-Temp: {isOvertemp ? `${tempC}°C` : '25°C'}
                </button>
              </div>
            </div>
          </div>
        )}

        {showVehicleCanCards && (
          <div className="cc-analog-presets" data-testid="testbed-vehicle-can-cards">
            <div className="cc-preset-group">
              <div className="cc-preset-header">
                <span>VEHICLE CAN-FD (VCU / BMS / OBC)</span>
              </div>
              <div className="cc-testbed-leds">
                <div className="cc-led-card" data-testid="testbed-vcu-card">
                  <span>VCU (0x110)</span>
                  <span className="cc-mono" data-testid="testbed-vcu-gear">
                    Gear: {VCU_GEAR_LABELS[vehicleCan.vcu.gearPos] ?? 'P'}
                  </span>
                  <span className="cc-mono" data-testid="testbed-vcu-permit">
                    Permit: {vehicleCan.vcu.chargePermission ? 'YES' : 'NO'}
                  </span>
                </div>
                <div className="cc-led-card" data-testid="testbed-bms-card">
                  <span>BMS (0x120)</span>
                  <span className="cc-mono" data-testid="testbed-bms-pack">
                    {formatSignedDeci(vehicleCan.bms.packVoltage01V, 'V')} ·{' '}
                    {formatSignedDeci(vehicleCan.bms.packCurrent01A, 'A')}
                  </span>
                  <span className="cc-mono" data-testid="testbed-bms-limit">
                    Max: {formatSignedDeci(vehicleCan.bms.maxChargeCurrent01A, 'A')}
                  </span>
                  <span className="cc-mono" data-testid="testbed-bms-relay">
                    Relay: {BMS_RELAY_LABELS[vehicleCan.bms.dcRelayState] ?? 'OPEN'}
                  </span>
                </div>
                <div className="cc-led-card" data-testid="testbed-obc-card">
                  <span>OBC (0x130)</span>
                  <span className="cc-mono" data-testid="testbed-obc-state">
                    State: {OBC_STATE_LABELS[vehicleCan.obc.obcState] ?? 'OFF'}
                  </span>
                  <span className="cc-mono" data-testid="testbed-obc-current">
                    AC: {formatSignedDeci(vehicleCan.obc.acPresentCurrent01A, 'A')}
                  </span>
                  <span className="cc-mono" data-testid="testbed-obc-temp">
                    Temp: {vehicleCan.obc.obcTempC}°C
                  </span>
                </div>
              </div>
              <div className="cc-preset-buttons" data-testid="testbed-e2e-fault-controls">
                {E2E_FAULT_CONTROLS.map((ctrl) => {
                  const active = Boolean(vehicleCan.e2eFaults?.[ctrl.key]);
                  return (
                    <button
                      key={ctrl.key}
                      type="button"
                      className={`cc-preset-btn ${active ? 'is-active' : ''}`}
                      data-testid={ctrl.testId}
                      aria-pressed={active}
                      onClick={() => onSetVehicleCanE2eFaults?.({ [ctrl.key]: !active })}
                    >
                      {ctrl.label}: {active ? 'ON' : 'OFF'}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {showSeccSlacControls && (
          <div className="cc-analog-presets" data-testid="testbed-secc-slac-panel">
            <div className="cc-preset-group">
              <div className="cc-preset-header">
                <span>SECC SLAC (ISO 15118-3)</span>
                <span className="cc-mono" data-testid="testbed-slac-phase">
                  {seccSlac.phase} · Sounds: {seccSlac.soundsReceived}/10
                </span>
              </div>
              <div className="cc-testbed-leds">
                <div className="cc-led-card" data-testid="testbed-slac-link">
                  <span>PLC0 LINK</span>
                  <span className="cc-mono">{seccSlac.linkUp ? 'LINK_UP' : 'LINK_DOWN'}</span>
                </div>
                <div className="cc-led-card" data-testid="testbed-slac-matches">
                  <span>SLAC MATCHES</span>
                  <span className="cc-mono">
                    {seccSlac.matchCount} (RunIDs: {seccSlac.uniqueRunIdCount})
                  </span>
                </div>
              </div>
              <div className="cc-preset-buttons" data-testid="testbed-slac-fault-controls">
                {SLAC_FAULT_CONTROLS.map((ctrl) => {
                  const active = Boolean(seccSlac.faults[ctrl.key]);
                  return (
                    <button
                      key={ctrl.key}
                      type="button"
                      className={`cc-preset-btn ${active ? 'is-active' : ''}`}
                      data-testid={ctrl.testId}
                      aria-pressed={active}
                      onClick={() => onSetSeccSlacFaults?.({ [ctrl.key]: !active })}
                    >
                      {ctrl.label}: {active ? 'ON' : 'OFF'}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {showSeccSdpTelemetry && (
          <div className="cc-analog-presets" data-testid="testbed-secc-sdp-panel">
            <div className="cc-preset-group">
              <div className="cc-preset-header">
                <span>SECC SDP (ISO 15118-2)</span>
                <span className="cc-mono" data-testid="testbed-sdp-counts">
                  REQ {seccSdp?.sdpRequestCount ?? 0} / RES {seccSdp?.sdpResponseCount ?? 0}
                </span>
              </div>
              <div className="cc-testbed-leds">
                <div className="cc-led-card" data-testid="testbed-sdp-ndp">
                  <span>NDP REPLIES</span>
                  <span className="cc-mono">{seccSdp?.ndpReplyCount ?? 0}</span>
                </div>
                <div className="cc-led-card" data-testid="testbed-tcp-peer">
                  <span>TCP PEER</span>
                  <span className="cc-mono">{tcpPeerEndpoint}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {showSeccV2gControls && (
          <div className="cc-analog-presets" data-testid="testbed-secc-v2g-panel">
            <div className="cc-preset-group">
              <div className="cc-preset-header">
                <span>SECC V2G (ISO 15118-2)</span>
                <span className="cc-mono" data-testid="testbed-v2g-phase">
                  {seccV2g.phase}
                </span>
              </div>
              <div className="cc-preset-buttons" data-testid="testbed-v2g-fault-controls">
                <button
                  type="button"
                  className={`cc-preset-btn ${seccV2g.faults.responseDelayMs >= 2500 ? 'is-active' : ''}`}
                  data-testid="testbed-v2g-delay-btn"
                  aria-pressed={seccV2g.faults.responseDelayMs >= 2500}
                  onClick={() =>
                    onSetSeccV2gFaults?.({
                      responseDelayMs: seccV2g.faults.responseDelayMs >= 2500 ? 0 : 2500,
                    })
                  }
                >
                  V2G Delay (2500ms): {seccV2g.faults.responseDelayMs >= 2500 ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  className={`cc-preset-btn ${seccV2g.faults.injectFailedResponseAt === 'Authorization' ? 'is-active' : ''}`}
                  data-testid="testbed-v2g-fail-btn"
                  aria-pressed={seccV2g.faults.injectFailedResponseAt === 'Authorization'}
                  onClick={() =>
                    onSetSeccV2gFaults?.({
                      injectFailedResponseAt:
                        seccV2g.faults.injectFailedResponseAt === 'Authorization' ? 'none' : 'Authorization',
                    })
                  }
                >
                  Inject Auth FAILED: {seccV2g.faults.injectFailedResponseAt === 'Authorization' ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>
          </div>
        )}

        {showDcHvBusControls && (
          <div className="cc-analog-presets" data-testid="testbed-dc-hv-panel">
            <div className="cc-preset-group">
              <div className="cc-preset-header">
                <span>DC HV BUS (SECC OUTPUT)</span>
                <span className="cc-mono" data-testid="testbed-dc-iso-status">
                  ISO: {seccV2g.isolationStatus}
                </span>
              </div>
              <div className="cc-testbed-leds" style={{ marginBottom: '6px' }}>
                <div className="cc-led-card" data-testid="testbed-dc-hv-voltage">
                  <span>HV BUS VOLT</span>
                  <span className="cc-mono">{seccV2g.dcBusVoltageV} V</span>
                </div>
                <div className="cc-led-card" data-testid="testbed-dc-hv-current">
                  <span>HV BUS CURR</span>
                  <span className="cc-mono">{seccV2g.dcBusCurrentA} A</span>
                </div>
              </div>
              <div className="cc-preset-buttons" data-testid="testbed-dc-hv-fault-controls">
                <button
                  type="button"
                  className={`cc-preset-btn ${seccV2g.faults.insulationFault ? 'is-active' : ''}`}
                  data-testid="testbed-dc-iso-fault-btn"
                  aria-pressed={Boolean(seccV2g.faults.insulationFault)}
                  onClick={() =>
                    onSetSeccV2gFaults?.({
                      insulationFault: !seccV2g.faults.insulationFault,
                    })
                  }
                >
                  Insulation Fault: {seccV2g.faults.insulationFault ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  className={`cc-preset-btn ${seccV2g.faults.prechargeStall ? 'is-active' : ''}`}
                  data-testid="testbed-dc-precharge-stall-btn"
                  aria-pressed={Boolean(seccV2g.faults.prechargeStall)}
                  onClick={() =>
                    onSetSeccV2gFaults?.({
                      prechargeStall: !seccV2g.faults.prechargeStall,
                    })
                  }
                >
                  PreCharge Stall: {seccV2g.faults.prechargeStall ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  className={`cc-preset-btn ${seccV2g.faults.dcContactorWeld ? 'is-active' : ''}`}
                  data-testid="testbed-dc-weld-btn"
                  aria-pressed={Boolean(seccV2g.faults.dcContactorWeld)}
                  onClick={() =>
                    onSetSeccV2gFaults?.({
                      dcContactorWeld: !seccV2g.faults.dcContactorWeld,
                    })
                  }
                >
                  Contactor Weld: {seccV2g.faults.dcContactorWeld ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>
          </div>
        )}
    </div>
  );

  return (
    <main className="cc-testbed-stage" data-testid="testbed-stage">
      {boardContent}
    </main>
  );
}
