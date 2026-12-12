import { useEffect, useRef, type MouseEvent } from 'react';
import { WorkbenchIcon } from './WorkbenchIcons';
import { formatHex32 } from '../../core/simulation/MmioBitfields';
import {
  SCOPE_CH_AUX,
  SCOPE_CH_COIL,
  SCOPE_CH_FAULT,
  SCOPE_CH_STATUS,
  SCOPE_CH_UART_TX,
  type ScopeWaveformFrame,
} from '../../core/simulation/OscilloscopeTrace';
import type {
  SimulationSnapshot,
  SimulationStatus,
} from '../../core/simulation/SimulationSession';
import { getStageCapabilities } from '../../core/curriculum/stagePolicyCatalog';

export type { ScopeWaveformFrame };

export interface OscilloscopePanelProps {
  stageId: string;
  stageProgress?: Record<string, { status?: string }>;
  simStatus: SimulationStatus;
  frames: readonly ScopeWaveformFrame[];
  cursorSnapshot: SimulationSnapshot | null;
  onSelectSnapshotCycle: (cycle: number | null) => void;
}

const DIGITAL_CHANNELS = [
  { id: 'coil', label: 'CONTACTOR_COIL', mask: SCOPE_CH_COIL, color: '#38bdf8' },
  { id: 'status', label: 'STATUS_LED', mask: SCOPE_CH_STATUS, color: '#4ade80' },
  { id: 'fault', label: 'FAULT_LED', mask: SCOPE_CH_FAULT, color: '#f87171' },
  { id: 'aux', label: 'CONTACTOR_AUX', mask: SCOPE_CH_AUX, color: '#fbbf24' },
] as const;

const UART_TX_CHANNEL = {
  id: 'uart_tx',
  label: 'UART_TX',
  mask: SCOPE_CH_UART_TX,
  color: '#a78bfa',
} as const;

const ANALOG_CHANNELS = [
  { id: 'cp_volt', label: 'CP_VOLT', color: '#22d3ee', minMv: -13000, maxMv: 13000 },
  { id: 'pp_volt', label: 'PP_VOLT', color: '#fb923c', minMv: -200, maxMv: 3500 },
] as const;

interface BucketSample {
  yLine: number;
  bandTop?: number;
  bandHeight?: number;
}

function drawStepWaveform(
  ctx: CanvasRenderingContext2D,
  color: string,
  fillAlphaHex: string,
  frames: readonly ScopeWaveformFrame[],
  minCycle: number,
  cycleSpan: number,
  width: number,
  sampleBucket: (frame: ScopeWaveformFrame, bucketIndex: number) => BucketSample | null,
): void {
  ctx.strokeStyle = color;
  ctx.fillStyle = `${color}${fillAlphaHex}`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  let started = false;

  for (const frame of frames) {
    const frameSpan = frame.endCycle - frame.startCycle;
    if (frameSpan <= 0 || frame.bucketCount === 0) {
      continue;
    }
    for (let b = 0; b < frame.bucketCount; b++) {
      const sample = sampleBucket(frame, b);
      if (!sample) {
        continue;
      }
      const bStart = frame.startCycle + (b / frame.bucketCount) * frameSpan;
      const bEnd = frame.startCycle + ((b + 1) / frame.bucketCount) * frameSpan;
      const x0 = ((bStart - minCycle) / cycleSpan) * width;
      const x1 = ((bEnd - minCycle) / cycleSpan) * width;

      if (sample.bandTop !== undefined && sample.bandHeight !== undefined && sample.bandHeight > 0) {
        ctx.fillRect(x0, sample.bandTop, Math.max(1, x1 - x0), sample.bandHeight);
      }
      if (!started) {
        ctx.moveTo(x0, sample.yLine);
        started = true;
      } else {
        ctx.lineTo(x0, sample.yLine);
      }
      ctx.lineTo(x1, sample.yLine);
    }
  }
  ctx.stroke();
}

export function OscilloscopePanel({
  stageId,
  stageProgress,
  simStatus,
  frames,
  cursorSnapshot,
  onSelectSnapshotCycle,
}: OscilloscopePanelProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const capabilities = getStageCapabilities({ activeStageId: stageId, stageProgress });
  const uartTxUnlocked = capabilities.uartTxScopeUnlocked;
  const digitalChannels = uartTxUnlocked
    ? [...DIGITAL_CHANNELS, UART_TX_CHANNEL]
    : [...DIGITAL_CHANNELS];
  const analogUnlocked = capabilities.analogPresetsUnlocked;
  const analogChannels = analogUnlocked ? ANALOG_CHANNELS : [];
  const totalRows = digitalChannels.length + analogChannels.length;

  const minCycle = frames.length > 0 ? frames[0]!.startCycle : 0;
  const maxCycle = frames.length > 0 ? frames[frames.length - 1]!.endCycle : 0;
  const cycleSpan = Math.max(0, maxCycle - minCycle);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    const width = canvas.width;
    const height = canvas.height;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, width, height);

    const rowHeight = height / totalRows;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    for (let r = 1; r < totalRows; r++) {
      const y = Math.round(r * rowHeight) + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    if (cycleSpan > 0 && frames.length > 0) {
      for (let chIdx = 0; chIdx < digitalChannels.length; chIdx++) {
        const ch = digitalChannels[chIdx]!;
        const yHigh = chIdx * rowHeight + 8;
        const yLow = (chIdx + 1) * rowHeight - 8;
        drawStepWaveform(ctx, ch.color, '44', frames, minCycle, cycleSpan, width, (frame, b) => {
          const minHi = (frame.minMasks[b]! & ch.mask) !== 0;
          const maxHi = (frame.maxMasks[b]! & ch.mask) !== 0;
          return {
            yLine: maxHi ? yHigh : yLow,
            ...(maxHi && !minHi ? { bandTop: yHigh, bandHeight: yLow - yHigh } : {}),
          };
        });
      }

      for (let aIdx = 0; aIdx < analogChannels.length; aIdx++) {
        const ch = analogChannels[aIdx]!;
        const rowIdx = digitalChannels.length + aIdx;
        const yTop = rowIdx * rowHeight + 4;
        const yBottom = (rowIdx + 1) * rowHeight - 4;
        const mvSpan = ch.maxMv - ch.minMv;
        const toY = (mv: number) => {
          const norm = Math.max(0, Math.min(1, (mv - ch.minMv) / mvSpan));
          return yBottom - norm * (yBottom - yTop);
        };

        drawStepWaveform(ctx, ch.color, '33', frames, minCycle, cycleSpan, width, (frame, b) => {
          const minArr = ch.id === 'cp_volt' ? frame.cpMinMv : frame.ppMinMv;
          const maxArr = ch.id === 'cp_volt' ? frame.cpMaxMv : frame.ppMaxMv;
          if (!minArr || !maxArr) {
            return null;
          }
          const yMin = toY(minArr[b]!);
          const yMax = toY(maxArr[b]!);
          const bandHeight = Math.abs(yMin - yMax);
          return {
            yLine: yMax,
            ...(bandHeight > 1 ? { bandTop: Math.min(yMin, yMax), bandHeight } : {}),
          };
        });
      }
    }

    if (cursorSnapshot && cycleSpan > 0) {
      const ratio = Math.max(0, Math.min(1, (cursorSnapshot.cycleCount - minCycle) / cycleSpan));
      const cx = Math.round(ratio * width) + 0.5;
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx, height);
      ctx.stroke();
    }
  }, [frames, cycleSpan, minCycle, cursorSnapshot, totalRows, digitalChannels, analogChannels]);

  const handleCanvasClick = (event: MouseEvent<HTMLCanvasElement>) => {
    if (simStatus === 'running' || cycleSpan <= 0 || !canvasRef.current) {
      return;
    }
    const rect = canvasRef.current.getBoundingClientRect();
    if (rect.width <= 0) {
      return;
    }
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const targetCycle = Math.round(minCycle + ratio * cycleSpan);
    onSelectSnapshotCycle(targetCycle);
  };

  return (
    <div className="cc-oscilloscope-panel" data-testid="oscilloscope-panel">
      {cursorSnapshot && (
        <div className="cc-scope-cursor-banner" data-testid="snapshot-cursor-banner">
          <span>
            Read-Only Snapshot @ {cursorSnapshot.cycleCount} cyc · PC{' '}
            {formatHex32(cursorSnapshot.pc)}
            {cursorSnapshot.location
              ? ` (${cursorSnapshot.location.file}:${cursorSnapshot.location.line})`
              : ''}
          </span>
          <button
            type="button"
            className="cc-win-btn"
            data-testid="snapshot-cursor-clear-btn"
            onClick={() => onSelectSnapshotCycle(null)}
          >
            Live Head
          </button>
        </div>
      )}

      <div className="cc-scope-body">
        <div className="cc-scope-channels">
          {digitalChannels.map((ch) => (
            <div key={ch.id} className="cc-scope-ch-label" style={{ color: ch.color }}>
              {ch.label}
            </div>
          ))}
          {analogChannels.map((ch) => (
            <div key={ch.id} className="cc-scope-ch-label" style={{ color: ch.color }}>
              {ch.label}
            </div>
          ))}
          {!uartTxUnlocked ? (
            <div className="cc-scope-ch-locked">
              <WorkbenchIcon name="lock" size={11} />
              <span>UART_TX (1-4) · CP/PP (1-5)</span>
            </div>
          ) : !analogUnlocked ? (
            <div className="cc-scope-ch-locked">
              <WorkbenchIcon name="lock" size={11} />
              <span>CP/PP (1-5)</span>
            </div>
          ) : null}
        </div>
        <div className="cc-scope-canvas-wrap">
          <canvas
            ref={canvasRef}
            className="cc-scope-canvas"
            data-testid="oscilloscope-canvas"
            width={560}
            height={140}
            onClick={handleCanvasClick}
          />
          <div className="cc-scope-axis">
            <span>{minCycle} cyc</span>
            <span>
              {simStatus === 'running'
                ? 'Streaming 60Hz...'
                : cycleSpan > 0
                  ? 'Click waveform to inspect snapshot'
                  : 'Run Sandbox or Verify to capture'}
            </span>
            <span>{maxCycle} cyc</span>
          </div>
        </div>
      </div>
    </div>
  );
}
