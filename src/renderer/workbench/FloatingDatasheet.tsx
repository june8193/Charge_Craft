import { useMemo, useState } from 'react';
import type {
  ConceptFilterMode,
  CurriculumRegistry,
  ManualSection,
  ManualTabId,
  ResolvedConceptEntry,
} from '../../core/curriculum/CurriculumRegistry';
import type {
  FloatingWindowState,
  WindowBounds,
} from '../../core/persistence/WorkspacePersistence';
import {
  extractBitfieldValue,
  formatHex32,
  isBitfieldActive,
} from '../../core/simulation/MmioBitfields';
import { FloatingWindowFrame } from './FloatingWindowFrame';
import { InlineConceptText } from './InlineConceptText';

interface FloatingDatasheetProps {
  registry: CurriculumRegistry;
  windowState: FloatingWindowState;
  peekActive: boolean;
  activeStageId?: string;
  activeTab: ManualTabId;
  activeSectionId: string;
  conceptFilter?: ConceptFilterMode;
  activeConceptId?: string;
  liveRegisters?: Record<string, number>;
  onSelectTab: (tabId: ManualTabId) => void;
  onSelectSection: (sectionId: string) => void;
  onSelectConceptFilter?: (filter: ConceptFilterMode) => void;
  onSelectConcept?: (conceptId: string) => void;
  onMoveWindow: (nextX: number, nextY: number) => void;
  onResizeWindow: (nextBounds: WindowBounds) => void;
  onMinimize: () => void;
  onToggleMaximize: () => void;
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
      <p className="cc-ds-sec-summary">
        <InlineConceptText text={section.summary} />
      </p>
      {section.paragraphs.map((text, idx) => (
        <p key={idx} className="cc-ds-paragraph">
          <InlineConceptText text={text} />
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

function ConceptDetailView({
  concept,
  relatedSection,
  onOpenRelatedSection,
}: {
  concept: ResolvedConceptEntry;
  relatedSection?: ManualSection;
  onOpenRelatedSection: (section: ManualSection) => void;
}) {
  if (!concept.unlocked) {
    return (
      <div className="cc-ds-locked-panel">
        <h4>{concept.displayTitle}</h4>
        <p>{concept.shortSummary}</p>
        <div className="cc-ds-locked-badge">해금 조건: {concept.unlockMilestone}</div>
      </div>
    );
  }

  return (
    <article className="cc-ds-article cc-concept-card" data-testid="concept-detail-card">
      <div className="cc-concept-header">
        <h4 className="cc-ds-sec-title">{concept.title}</h4>
        <span className="cc-concept-category">{concept.category}</span>
      </div>

      <section className="cc-concept-section">
        <h5 className="cc-concept-label">한 줄 요약</h5>
        <p className="cc-ds-paragraph">{concept.shortSummary}</p>
      </section>

      <section className="cc-concept-section">
        <h5 className="cc-concept-label">쉬운 비유</h5>
        <p className="cc-ds-paragraph">{concept.analogy}</p>
      </section>

      <section className="cc-concept-section">
        <h5 className="cc-concept-label">Charge Craft에서는?</h5>
        <p className="cc-ds-paragraph">{concept.inGameContext}</p>
      </section>

      <section className="cc-concept-section">
        <h5 className="cc-concept-label">간단 예시</h5>
        <pre className="cc-ds-pre">{concept.example}</pre>
      </section>

      {relatedSection && (
        <div className="cc-concept-actions">
          <button
            type="button"
            className="cc-concept-deeplink-btn"
            disabled={!relatedSection.unlocked}
            title={
              relatedSection.unlocked
                ? `${relatedSection.title} 열기`
                : `${relatedSection.unlockMilestone ?? '추후'} 해금`
            }
            onClick={() => onOpenRelatedSection(relatedSection)}
          >
            관련 기술 문서 열기: {relatedSection.title} →
          </button>
        </div>
      )}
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
  conceptFilter: controlledConceptFilter,
  activeConceptId: controlledActiveConceptId,
  liveRegisters,
  onSelectTab,
  onSelectSection,
  onSelectConceptFilter,
  onSelectConcept,
  onMoveWindow,
  onResizeWindow,
  onMinimize,
  onToggleMaximize,
  onClose,
  onFocusWindow,
}: FloatingDatasheetProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [localConceptFilter, setLocalConceptFilter] = useState<ConceptFilterMode>('stage');
  const [localActiveConceptId, setLocalActiveConceptId] = useState<string>('concept-mmio');

  const conceptFilter = controlledConceptFilter ?? localConceptFilter;
  const setConceptFilter = onSelectConceptFilter ?? setLocalConceptFilter;
  const activeConceptId = controlledActiveConceptId ?? localActiveConceptId;
  const setActiveConceptId = onSelectConcept ?? setLocalActiveConceptId;

  const tabs = registry.getManualTabs();
  const isSearching = searchQuery.trim().length > 0;

  const searchResults = useMemo(() => {
    if (!isSearching) {
      return null;
    }
    return registry.searchManualAndConcepts(searchQuery, activeStageId);
  }, [activeStageId, isSearching, registry, searchQuery]);

  const tocSections = useMemo(() => {
    if (searchResults) {
      return searchResults.sections;
    }
    if (activeTab === 'concepts') {
      return [];
    }
    return registry.getManualSectionsByTab(activeTab, activeStageId);
  }, [activeStageId, activeTab, registry, searchResults]);

  const conceptEntries = useMemo(() => {
    if (searchResults) {
      return searchResults.concepts;
    }
    if (activeTab === 'concepts') {
      return registry.getConceptEntries(activeStageId, conceptFilter);
    }
    return [];
  }, [activeStageId, activeTab, conceptFilter, registry, searchResults]);

  const activeSection =
    registry.getManualSection(activeSectionId, activeStageId) ??
    tocSections.find((s) => s.unlocked) ??
    tocSections[0];

  const activeConcept =
    registry.getConceptEntry(activeConceptId, activeStageId) ??
    conceptEntries.find((c) => c.unlocked) ??
    conceptEntries[0];

  const relatedSection = activeConcept?.relatedManualSectionId
    ? registry.resolveManualSection(activeConcept.relatedManualSectionId, activeStageId)
    : undefined;

  const isTocEmpty = isSearching
    ? tocSections.length === 0 && conceptEntries.length === 0
    : activeTab === 'concepts'
      ? conceptEntries.length === 0
      : tocSections.length === 0;

  return (
    <FloatingWindowFrame
      windowState={windowState}
      title="Docs & Reference Manual"
      windowLabel="Docs & Help"
      testId="floating-datasheet"
      ariaLabel="Docs & Reference Manual"
      className="cc-floating-datasheet"
      peekActive={peekActive}
      onMoveWindow={onMoveWindow}
      onResizeWindow={onResizeWindow}
      onMinimize={onMinimize}
      onToggleMaximize={onToggleMaximize}
      onFocusWindow={onFocusWindow}
      extraTitlebarActions={
        <button
          type="button"
          className="cc-win-btn"
          aria-label="Close Docs & Help"
          title="닫기"
          onClick={onClose}
        >
          ×
        </button>
      }
    >

      <div className="cc-ds-toolbar">
        <div className="cc-ds-tabs" role="tablist" aria-label="Docs & Reference Manual Tabs">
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
          aria-label="Search Docs & Reference Manual"
        />
      </div>

      <div className="cc-ds-body">
        <aside className="cc-ds-toc" aria-label="Manual Table of Contents">
          {!isSearching && activeTab === 'concepts' && (
            <div className="cc-concept-filter-group" role="group" aria-label="Concept Filter">
              <button
                type="button"
                className={`cc-concept-filter-btn ${conceptFilter === 'stage' ? 'is-active' : ''}`}
                onClick={() => setConceptFilter('stage')}
              >
                현재 스테이지 핵심
              </button>
              <button
                type="button"
                className={`cc-concept-filter-btn ${conceptFilter === 'all' ? 'is-active' : ''}`}
                onClick={() => setConceptFilter('all')}
              >
                전체
              </button>
            </div>
          )}

          {isTocEmpty ? (
            <div className="cc-ds-empty">해금된 섹션에서 일치하는 항목이 없습니다.</div>
          ) : (
            <>
              {tocSections.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  className={`cc-ds-toc-item ${
                    activeTab !== 'concepts' && activeSection?.id === sec.id ? 'is-active' : ''
                  } ${!sec.unlocked ? 'is-locked' : ''}`}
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
              ))}
              {conceptEntries.map((concept) => (
                <button
                  key={concept.id}
                  type="button"
                  className={`cc-ds-toc-item ${
                    activeTab === 'concepts' && activeConcept?.id === concept.id ? 'is-active' : ''
                  } ${!concept.unlocked ? 'is-locked' : ''}`}
                  disabled={!concept.unlocked}
                  title={!concept.unlocked ? concept.unlockMilestone : concept.title}
                  onClick={() => {
                    if (isSearching && activeTab !== 'concepts') {
                      onSelectTab('concepts');
                    }
                    setActiveConceptId(concept.id);
                  }}
                >
                  {concept.displayTitle}
                </button>
              ))}
            </>
          )}
        </aside>

        <div className="cc-ds-content">
          {activeTab === 'concepts' ? (
            activeConcept ? (
              <ConceptDetailView
                concept={activeConcept}
                relatedSection={relatedSection}
                onOpenRelatedSection={(sec) => {
                  setSearchQuery('');
                  onSelectTab(sec.tabId);
                  onSelectSection(sec.id);
                }}
              />
            ) : (
              <div className="cc-ds-empty">용어를 선택하세요.</div>
            )
          ) : activeSection ? (
            <SectionDetailView section={activeSection} liveRegisters={liveRegisters} />
          ) : (
            <div className="cc-ds-empty">섹션을 선택하세요.</div>
          )}
        </div>
      </div>
    </FloatingWindowFrame>
  );
}
