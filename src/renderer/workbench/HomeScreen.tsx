import { useEffect, useState } from 'react';
import { WorkbenchIcon } from './WorkbenchIcons';

export type MainSurfaceScreen = 'home' | 'workbench';

export interface HomeCampaignSummary {
  hasSavedWorkspace: boolean;
  activeStageId: string;
  activeStageTitle: string;
  clearedCount: number;
  totalCount: number;
  latestCertLabel?: string;
}

export interface HomeScreenProps {
  summary: HomeCampaignSummary;
  onContinue: () => void;
  onNewGame: () => void;
  onQuit: () => void;
}

/**
 * Minimal A-2 game title home screen shown before entering the Tech Tree and workbench.
 */
export function HomeScreen({
  summary,
  onContinue,
  onNewGame,
  onQuit,
}: HomeScreenProps) {
  const {
    hasSavedWorkspace,
    activeStageId,
    activeStageTitle,
    clearedCount,
    totalCount,
    latestCertLabel,
  } = summary;
  const [isNewGameConfirmOpen, setIsNewGameConfirmOpen] = useState(false);

  useEffect(() => {
    if (!isNewGameConfirmOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsNewGameConfirmOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isNewGameConfirmOpen]);

  const handleNewGameClick = () => {
    if (hasSavedWorkspace) {
      setIsNewGameConfirmOpen(true);
      return;
    }
    onNewGame();
  };

  const progressPct =
    totalCount > 0 ? Math.min(100, Math.max(0, Math.round((clearedCount / totalCount) * 100))) : 0;

  return (
    <main className="cc-home-screen" data-testid="home-screen">
      <div className="cc-home-hero">
        <div className="cc-home-badge">
          <WorkbenchIcon name="bolt" size={12} />
          <span>RV32IM • IEC 61851-1 EVSE</span>
        </div>
        <h1 className="cc-home-title">CHARGE CRAFT</h1>
        <p className="cc-home-subtitle">
          가상 RV32IM MCU 위에서 직접 C 펌웨어를 쌓아 올려 AC 완속 충전기(EVSE)를 완성하세요.
        </p>

        <nav className="cc-home-actions" aria-label="Home Menu">
          <button
            type="button"
            className={`cc-home-btn cc-home-continue-card ${hasSavedWorkspace ? 'is-primary' : 'is-disabled'}`}
            data-testid="home-continue-btn"
            disabled={!hasSavedWorkspace}
            onClick={onContinue}
          >
            <span className="cc-home-btn-label">이어하기</span>
            <span className="cc-home-btn-meta" data-testid="home-continue-meta">
              {hasSavedWorkspace ? (
                <>
                  <span>
                    Stage {activeStageId} · {activeStageTitle} ({clearedCount}/{totalCount} Cleared)
                  </span>
                  {latestCertLabel && (
                    <span className="cc-home-cert-pill" data-testid="home-continue-cert">
                      {latestCertLabel}
                    </span>
                  )}
                </>
              ) : (
                '저장된 진행 기록이 없습니다'
              )}
            </span>
            {hasSavedWorkspace && (
              <span
                className="cc-home-progress-track"
                role="progressbar"
                aria-label="캠페인 진행도"
                aria-valuemin={0}
                aria-valuemax={totalCount}
                aria-valuenow={clearedCount}
              >
                <span className="cc-home-progress-fill" style={{ width: `${progressPct}%` }} />
              </span>
            )}
          </button>

          <div className="cc-home-secondary-actions" data-testid="home-secondary-actions">
            <button
              type="button"
              className={`cc-home-btn ${!hasSavedWorkspace ? 'is-primary' : ''}`}
              data-testid="home-new-game-btn"
              onClick={handleNewGameClick}
            >
              <span className="cc-home-btn-label">새로 시작</span>
            </button>

            <button
              type="button"
              className="cc-home-btn"
              data-testid="home-quit-btn"
              onClick={onQuit}
            >
              <span className="cc-home-btn-label">종료</span>
            </button>
          </div>
        </nav>
      </div>

      {isNewGameConfirmOpen && (
        <div
          className="cc-explorer-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="새로 시작 확인"
          data-testid="home-new-game-confirm-modal"
        >
          <div className="cc-explorer-modal">
            <h3 className="cc-explorer-modal-title">새로 시작 확인</h3>
            <p className="cc-explorer-modal-message">
              저장된 코드와 스테이지 진행도, Chapter Certification 스냅샷이 모두 초기화되고 Stage 0-1부터 다시 시작합니다. 계속하시겠습니까?
            </p>
            <div className="cc-explorer-modal-actions">
              <button
                type="button"
                className="cc-tree-mini-btn"
                data-testid="home-new-game-cancel-btn"
                onClick={() => setIsNewGameConfirmOpen(false)}
                autoFocus
              >
                취소
              </button>
              <button
                type="button"
                className="cc-tree-mini-btn cc-tree-danger-btn"
                data-testid="home-new-game-confirm-btn"
                onClick={() => {
                  setIsNewGameConfirmOpen(false);
                  onNewGame();
                }}
              >
                초기화 후 새로 시작
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
