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
      { bits: '15:9', name: 'P15_9', resetValue: '0' },
      { bits: '8', name: 'P8', resetValue: '0' },
      { bits: '7:3', name: 'P7_3', resetValue: '0' },
      { bits: '2', name: 'P2', resetValue: '0' },
      { bits: '1', name: 'P1', resetValue: '0' },
      { bits: '0', name: 'P0', resetValue: '0' },
    ],
  },
  {
    id: 'GPIO_OUT',
    label: 'GPIO->OUT',
    address: '0x4000_1004',
    bitfields: [
      { bits: '15:3', name: 'P15_3', resetValue: '0' },
      { bits: '2', name: 'P2', resetValue: '0' },
      { bits: '1', name: 'P1', resetValue: '0' },
      { bits: '0', name: 'P0', resetValue: '0' },
    ],
  },
  {
    id: 'GPIO_IN',
    label: 'GPIO->IN',
    address: '0x4000_1008',
    bitfields: [
      { bits: '15:9', name: 'P15_9', resetValue: '0' },
      { bits: '8', name: 'P8', resetValue: '0' },
      { bits: '7:3', name: 'P7_3', resetValue: '0' },
      { bits: '2', name: 'P2', resetValue: '0' },
      { bits: '1', name: 'P1', resetValue: '0' },
      { bits: '0', name: 'P0', resetValue: '0' },
    ],
  },
  {
    id: 'UART0_SR',
    label: 'UART0->SR',
    address: '0x4000_2000',
    bitfields: [{ bits: '0', name: 'TX_READY', resetValue: '1' }],
  },
  {
    id: 'ADC0_CR',
    label: 'ADC0->CR',
    address: '0x4000_3000',
    bitfields: [
      { bits: '7:6', name: 'TRIG_SRC', resetValue: '0' },
      { bits: '5', name: 'EOCIE', resetValue: '0' },
      { bits: '3:0', name: 'CH_SEL', resetValue: '0' },
    ],
  },
  {
    id: 'ADC0_SR',
    label: 'ADC0->SR',
    address: '0x4000_3004',
    bitfields: [{ bits: '0', name: 'EOC', resetValue: '0' }],
  },
  {
    id: 'ADC0_DR',
    label: 'ADC0->DR',
    address: '0x4000_3008',
    bitfields: [{ bits: '11:0', name: 'DATA', resetValue: '0' }],
  },
  {
    id: 'TIM0_CR',
    label: 'TIM0->CR',
    address: '0x4000_5000',
    bitfields: [
      { bits: '4', name: 'DC_LOW', resetValue: '0' },
      { bits: '3:2', name: 'TRGO_MODE', resetValue: '0' },
      { bits: '1', name: 'PWM_EN', resetValue: '0' },
      { bits: '0', name: 'EN', resetValue: '0' },
    ],
  },
  {
    id: 'TIM0_PSC',
    label: 'TIM0->PSC',
    address: '0x4000_5004',
    bitfields: [{ bits: '15:0', name: 'PSC', resetValue: '0' }],
  },
  {
    id: 'TIM0_ARR',
    label: 'TIM0->ARR',
    address: '0x4000_5008',
    bitfields: [{ bits: '15:0', name: 'ARR', resetValue: '1000' }],
  },
  {
    id: 'TIM0_CCR',
    label: 'TIM0->CCR',
    address: '0x4000_500C',
    bitfields: [{ bits: '15:0', name: 'CCR', resetValue: '500' }],
  },
  {
    id: 'TIM0_SR',
    label: 'TIM0->SR',
    address: '0x4000_5010',
    bitfields: [
      { bits: '1', name: 'CCIF', resetValue: '0' },
      { bits: '0', name: 'UIF', resetValue: '0' },
    ],
  },
  {
    id: 'TIM0_IER',
    label: 'TIM0->IER',
    address: '0x4000_5014',
    bitfields: [
      { bits: '1', name: 'CCIE', resetValue: '0' },
      { bits: '0', name: 'UIE', resetValue: '0' },
    ],
  },
  {
    id: 'TIM0_CNT',
    label: 'TIM0->CNT',
    address: '0x4000_5018',
    bitfields: [{ bits: '15:0', name: 'CNT', resetValue: '0' }],
  },
  {
    id: 'IRQ_CTRL_IER',
    label: 'IRQ_CTRL->IER',
    address: '0x4000_4000',
    bitfields: [
      { bits: '2', name: 'EXTI', resetValue: '0' },
      { bits: '1', name: 'ADC0', resetValue: '0' },
      { bits: '0', name: 'TIM0', resetValue: '0' },
    ],
  },
  {
    id: 'IRQ_CTRL_IPR',
    label: 'IRQ_CTRL->IPR',
    address: '0x4000_4004',
    bitfields: [
      { bits: '2', name: 'EXTI', resetValue: '0' },
      { bits: '1', name: 'ADC0', resetValue: '0' },
      { bits: '0', name: 'TIM0', resetValue: '0' },
    ],
  },
  {
    id: 'IRQ_CTRL_PRIO0',
    label: 'IRQ_CTRL->PRIO0',
    address: '0x4000_4008',
    bitfields: [
      { bits: '11:8', name: 'EXTI', resetValue: '0' },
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
  {
    id: 'EXTI_CR',
    label: 'EXTI->CR',
    address: '0x4000_6000',
    bitfields: [
      { bits: '2', name: 'FALLING', resetValue: '0' },
      { bits: '1', name: 'RISING', resetValue: '0' },
      { bits: '0', name: 'EN', resetValue: '0' },
    ],
  },
  {
    id: 'EXTI_SR',
    label: 'EXTI->SR',
    address: '0x4000_6004',
    bitfields: [{ bits: '0', name: 'RCD', resetValue: '0' }],
  },
  {
    id: 'EXTI_IER',
    label: 'EXTI->IER',
    address: '0x4000_6008',
    bitfields: [{ bits: '0', name: 'RCD_IE', resetValue: '0' }],
  },
  {
    id: 'WDT_PR',
    label: 'WDT->PR',
    address: '0x4000_7004',
    bitfields: [{ bits: '15:0', name: 'PR', resetValue: '0' }],
  },
  {
    id: 'WDT_RLR',
    label: 'WDT->RLR',
    address: '0x4000_7008',
    bitfields: [{ bits: '15:0', name: 'RLR', resetValue: '4095' }],
  },
  {
    id: 'WDT_SR',
    label: 'WDT->SR',
    address: '0x4000_700C',
    bitfields: [
      { bits: '1', name: 'UNLOCKED', resetValue: '0' },
      { bits: '0', name: 'EN', resetValue: '0' },
    ],
  },
  {
    id: 'CAN0_CR',
    label: 'CAN0->CR',
    address: '0x4000_8000',
    bitfields: [
      { bits: '3', name: 'LOOPBACK', resetValue: '0' },
      { bits: '2', name: 'BRS', resetValue: '0' },
      { bits: '1', name: 'FDF', resetValue: '0' },
      { bits: '0', name: 'EN', resetValue: '0' },
    ],
  },
  {
    id: 'CAN0_SR',
    label: 'CAN0->SR',
    address: '0x4000_8004',
    bitfields: [
      { bits: '23:16', name: 'ERR_CNT', resetValue: '0' },
      { bits: '3', name: 'TX_FULL', resetValue: '0' },
      { bits: '2', name: 'BUS_OFF', resetValue: '0' },
      { bits: '1', name: 'TX_EMPTY', resetValue: '1' },
      { bits: '0', name: 'RXNE', resetValue: '0' },
    ],
  },
  {
    id: 'CAN0_IER',
    label: 'CAN0->IER',
    address: '0x4000_8008',
    bitfields: [
      { bits: '2', name: 'ERRIE', resetValue: '0' },
      { bits: '1', name: 'TXIE', resetValue: '0' },
      { bits: '0', name: 'RXIE', resetValue: '0' },
    ],
  },
  {
    id: 'CAN0_ISR',
    label: 'CAN0->ISR',
    address: '0x4000_800C',
    bitfields: [
      { bits: '2', name: 'ERRIF', resetValue: '0' },
      { bits: '1', name: 'TXIF', resetValue: '0' },
      { bits: '0', name: 'RXIF', resetValue: '0' },
    ],
  },
  {
    id: 'CAN0_TX_ID',
    label: 'CAN0->TX_ID',
    address: '0x4000_8040',
    bitfields: [{ bits: '10:0', name: 'TX_ID', resetValue: '0' }],
  },
  {
    id: 'CAN0_TX_DLC',
    label: 'CAN0->TX_DLC',
    address: '0x4000_8044',
    bitfields: [
      { bits: '5', name: 'BRS', resetValue: '0' },
      { bits: '4', name: 'FDF', resetValue: '0' },
      { bits: '3:0', name: 'DLC', resetValue: '0' },
    ],
  },
  {
    id: 'CAN0_RX_ID',
    label: 'CAN0->RX_ID',
    address: '0x4000_8090',
    bitfields: [{ bits: '10:0', name: 'RX_ID', resetValue: '0' }],
  },
  {
    id: 'CAN0_RX_DLC',
    label: 'CAN0->RX_DLC',
    address: '0x4000_8094',
    bitfields: [
      { bits: '5', name: 'BRS', resetValue: '0' },
      { bits: '4', name: 'FDF', resetValue: '0' },
      { bits: '3:0', name: 'DLC', resetValue: '0' },
    ],
  },
  {
    id: 'PLC0_CR',
    label: 'PLC0->CR',
    address: '0x4000_9000',
    bitfields: [
      { bits: '1', name: 'LOOPBACK', resetValue: '0' },
      { bits: '0', name: 'EN', resetValue: '0' },
    ],
  },
  {
    id: 'PLC0_SR',
    label: 'PLC0->SR',
    address: '0x4000_9004',
    bitfields: [
      { bits: '5', name: 'TX_FULL', resetValue: '0' },
      { bits: '4', name: 'TX_EMPTY', resetValue: '1' },
      { bits: '1', name: 'LINK_UP', resetValue: '0' },
      { bits: '0', name: 'L2_RXNE', resetValue: '0' },
    ],
  },
  {
    id: 'PLC0_IER',
    label: 'PLC0->IER',
    address: '0x4000_9008',
    bitfields: [
      { bits: '2', name: 'LINK_IE', resetValue: '0' },
      { bits: '1', name: 'L2_TXIE', resetValue: '0' },
      { bits: '0', name: 'L2_RXIE', resetValue: '0' },
    ],
  },
  {
    id: 'PLC0_ISR',
    label: 'PLC0->ISR',
    address: '0x4000_900C',
    bitfields: [
      { bits: '2', name: 'LINK_IF', resetValue: '0' },
      { bits: '1', name: 'L2_TXIF', resetValue: '0' },
      { bits: '0', name: 'L2_RXIF', resetValue: '0' },
    ],
  },
  {
    id: 'PLC0_TX_LEN',
    label: 'PLC0->TX_LEN',
    address: '0x4000_9018',
    bitfields: [{ bits: '15:0', name: 'TX_LEN', resetValue: '0' }],
  },
  {
    id: 'PLC0_RX_LEN',
    label: 'PLC0->RX_LEN',
    address: '0x4000_9020',
    bitfields: [{ bits: '15:0', name: 'RX_LEN', resetValue: '0' }],
  },
];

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
  const liveRegisters = buildLiveMmioRegisterMap(snapshot);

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
