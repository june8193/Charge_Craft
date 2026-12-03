import { isBuildStage4Active } from '../../core/build/BuildConfig';
import type { FloatingWindowState } from '../../core/persistence/WorkspacePersistence';
import {
  CP_EV_STATES,
  PP_CABLE_STATES,
  decodeEvCpStateFromMv,
  decodePpCableStateFromMv,
} from '../../core/simulation/EvseTestbedModel';
import { TIM0_CR_DC_LOW, TIM0_CR_PWM_EN } from '../../core/simulation/MemoryMap';
import { SIMULATION_SPEED_OPTIONS } from '../../core/simulation/SimulationProtocol';
import type { SimulationSnapshot } from '../../core/simulation/SimulationSession';
import { hasAdc0AnalogStage } from '../../core/starter/systemOverlay';
import { FloatingWindowFrame, type FloatingWindowControlProps } from './FloatingWindowFrame';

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

interface TestbedStageProps extends Partial<FloatingWindowControlProps> {
  windowState?: FloatingWindowState | null;
  stageId?: string;
  onCollapse?: () => void;
  snapshot: SimulationSnapshot;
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
  onSetCurrentMa?: (ma: number) => void;
  onSetTempC?: (tempC: number) => void;
}

export function TestbedStage({
  windowState = null,
  stageId = '1-1',
  onCollapse,
  snapshot,
  speed,
  isBuilding,
  isVerifying,
  onRun,
  onPause,
  onReset,
  onVerify,
  onChangeSpeed,
  onToggleAux,
  onMoveWindow,
  onResizeWindow,
  onMinimize,
  onToggleMaximize,
  onFocusWindow,
  onSnapWindow,
  onSnapPreviewChange,
  onSetCpVoltage,
  onSetPpVoltage,
  onSetDiodeShort,
  onInjectCpGlitch,
  onSetRcdTrip,
  onSetRelayWelded,
  onSetCurrentMa,
  onSetTempC,
}: TestbedStageProps) {
  const isRunning = snapshot.status === 'running';
  const showAnalogPresets = hasAdc0AnalogStage(stageId);
  const showEvseFaultControls = isBuildStage4Active(stageId);
  const currentMa = snapshot.currentMa ?? 0;
  const tempC = snapshot.tempC ?? 25;
  const isOvercurrent = currentMa > 32000;
  const isOvertemp = tempC >= 85;
  const cpPresets = showEvseFaultControls ? CP_CH3_VOLTAGE_PRESETS : CP_VOLTAGE_PRESETS;
  const ppPresets = showEvseFaultControls ? PP_CH3_VOLTAGE_PRESETS : PP_VOLTAGE_PRESETS;

  const boardContent = (
    <div className="cc-testbed-board">
      <div className="cc-testbed-header">
        <div className="cc-testbed-title-row">
          <span className="cc-badge">TESTBED // STAGE {stageId}</span>
          <div className="cc-testbed-header-actions">
            <span className={`cc-sim-status is-${snapshot.status}`} data-testid="testbed-status">
              {snapshot.status.toUpperCase()}
            </span>
            {!windowState && onCollapse && (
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

            <div className="cc-sandbox-controls">
              <button
                type="button"
                className="cc-sandbox-btn is-primary"
                data-testid="sandbox-run-btn"
                disabled={isBuilding || isRunning}
                onClick={onRun}
              >
                {isBuilding ? 'Building…' : 'Sandbox Run'}
              </button>
              <button
                type="button"
                className="cc-sandbox-btn"
                data-testid="sandbox-pause-btn"
                disabled={!isRunning}
                onClick={onPause}
              >
                Pause
              </button>
              <button
                type="button"
                className="cc-sandbox-btn"
                data-testid="sandbox-reset-btn"
                disabled={isBuilding || isVerifying}
                onClick={onReset}
              >
                Reset
              </button>
              <button
                type="button"
                className="cc-sandbox-btn is-primary"
                data-testid="verify-btn"
                disabled={isBuilding || isVerifying}
                onClick={onVerify}
              >
                {isVerifying ? 'Verifying…' : 'Verify'}
              </button>
              <label className="cc-speed-label">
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
                <span>CONTACTOR COIL (Pin 0)</span>
              </div>
              <div
                className="cc-led-card cc-aux-card"
                data-testid="testbed-aux-indicator"
                data-on={snapshot.auxInputOn}
              >
                <span className={`cc-led-dot ${snapshot.auxInputOn ? 'is-cyan' : 'is-off'}`} />
                <span>AUX INPUT (Pin 8)</span>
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
              </div>
              <div className="cc-preset-buttons">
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
    </div>
  );

  const noopMove = () => {};
  const noopResize = () => {};
  const noopVoid = () => {};

  return (
    <main className="cc-testbed-stage" data-testid="testbed-stage">
      {windowState ? (
        <FloatingWindowFrame
          windowState={windowState}
          title={`Testbed — Stage ${stageId}`}
          windowLabel="Testbed"
          testId="floating-testbed"
          ariaLabel="Testbed Bench Window"
          className="cc-floating-testbed"
          onMoveWindow={onMoveWindow ?? noopMove}
          onResizeWindow={onResizeWindow ?? noopResize}
          onMinimize={onMinimize ?? noopVoid}
          onToggleMaximize={onToggleMaximize ?? noopVoid}
          onFocusWindow={onFocusWindow ?? noopVoid}
          onSnapWindow={onSnapWindow}
          onSnapPreviewChange={onSnapPreviewChange}
        >
          {boardContent}
        </FloatingWindowFrame>
      ) : (
        boardContent
      )}
    </main>
  );
}
