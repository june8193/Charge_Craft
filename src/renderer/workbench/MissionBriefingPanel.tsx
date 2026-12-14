import { useState } from 'react';
import type { StageDefinition } from '../../core/curriculum/CurriculumRegistry';
import { InlineConceptText } from './InlineConceptText';

interface MissionBriefingPanelProps {
  stage: StageDefinition;
  isCleared: boolean;
  onOpenManualSection: (sectionId: string) => void;
  onOpenStageConcepts: () => void;
}

type HintTier = 1 | 2 | 3;

const MANUAL_SHORTCUT_LABELS: Readonly<Record<string, string>> = {
  'mcu-gpio': 'GPIO 데이터시트 바로가기',
  'mcu-uart0': 'UART0 데이터시트 바로가기',
  'mcu-adc0': 'ADC0 데이터시트 바로가기',
  'mcu-tim0': 'TIM0 데이터시트 바로가기',
  'mcu-exti': 'EXTI 데이터시트 바로가기',
  'mcu-wdt': 'WDT 데이터시트 바로가기',
  'can-dbc-matrix': 'CAN-FD DBC 규격서 바로가기',
  'c-packed-unaligned-guide': '구조체 패킹·정렬 가이드 바로가기',
  'c-bitwise': '비트 연산 가이드 바로가기',
  'c-header-guards': '헤더 가드 가이드 바로가기',
  'c-hal-headers': '분할 컴파일·링킹 가이드 바로가기',
  'c-volatile-o2': 'volatile · -O2 가이드 바로가기',
  'c-make-ssot': 'Makefile SSOT 가이드 바로가기',
  'c-sram-overflow': 'SRAM 오버플로 가이드 바로가기',
  'c-fpu-guide': 'FPU · double 승격 가이드 바로가기',
  'iec-cp-states': 'IEC CP 규격서 바로가기',
  'iec-pp-table': 'IEC PP 규격서 바로가기',
  'iec-fault-latch': 'Fault Latch 규격서 바로가기',
};

function resolveManualShortcut(defaultManualSectionId?: string): {
  sectionId: string;
  label: string;
} {
  const sectionId = defaultManualSectionId ?? 'mcu-gpio';
  return {
    sectionId,
    label: MANUAL_SHORTCUT_LABELS[sectionId] ?? '핵심 매뉴얼 바로가기',
  };
}

function splitChecklistLabel(label: string): { fn: string | null; desc: string } {
  const match = label.match(/^([a-zA-Z0-9_]+\([^)]*\)):\s*(.+)$/);
  if (!match) {
    return { fn: null, desc: label };
  }
  return { fn: match[1], desc: match[2] };
}

export function MissionBriefingPanel({
  stage,
  isCleared,
  onOpenManualSection,
  onOpenStageConcepts,
}: MissionBriefingPanelProps) {
  const [openTiers, setOpenTiers] = useState<Set<HintTier>>(() => new Set());
  const [stubCopied, setStubCopied] = useState(false);

  const handleCopyStub = async () => {
    try {
      await navigator.clipboard?.writeText(stage.functionStub);
      setStubCopied(true);
      setTimeout(() => setStubCopied(false), 1500);
    } catch {
      setStubCopied(false);
    }
  };

  const toggleHintTier = (tier: HintTier) => {
    setOpenTiers((prev) => {
      const next = new Set(prev);
      if (next.has(tier)) {
        next.delete(tier);
      } else {
        next.add(tier);
      }
      return next;
    });
  };

  const openHints = stage.hints.filter((hint) => openTiers.has(hint.tier));
  const manualShortcut = resolveManualShortcut(stage.defaultManualSectionId);
  const statusBadge = (
    <span className={`cc-briefing-status-badge ${isCleared ? 'is-cleared' : ''}`}>
      {isCleared ? 'CLEARED' : 'ACTIVE'}
    </span>
  );

  const briefingBody = (
    <div className="cc-briefing-body">
        <div className="cc-briefing-intro">
          <p className="cc-briefing-context">
            <InlineConceptText text={stage.briefing.context} />
          </p>
          <div className="cc-briefing-goal-box">
            <div className="cc-briefing-goal-label">미션 목표</div>
            <p className="cc-briefing-summary">
              <InlineConceptText text={stage.briefing.summary} />
            </p>
          </div>
        </div>

        {stage.briefing.constraints.length > 0 && (
          <div className="cc-briefing-constraints">
            <div className="cc-briefing-constraints-title">제약 조건</div>
            <ul>
              {stage.briefing.constraints.map((constraint, index) => (
                <li key={index}>
                  <InlineConceptText text={constraint} />
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="cc-briefing-section">
          <div className="cc-briefing-section-row">
            <div className="cc-briefing-section-title">미션 체크리스트</div>
            <button
              type="button"
              className={`cc-hint-btn ${stubCopied ? 'is-copied' : ''}`}
              data-testid="copy-stub-btn"
              title="구현해야 할 빈 C 함수 뼈대(시그니처 + TODO 주석)를 클립보드에 복사합니다"
              onClick={() => void handleCopyStub()}
            >
              {stubCopied ? '✓ 스텁 복사됨!' : '함수 스텁 복사'}
            </button>
          </div>
          <ul className="cc-briefing-checklist">
            {stage.checklist.map((item) => {
              const { fn, desc } = splitChecklistLabel(item.label);
              return (
                <li key={item.id} className="cc-briefing-checklist-item">
                  <span className="cc-briefing-checklist-bullet" aria-hidden="true">
                    ▸
                  </span>
                  <div className="cc-briefing-checklist-content">
                    {fn && <code className="cc-code-chip">{fn}</code>}
                    <span>
                      <InlineConceptText text={desc} />
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="cc-briefing-hints-section">
          <div className="cc-briefing-section-row">
            <div className="cc-briefing-section-title">힌트</div>
            {openTiers.size > 0 && (
              <button
                type="button"
                className="cc-hint-close-all-btn"
                onClick={() => setOpenTiers(new Set())}
              >
                모두 접기
              </button>
            )}
          </div>

          <div className="cc-hint-actions">
            {stage.hints.map((hint) => {
              const isOpen = openTiers.has(hint.tier);
              const buttonLabel = hint.title.replace(/^(\d+단계):.*/, '힌트 $1');
              return (
                <button
                  key={hint.tier}
                  type="button"
                  aria-expanded={isOpen}
                  className={`cc-hint-btn ${isOpen ? 'is-revealed' : ''}`}
                  onClick={() => toggleHintTier(hint.tier)}
                >
                  <span>{buttonLabel}</span>
                  <span className="cc-hint-chevron" aria-hidden="true">
                    {isOpen ? '▴' : '▾'}
                  </span>
                </button>
              );
            })}
          </div>

          {openHints.length > 0 && (
            <div className="cc-hint-cards">
              {openHints.map((hint) => {
                const isCodeHint = hint.body.includes('\n');
                return (
                  <div key={hint.tier} className="cc-hint-card" data-testid={`hint-card-${hint.tier}`}>
                    <button
                      type="button"
                      className="cc-hint-card-head"
                      data-testid={`hint-card-header-${hint.tier}`}
                      onClick={() => toggleHintTier(hint.tier)}
                    >
                      <span className="cc-hint-card-title">{hint.title}</span>
                      <span className="cc-hint-card-collapse">접기 ▴</span>
                    </button>
                    <div className="cc-hint-card-content">
                      {isCodeHint ? (
                        <pre className="cc-hint-card-code">{hint.body}</pre>
                      ) : (
                        <p className="cc-hint-card-prose">
                          <InlineConceptText text={hint.body} />
                        </p>
                      )}
                      {hint.manualSectionId && (
                        <button
                          type="button"
                          className="cc-hint-manual-btn"
                          onClick={() => onOpenManualSection(hint.manualSectionId!)}
                        >
                          해당 매뉴얼 열기 ({hint.manualSectionId})
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="cc-briefing-footer">
          <div className="cc-briefing-shortcuts">
            <button
              type="button"
              className="cc-briefing-shortcut-btn"
              data-testid="briefing-gpio-doc-btn"
              onClick={() => onOpenManualSection(manualShortcut.sectionId)}
            >
              {manualShortcut.label}
            </button>
            <button
              type="button"
              className="cc-briefing-shortcut-btn"
              data-testid="briefing-c-basics-btn"
              onClick={() => onOpenManualSection('c-basics')}
            >
              이 스테이지 필수 C 문법 가이드
            </button>
          </div>
          <button
            type="button"
            className="cc-briefing-concepts-btn"
            onClick={onOpenStageConcepts}
          >
            이 스테이지 핵심 용어 보기
          </button>
        </div>
      </div>
  );

  return (
    <section
      className="cc-docked-sidebar-pane cc-docked-briefing"
      data-testid="mission-briefing-panel"
      aria-label="Mission Briefing"
    >
      <div className="cc-docked-sidebar-header">
        <span className="cc-docked-sidebar-title">BRIEFING — {stage.title}</span>
        {statusBadge}
      </div>
      {briefingBody}
    </section>
  );
}
