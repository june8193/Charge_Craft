import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  ConceptFilterMode,
  CurriculumRegistry,
  ManualSection,
  ManualTabId,
  ResolvedConceptEntry,
} from '../../core/curriculum/CurriculumRegistry';
import {
  extractBitfieldValue,
  formatHex32,
  isBitfieldActive,
} from '../../core/simulation/MmioBitfields';
import { InlineConceptText } from './InlineConceptText';
import {
  formatConceptEntryToMarkdown,
  formatManualSectionToMarkdown,
} from './docMarkdownFormatter';

function CopyDocButton({
  resetKey,
  getText,
}: {
  resetKey: string;
  getText: () => string;
}) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setCopied(false);
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [resetKey]);

  const handleCopy = async () => {
    const writeText = navigator.clipboard?.writeText;
    if (!writeText) {
      return;
    }
    try {
      await writeText.call(navigator.clipboard, getText());
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      setCopied(true);
      timerRef.current = setTimeout(() => {
        setCopied(false);
        timerRef.current = null;
      }, 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <button
      type="button"
      className={`cc-ds-copy-btn ${copied ? 'is-copied' : ''}`}
      data-testid="doc-copy-all-btn"
      title="문서 전체 내용을 Markdown 형식으로 클립보드에 복사합니다"
      onClick={() => void handleCopy()}
    >
      {copied ? '✓ 복사됨!' : '📋 전체 복사'}
    </button>
  );
}

const GPIO_INTERACTIVE_BITS = [
  { bit: 2, label: 'Bit 2 FAULT' },
  { bit: 1, label: 'Bit 1 STATUS' },
  { bit: 0, label: 'Bit 0 COIL' },
] as const;

function formatUnderscoreHex32(value: number): string {
  const hex = (value >>> 0).toString(16).toUpperCase().padStart(8, '0');
  return `0x${hex.slice(0, 4)}_${hex.slice(4)}`;
}

function buildGpioBitSnippet(regAddress: string, bitMask: number): string {
  const cAddress = regAddress.replace(/_/g, '');
  const activeBits = GPIO_INTERACTIVE_BITS
    .filter(({ bit }) => (bitMask & (1 << bit)) !== 0)
    .map(({ bit }) => `(1u << ${bit})`);

  if (activeBits.length === 0) {
    return `*(volatile uint32_t *)${cAddress} &= ~((1u << 2) | (1u << 1) | (1u << 0));`;
  }
  return `*(volatile uint32_t *)${cAddress} |= ${activeBits.join(' | ')};`;
}

function Gpio32BitDiagram({
  regName,
  regAddress,
}: {
  regName: 'DIR' | 'OUT';
  regAddress: string;
}) {
  const [bitMask, setBitMask] = useState(0);

  const toggleBit = (bit: number) => {
    setBitMask((prev) => prev ^ (1 << bit));
  };

  return (
    <div
      className="cc-ds-bit-diagram"
      data-testid={`gpio-bit-diagram-${regName}`}
    >
      <div className="cc-ds-bit-diagram-title">
        32-bit 시각 다이어그램 ({regName}) — Bit 0~2를 클릭해 0/1을 토글하세요
      </div>
      <div className="cc-ds-bit-bar" role="group" aria-label={`${regName} 32-bit diagram`}>
        <span className="cc-ds-bit-seg is-static is-wide">31:9 RESERVED</span>
        <span className="cc-ds-bit-seg is-static">8 AUX</span>
        <span className="cc-ds-bit-seg is-static">7:3 예비</span>
        {GPIO_INTERACTIVE_BITS.map(({ bit, label }) => {
          const isSet = (bitMask & (1 << bit)) !== 0;
          return (
            <button
              key={bit}
              type="button"
              aria-pressed={isSet}
              className={`cc-ds-bit-seg is-clickable ${isSet ? 'is-set' : ''}`}
              onClick={() => toggleBit(bit)}
            >
              <span>{label}</span>
              <span className="cc-ds-bit-val">{isSet ? '1' : '0'}</span>
            </button>
          );
        })}
      </div>
      <div className="cc-ds-bit-output">
        <span className="cc-mono cc-ds-bit-hex" data-testid={`gpio-bit-diagram-${regName}-hex`}>
          {formatUnderscoreHex32(bitMask)}
        </span>
        <code className="cc-ds-bit-code" data-testid={`gpio-bit-diagram-${regName}-code`}>
          {buildGpioBitSnippet(regAddress, bitMask)}
        </code>
      </div>
    </div>
  );
}

interface FloatingDatasheetProps {
  registry: CurriculumRegistry;
  activeStageId?: string;
  activeTab: ManualTabId;
  activeSectionId: string;
  conceptFilter?: ConceptFilterMode;
  activeConceptId?: string;
  onSelectTab: (tabId: ManualTabId) => void;
  onSelectSection: (sectionId: string) => void;
  onSelectConceptFilter?: (filter: ConceptFilterMode) => void;
  onSelectConcept?: (conceptId: string) => void;
}

export function SectionDetailView({
  section,
  liveRegisters,
}: {
  section: ManualSection;
  liveRegisters?: Record<string, number>;
}) {
  const [isGuideOpen, setIsGuideOpen] = useState(false);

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
      <div className="cc-ds-article-header">
        <h4 className="cc-ds-sec-title">{section.title}</h4>
        <CopyDocButton
          resetKey={section.id}
          getText={() => formatManualSectionToMarkdown(section)}
        />
      </div>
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

      {section.registers && section.registers.length > 0 && (
        <section className="cc-ds-reading-guide">
          <button
            type="button"
            className="cc-ds-reading-guide-toggle"
            aria-expanded={isGuideOpen}
            onClick={() => setIsGuideOpen((prev) => !prev)}
          >
            <span>📖 데이터시트 읽는 법</span>
            <span aria-hidden="true">{isGuideOpen ? '▴' : '▾'}</span>
          </button>
          {isGuideOpen && (
            <ul
              className="cc-ds-reading-guide-body"
              data-testid="datasheet-reading-guide-body"
            >
              <li>
                <strong>주소 + 오프셋 (`_` 제거 규칙):</strong> 베이스 주소에 오프셋을 더한 것이
                실제 메모리 주소입니다. C 코드 작성 시 가독성용 <code>_</code>를 제거해{' '}
                <code>0x40001000</code>처럼 씁니다.
              </li>
              <li>
                <strong>Access (접근 권한):</strong> <code>RW</code>(읽기/쓰기),{' '}
                <code>R</code>(읽기 전용), <code>W</code>(쓰기 전용),{' '}
                <code>R/W1C</code>(읽기 가능, <code>1</code>을 쓰면 클리어).
              </li>
              <li>
                <strong>Reset (초기값):</strong> MCU 리셋 직후 레지스터와 각 비트가 가지는 기본값입니다.
              </li>
              <li>
                <strong>Bits 31..0 (비트 번호):</strong> 32비트 중 왼쪽이 MSB(<code>31</code>),
                오른쪽이 LSB(<code>0</code>)이며, C에서는 <code>(1u &lt;&lt; n)</code>으로 해당 비트를
                지정합니다.
              </li>
            </ul>
          )}
        </section>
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
                  <th title="비트 위치 (31=MSB ~ 0=LSB). C에서는 (1u << n)으로 해당 비트를 지정합니다.">
                    Bits (31..0)
                  </th>
                  <th title="레지스터 내 비트필드 이름">Field</th>
                  <th title="접근 권한: RW(읽기/쓰기), R(읽기 전용), W(쓰기 전용), R/W1C(1을 써서 클리어)">
                    Access
                  </th>
                  <th title="MCU 리셋 직후 해당 비트의 기본값">Reset</th>
                  {hasLive && (
                    <th title="현재 시뮬레이션 실행 중 추출된 실시간 비트 값">Live</th>
                  )}
                  <th title="비트필드 기능 및 제어 설명">Description</th>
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
            {section.id === 'mcu-gpio' && (reg.name === 'DIR' || reg.name === 'OUT') && (
              <Gpio32BitDiagram regName={reg.name} regAddress={reg.address} />
            )}
          </section>
        );
      })}
    </article>
  );
}

export function ConceptDetailView({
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
        <div className="cc-concept-header-actions">
          <span className="cc-concept-category">{concept.category}</span>
          <CopyDocButton
            resetKey={concept.id}
            getText={() => formatConceptEntryToMarkdown(concept)}
          />
        </div>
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
  activeStageId,
  activeTab,
  activeSectionId,
  conceptFilter: controlledConceptFilter,
  activeConceptId: controlledActiveConceptId,
  onSelectTab,
  onSelectSection,
  onSelectConceptFilter,
  onSelectConcept,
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

  const isTocEmpty = isSearching
    ? tocSections.length === 0 && conceptEntries.length === 0
    : activeTab === 'concepts'
      ? conceptEntries.length === 0
      : tocSections.length === 0;

  const toolbarAndBody = (
    <>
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
      </div>
    </>
  );

  return (
    <section
      className="cc-docked-sidebar-pane cc-docked-docs"
      data-testid="docs-sidebar-pane"
      aria-label="Docs & Reference Manual"
    >
      <div className="cc-docked-sidebar-header">
        <span className="cc-docked-sidebar-title">DOCS &amp; HELP</span>
      </div>
      {toolbarAndBody}
    </section>
  );
}
