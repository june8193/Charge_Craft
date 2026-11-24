import type { TechTreeSnapshot } from '../../core/curriculum/CurriculumRegistry';

interface TechTreeOverlayProps {
  tree: TechTreeSnapshot;
  activeStageId: string;
  playableStageIds: ReadonlySet<string>;
  onSelectStage: (stageId: string) => void;
  onReturnToLab: () => void;
}

export function TechTreeOverlay({
  tree,
  activeStageId,
  playableStageIds,
  onSelectStage,
  onReturnToLab,
}: TechTreeOverlayProps) {
  return (
    <section className="cc-tech-overlay" data-testid="tech-tree-overlay" aria-label="Tech Tree & Certification">
      <header className="cc-tech-header">
        <div>
          <h2 className="cc-tech-title">Abstraction Ladder — 5-Chapter Tech Tree &amp; Certification</h2>
          <p className="cc-tech-sub">
            원시 레지스터 제어(1-1)부터 통합 EVSE 펌웨어 인증까지 5개 챕터의 진행 구조를 확인합니다.
          </p>
        </div>
        <button type="button" className="cc-hud-btn is-active" onClick={onReturnToLab}>
          Lab &amp; Code로 돌아가기
        </button>
      </header>

      <div className="cc-tech-chapters">
        {tree.chapters.map((chapter) => (
          <article key={chapter.id} className="cc-tech-chapter">
            <h3 className="cc-tech-chapter-title">{chapter.title}</h3>
            <p className="cc-tech-chapter-sub">{chapter.subtitle}</p>
            <div className="cc-tech-nodes">
              {chapter.nodes.map((node) => {
                const isSelectable = node.status !== 'locked' && playableStageIds.has(node.id);
                const isSelected = node.id === activeStageId;
                return (
                  <button
                    key={node.id}
                    type="button"
                    disabled={!isSelectable}
                    aria-current={isSelected ? 'step' : undefined}
                    className={`cc-tech-node is-${node.status} ${node.isCert ? 'is-cert' : ''} ${
                      isSelected ? 'is-selected' : ''
                    }`}
                    data-testid={`tech-node-${node.id}`}
                    onClick={() => isSelectable && onSelectStage(node.id)}
                  >
                    <div className="cc-tech-node-title">{node.title}</div>
                    <div className="cc-tech-node-meta">
                      {node.status === 'cleared'
                        ? node.isCert
                          ? 'CERTIFIED · 인증 완료'
                          : 'CLEARED'
                        : node.status === 'needs_reverify'
                          ? '회귀 경고 (재검증 필요)'
                          : node.status === 'active'
                            ? 'ACTIVE'
                            : node.unlockMilestone}
                    </div>
                  </button>
                );
              })}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
