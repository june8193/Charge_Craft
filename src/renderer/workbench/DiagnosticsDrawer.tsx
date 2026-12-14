import { useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import type { BuildDiagnostic, DiagnosticQuickFix } from '../../core/build/DiagnosticsParser';
import type { BottomPanelTab } from '../../core/persistence/DockedWorkbenchLayout';
import type { CanFrameLogEntry, PlcFrameLogEntry } from '../../core/simulation/SimulationSession';
import type { VehicleCanBusState } from '../../core/simulation/VehicleCanBusModel';
import { InlineConceptText } from './InlineConceptText';
import { ResizeSash } from './ResizeSash';
import { WorkbenchIcon } from './WorkbenchIcons';

export type DrawerTab = BottomPanelTab;

function formatCanIdHex(id: number): string {
  return `0x${id.toString(16).toUpperCase().padStart(3, '0')}`;
}

function formatEtherTypeHex(etherType: number): string {
  return `0x${(etherType & 0xffff).toString(16).toUpperCase().padStart(4, '0')}`;
}

interface DiagnosticsDrawerProps {
  isOpen: boolean;
  isMaximized?: boolean;
  isSplitWatchOpen?: boolean;
  splitRatio?: number;
  activeTab: DrawerTab;
  diagnostics: readonly BuildDiagnostic[];
  rawLog: string;
  preprocessedSource: string | null;
  scopePanelSlot?: ReactNode;
  scopeUnlocked?: boolean;
  isScopePoppedOut?: boolean;
  onPopOutScope?: () => void;
  onFocusPoppedScope?: () => void;
  watchPanelSlot?: ReactNode;
  uartMonitorUnlocked?: boolean;
  uartLog?: string;
  onClearUartLog?: () => void;
  canMonitorUnlocked?: boolean;
  canFrames?: readonly CanFrameLogEntry[];
  vehicleCanState?: VehicleCanBusState;
  onClearCanFrames?: () => void;
  plcV2gAnalyzerUnlocked?: boolean;
  plcFrames?: readonly PlcFrameLogEntry[];
  onClearPlcFrames?: () => void;
  onSelectTab: (tab: DrawerTab) => void;
  onToggleSplitWatch?: () => void;
  onChangeSplitRatio?: (ratio: number, commit: boolean) => void;
  onToggleMaximize?: () => void;
  onClose: () => void;
  onSelectDiagnostic: (diagnostic: BuildDiagnostic) => void;
  onApplyQuickFix?: (quickFix: DiagnosticQuickFix) => void;
  onOpenManualSection?: (manualSectionId: string) => void;
}

export function DiagnosticsDrawer({
  isOpen,
  isMaximized = false,
  isSplitWatchOpen = false,
  splitRatio = 0.5,
  activeTab,
  diagnostics,
  rawLog,
  preprocessedSource,
  scopePanelSlot,
  scopeUnlocked = false,
  isScopePoppedOut = false,
  onPopOutScope,
  onFocusPoppedScope,
  watchPanelSlot,
  uartMonitorUnlocked = false,
  uartLog = '',
  onClearUartLog,
  canMonitorUnlocked = false,
  canFrames = [],
  vehicleCanState,
  onClearCanFrames,
  plcV2gAnalyzerUnlocked = false,
  plcFrames = [],
  onClearPlcFrames,
  onSelectTab,
  onToggleSplitWatch,
  onChangeSplitRatio,
  onToggleMaximize,
  onClose,
  onSelectDiagnostic,
  onApplyQuickFix,
  onOpenManualSection,
}: DiagnosticsDrawerProps) {
  const splitContainerRef = useRef<HTMLDivElement | null>(null);

  if (!isOpen) {
    return null;
  }

  const showSplitWatch = isSplitWatchOpen && scopeUnlocked;
  const renderedScopeSlot = isScopePoppedOut ? (
    <div className="cc-scope-popped-out" data-testid="scope-popped-out-placeholder">
      <span>Oscilloscope가 보조 창에서 열려 있습니다.</span>
      {onFocusPoppedScope && (
        <button
          type="button"
          className="cc-action-btn"
          data-testid="focus-popped-scope-btn"
          onClick={onFocusPoppedScope}
        >
          보조 창 포커스
        </button>
      )}
    </div>
  ) : (
    scopePanelSlot
  );

  const commitSplitDrag = (event: ReactPointerEvent<HTMLDivElement>, commit: boolean) => {
    if (!splitContainerRef.current) {
      return;
    }
    const rect = splitContainerRef.current.getBoundingClientRect();
    if (rect.width <= 0) {
      return;
    }
    const nextRatio = (event.clientX - rect.left) / rect.width;
    onChangeSplitRatio?.(nextRatio, commit);
  };

  return (
    <section className="cc-diag-drawer" data-testid="diagnostics-drawer" aria-label="Build Diagnostics Drawer">
      <header className="cc-diag-tabs">
        <div className="cc-diag-tab-list">
          {scopeUnlocked ? (
            <button
              type="button"
              className={`cc-diag-tab ${activeTab === 'scope' ? 'is-active' : ''}`}
              data-testid="drawer-tab-scope"
              onClick={() => onSelectTab('scope')}
            >
              Oscilloscope
            </button>
          ) : (
            <button
              type="button"
              className="cc-diag-tab is-locked"
              data-testid="drawer-tab-scope"
              disabled
              title="스테이지 1-3부터 해금됩니다"
            >
              <WorkbenchIcon name="lock" size={12} />
              <span>Oscilloscope</span>
            </button>
          )}
          <button
            type="button"
            className={`cc-diag-tab ${activeTab === 'diag' ? 'is-active' : ''}`}
            onClick={() => onSelectTab('diag')}
          >
            Auto-Error / Diag ({diagnostics.length})
          </button>
          <button
            type="button"
            className={`cc-diag-tab ${activeTab === 'raw' ? 'is-active' : ''}`}
            onClick={() => onSelectTab('raw')}
          >
            Raw Log
          </button>
          <button
            type="button"
            className={`cc-diag-tab ${activeTab === 'preprocessed' ? 'is-active' : ''}`}
            onClick={() => onSelectTab('preprocessed')}
          >
            .i Preview
          </button>
          <button
            type="button"
            className={`cc-diag-tab ${activeTab === 'watch' ? 'is-active' : ''}`}
            data-testid="drawer-tab-watch"
            onClick={() => onSelectTab('watch')}
          >
            Watch &amp; MMIO
          </button>
          {uartMonitorUnlocked ? (
            <button
              type="button"
              className={`cc-diag-tab ${activeTab === 'uart0' ? 'is-active' : ''}`}
              data-testid="drawer-tab-uart0"
              onClick={() => onSelectTab('uart0')}
            >
              UART0
            </button>
          ) : (
            <button
              type="button"
              className="cc-diag-tab is-locked"
              data-testid="drawer-tab-uart0"
              disabled
              title="스테이지 1-4 클리어 시 해금됩니다"
            >
              <WorkbenchIcon name="lock" size={12} />
              <span>UART0</span>
            </button>
          )}
          {canMonitorUnlocked ? (
            <button
              type="button"
              className={`cc-diag-tab ${activeTab === 'canfd' ? 'is-active' : ''}`}
              data-testid="drawer-tab-canfd"
              onClick={() => onSelectTab('canfd')}
            >
              CAN-FD / E2E
            </button>
          ) : (
            <button
              type="button"
              className="cc-diag-tab is-locked"
              data-testid="drawer-tab-canfd"
              disabled
              title="스테이지 4-1부터 해금됩니다"
            >
              <WorkbenchIcon name="lock" size={12} />
              <span>CAN-FD / E2E</span>
            </button>
          )}
          {plcV2gAnalyzerUnlocked ? (
            <button
              type="button"
              className={`cc-diag-tab ${activeTab === 'plc-v2g' ? 'is-active' : ''}`}
              data-testid="drawer-tab-plc-v2g"
              onClick={() => onSelectTab('plc-v2g')}
            >
              PLC / V2G
            </button>
          ) : (
            <button
              type="button"
              className="cc-diag-tab is-locked"
              data-testid="drawer-tab-plc-v2g"
              disabled
              title="스테이지 6-1부터 해금됩니다"
            >
              <WorkbenchIcon name="lock" size={12} />
              <span>PLC / V2G</span>
            </button>
          )}
        </div>
        <div className="cc-diag-header-actions">
          {scopeUnlocked && (activeTab === 'scope' || showSplitWatch) && onPopOutScope && (
            <button
              type="button"
              className="cc-win-btn"
              data-testid="popout-scope-btn"
              title="Oscilloscope 새 창으로 분리"
              onClick={onPopOutScope}
            >
              ↗ 새 창으로 분리
            </button>
          )}
          {onToggleSplitWatch && (
            <button
              type="button"
              className={`cc-win-btn ${showSplitWatch ? 'is-active' : ''} ${!scopeUnlocked ? 'is-locked' : ''}`}
              data-testid="bottom-panel-split-watch-btn"
              disabled={!scopeUnlocked}
              title={
                scopeUnlocked
                  ? 'Oscilloscope + Watch & MMIO 좌·우 분할'
                  : '스테이지 1-3부터 해금됩니다'
              }
              onClick={onToggleSplitWatch}
            >
              ◫ Split Watch
            </button>
          )}
          {onToggleMaximize && (
            <button
              type="button"
              className="cc-win-btn"
              data-testid="bottom-panel-maximize-btn"
              aria-label={isMaximized ? 'Restore Bottom Panel' : 'Maximize Bottom Panel'}
              title={isMaximized ? '원래 크기로 복원' : '하단 패널 최대화'}
              onClick={onToggleMaximize}
            >
              {isMaximized ? '❐' : '□'}
            </button>
          )}
          <button
            type="button"
            className="cc-win-btn"
            data-testid="bottom-panel-close-btn"
            aria-label="Close Diagnostics Drawer"
            title="하단 패널 닫기"
            onClick={onClose}
          >
            ×
          </button>
        </div>
      </header>

      <div className="cc-diag-body">
        {showSplitWatch ? (
          <div
            ref={splitContainerRef}
            className="cc-bottom-split-container"
            data-testid="bottom-panel-split-container"
          >
            <div
              className="cc-bottom-split-pane"
              data-testid="bottom-panel-split-left"
              style={{ width: `${Math.round(splitRatio * 1000) / 10}%` }}
            >
              {renderedScopeSlot}
            </div>
            <ResizeSash
              orientation="vertical"
              ariaLabel="Resize Oscilloscope and Watch split"
              testId="bottom-panel-split-sash"
              onDrag={commitSplitDrag}
              onDoubleClick={() => onChangeSplitRatio?.(0.5, true)}
            />
            <div
              className="cc-bottom-split-pane cc-bottom-split-right"
              data-testid="bottom-panel-split-right"
            >
              {watchPanelSlot}
            </div>
          </div>
        ) : (
          <>
            {activeTab === 'scope' && scopeUnlocked && renderedScopeSlot}

            {activeTab === 'diag' && (
          <div className="cc-diag-card-list">
            {diagnostics.length === 0 ? (
              <div className="cc-diag-empty">빌드 오류가 없습니다.</div>
            ) : (
              diagnostics.map((diag, idx) => {
                const locText =
                  diag.file && diag.line
                    ? `${diag.file}:${diag.line}${diag.column ? `:${diag.column}` : ''}`
                    : diag.file ?? 'linker';
                return (
                  <div
                    key={`${diag.stage}-${locText}-${idx}`}
                    className="cc-diag-card"
                    data-testid={`diagnostic-card-${idx}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectDiagnostic(diag)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectDiagnostic(diag);
                      }
                    }}
                  >
                    <div className="cc-diag-card-head">
                      <span className={`cc-stage-badge is-${diag.stage}`}>{diag.stageLabel}</span>
                      <span className="cc-diag-loc">{locText}</span>
                      <button
                        type="button"
                        className="cc-diag-manual cc-diag-manual-link"
                        data-testid={`diagnostic-manual-link-${idx}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenManualSection?.(diag.manualSectionId);
                        }}
                      >
                        Datasheet: {diag.manualSectionId}
                      </button>
                    </div>
                    <div className="cc-diag-msg">
                      <InlineConceptText text={diag.message} />
                    </div>
                    <div className="cc-diag-explain">
                      <InlineConceptText text={diag.explanation} />
                    </div>
                    {diag.quickFix && onApplyQuickFix && (
                      <div className="cc-diag-actions">
                        <button
                          type="button"
                          className="cc-diag-quickfix-btn"
                          data-testid={`diagnostic-quickfix-${idx}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onApplyQuickFix(diag.quickFix!);
                          }}
                        >
                          <WorkbenchIcon name="bolt" size={13} />
                          <span>Quick Fix: {diag.quickFix.label}</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {activeTab === 'raw' && (
          <pre className="cc-diag-pre" data-testid="diagnostics-raw-log">
            {rawLog || '(로그 없음)'}
          </pre>
        )}

        {activeTab === 'preprocessed' && (
          <pre className="cc-diag-pre" data-testid="preprocessed-preview">
            {preprocessedSource ?? '(성공한 빌드의 .i 전처리 결과가 여기에 표시됩니다)'}
          </pre>
        )}

        {activeTab === 'watch' && watchPanelSlot}

        {activeTab === 'uart0' && uartMonitorUnlocked && (
          <div className="cc-uart-monitor" data-testid="uart-serial-monitor">
            <div className="cc-uart-toolbar">
              <span>UART0 Serial Console (10 MHz TX)</span>
              {onClearUartLog && (
                <button
                  type="button"
                  className="cc-win-btn"
                  data-testid="uart-clear-btn"
                  onClick={onClearUartLog}
                >
                  Clear
                </button>
              )}
            </div>
            <pre className="cc-diag-pre" data-testid="uart-serial-output">
              {uartLog || '(시리얼 출력 대기 중...)'}
            </pre>
          </div>
        )}

        {activeTab === 'canfd' && canMonitorUnlocked && (
          <div className="cc-canfd-monitor" data-testid="canfd-monitor">
            <div className="cc-canfd-toolbar">
              <span>CAN-FD / E2E Monitor (500 kbps / 2 Mbps BRS)</span>
              {vehicleCanState?.e2eTimedOutIds && vehicleCanState.e2eTimedOutIds.length > 0 && (
                <span className="cc-can-flag is-e2e-fail" data-testid="canfd-timeout-banner">
                  TIMEOUT (
                  {vehicleCanState.e2eTimedOutIds.map(formatCanIdHex).join(', ')}
                  )
                </span>
              )}
              {onClearCanFrames && (
                <button
                  type="button"
                  className="cc-win-btn"
                  data-testid="canfd-clear-btn"
                  onClick={onClearCanFrames}
                >
                  Clear
                </button>
              )}
            </div>
            {canFrames.length === 0 ? (
              <div className="cc-diag-empty">(CAN-FD 프레임 대기 중...)</div>
            ) : (
              <div className="cc-canfd-table-wrap">
                <table className="cc-canfd-table" data-testid="canfd-frame-table">
                  <thead>
                    <tr>
                      <th>Time (ms)</th>
                      <th>Dir</th>
                      <th>CAN ID</th>
                      <th>DLC</th>
                      <th>Flags</th>
                      <th>E2E (CRC / AC)</th>
                      <th>Raw Hex Payload</th>
                    </tr>
                  </thead>
                  <tbody>
                    {canFrames.map((frame) => (
                      <tr key={frame.seq}>
                        <td>{frame.timestampMs.toFixed(2)}</td>
                        <td>
                          <span className={`cc-can-dir ${frame.direction === 'TX' ? 'is-tx' : 'is-rx'}`}>
                            {frame.direction}
                          </span>
                        </td>
                        <td>{formatCanIdHex(frame.id)}</td>
                        <td>{`${frame.dlc} (${frame.byteLength}B)`}</td>
                        <td>
                          {frame.fdf ? (
                            <>
                              <span className="cc-can-flag">FDF</span>
                              {frame.brs && <span className="cc-can-flag">BRS</span>}
                            </>
                          ) : (
                            <span className="cc-can-flag">CAN 2.0</span>
                          )}
                        </td>
                        <td>
                          {frame.e2e ? (
                            <>
                              <span className={`cc-can-flag ${frame.e2e.crcOk ? 'is-e2e-ok' : 'is-e2e-fail'}`}>
                                {frame.e2e.crcOk ? 'CRC OK' : 'CRC FAIL'}
                              </span>
                              <span
                                className={`cc-can-flag ${
                                  frame.e2e.deltaAc !== null && frame.e2e.deltaAc !== 1 ? 'is-e2e-warn' : ''
                                }`}
                              >
                                {`AC ${frame.e2e.aliveCounter} (Δ=${frame.e2e.deltaAc === null ? '—' : frame.e2e.deltaAc})`}
                              </span>
                              {frame.e2e.timedOut && (
                                <span className="cc-can-flag is-e2e-fail">TIMEOUT</span>
                              )}
                            </>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="cc-can-hex">{frame.payloadHex || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === 'plc-v2g' && plcV2gAnalyzerUnlocked && (
          <div className="cc-canfd-monitor" data-testid="plc-v2g-analyzer">
            <div className="cc-canfd-toolbar">
              <span>PLC / V2G Packet Analyzer (HomePlug GreenPHY L2 / ISO 15118)</span>
              {onClearPlcFrames && (
                <button
                  type="button"
                  className="cc-win-btn"
                  data-testid="plc-v2g-clear-btn"
                  onClick={onClearPlcFrames}
                >
                  Clear
                </button>
              )}
            </div>
            {plcFrames.length === 0 ? (
              <div className="cc-diag-empty">(PLC / V2G 패킷 대기 중...)</div>
            ) : (
              <div className="cc-canfd-table-wrap">
                <table className="cc-canfd-table" data-testid="plc-v2g-frame-table">
                  <thead>
                    <tr>
                      <th>Time (ms)</th>
                      <th>Dir</th>
                      <th>EtherType</th>
                      <th>Length</th>
                      <th>Summary</th>
                      <th>Raw Hex</th>
                    </tr>
                  </thead>
                  <tbody>
                    {plcFrames.map((frame) => (
                      <tr key={frame.seq}>
                        <td>{frame.timestampMs.toFixed(2)}</td>
                        <td>
                          <span className={`cc-can-dir ${frame.direction === 'TX' ? 'is-tx' : 'is-rx'}`}>
                            {frame.direction}
                          </span>
                        </td>
                        <td>{formatEtherTypeHex(frame.etherType)}</td>
                        <td>{`${frame.length}B`}</td>
                        <td>{frame.summary ?? '—'}</td>
                        <td className="cc-can-hex">{frame.payloadHex || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
          </>
        )}
      </div>
    </section>
  );
}
