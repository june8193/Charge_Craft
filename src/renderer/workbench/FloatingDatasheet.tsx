import { useMemo, useState } from 'react';
import type {
  CurriculumRegistry,
  ManualSection,
  ManualTabId,
} from '../../core/curriculum/CurriculumRegistry';
import type { FloatingWindowState } from '../../core/persistence/WorkspacePersistence';
import {
  extractBitfieldValue,
  formatHex32,
  isBitfieldActive,
} from '../../core/simulation/MmioBitfields';
import { useWindowDrag } from './useWindowDrag';

interface FloatingDatasheetProps {
  registry: CurriculumRegistry;
  windowState: FloatingWindowState;
  peekActive: boolean;
  activeStageId?: string;
  activeTab: ManualTabId;
  activeSectionId: string;
  liveRegisters?: Record<string, number>;
  onSelectTab: (tabId: ManualTabId) => void;
  onSelectSection: (sectionId: string) => void;
  onMoveWindow: (nextX: number, nextY: number) => void;
  onClose: () => void;
  onFocusWindow: () => void;
}

function SectionDetailView({
  section,
  liveRegisters,
}: {
  section: ManualSection;
  liveRegisters?: Record<string, number>;
}) {
  if (!section.unlocked) {
    return (
      <div className="cc-ds-locked-panel">
        <h4>{section.title}</h4>
        <p>{section.summary}</p>
        <div className="cc-ds-locked-badge">해금 조건: {section.unlockMilestone ?? '추후 마일스톤'}</div>
      </div>
    );
  }

  return (
    <article className="cc-ds-article">
      <h4 className="cc-ds-sec-title">{section.title}</h4>
      <p className="cc-ds-sec-summary">{section.summary}</p>
      {section.paragraphs.map((text, idx) => (
        <p key={idx} className="cc-ds-paragraph">
          {text}
        </p>
      ))}

      {section.codeExamples?.map((example) => (
        <div key={example.label} className="cc-ds-code-block">
          <div className="cc-ds-code-label">{example.label}</div>
          <pre className="cc-ds-pre">{example.code}</pre>
        </div>
      ))}

      {section.memoryMap && (
        <div className="cc-ds-table-wrap">
          <table className="cc-ds-table">
            <thead>
              <tr>
                <th>Base</th>
                <th>End</th>
                <th>Region</th>
                <th>Size</th>
                <th>Attr</th>
                <th>Description</th>
              </tr>
            </thead>
            <tbody>
              {section.memoryMap.map((region) => (
                <tr key={region.baseAddress}>
                  <td className="cc-mono">{region.baseAddress}</td>
                  <td className="cc-mono">{region.endAddress}</td>
                  <td>{region.name}</td>
                  <td>{region.size}</td>
                  <td className="cc-mono">{region.permissions}</td>
                  <td>{region.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {section.registers?.map((reg) => {
        const liveVal = liveRegisters?.[reg.address];
        const hasLive = liveVal !== undefined;
        return (
          <section key={reg.name} className="cc-ds-reg-card">
            <header className="cc-ds-reg-head">
              <span className="cc-ds-reg-name">{reg.name}</span>
              <span className="cc-mono">{reg.address} ({reg.offset})</span>
              <span className="cc-ds-attr">{reg.access}</span>
              <span className="cc-mono">Reset: {reg.resetValue}</span>
              {hasLive && (
                <span className="cc-mono cc-ds-live-val" data-testid={`ds-live-${reg.name}`}>
                  Live: {formatHex32(liveVal)}
                </span>
              )}
            </header>
            <p className="cc-ds-reg-summary">{reg.summary}</p>
            <table className="cc-ds-table">
              <thead>
                <tr>
                  <th>Bits (31..0)</th>
                  <th>Field</th>
                  <th>Access</th>
                  <th>Reset</th>
                  {hasLive && <th>Live</th>}
                  <th>Description</th>
                </tr>
              </thead>
              <tbody>
                {reg.bitfields.map((bf) => {
                  const bfLive = hasLive ? extractBitfieldValue(liveVal, bf.bits) : null;
                  const isActive = bfLive !== null && isBitfieldActive(bfLive, bf.resetValue);
                  return (
                    <tr
                      key={`${reg.name}-${bf.bits}`}
                      className={isActive ? 'is-bitfield-active' : undefined}
                      data-bitfield-active={hasLive ? String(isActive) : undefined}
                    >
                      <td className="cc-mono">{bf.bits}</td>
                      <td className="cc-mono">{bf.name}</td>
                      <td className="cc-mono">{bf.access}</td>
                      <td className="cc-mono">{bf.resetValue}</td>
                      {hasLive && <td className="cc-mono">{bfLive}</td>}
                      <td>{bf.description}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        );
      })}
    </article>
  );
}

export function FloatingDatasheet({
  registry,
  windowState,
  peekActive,
  activeStageId,
  activeTab,
  activeSectionId,
  liveRegisters,
  onSelectTab,
  onSelectSection,
  onMoveWindow,
  onClose,
  onFocusWindow,
}: FloatingDatasheetProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const drag = useWindowDrag(windowState.x, windowState.y, onMoveWindow, onFocusWindow);

  const tabs = registry.getManualTabs();
  const isSearching = searchQuery.trim().length > 0;

  const tocSections = useMemo(() => {
    if (isSearching) {
      return registry.searchManualSections(searchQuery, activeStageId);
    }
    return registry.getManualSectionsByTab(activeTab, activeStageId);
  }, [activeStageId, activeTab, isSearching, registry, searchQuery]);

  if (!windowState.isOpen || windowState.isMinimized) {
    return null;
  }

  const activeSection =
    registry.getManualSection(activeSectionId, activeStageId) ??
    tocSections.find((s) => s.unlocked) ??
    tocSections[0];

  return (
    <section
      className={`cc-floating-window cc-floating-datasheet ${peekActive ? 'is-peek' : ''}`}
      data-testid="floating-datasheet"
      data-peek={String(peekActive)}
      style={{
        left: `${windowState.x}px`,
        top: `${windowState.y}px`,
        width: `${windowState.width}px`,
        height: `${windowState.height}px`,
        zIndex: windowState.zIndex,
      }}
      onPointerDown={onFocusWindow}
      aria-label="Reference Manual Datasheet"
    >
      <header
        className="cc-window-titlebar"
        onPointerDown={drag.handlePointerDown}
        onPointerMove={drag.handlePointerMove}
        onPointerUp={drag.handlePointerUp}
      >
        <div className="cc-window-title">Reference Manual (Datasheet)</div>
        <div className="cc-window-actions">
          <button
            type="button"
            className="cc-win-btn"
            aria-label="Close Datasheet"
            onClick={onClose}
          >
            ×
          </button>
        </div>
      </header>

      <div className="cc-ds-toolbar">
        <div className="cc-ds-tabs" role="tablist" aria-label="Reference Manual Tabs">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              className={`cc-ds-tab ${activeTab === tab.id ? 'is-active' : ''}`}
              onClick={() => {
                setSearchQuery('');
                onSelectTab(tab.id);
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <input
          type="search"
          className="cc-ds-search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="키워드·레지스터 검색 (예: BSRR, DIR, volatile)"
          aria-label="Search Reference Manual"
        />
      </div>

      <div className="cc-ds-body">
        <aside className="cc-ds-toc" aria-label="Manual Table of Contents">
          {tocSections.length === 0 ? (
            <div className="cc-ds-empty">해금된 섹션에서 일치하는 항목이 없습니다.</div>
          ) : (
            tocSections.map((sec) => (
              <button
                key={sec.id}
                type="button"
                className={`cc-ds-toc-item ${activeSection?.id === sec.id ? 'is-active' : ''} ${
                  !sec.unlocked ? 'is-locked' : ''
                }`}
                disabled={!sec.unlocked}
                title={!sec.unlocked ? `${sec.unlockMilestone ?? '추후'} 해금` : sec.title}
                onClick={() => {
                  if (isSearching && sec.tabId !== activeTab) {
                    onSelectTab(sec.tabId);
                  }
                  onSelectSection(sec.id);
                }}
              >
                {sec.title}
              </button>
            ))
          )}
        </aside>

        <div className="cc-ds-content">
          {activeSection ? (
            <SectionDetailView section={activeSection} liveRegisters={liveRegisters} />
          ) : (
            <div className="cc-ds-empty">섹션을 선택하세요.</div>
          )}
        </div>
      </div>
    </section>
  );
}
