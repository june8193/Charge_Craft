import { useEffect, useRef, useState } from 'react';
import type {
  PinSignalState,
  PinVisualModel,
  TestbedBoardViewModel,
  TestbedPinNumber,
} from './testbedBoardModel';

interface TestbedPcbBoardProps {
  viewModel: TestbedBoardViewModel;
}

type OutputPinNumber = 0 | 1 | 2;

const OUTPUT_PINS: readonly OutputPinNumber[] = [0, 1, 2];

interface TraceGeometry {
  pin: TestbedPinNumber;
  path: string;
  labelX: number;
  labelY: number;
  label: string;
}

const TRACE_GEOMETRIES: readonly TraceGeometry[] = [
  {
    pin: 1,
    path: 'M 132 106 L 106 106 L 78 78 L 78 58',
    labelX: 112,
    labelY: 98,
    label: 'P1',
  },
  {
    pin: 2,
    path: 'M 132 146 L 106 146 L 78 174 L 78 194',
    labelX: 112,
    labelY: 162,
    label: 'P2',
  },
  {
    pin: 0,
    path: 'M 228 106 L 254 106 L 282 78 L 282 58',
    labelX: 236,
    labelY: 98,
    label: 'P0',
  },
  {
    pin: 8,
    path: 'M 282 194 L 282 174 L 254 146 L 228 146',
    labelX: 236,
    labelY: 162,
    label: 'P8',
  },
];

function TraceElement({
  geometry,
  pinModel,
  pulseSeq,
  pulseActive,
  onPulseEnd,
}: {
  geometry: TraceGeometry;
  pinModel: PinVisualModel;
  pulseSeq: number;
  pulseActive: boolean;
  onPulseEnd?: () => void;
}) {
  const flowDirection = pinModel.direction === 'out' ? 'mcu-to-part' : 'part-to-mcu';
  const isDriven = pinModel.signalState === 'driven';
  const isHiz = pinModel.signalState === 'hiz';

  return (
    <g
      className={`cc-pcb-trace-group is-${pinModel.signalState}`}
      data-testid={`pcb-trace-pin-${geometry.pin}`}
      data-signal-state={pinModel.signalState}
      data-flow-direction={flowDirection}
    >
      <path className="cc-pcb-trace-base" d={geometry.path} fill="none" />
      <path
        className={`cc-pcb-trace-flow ${isDriven ? 'is-active' : ''}`}
        data-testid={`pcb-flow-pin-${geometry.pin}`}
        data-active={isDriven ? 'true' : 'false'}
        data-flow-direction={flowDirection}
        d={geometry.path}
        fill="none"
      />
      {pinModel.direction === 'out' && (
        <path
          className={`cc-pcb-trace-pulse ${pulseActive ? 'is-pulsing' : ''}`}
          data-testid={`pcb-pulse-pin-${geometry.pin}`}
          data-pulse-active={pulseActive ? 'true' : 'false'}
          data-pulse-seq={String(pulseSeq)}
          d={geometry.path}
          fill="none"
          onAnimationEnd={onPulseEnd}
        />
      )}
      {isHiz && (
        <text
          x={geometry.labelX}
          y={geometry.labelY - 12}
          className="cc-pcb-hiz-badge"
          data-testid={`pcb-hiz-pin-${geometry.pin}`}
          fontSize={12}
        >
          Hi-Z!
        </text>
      )}
      <text x={geometry.labelX} y={geometry.labelY} className="cc-pcb-pin-label" fontSize={12}>
        {geometry.label}
      </text>
    </g>
  );
}

function LedPart({
  testId,
  label,
  color,
  cy,
  labelY,
  pinModel,
}: {
  testId: string;
  label: string;
  color: 'green' | 'red';
  cy: number;
  labelY: number;
  pinModel: PinVisualModel;
}) {
  const lit = pinModel.signalState === 'driven';
  return (
    <g
      className={`cc-pcb-part ${lit ? `is-lit-${color}` : ''}`}
      data-testid={testId}
      data-lit={lit ? 'true' : 'false'}
      data-signal-state={pinModel.signalState}
    >
      <circle cx="78" cy={cy} r="14" className="cc-pcb-led-ring" />
      <circle cx="78" cy={cy} r="8" className={`cc-pcb-led-core is-${color}`} />
      <text x="78" y={labelY} textAnchor="middle" className="cc-pcb-part-label" fontSize={12}>
        {label}
      </text>
    </g>
  );
}

export function TestbedPcbBoard({ viewModel }: TestbedPcbBoardProps) {
  const statusPin = viewModel.pins[1];
  const faultPin = viewModel.pins[2];
  const coilPin = viewModel.pins[0];
  const auxPin = viewModel.pins[8];

  const prevSignalsRef = useRef<Record<OutputPinNumber, PinSignalState>>({
    0: coilPin.signalState,
    1: statusPin.signalState,
    2: faultPin.signalState,
  });

  const [pulseSeq, setPulseSeq] = useState<Record<OutputPinNumber, number>>({
    0: 0,
    1: 0,
    2: 0,
  });
  const [pulseActive, setPulseActive] = useState<Record<OutputPinNumber, boolean>>({
    0: false,
    1: false,
    2: false,
  });

  useEffect(() => {
    const prev = prevSignalsRef.current;
    const risingPins: OutputPinNumber[] = [];
    const fallingPins: OutputPinNumber[] = [];

    for (const pin of OUTPUT_PINS) {
      const nextState = viewModel.pins[pin].signalState;
      if (prev[pin] !== 'driven' && nextState === 'driven') {
        risingPins.push(pin);
      } else if (prev[pin] === 'driven' && nextState !== 'driven') {
        fallingPins.push(pin);
      }
      prev[pin] = nextState;
    }

    if (risingPins.length > 0) {
      setPulseSeq((current) => {
        const next = { ...current };
        for (const pin of risingPins) {
          next[pin] += 1;
        }
        return next;
      });
    }

    if (risingPins.length > 0 || fallingPins.length > 0) {
      setPulseActive((current) => {
        const next = { ...current };
        for (const pin of risingPins) {
          next[pin] = true;
        }
        for (const pin of fallingPins) {
          next[pin] = false;
        }
        return next;
      });
    }
  }, [coilPin.signalState, statusPin.signalState, faultPin.signalState, viewModel.pins]);

  const coilClosed = coilPin.signalState === 'driven';
  const auxActive = auxPin.signalState === 'driven';

  const handlePulseEnd = (pin: TestbedPinNumber) => {
    if (pin === 8) return;
    setPulseActive((current) => (current[pin] ? { ...current, [pin]: false } : current));
  };

  return (
    <div className="cc-pcb-board-wrap" data-testid="testbed-pcb-board">
      <svg
        className="cc-pcb-svg"
        viewBox="0 0 360 288"
        width="100%"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="Stage 1-1 EVSE Virtual MCU PCB Board"
      >
        <rect
          x="6"
          y="6"
          width="348"
          height="276"
          rx="10"
          className="cc-pcb-substrate"
        />

        {TRACE_GEOMETRIES.map((geom) => {
          const isOut = geom.pin !== 8;
          return (
            <TraceElement
              key={geom.pin}
              geometry={geom}
              pinModel={viewModel.pins[geom.pin]}
              pulseSeq={isOut ? pulseSeq[geom.pin as OutputPinNumber] : 0}
              pulseActive={isOut ? pulseActive[geom.pin as OutputPinNumber] : false}
              onPulseEnd={isOut ? () => handlePulseEnd(geom.pin) : undefined}
            />
          );
        })}

        {/* Central RV32IM MCU */}
        <g
          className={`cc-pcb-mcu is-${viewModel.mcuState}`}
          data-testid="pcb-mcu"
          data-mcu-state={viewModel.mcuState}
        >
          <rect x="132" y="84" width="96" height="84" rx="6" className="cc-pcb-mcu-body" />
          <text x="180" y="122" textAnchor="middle" className="cc-pcb-mcu-title" fontSize={13}>
            RV32IM
          </text>
          <text x="180" y="140" textAnchor="middle" className="cc-pcb-mcu-sub" fontSize={12}>
            MCU
          </text>
        </g>

        {/* STATUS LED (Pin 1) */}
        <LedPart
          testId="pcb-part-status-led"
          label="STATUS LED"
          color="green"
          cy={44}
          labelY={22}
          pinModel={statusPin}
        />

        {/* FAULT LED (Pin 2) */}
        <LedPart
          testId="pcb-part-fault-led"
          label="FAULT LED"
          color="red"
          cy={208}
          labelY={234}
          pinModel={faultPin}
        />

        {/* CONTACTOR COIL (Pin 0) */}
        <g
          className={`cc-pcb-part ${coilClosed ? 'is-coil-closed' : ''}`}
          data-testid="pcb-part-contactor-coil"
          data-contact-state={coilClosed ? 'closed' : 'open'}
          data-signal-state={coilPin.signalState}
        >
          <rect x="250" y="28" width="64" height="30" rx="5" className="cc-pcb-coil-box" />
          <line
            x1="264"
            y1="44"
            x2={coilClosed ? '298' : '292'}
            y2={coilClosed ? '44' : '34'}
            className="cc-pcb-coil-arm"
          />
          <text x="282" y="22" textAnchor="middle" className="cc-pcb-part-label" fontSize={12}>
            COIL ({coilClosed ? 'CLOSED' : 'OPEN'})
          </text>
        </g>

        {/* AUX SW (Pin 8) */}
        <g
          className={`cc-pcb-part ${auxActive ? 'is-aux-active' : ''}`}
          data-testid="pcb-part-aux-sw"
          data-active={auxActive ? 'true' : 'false'}
          data-signal-state={auxPin.signalState}
        >
          <rect x="250" y="194" width="64" height="28" rx="5" className="cc-pcb-aux-box" />
          <text x="282" y="212" textAnchor="middle" className="cc-pcb-part-label" fontSize={12}>
            AUX {auxActive ? 'ON' : 'OFF'}
          </text>
        </g>

        {/* Future chapter extension slot */}
        <g
          className="cc-pcb-extension-slot"
          data-testid="pcb-extension-slot"
          data-modules={viewModel.modules.join(',')}
        >
          <rect x="18" y="244" width="324" height="28" rx="4" className="cc-pcb-slot-box" />
          <text x="180" y="262" textAnchor="middle" className="cc-pcb-slot-label" fontSize={12}>
            EXPANSION SLOT · {viewModel.modules.join(', ')}
          </text>
        </g>
      </svg>
    </div>
  );
}
