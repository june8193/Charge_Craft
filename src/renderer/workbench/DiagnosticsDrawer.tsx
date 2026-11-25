import type { ReactNode } from 'react';
import type { BuildDiagnostic, DiagnosticQuickFix } from '../../core/build/DiagnosticsParser';
import { InlineConceptText } from './InlineConceptText';

export type DrawerTab = 'diag' | 'raw' | 'preprocessed' | 'watch' | 'uart0';

interface DiagnosticsDrawerProps {
  isOpen: boolean;
  activeTab: DrawerTab;
  diagnostics: readonly BuildDiagnostic[];
  rawLog: string;
  preprocessedSource: string | null;
  watchPanelSlot?: ReactNode;
  uartMonitorUnlocked?: boolean;
  uartLog?: string;
  onClearUartLog?: () => void;
  onSelectTab: (tab: DrawerTab) => void;
  onClose: () => void;
  onSelectDiagnostic: (diagnostic: BuildDiagnostic) => void;
  onApplyQuickFix?: (quickFix: DiagnosticQuickFix) => void;
  onOpenManualSection?: (manualSectionId: string) => void;
}

export function DiagnosticsDrawer({
  isOpen,
  activeTab,
  diagnostics,
  rawLog,
  preprocessedSource,
  watchPanelSlot,
  uartMonitorUnlocked = false,
  uartLog = '',
  onClearUartLog,
  onSelectTab,
  onClose,
  onSelectDiagnostic,
  onApplyQuickFix,
  onOpenManualSection,
}: DiagnosticsDrawerProps) {
  if (!isOpen) {
    return null;
  }

  return (
    <section className="cc-diag-drawer" data-testid="diagnostics-drawer" aria-label="Build Diagnostics Drawer">
      <header className="cc-diag-tabs">
        <div className="cc-diag-tab-list">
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
              disabled
              title="스테이지 1-3 클리어 시 해금됩니다"
            >
              🔒 UART0
            </button>
          )}
        </div>
        <button
          type="button"
          className="cc-win-btn"
          aria-label="Close Diagnostics Drawer"
          onClick={onClose}
        >
          ×
        </button>
      </header>

      <div className="cc-diag-body">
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
                          ⚡ Quick Fix: {diag.quickFix.label}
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
      </div>
    </section>
  );
}
