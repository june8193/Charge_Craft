// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { DiagnosticsDrawer } from '../../src/renderer/workbench/DiagnosticsDrawer';
import { TestbedStage } from '../../src/renderer/workbench/TestbedStage';
import { SimulationSession, type PlcFrameLogEntry } from '../../src/core/simulation/SimulationSession';

const SAMPLE_PLC_FRAMES: PlcFrameLogEntry[] = [
  {
    seq: 1,
    cycle: 15_000,
    timestampMs: 1.5,
    direction: 'TX',
    length: 60,
    etherType: 0x88e1,
    payloadHex: 'FF FF FF FF FF FF 02 CC 00 00 00 01 88 E1 01 64',
    dataBytes: [0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x02, 0xcc, 0x00, 0x00, 0x00, 0x01, 0x88, 0xe1, 0x01, 0x64],
  },
  {
    seq: 2,
    cycle: 22_500,
    timestampMs: 2.25,
    direction: 'RX',
    length: 72,
    etherType: 0x86dd,
    payloadHex: '33 33 00 00 00 01 02 53 45 43 43 01 86 DD 60 00',
    dataBytes: [0x33, 0x33, 0x00, 0x00, 0x00, 0x01, 0x02, 0x53, 0x45, 0x43, 0x43, 0x01, 0x86, 0xdd, 0x60, 0x00],
  },
];

describe('DiagnosticsDrawer PLC / V2G Packet Analyzer Tab (M7-01)', () => {
  it('locks PLC / V2G tab before Stage 6-1', () => {
    render(
      <DiagnosticsDrawer
        isOpen={true}
        activeTab="diag"
        onSelectTab={vi.fn()}
        onClose={vi.fn()}
        diagnostics={[]}
        rawLog=""
        preprocessedSource={null}
        scopeUnlocked={true}
        uartMonitorUnlocked={true}
        canMonitorUnlocked={true}
        plcV2gAnalyzerUnlocked={false}
        onSelectDiagnostic={vi.fn()}
      />,
    );

    const plcTab = screen.getByTestId('drawer-tab-plc-v2g') as HTMLButtonElement;
    expect(plcTab.disabled).toBe(true);
    expect(plcTab.textContent).toContain('PLC / V2G');
  });

  it('renders timestamp, direction, EtherType, length, and raw hex payload when unlocked', () => {
    const onClear = vi.fn();
    render(
      <DiagnosticsDrawer
        isOpen={true}
        activeTab="plc-v2g"
        onSelectTab={vi.fn()}
        onClose={vi.fn()}
        diagnostics={[]}
        rawLog=""
        preprocessedSource={null}
        scopeUnlocked={true}
        uartMonitorUnlocked={true}
        canMonitorUnlocked={true}
        plcV2gAnalyzerUnlocked={true}
        plcFrames={SAMPLE_PLC_FRAMES}
        onClearPlcFrames={onClear}
        onSelectDiagnostic={vi.fn()}
      />,
    );

    expect(screen.getByTestId('plc-v2g-analyzer')).toBeTruthy();
    const table = screen.getByTestId('plc-v2g-frame-table');
    expect(table.textContent).toContain('1.50');
    expect(table.textContent).toContain('TX');
    expect(table.textContent).toContain('0x88E1');
    expect(table.textContent).toContain('60B');
    expect(table.textContent).toContain('FF FF FF FF FF FF 02 CC 00 00 00 01 88 E1 01 64');
    expect(table.textContent).toContain('2.25');
    expect(table.textContent).toContain('RX');
    expect(table.textContent).toContain('0x86DD');
    expect(table.textContent).toContain('72B');

    fireEvent.click(screen.getByTestId('plc-v2g-clear-btn'));
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('renders V2GTP / ISO 15118-2 decoded summary column for TCP V2G frames', () => {
    const v2gFrames: PlcFrameLogEntry[] = [
      {
        seq: 10,
        cycle: 45_000,
        timestampMs: 4.5,
        direction: 'RX',
        length: 30,
        etherType: 0x8001,
        transport: 'TCP',
        summary: 'ChargeParameterDiscoveryRes (OK 500V/125A)',
        payloadHex: '01 FE 80 01 00 00 00 16',
        dataBytes: [0x01, 0xfe, 0x80, 0x01, 0x00, 0x00, 0x00, 0x16],
      },
    ];
    render(
      <DiagnosticsDrawer
        isOpen={true}
        activeTab="plc-v2g"
        onSelectTab={vi.fn()}
        onClose={vi.fn()}
        diagnostics={[]}
        rawLog=""
        preprocessedSource={null}
        scopeUnlocked={true}
        uartMonitorUnlocked={true}
        canMonitorUnlocked={true}
        plcV2gAnalyzerUnlocked={true}
        plcFrames={v2gFrames}
        onSelectDiagnostic={vi.fn()}
      />,
    );

    const table = screen.getByTestId('plc-v2g-frame-table');
    expect(table.textContent).toContain('Summary');
    expect(table.textContent).toContain('ChargeParameterDiscoveryRes (OK 500V/125A)');
    expect(table.textContent).toContain('0x8001');
  });

  it('renders SECC V2G delay and auth-fail injection controls in TestbedStage at stage 7-2', () => {
    const onSetSeccV2gFaults = vi.fn();
    render(
      <TestbedStage
        stageId="7-2"
        snapshot={new SimulationSession().getSnapshot()}
        speed={1}
        isBuilding={false}
        isVerifying={false}
        onRun={vi.fn()}
        onPause={vi.fn()}
        onReset={vi.fn()}
        onVerify={vi.fn()}
        onChangeSpeed={vi.fn()}
        onToggleAux={vi.fn()}
        onSetCpVoltage={vi.fn()}
        onSetPpVoltage={vi.fn()}
        onSetSeccV2gFaults={onSetSeccV2gFaults}
      />,
    );

    expect(screen.getByTestId('testbed-secc-v2g-panel')).toBeTruthy();
    fireEvent.click(screen.getByTestId('testbed-v2g-delay-btn'));
    expect(onSetSeccV2gFaults).toHaveBeenCalledWith({ responseDelayMs: 2500 });
    fireEvent.click(screen.getByTestId('testbed-v2g-fail-btn'));
    expect(onSetSeccV2gFaults).toHaveBeenCalledWith({ injectFailedResponseAt: 'Authorization' });
  });

  it('renders DC HV bus voltage/current telemetry and insulation fault toggle at stage 8-1', () => {
    const onSetSeccV2gFaults = vi.fn();
    const snap = new SimulationSession().getSnapshot();
    snap.seccV2gState = {
      phase: 'CABLE_CHECK_FINISHED',
      tcpConnected: true,
      tcpClosedCleanly: false,
      sessionIdHex: '1511820000000001',
      requestCount: 8,
      responseCount: 8,
      chargeParamsReady: true,
      cableCheckFinished: true,
      dcBusVoltageV: 500,
      dcBusCurrentA: 0,
      prematureDcRelayClose: false,
      hotRelayOpen: false,
      prematureInletUnlock: false,
      isolationStatus: 'VALID',
      lastErrorCode: null,
      faults: {
        responseDelayMs: 0,
        injectFailedResponseAt: 'none',
        insulationFault: false,
      },
    };

    render(
      <TestbedStage
        stageId="8-1"
        snapshot={snap}
        speed={1}
        isBuilding={false}
        isVerifying={false}
        onRun={vi.fn()}
        onPause={vi.fn()}
        onReset={vi.fn()}
        onVerify={vi.fn()}
        onChangeSpeed={vi.fn()}
        onToggleAux={vi.fn()}
        onSetCpVoltage={vi.fn()}
        onSetPpVoltage={vi.fn()}
        onSetSeccV2gFaults={onSetSeccV2gFaults}
      />,
    );

    expect(screen.getByTestId('testbed-dc-hv-panel')).toBeTruthy();
    expect(screen.getByTestId('testbed-dc-hv-voltage').textContent).toContain('500 V');
    expect(screen.getByTestId('testbed-dc-hv-current').textContent).toContain('0 A');
    expect(screen.getByTestId('testbed-dc-iso-status').textContent).toContain('VALID');
    fireEvent.click(screen.getByTestId('testbed-dc-iso-fault-btn'));
    expect(onSetSeccV2gFaults).toHaveBeenCalledWith({ insulationFault: true });
    fireEvent.click(screen.getByTestId('testbed-dc-precharge-stall-btn'));
    expect(onSetSeccV2gFaults).toHaveBeenCalledWith({ prechargeStall: true });
    fireEvent.click(screen.getByTestId('testbed-dc-weld-btn'));
    expect(onSetSeccV2gFaults).toHaveBeenCalledWith({ dcContactorWeld: true });
  });
});
