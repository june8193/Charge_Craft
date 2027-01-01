import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import type { BuildDiagnostic, DiagnosticQuickFix } from '../../core/build/DiagnosticsParser';
import type { BottomPanelTab } from '../../core/persistence/DockedWorkbenchLayout';
import type { CanFrameLogEntry, PlcFrameLogEntry } from '../../core/simulation/SimulationSession';
import type { VehicleCanBusState } from '../../core/simulation/VehicleCanBusModel';
import { InlineConceptText } from './InlineConceptText';
import { ResizeSash } from './ResizeSash';
import { WorkbenchIcon } from './WorkbenchIcons';

export type DrawerTab = BottomPanelTab;

interface DrawerTabItem {
  id: DrawerTab;
  label: string;
  testId?: string;
  locked: boolean;
  lockReason?: string;
}

function scrollTabIntoView(el: HTMLButtonElement | null | undefined): void {
  el?.scrollIntoView?.({
    block: 'nearest',
    inline: 'nearest',
  });
}

function formatCanIdHex(id: number): string {
  return `0x${id.toString(16).toUpperCase().padStart(3, '0')}`;
}

function formatEtherTypeHex(etherType: number): string {
  return `0x${(etherType & 0xffff).toString(16).toUpperCase().padStart(4, '0')}`;
}

const CANFD_TABLE_COLUMNS = [
  'Time (ms)',
  'Dir',
  'CAN ID',
  'DLC',
  'Flags',
  'E2E (CRC / AC)',
  'Raw Hex Payload',
] as const;

const PLC_V2G_TABLE_COLUMNS = [
  'Time (ms)',
  'Dir',
  'EtherType',
  'Length',
  'Summary',
  'Raw Hex',
] as const;

const DEFERRED_DIAG_CARD_START_INDEX = 10;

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
  const tabRefs = useRef<Partial<Record<DrawerTab, HTMLButtonElement | null>>>({});
  const idPrefix = useId();
  const [focusedTab, setFocusedTab] = useState<DrawerTab | null>(null);

  const lockedByTab: Record<DrawerTab, boolean> = {
    scope: !scopeUnlocked,
    diag: false,
    raw: false,
    preprocessed: false,
    watch: false,
    uart0: !uartMonitorUnlocked,
    canfd: !canMonitorUnlocked,
    'plc-v2g': !plcV2gAnalyzerUnlocked,
  };
  const resolvedActiveTab: DrawerTab = lockedByTab[activeTab] ? 'diag' : activeTab;

  useEffect(() => {
    if (!isOpen) {
      setFocusedTab(null);
      return;
    }
    scrollTabIntoView(tabRefs.current[resolvedActiveTab]);
  }, [isOpen, resolvedActiveTab]);

  if (!isOpen) {
    return null;
  }

  const tabs: readonly DrawerTabItem[] = [
    {
      id: 'scope',
      label: 'Oscilloscope',
      testId: 'drawer-tab-scope',
      locked: lockedByTab.scope,
      lockReason: '스테이지 1-3부터 해금됩니다',
    },
    {
      id: 'diag',
      label: `Auto-Error / Diag (${diagnostics.length})`,
      locked: lockedByTab.diag,
    },
    {
      id: 'raw',
      label: 'Raw Log',
      locked: lockedByTab.raw,
    },
    {
      id: 'preprocessed',
      label: '.i Preview',
      locked: lockedByTab.preprocessed,
    },
    {
      id: 'watch',
      label: 'Watch & MMIO',
      testId: 'drawer-tab-watch',
      locked: lockedByTab.watch,
    },
    {
      id: 'uart0',
      label: 'UART0',
      testId: 'drawer-tab-uart0',
      locked: lockedByTab.uart0,
      lockReason: '스테이지 1-4 클리어 시 해금됩니다',
    },
    {
      id: 'canfd',
      label: 'CAN-FD / E2E',
      testId: 'drawer-tab-canfd',
      locked: lockedByTab.canfd,
      lockReason: '스테이지 4-1부터 해금됩니다',
    },
    {
      id: 'plc-v2g',
      label: 'PLC / V2G',
      testId: 'drawer-tab-plc-v2g',
      locked: lockedByTab['plc-v2g'],
      lockReason: '스테이지 6-1부터 해금됩니다',
    },
  ];

  const getTabElementId = (tabId: DrawerTab) => `${idPrefix}-tab-${tabId}`;
  const getLockDescId = (tabId: DrawerTab) => `${idPrefix}-lock-${tabId}`;
  const rovingTabId: DrawerTab = focusedTab ?? resolvedActiveTab;
  const focusedTabItem = focusedTab ? tabs.find((tab) => tab.id === focusedTab) : undefined;
  const activeLockedHint = focusedTabItem?.locked ? focusedTabItem.lockReason ?? null : null;

  const handleTabKeyDown = (
    event: ReactKeyboardEvent<HTMLButtonElement>,
    index: number,
    tab: DrawerTabItem,
  ) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') {
      nextIndex = (index + 1) % tabs.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (index - 1 + tabs.length) % tabs.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = tabs.length - 1;
    } else if (tab.locked && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      setFocusedTab(tab.id);
      return;
    }

    if (nextIndex === null) {
      return;
    }

    event.preventDefault();
    const nextTab = tabs[nextIndex];
    setFocusedTab(nextTab.id);
    const nextEl = tabRefs.current[nextTab.id];
    nextEl?.focus();
    scrollTabIntoView(nextEl);
    if (!nextTab.locked) {
      onSelectTab(nextTab.id);
    }
  };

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
        <div
          className="cc-diag-tab-list"
          role="tablist"
          aria-label="Build Diagnostics Tabs"
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
              setFocusedTab(null);
            }
          }}
        >
          {tabs.map((tab, index) => {
            const isSelected = !tab.locked && resolvedActiveTab === tab.id;
            const isRoving = tab.id === rovingTabId;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[tab.id] = el;
                }}
                id={getTabElementId(tab.id)}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-disabled={tab.locked ? 'true' : undefined}
                aria-describedby={tab.locked ? getLockDescId(tab.id) : undefined}
                tabIndex={isRoving ? 0 : -1}
                className={`cc-diag-tab ${isSelected ? 'is-active' : ''}`}
                data-testid={tab.testId}
                title={tab.locked ? tab.lockReason : undefined}
                onFocus={() => setFocusedTab(tab.id)}
                onKeyDown={(event) => handleTabKeyDown(event, index, tab)}
                onClick={(event) => {
                  setFocusedTab(tab.id);
                  if (tab.locked) {
                    event.preventDefault();
                    return;
                  }
                  onSelectTab(tab.id);
                }}
              >
                {tab.locked && <WorkbenchIcon name="lock" size={12} />}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
        <div className="cc-diag-header-actions">
          {scopeUnlocked && (resolvedActiveTab === 'scope' || showSplitWatch) && onPopOutScope && (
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

      {tabs
        .filter((tab) => tab.locked && tab.lockReason)
        .map((tab) => (
          <span key={tab.id} id={getLockDescId(tab.id)} className="cc-sr-only">
            {tab.lockReason}
          </span>
        ))}

      {activeLockedHint && (
        <div className="cc-diag-locked-hint" role="status" data-testid="drawer-locked-hint">
          <WorkbenchIcon name="lock" size={11} />
          <span>{activeLockedHint}</span>
        </div>
      )}

      <div
        className="cc-diag-body"
        role="tabpanel"
        aria-labelledby={getTabElementId(resolvedActiveTab)}
        tabIndex={0}
      >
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
            {resolvedActiveTab === 'scope' && scopeUnlocked && renderedScopeSlot}

            {resolvedActiveTab === 'diag' && (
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
                  <article
                    key={`${diag.stage}-${locText}-${idx}`}
                    className={
                      idx >= DEFERRED_DIAG_CARD_START_INDEX
                        ? 'cc-diag-card cc-offscreen-deferred'
                        : 'cc-diag-card'
                    }
                    data-testid={`diagnostic-card-${idx}`}
                    onClick={(event) => {
                      if (
                        (event.target as HTMLElement | null)?.closest(
                          'button, a, input, select, textarea',
                        )
                      ) {
                        return;
                      }
                      onSelectDiagnostic(diag);
                    }}
                  >
                    <div className="cc-diag-card-head">
                      <button
                        type="button"
                        className="cc-diag-card-trigger"
                        data-testid={`diagnostic-card-jump-${idx}`}
                        onClick={() => onSelectDiagnostic(diag)}
                      >
                        <span className={`cc-stage-badge is-${diag.stage}`}>{diag.stageLabel}</span>
                        <span className="cc-diag-loc">{locText}</span>
                      </button>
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
                  </article>
                );
              })
            )}
          </div>
        )}

        {resolvedActiveTab === 'raw' && (
          <pre className="cc-diag-pre" data-testid="diagnostics-raw-log">
            {rawLog || '(로그 없음)'}
          </pre>
        )}

        {resolvedActiveTab === 'preprocessed' && (
          <pre className="cc-diag-pre" data-testid="preprocessed-preview">
            {preprocessedSource ?? '(성공한 빌드의 .i 전처리 결과가 여기에 표시됩니다)'}
          </pre>
        )}

        {resolvedActiveTab === 'watch' && watchPanelSlot}

        {resolvedActiveTab === 'uart0' && uartMonitorUnlocked && (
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

        {resolvedActiveTab === 'canfd' && canMonitorUnlocked && (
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
              <div
                className="cc-table-wrap cc-canfd-table-wrap"
                tabIndex={0}
                role="region"
                aria-labelledby={`${idPrefix}-canfd-caption`}
              >
                <table className="cc-canfd-table cc-responsive-table" data-testid="canfd-frame-table">
                  <caption id={`${idPrefix}-canfd-caption`} className="cc-sr-only">
                    CAN-FD / E2E 프레임 로그
                  </caption>
                  <thead>
                    <tr>
                      {CANFD_TABLE_COLUMNS.map((label) => (
                        <th key={label} scope="col">
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {canFrames.map((frame) => (
                      <tr key={frame.seq}>
                        <td data-label={CANFD_TABLE_COLUMNS[0]}>{frame.timestampMs.toFixed(2)}</td>
                        <td data-label={CANFD_TABLE_COLUMNS[1]}>
                          <span className={`cc-can-dir ${frame.direction === 'TX' ? 'is-tx' : 'is-rx'}`}>
                            {frame.direction}
                          </span>
                        </td>
                        <td data-label={CANFD_TABLE_COLUMNS[2]}>{formatCanIdHex(frame.id)}</td>
                        <td data-label={CANFD_TABLE_COLUMNS[3]}>{`${frame.dlc} (${frame.byteLength}B)`}</td>
                        <td data-label={CANFD_TABLE_COLUMNS[4]}>
                          {frame.fdf ? (
                            <>
                              <span className="cc-can-flag">FDF</span>
                              {frame.brs && <span className="cc-can-flag">BRS</span>}
                            </>
                          ) : (
                            <span className="cc-can-flag">CAN 2.0</span>
                          )}
                        </td>
                        <td data-label={CANFD_TABLE_COLUMNS[5]}>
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
                        <td data-label={CANFD_TABLE_COLUMNS[6]} className="cc-can-hex">
                          {frame.payloadHex || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {resolvedActiveTab === 'plc-v2g' && plcV2gAnalyzerUnlocked && (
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
              <div
                className="cc-table-wrap cc-canfd-table-wrap"
                tabIndex={0}
                role="region"
                aria-labelledby={`${idPrefix}-plc-v2g-caption`}
              >
                <table className="cc-canfd-table cc-responsive-table" data-testid="plc-v2g-frame-table">
                  <caption id={`${idPrefix}-plc-v2g-caption`} className="cc-sr-only">
                    PLC / V2G 패킷 로그
                  </caption>
                  <thead>
                    <tr>
                      {PLC_V2G_TABLE_COLUMNS.map((label) => (
                        <th key={label} scope="col">
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {plcFrames.map((frame) => (
                      <tr key={frame.seq}>
                        <td data-label={PLC_V2G_TABLE_COLUMNS[0]}>{frame.timestampMs.toFixed(2)}</td>
                        <td data-label={PLC_V2G_TABLE_COLUMNS[1]}>
                          <span className={`cc-can-dir ${frame.direction === 'TX' ? 'is-tx' : 'is-rx'}`}>
                            {frame.direction}
                          </span>
                        </td>
                        <td data-label={PLC_V2G_TABLE_COLUMNS[2]}>{formatEtherTypeHex(frame.etherType)}</td>
                        <td data-label={PLC_V2G_TABLE_COLUMNS[3]}>{`${frame.length}B`}</td>
                        <td data-label={PLC_V2G_TABLE_COLUMNS[4]}>{frame.summary ?? '—'}</td>
                        <td data-label={PLC_V2G_TABLE_COLUMNS[5]} className="cc-can-hex">
                          {frame.payloadHex || '—'}
                        </td>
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
