import { useState } from 'react';
import {
  extractBitfieldValue,
  formatHex32,
  getMmioRegisterValue,
  isBitfieldActive,
} from '../../core/simulation/MmioBitfields';
import { MMIO_REGISTER_CATALOG } from '../../core/simulation/MmioRegisterCatalog';
import {
  formatWatchValue,
  type SimulationSnapshot,
  type WatchVariableFormat,
} from '../../core/simulation/SimulationSession';

interface DebugWatchPanelProps {
  snapshot: SimulationSnapshot;
}

const WATCHED_MMIO_REGISTERS = MMIO_REGISTER_CATALOG.filter((reg) => reg.access !== 'W');

const FORMAT_CYCLE_DEFAULT: readonly WatchVariableFormat[] = ['uint', 'int', 'hex'];
const FORMAT_CYCLE_4B: readonly WatchVariableFormat[] = ['uint', 'int', 'hex', 'float'];
const FORMAT_CYCLE_8B: readonly WatchVariableFormat[] = ['uint', 'int', 'hex', 'double'];

function getFormatCycle(size: number): readonly WatchVariableFormat[] {
  if (size === 4) return FORMAT_CYCLE_4B;
  if (size === 8) return FORMAT_CYCLE_8B;
  return FORMAT_CYCLE_DEFAULT;
}

function nextFormat(current: WatchVariableFormat, size: number): WatchVariableFormat {
  const cycle = getFormatCycle(size);
  const idx = cycle.indexOf(current);
  return cycle[(idx + 1) % cycle.length];
}

export function DebugWatchPanel({ snapshot }: DebugWatchPanelProps) {
  const [formats, setFormats] = useState<Record<string, WatchVariableFormat>>({});

  return (
    <div className="cc-watch-panel" data-testid="debug-watch-panel">
      <div className="cc-watch-section">
        <div className="cc-watch-heading">
          <span>32-bit MMIO (SYS / GPIO / UART0 / ADC0 / TIM0 / IRQ_CTRL / EXTI / WDT / CAN0 / PLC0)</span>
          <span className="cc-mono">
            PC {formatHex32(snapshot.pc)}
            {snapshot.location ? ` · ${snapshot.location.file}:${snapshot.location.line}` : ''}
          </span>
        </div>
        <div className="cc-mmio-grid">
          {WATCHED_MMIO_REGISTERS.map((reg) => {
            const val = getMmioRegisterValue(snapshot, reg);
            return (
              <div
                key={reg.id}
                className="cc-mmio-card"
                data-testid={`mmio-reg-${reg.id}`}
              >
                <div className="cc-mmio-card-head">
                  <span className="cc-mono">{reg.label}</span>
                  <span className="cc-mono cc-mmio-hex">{formatHex32(val)}</span>
                </div>
                <div className="cc-mmio-bits">
                  {reg.bitfields.map((bf) => {
                    const bfVal = extractBitfieldValue(val, bf.bits);
                    const isActive = isBitfieldActive(bfVal, bf.resetValue);
                    return (
                      <span
                        key={bf.name}
                        className={`cc-mmio-bit ${isActive ? 'is-active' : ''}`}
                      >
                        {bf.name}[{bf.bits}]={bfVal}
                      </span>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="cc-watch-section">
        <div className="cc-watch-heading">
          <span>Global Variables (.symtab)</span>
        </div>
        {snapshot.watchVariables.length === 0 ? (
          <div className="cc-drawer-empty">
            {snapshot.status === 'running'
              ? '실행 중에는 정지 시 전역변수가 갱신됩니다.'
              : '표시할 .symtab 전역변수가 없습니다.'}
          </div>
        ) : (
          <div className="cc-watch-list">
            {snapshot.watchVariables.map((v) => {
              const fmt = formats[v.name] ?? 'uint';
              const displayValue = formatWatchValue(v, fmt);
              return (
                <div
                  key={v.name}
                  className="cc-watch-row"
                  data-testid={`watch-var-${v.name}`}
                >
                  <span className="cc-mono cc-watch-name">{v.name}</span>
                  <span className="cc-mono cc-watch-addr">
                    {formatHex32(v.address)} ({v.size}B)
                  </span>
                  <span className="cc-mono cc-watch-val">{displayValue}</span>
                  {v.isScalar ? (
                    <button
                      type="button"
                      className="cc-win-btn"
                      data-testid={`watch-format-${v.name}`}
                      onClick={() =>
                        setFormats((prev) => ({
                          ...prev,
                          [v.name]: nextFormat(fmt, v.size),
                        }))
                      }
                    >
                      {fmt}
                    </button>
                  ) : (
                    <span className="cc-lock-badge">bytes</span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
