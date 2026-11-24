import type { ReactNode } from 'react';
import type { BuildDiagnostic } from '../../core/build/DiagnosticsParser';

export type DrawerTab = 'diag' | 'raw' | 'preprocessed' | 'watch';

interface DiagnosticsDrawerProps {
  isOpen: boolean;
  activeTab: DrawerTab;
  diagnostics: readonly BuildDiagnostic[];
  rawLog: string;
  preprocessedSource: string | null;
  watchPanelSlot?: ReactNode;
  onSelectTab: (tab: DrawerTab) => void;
  onClose: () => void;
  onSelectDiagnostic: (diagnostic: BuildDiagnostic) => void;
  onOpenManualSection?: (manualSectionId: string) => void;
}

export function DiagnosticsDrawer({
  isOpen,
  activeTab,
  diagnostics,
  rawLog,
  preprocessedSource,
  watchPanelSlot,
  onSelectTab,
  onClose,
  onSelectDiagnostic,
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
          <button
            type="button"
            className="cc-diag-tab is-locked"
            disabled
            title="M2(UART0 스테이지)에서 해금됩니다"
          >
            🔒 UART0
          </button>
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
                    <div className="cc-diag-msg">{diag.message}</div>
                    <div className="cc-diag-explain">{diag.explanation}</div>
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
      </div>
    </section>
  );
}
