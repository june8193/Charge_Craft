// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { DiagnosticsDrawer } from '../../src/renderer/workbench/DiagnosticsDrawer';
import { TestbedStage } from '../../src/renderer/workbench/TestbedStage';
import { SimulationSession, type PlcFrameLogEntry, type SimulationSnapshot } from '../../src/core/simulation/SimulationSession';
import { createDefaultSeccV2gState } from '../../src/core/simulation/SeccV2gModel';
import {
  packSimulationFrameDelta,
  type SimulationWorkerEvent,
} from '../../src/core/simulation/SimulationProtocol';
import {
  SimulationClient,
  WorkerSimulationTransport,
} from '../../src/renderer/simulation/SimulationClient';
import { expectAccessibleResponsiveTable } from './tableA11yAssertions';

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
    expect(plcTab.disabled).toBe(false);
    expect(plcTab).toHaveAttribute('aria-disabled', 'true');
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

  it('provides semantic caption, th[scope="col"], and keyboard-scrollable labelled region wrapper', () => {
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
        onSelectDiagnostic={vi.fn()}
      />,
    );

    const table = screen.getByTestId('plc-v2g-frame-table') as HTMLTableElement;
    expectAccessibleResponsiveTable(table, 6);
  });

  it('renders SECC V2G delay and auth-fail injection controls in TestbedStage at stage 7-2', () => {
    const onApplyStimulus = vi.fn();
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
        onApplyStimulus={onApplyStimulus}
      />,
    );

    expect(screen.getByTestId('testbed-secc-v2g-panel')).toBeTruthy();
    fireEvent.click(screen.getByTestId('testbed-v2g-delay-btn'));
    expect(onApplyStimulus).toHaveBeenCalledWith({
      seccV2gFaults: { responseDelayMs: 2500 },
    });
    fireEvent.click(screen.getByTestId('testbed-v2g-fail-btn'));
    expect(onApplyStimulus).toHaveBeenCalledWith({
      seccV2gFaults: { injectFailedResponseAt: 'Authorization' },
    });
  });

  it('renders DC HV bus voltage/current telemetry and insulation fault toggle at stage 8-1', () => {
    const onApplyStimulus = vi.fn();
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
        onApplyStimulus={onApplyStimulus}
      />,
    );

    expect(screen.getByTestId('testbed-dc-hv-panel')).toBeTruthy();
    expect(screen.getByTestId('testbed-dc-hv-voltage').textContent).toContain('500 V');
    expect(screen.getByTestId('testbed-dc-hv-current').textContent).toContain('0 A');
    expect(screen.getByTestId('testbed-dc-iso-status').textContent).toContain('VALID');
    fireEvent.click(screen.getByTestId('testbed-dc-iso-fault-btn'));
    expect(onApplyStimulus).toHaveBeenCalledWith({
      seccV2gFaults: { insulationFault: true },
    });
    fireEvent.click(screen.getByTestId('testbed-dc-precharge-stall-btn'));
    expect(onApplyStimulus).toHaveBeenCalledWith({
      seccV2gFaults: { prechargeStall: true },
    });
    fireEvent.click(screen.getByTestId('testbed-dc-weld-btn'));
    expect(onApplyStimulus).toHaveBeenCalledWith({
      seccV2gFaults: { dcContactorWeld: true },
    });
  });

  it('displays live V2G phase, SDP counts, TCP peer, and DC HV bus telemetry after passing through SimulationClient transport', () => {
    const fakeWorker = {
      onmessage: null as ((event: MessageEvent<SimulationWorkerEvent>) => void) | null,
      postMessage() {},
      terminate() {},
    } as unknown as Worker;

    const client = new SimulationClient(new WorkerSimulationTransport(fakeWorker));
    let deliveredSnapshot: SimulationSnapshot | null = null;
    client.subscribe((s) => {
      deliveredSnapshot = s;
    });

    const sourceSnap = new SimulationSession().getSnapshot();
    sourceSnap.seccSdpState = {
      sdpRequestCount: 3,
      sdpResponseCount: 2,
      ndpReplyCount: 1,
      rejectedCount: 0,
      faults: {
        dropSdpResOnce: false,
        injectBadInverseVersionOnce: false,
      },
    };
    sourceSnap.plc0TcpPeerIp = [0xfe800000, 0x00000000, 0x005eccff, 0xfe000001];
    sourceSnap.plc0TcpPeerPort = 15118;
    const baseV2g = createDefaultSeccV2gState();
    sourceSnap.seccV2gState = {
      ...baseV2g,
      phase: 'CURRENT_DEMAND',
      tcpConnected: true,
      sessionIdHex: '1511820000000099',
      requestCount: 15,
      responseCount: 15,
      chargeParamsReady: true,
      cableCheckFinished: true,
      dcBusVoltageV: 480,
      dcBusCurrentA: 120,
      isolationStatus: 'VALID',
      faults: {
        ...baseV2g.faults,
        responseDelayMs: 2500,
      },
    };

    const delta = packSimulationFrameDelta(sourceSnap, 'running');
    const transferred = structuredClone(delta, {
      transfer: [delta.scopeBuffer, delta.analogScopeBuffer],
    });
    fakeWorker.onmessage!({
      data: { type: 'frame', delta: transferred },
    } as MessageEvent<SimulationWorkerEvent>);

    expect(deliveredSnapshot).not.toBeNull();
    render(
      <TestbedStage
        stageId="8-1"
        snapshot={deliveredSnapshot!}
        speed={1}
        isBuilding={false}
        isVerifying={false}
        onRun={vi.fn()}
        onPause={vi.fn()}
        onReset={vi.fn()}
        onVerify={vi.fn()}
        onChangeSpeed={vi.fn()}
        onApplyStimulus={vi.fn()}
      />,
    );

    expect(screen.getByTestId('testbed-secc-sdp-panel')).toBeTruthy();
    expect(screen.getByTestId('testbed-sdp-counts').textContent).toBe('REQ 3 / RES 2');
    expect(screen.getByTestId('testbed-sdp-ndp').textContent).toContain('1');
    expect(screen.getByTestId('testbed-tcp-peer').textContent).toContain('fe80:0:0:0:5e:ccff:fe00:1:15118');
    expect(screen.getByTestId('testbed-v2g-phase').textContent).toBe('CURRENT_DEMAND');
    expect(screen.getByTestId('testbed-dc-hv-voltage').textContent).toContain('480 V');
    expect(screen.getByTestId('testbed-dc-hv-current').textContent).toContain('120 A');
    expect(screen.getByTestId('testbed-dc-iso-status').textContent).toContain('VALID');
    expect(screen.getByTestId('testbed-v2g-delay-btn').textContent).toContain('ON');

    client.dispose();
  });
});
