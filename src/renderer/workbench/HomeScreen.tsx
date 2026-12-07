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

  return (
    <main className="cc-home-screen" data-testid="home-screen">
      <div className="cc-home-hero">
        <div className="cc-home-badge">⚡ RV32IM • IEC 61851-1 EVSE</div>
        <h1 className="cc-home-title">CHARGE CRAFT</h1>
        <p className="cc-home-subtitle">
          가상 RV32IM MCU 위에서 직접 C 펌웨어를 쌓아 올려 AC 완속 충전기(EVSE)를 완성하세요.
        </p>

        <nav className="cc-home-actions" aria-label="Home Menu">
          <button
            type="button"
            className={`cc-home-btn ${hasSavedWorkspace ? 'is-primary' : 'is-disabled'}`}
            data-testid="home-continue-btn"
            disabled={!hasSavedWorkspace}
            onClick={onContinue}
          >
            <span className="cc-home-btn-label">
              {hasSavedWorkspace ? '▶ 이어하기' : '이어하기'}
            </span>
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
          </button>

          <button
            type="button"
            className={`cc-home-btn ${!hasSavedWorkspace ? 'is-primary' : ''}`}
            data-testid="home-new-game-btn"
            onClick={onNewGame}
          >
            <span className="cc-home-btn-label">
              {!hasSavedWorkspace ? '▶ 새로 시작' : '새로 시작'}
            </span>
          </button>

          <button
            type="button"
            className="cc-home-btn"
            data-testid="home-quit-btn"
            onClick={onQuit}
          >
            <span className="cc-home-btn-label">종료</span>
          </button>
        </nav>
      </div>
    </main>
  );
}
