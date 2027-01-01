import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type {
  ConceptFilterMode,
  CurriculumRegistry,
  ManualSection,
  ManualTabId,
  ResolvedConceptEntry,
} from '../../core/curriculum/CurriculumRegistry';
import { InlineConceptText } from './InlineConceptText';
import { WorkbenchIcon } from './WorkbenchIcons';
import {
  formatConceptEntryToMarkdown,
  formatManualSectionToMarkdown,
} from './docMarkdownFormatter';
import {
  MermaidDiagramView,
  MermaidZoomControls,
  type DiagramPan,
} from './MermaidDiagramView';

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
      {copied ? (
        <>
          <WorkbenchIcon name="check" size={13} />
          <span>복사됨!</span>
        </>
      ) : (
        <>
          <WorkbenchIcon name="copy" size={13} />
          <span>전체 복사</span>
        </>
      )}
    </button>
  );
}

type GpioDiagramRegName = 'DIR' | 'OUT' | 'IN' | 'BSRR';

interface GpioDiagramSegment {
  readonly bits: string;
  readonly label: string;
  readonly muted?: boolean;
  readonly wide?: boolean;
}

function getGpioDiagramSegments(regName: GpioDiagramRegName): readonly GpioDiagramSegment[] {
  if (regName === 'BSRR') {
    return [
      { bits: '31:16', label: '31:16 BR[15:0] (Bit Reset)', wide: true },
      { bits: '15:0', label: '15:0 BS[15:0] (Bit Set)', wide: true },
    ];
  }
  return [
    { bits: '31:16', label: '31:16 RESERVED', muted: true, wide: true },
    { bits: '15:3', label: `15:3 ${regName}[15:3]`, wide: true },
    { bits: '2', label: 'Bit 2' },
    { bits: '1', label: 'Bit 1' },
    { bits: '0', label: 'Bit 0' },
  ];
}

function Gpio32BitDiagram({ regName }: { regName: GpioDiagramRegName }) {
  const segments = getGpioDiagramSegments(regName);

  return (
    <div
      className="cc-ds-bit-diagram"
      data-testid={`gpio-bit-diagram-${regName}`}
    >
      <div className="cc-ds-bit-diagram-title">
        32-bit 비트 배치도 ({regName})
      </div>
      <div className="cc-ds-bit-bar" role="group" aria-label={`${regName} 32-bit diagram`}>
        {segments.map((seg) => (
          <span
            key={seg.bits}
            className={`cc-ds-bit-seg ${seg.muted ? 'is-static' : ''} ${seg.wide ? 'is-wide' : ''}`}
          >
            {seg.label}
          </span>
        ))}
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

function ManualMermaidBlock({ label, code }: { label: string; code: string }) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<DiagramPan>({ x: 0, y: 0 });

  const handleResetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  return (
    <div className="cc-ds-mermaid-block" data-testid="manual-mermaid-block">
      <div className="cc-ds-mermaid-header">
        <span className="cc-ds-code-label">{label}</span>
        <MermaidZoomControls
          zoom={zoom}
          onZoomChange={setZoom}
          onReset={handleResetView}
        />
      </div>
      <MermaidDiagramView
        code={code}
        zoom={zoom}
        pan={pan}
        onZoomChange={setZoom}
        onPanChange={setPan}
      />
    </div>
  );
}

const MEMORY_MAP_TABLE_COLUMNS = [
  'Base',
  'End',
  'Region',
  'Size',
  'Attr',
  'Description',
] as const;

const REGISTER_BITFIELD_COLUMNS = [
  {
    label: 'Bits (31..0)',
    title: '비트 위치 (31=MSB ~ 0=LSB). C에서는 (1u << n)으로 해당 비트를 지정합니다.',
  },
  {
    label: 'Field',
    title: '레지스터 내 비트필드 이름',
  },
  {
    label: 'Access',
    title: '접근 권한: RW(읽기/쓰기), R(읽기 전용), W(쓰기 전용), R/W1C(1을 써서 클리어)',
  },
  {
    label: 'Reset',
    title: 'MCU 리셋 직후 해당 비트의 기본값',
  },
  {
    label: 'Description',
    title: '비트필드 기능 및 제어 설명',
  },
] as const;

const DEFERRED_REGISTER_CARD_START_INDEX = 2;

function RegisterSpecCard({
  reg,
  sectionId,
  deferred,
}: {
  reg: NonNullable<ManualSection['registers']>[number];
  sectionId: string;
  deferred: boolean;
}) {
  const captionId = useId();
  return (
    <section
      className={deferred ? 'cc-ds-reg-card cc-offscreen-deferred' : 'cc-ds-reg-card'}
    >
      <header className="cc-ds-reg-head">
        <span className="cc-ds-reg-name">{reg.name}</span>
        <span className="cc-mono">
          {reg.address} ({reg.offset})
        </span>
        <span className="cc-ds-attr">{reg.access}</span>
        <span className="cc-mono">Reset: {reg.resetValue}</span>
      </header>
      <p className="cc-ds-reg-summary">{reg.summary}</p>
      <div
        className="cc-table-wrap cc-ds-table-wrap"
        tabIndex={0}
        role="region"
        aria-labelledby={captionId}
      >
        <table className="cc-ds-table cc-responsive-table">
          <caption id={captionId} className="cc-sr-only">
            {reg.name} 레지스터 비트필드
          </caption>
          <thead>
            <tr>
              {REGISTER_BITFIELD_COLUMNS.map((col) => (
                <th key={col.label} scope="col" title={col.title}>
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {reg.bitfields.map((bf) => (
              <tr key={`${reg.name}-${bf.bits}`}>
                <td data-label={REGISTER_BITFIELD_COLUMNS[0].label} className="cc-mono">
                  {bf.bits}
                </td>
                <td data-label={REGISTER_BITFIELD_COLUMNS[1].label} className="cc-mono">
                  {bf.name}
                </td>
                <td data-label={REGISTER_BITFIELD_COLUMNS[2].label} className="cc-mono">
                  {bf.access}
                </td>
                <td data-label={REGISTER_BITFIELD_COLUMNS[3].label} className="cc-mono">
                  {bf.resetValue}
                </td>
                <td data-label={REGISTER_BITFIELD_COLUMNS[4].label}>{bf.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {sectionId === 'mcu-gpio' &&
        (reg.name === 'DIR' || reg.name === 'OUT' || reg.name === 'IN' || reg.name === 'BSRR') && (
          <Gpio32BitDiagram regName={reg.name} />
        )}
    </section>
  );
}

export function SectionDetailView({
  section,
  relatedSection,
  onOpenRelatedSection,
}: {
  section: ManualSection;
  relatedSection?: ManualSection;
  onOpenRelatedSection?: (section: ManualSection) => void;
}) {
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const memoryMapCaptionId = useId();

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

      {relatedSection && onOpenRelatedSection && (
        <div className="cc-concept-actions">
          <button
            type="button"
            className="cc-concept-deeplink-btn"
            data-testid="manual-related-section-btn"
            disabled={!relatedSection.unlocked}
            title={
              relatedSection.unlocked
                ? `${relatedSection.title} 열기`
                : `${relatedSection.unlockMilestone ?? '추후'} 해금`
            }
            onClick={() => onOpenRelatedSection(relatedSection)}
          >
            관련 보드 핀 배정 열기: {relatedSection.title} →
          </button>
        </div>
      )}

      {section.mermaidDiagrams?.map((diagram) => (
        <ManualMermaidBlock
          key={`${section.id}:${diagram.label}`}
          label={diagram.label}
          code={diagram.code}
        />
      ))}

      {section.codeExamples?.map((example) => (
        <div key={example.label} className="cc-ds-code-block">
          <div className="cc-ds-code-label">{example.label}</div>
          <pre className="cc-ds-pre">{example.code}</pre>
        </div>
      ))}

      {section.memoryMap && (
        <div
          className="cc-table-wrap cc-ds-table-wrap"
          tabIndex={0}
          role="region"
          aria-labelledby={memoryMapCaptionId}
        >
          <table className="cc-ds-table cc-responsive-table">
            <caption id={memoryMapCaptionId} className="cc-sr-only">
              {section.title} 메모리 맵
            </caption>
            <thead>
              <tr>
                {MEMORY_MAP_TABLE_COLUMNS.map((label) => (
                  <th key={label} scope="col">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {section.memoryMap.map((region) => (
                <tr key={region.baseAddress}>
                  <td data-label={MEMORY_MAP_TABLE_COLUMNS[0]} className="cc-mono">
                    {region.baseAddress}
                  </td>
                  <td data-label={MEMORY_MAP_TABLE_COLUMNS[1]} className="cc-mono">
                    {region.endAddress}
                  </td>
                  <td data-label={MEMORY_MAP_TABLE_COLUMNS[2]}>{region.name}</td>
                  <td data-label={MEMORY_MAP_TABLE_COLUMNS[3]}>{region.size}</td>
                  <td data-label={MEMORY_MAP_TABLE_COLUMNS[4]} className="cc-mono">
                    {region.permissions}
                  </td>
                  <td data-label={MEMORY_MAP_TABLE_COLUMNS[5]}>{region.description}</td>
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
            <span className="cc-inline-icon-label">
              <WorkbenchIcon name="docs" size={13} />
              <span>데이터시트 읽는 법</span>
            </span>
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

      {section.registers?.map((reg, regIdx) => (
        <RegisterSpecCard
          key={reg.name}
          reg={reg}
          sectionId={section.id}
          deferred={regIdx >= DEFERRED_REGISTER_CARD_START_INDEX}
        />
      ))}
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
