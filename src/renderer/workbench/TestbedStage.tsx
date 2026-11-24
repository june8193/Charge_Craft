import type {
  FloatingWindowState,
  WindowBounds,
} from '../../core/persistence/WorkspacePersistence';
import { SIMULATION_SPEED_OPTIONS } from '../../core/simulation/SimulationProtocol';
import type { SimulationSnapshot } from '../../core/simulation/SimulationSession';
import { FloatingWindowFrame } from './FloatingWindowFrame';

interface TestbedStageProps {
  windowState: FloatingWindowState | null;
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
  onMoveWindow: (nextX: number, nextY: number) => void;
  onResizeWindow: (nextBounds: WindowBounds) => void;
  onMinimize: () => void;
  onToggleMaximize: () => void;
  onFocusWindow: () => void;
}

export function TestbedStage({
  windowState,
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
}: TestbedStageProps) {
  const isRunning = snapshot.status === 'running';

  return (
    <main className="cc-testbed-stage" data-testid="testbed-stage">
      {windowState && (
        <FloatingWindowFrame
          windowState={windowState}
          title="Testbed — Stage 1-1"
          windowLabel="Testbed"
          testId="floating-testbed"
          ariaLabel="Testbed Bench Window"
          className="cc-floating-testbed"
          peekActive={false}
          onMoveWindow={onMoveWindow}
          onResizeWindow={onResizeWindow}
          onMinimize={onMinimize}
          onToggleMaximize={onToggleMaximize}
          onFocusWindow={onFocusWindow}
        >
          <div className="cc-testbed-board">
            <div className="cc-testbed-header">
              <div className="cc-testbed-title-row">
                <span className="cc-badge">TESTBED // STAGE 1-1</span>
                <span className={`cc-sim-status is-${snapshot.status}`} data-testid="testbed-status">
                  {snapshot.status.toUpperCase()}
                </span>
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
          </div>
        </FloatingWindowFrame>
      )}
    </main>
  );
}
