import { useEffect, useId, useState } from 'react';
import { validateSaveName } from './SaveManagerModal';
import { WorkbenchIcon } from './WorkbenchIcons';

export type MainSurfaceScreen = 'home' | 'workbench';

export interface HomeCampaignSummary {
  hasSavedWorkspace: boolean;
  saveId?: string;
  saveName?: string;
  activeStageId: string;
  activeStageTitle: string;
  clearedCount: number;
  totalCount: number;
  latestCertLabel?: string;
}

export interface HomeScreenProps {
  summary: HomeCampaignSummary;
  existingSaveNames?: readonly string[];
  onContinue: () => void;
  onNewGame: (saveName?: string) => void;
  onOpenSaveManager?: () => void;
  onQuit: () => void;
}

function suggestDefaultSaveName(existingNames: readonly string[]): string {
  const taken = new Set(existingNames.map((n) => n.trim()));
  let index = existingNames.length + 1;
  while (taken.has(`새 세이브 ${index}`)) {
    index += 1;
  }
  return `새 세이브 ${index}`;
}

/**
 * Minimal A-2 game title home screen shown before entering the Tech Tree and workbench.
 */
export function HomeScreen({
  summary,
  existingSaveNames = [],
  onContinue,
  onNewGame,
  onOpenSaveManager,
  onQuit,
}: HomeScreenProps) {
  const {
    hasSavedWorkspace,
    saveName,
    activeStageId,
    activeStageTitle,
    clearedCount,
    totalCount,
    latestCertLabel,
  } = summary;
  const [isNewSaveModalOpen, setIsNewSaveModalOpen] = useState(false);
  const [newSaveName, setNewSaveName] = useState('');
  const [newSaveError, setNewSaveError] = useState<string | null>(null);
  const newSaveNameInputId = useId();

  useEffect(() => {
    if (!isNewSaveModalOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsNewSaveModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isNewSaveModalOpen]);

  const handleNewGameClick = () => {
    if (hasSavedWorkspace || existingSaveNames.length > 0) {
      setNewSaveName(suggestDefaultSaveName(existingSaveNames));
      setNewSaveError(null);
      setIsNewSaveModalOpen(true);
      return;
    }
    onNewGame();
  };

  const handleConfirmNewSave = () => {
    const check = validateSaveName(newSaveName);
    if (!check.ok) {
      setNewSaveError(check.error);
      return;
    }
    setIsNewSaveModalOpen(false);
    setNewSaveError(null);
    onNewGame(check.name);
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
                  {saveName && (
                    <span className="cc-home-save-name" data-testid="home-continue-save-name">
                      {saveName}
                    </span>
                  )}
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

            {onOpenSaveManager && (
              <button
                type="button"
                className="cc-home-btn"
                data-testid="home-save-manager-btn"
                onClick={onOpenSaveManager}
              >
                <span className="cc-home-btn-label">세이브 관리</span>
              </button>
            )}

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

      {isNewSaveModalOpen && (
        <div
          className="cc-explorer-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="새 세이브 시작"
          data-testid="home-new-save-modal"
        >
          <div className="cc-explorer-modal">
            <h3 className="cc-explorer-modal-title">새 세이브 시작</h3>
            <p className="cc-explorer-modal-message">
              기존 세이브는 유지되며 새로운 세이브 프로필을 생성해 Stage 0-1부터 시작합니다.
            </p>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                handleConfirmNewSave();
              }}
            >
              <div className="cc-save-modal-field">
                <label htmlFor={newSaveNameInputId} className="cc-save-modal-label">
                  세이브 이름
                </label>
                <input
                  id={newSaveNameInputId}
                  name="saveName"
                  type="text"
                  className="cc-save-modal-input"
                  data-testid="home-new-save-name-input"
                  enterKeyHint="done"
                  value={newSaveName}
                  onChange={(event) => {
                    setNewSaveName(event.target.value);
                    if (newSaveError) {
                      setNewSaveError(null);
                    }
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      if (event.nativeEvent.isComposing || event.keyCode === 229) {
                        return;
                      }
                      event.currentTarget.form?.requestSubmit();
                    }
                  }}
                  autoFocus
                />
              </div>
              {newSaveError && (
                <p className="cc-save-modal-error" data-testid="home-new-save-error">
                  {newSaveError}
                </p>
              )}
              <div className="cc-explorer-modal-actions">
                <button
                  type="button"
                  className="cc-tree-mini-btn"
                  data-testid="home-new-save-cancel-btn"
                  onClick={() => setIsNewSaveModalOpen(false)}
                >
                  취소
                </button>
                <button
                  type="submit"
                  className="cc-tree-mini-btn cc-tree-primary-btn"
                  data-testid="home-new-save-confirm-btn"
                >
                  새 세이브로 시작
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
