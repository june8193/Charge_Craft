import { useState } from 'react';
import type { StageDefinition } from '../../core/curriculum/CurriculumRegistry';
import type { FloatingWindowState, WindowBounds } from '../../core/persistence/WorkspacePersistence';
import { FloatingWindowFrame } from './FloatingWindowFrame';
import { InlineConceptText } from './InlineConceptText';

interface MissionBriefingPanelProps {
  stage: StageDefinition;
  isCleared: boolean;
  windowState: FloatingWindowState;
  peekActive: boolean;
  onOpenManualSection: (sectionId: string) => void;
  onOpenStageConcepts: () => void;
  onMoveWindow: (nextX: number, nextY: number) => void;
  onResizeWindow: (nextBounds: WindowBounds) => void;
  onMinimize: () => void;
  onToggleMaximize: () => void;
  onFocusWindow: () => void;
}

type HintTier = 1 | 2 | 3;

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
  windowState,
  peekActive,
  onOpenManualSection,
  onOpenStageConcepts,
  onMoveWindow,
  onResizeWindow,
  onMinimize,
  onToggleMaximize,
  onFocusWindow,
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

  return (
    <FloatingWindowFrame
      windowState={windowState}
      title={`Stage Briefing — ${stage.title}`}
      windowLabel="Briefing"
      testId="mission-briefing-panel"
      ariaLabel="Mission Briefing"
      className="cc-floating-briefing"
      peekActive={peekActive}
      extraTitlebarActions={
        <span className={`cc-briefing-status-badge ${isCleared ? 'is-cleared' : ''}`}>
          {isCleared ? 'CLEARED' : 'ACTIVE'}
        </span>
      }
      onMoveWindow={onMoveWindow}
      onResizeWindow={onResizeWindow}
      onMinimize={onMinimize}
      onToggleMaximize={onToggleMaximize}
      onFocusWindow={onFocusWindow}
    >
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

          {openHints.length > 0 ? (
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
          ) : (
            <div className="cc-hint-empty">
              필요한 힌트 버튼을 클릭해 확인하고, 다시 클릭해 접을 수 있습니다.
            </div>
          )}
        </div>

        <div className="cc-briefing-footer">
          <button
            type="button"
            className="cc-briefing-concepts-btn"
            onClick={onOpenStageConcepts}
          >
            이 스테이지 핵심 용어 보기
          </button>
        </div>
      </div>
    </FloatingWindowFrame>
  );
}
