import { useState } from 'react';
import {
  buildLiveMmioRegisterMap,
  extractBitfieldValue,
  formatHex32,
  isBitfieldActive,
} from '../../core/simulation/MmioBitfields';
import {
  formatWatchValue,
  type SimulationSnapshot,
  type WatchVariableFormat,
} from '../../core/simulation/SimulationSession';

interface DebugWatchPanelProps {
  snapshot: SimulationSnapshot;
}

interface MmioWatchSpec {
  id: string;
  label: string;
  address: string;
  bitfields: Array<{ bits: string; name: string; resetValue: string }>;
}

const WATCHED_MMIO_REGISTERS: readonly MmioWatchSpec[] = [
  {
    id: 'SYS_RST_SR',
    label: 'SYS->RST_SR',
    address: '0x4000_0000',
    bitfields: [{ bits: '0', name: 'POR_FLAG', resetValue: '1' }],
  },
  {
    id: 'SYS_CYCLE_LO',
    label: 'SYS->CYCLE_LO',
    address: '0x4000_0004',
    bitfields: [{ bits: '31:0', name: 'CYCLE_LO', resetValue: '0' }],
  },
  {
    id: 'GPIO_DIR',
    label: 'GPIO->DIR',
    address: '0x4000_1000',
    bitfields: [
      { bits: '8', name: 'AUX', resetValue: '0' },
      { bits: '2', name: 'FAULT', resetValue: '0' },
      { bits: '1', name: 'STATUS', resetValue: '0' },
      { bits: '0', name: 'COIL', resetValue: '0' },
    ],
  },
  {
    id: 'GPIO_OUT',
    label: 'GPIO->OUT',
    address: '0x4000_1004',
    bitfields: [
      { bits: '2', name: 'FAULT', resetValue: '0' },
      { bits: '1', name: 'STATUS', resetValue: '0' },
      { bits: '0', name: 'COIL', resetValue: '0' },
    ],
  },
  {
    id: 'GPIO_IN',
    label: 'GPIO->IN',
    address: '0x4000_1008',
    bitfields: [
      { bits: '8', name: 'AUX', resetValue: '0' },
      { bits: '2:0', name: 'OUT_ECHO', resetValue: '0' },
    ],
  },
  {
    id: 'IRQ_CTRL_IER',
    label: 'IRQ_CTRL->IER',
    address: '0x4000_4000',
    bitfields: [
      { bits: '1', name: 'ADC0', resetValue: '0' },
      { bits: '0', name: 'TIM0', resetValue: '0' },
    ],
  },
  {
    id: 'IRQ_CTRL_IPR',
    label: 'IRQ_CTRL->IPR',
    address: '0x4000_4004',
    bitfields: [
      { bits: '1', name: 'ADC0', resetValue: '0' },
      { bits: '0', name: 'TIM0', resetValue: '0' },
    ],
  },
  {
    id: 'IRQ_CTRL_PRIO0',
    label: 'IRQ_CTRL->PRIO0',
    address: '0x4000_4008',
    bitfields: [
      { bits: '7:4', name: 'ADC0', resetValue: '0' },
      { bits: '3:0', name: 'TIM0', resetValue: '0' },
    ],
  },
  {
    id: 'IRQ_CTRL_GIE',
    label: 'IRQ_CTRL->GIE',
    address: '0x4000_400C',
    bitfields: [{ bits: '0', name: 'GIE', resetValue: '0' }],
  },
];

const FORMAT_CYCLE: readonly WatchVariableFormat[] = ['uint', 'int', 'hex'];

function nextFormat(current: WatchVariableFormat): WatchVariableFormat {
  const idx = FORMAT_CYCLE.indexOf(current);
  return FORMAT_CYCLE[(idx + 1) % FORMAT_CYCLE.length];
}

export function DebugWatchPanel({ snapshot }: DebugWatchPanelProps) {
  const [formats, setFormats] = useState<Record<string, WatchVariableFormat>>({});
  const liveRegisters = buildLiveMmioRegisterMap(snapshot);

  return (
    <div className="cc-watch-panel" data-testid="debug-watch-panel">
      <div className="cc-watch-section">
        <div className="cc-watch-heading">
          <span>32-bit MMIO (SYS / GPIO / IRQ_CTRL)</span>
          <span className="cc-mono">
            PC {formatHex32(snapshot.pc)}
            {snapshot.location ? ` · ${snapshot.location.file}:${snapshot.location.line}` : ''}
          </span>
        </div>
        <div className="cc-mmio-grid">
          {WATCHED_MMIO_REGISTERS.map((reg) => {
            const val = liveRegisters[reg.address] ?? 0;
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
                          [v.name]: nextFormat(fmt),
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
