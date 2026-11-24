import { useState } from 'react';
import type { StageDefinition } from '../../core/curriculum/CurriculumRegistry';

interface MissionBriefingPanelProps {
  stage: StageDefinition;
  isCleared: boolean;
  onOpenManualSection: (sectionId: string) => void;
}

export function MissionBriefingPanel({
  stage,
  isCleared,
  onOpenManualSection,
}: MissionBriefingPanelProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [revealedTier, setRevealedTier] = useState<0 | 1 | 2 | 3>(0);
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

  return (
    <aside className="cc-briefing-panel" data-testid="mission-briefing-panel" aria-label="Mission Briefing">
      <header className="cc-briefing-head">
        <div>
          <div className="cc-briefing-eyebrow">STAGE BRIEFING {isCleared ? '· CLEARED' : '· ACTIVE'}</div>
          <h3 className="cc-briefing-title">{stage.title}</h3>
        </div>
        <button
          type="button"
          className="cc-win-btn"
          onClick={() => setCollapsed((prev) => !prev)}
          aria-expanded={!collapsed}
        >
          {collapsed ? '펼치기' : '접기'}
        </button>
      </header>

      {!collapsed && (
        <div className="cc-briefing-body">
          <p className="cc-briefing-context">{stage.briefing.context}</p>
          <p className="cc-briefing-summary">{stage.briefing.summary}</p>

          <div className="cc-briefing-section-row">
            <div className="cc-briefing-section-title">미션 체크리스트</div>
            <button
              type="button"
              className="cc-hint-btn"
              data-testid="copy-stub-btn"
              onClick={() => void handleCopyStub()}
            >
              {stubCopied ? '스텁 복사됨!' : '함수 스텁 복사'}
            </button>
          </div>
          <ul className="cc-briefing-checklist">
            {stage.checklist.map((item) => (
              <li key={item.id}>{item.label}</li>
            ))}
          </ul>

          <div className="cc-briefing-section-title">무패널티 3단계 힌트</div>
          <div className="cc-hint-actions">
            {stage.hints.map((hint) => (
              <button
                key={hint.tier}
                type="button"
                className={`cc-hint-btn ${revealedTier >= hint.tier ? 'is-revealed' : ''}`}
                onClick={() => setRevealedTier(hint.tier)}
              >
                {hint.title.replace(/^(\d+단계):.*/, '힌트 $1')}
              </button>
            ))}
          </div>

          {revealedTier > 0 && (
            <div className="cc-hint-cards">
              {stage.hints
                .filter((hint) => hint.tier <= revealedTier)
                .map((hint) => (
                  <div key={hint.tier} className="cc-hint-card" data-testid={`hint-card-${hint.tier}`}>
                    <div className="cc-hint-card-title">{hint.title}</div>
                    <pre className="cc-hint-card-body">{hint.body}</pre>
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
                ))}
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
