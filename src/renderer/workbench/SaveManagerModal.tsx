import { useEffect, useId, useRef, useState } from 'react';
import type { SaveSummary } from '../../main/ipcContract';

export function validateSaveName(
  rawName: string,
): { ok: true; name: string } | { ok: false; error: string } {
  const trimmed = rawName.trim();
  if (!trimmed) {
    return { ok: false, error: '세이브 이름을 입력해 주세요.' };
  }
  return { ok: true, name: trimmed };
}

export interface SaveManagerModalProps {
  isOpen: boolean;
  saves: readonly SaveSummary[];
  lastActiveSaveId: string | null;
  totalStageCount: number;
  formatCertLabel: (certId?: string) => string | undefined;
  onClose: () => void;
  onLoadSave: (saveId: string) => Promise<void> | void;
  onRenameSave: (saveId: string, newName: string) => Promise<void> | void;
  onDuplicateSave: (saveId: string) => Promise<void> | void;
  onDeleteSave: (saveId: string) => Promise<void> | void;
  onExportSaveZip?: (saveId: string) => Promise<void> | void;
  onImportSaveZip?: (zipBytes: Uint8Array) => Promise<void> | void;
}

function formatUpdatedAt(isoString?: string): string {
  if (!isoString) {
    return '수정 시각 없음';
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return date.toLocaleString('ko-KR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function SaveManagerModal({
  isOpen,
  saves,
  lastActiveSaveId,
  totalStageCount,
  formatCertLabel,
  onClose,
  onLoadSave,
  onRenameSave,
  onDuplicateSave,
  onDeleteSave,
  onExportSaveZip,
  onImportSaveZip,
}: SaveManagerModalProps) {
  const [renamingSaveId, setRenamingSaveId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);
  const [deletingSaveId, setDeletingSaveId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const renameInputIdPrefix = useId();

  useEffect(() => {
    if (!isOpen) {
      setRenamingSaveId(null);
      setRenameValue('');
      setRenameError(null);
      setDeletingSaveId(null);
      setActionError(null);
      setIsBusy(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') {
        return;
      }
      if (deletingSaveId !== null) {
        setDeletingSaveId(null);
        return;
      }
      if (renamingSaveId !== null) {
        setRenamingSaveId(null);
        setRenameError(null);
        return;
      }
      onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [deletingSaveId, isOpen, onClose, renamingSaveId]);

  if (!isOpen) {
    return null;
  }

  const runAction = async (fn: () => Promise<void> | void) => {
    if (isBusy) {
      return;
    }
    setIsBusy(true);
    setActionError(null);
    try {
      await fn();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsBusy(false);
    }
  };

  const startRename = (save: SaveSummary) => {
    setDeletingSaveId(null);
    setRenamingSaveId(save.id);
    setRenameValue(save.name);
    setRenameError(null);
  };

  const commitRename = async (saveId: string) => {
    if (isBusy) {
      return;
    }
    const check = validateSaveName(renameValue);
    if (!check.ok) {
      setRenameError(check.error);
      return;
    }
    await runAction(async () => {
      await onRenameSave(saveId, check.name);
      setRenamingSaveId(null);
      setRenameError(null);
    });
  };

  const handleImportFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !onImportSaveZip) {
      return;
    }
    await runAction(async () => {
      const buffer = await file.arrayBuffer();
      await onImportSaveZip(new Uint8Array(buffer));
    });
  };

  return (
    <div
      className="cc-explorer-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="세이브 관리"
      data-testid="save-manager-modal"
    >
      <div className="cc-explorer-modal cc-save-manager-modal">
        <div className="cc-save-manager-header">
          <h3 className="cc-explorer-modal-title">세이브 관리</h3>
          <div className="cc-save-manager-header-actions">
            {onImportSaveZip && (
              <>
                <button
                  type="button"
                  className="cc-tree-mini-btn"
                  data-testid="save-import-zip-btn"
                  onClick={() => importInputRef.current?.click()}
                  disabled={isBusy}
                >
                  ZIP에서 새 세이브로 가져오기
                </button>
                <input
                  ref={importInputRef}
                  type="file"
                  accept=".zip"
                  style={{ display: 'none' }}
                  data-testid="save-import-zip-input"
                  onChange={(event) => void handleImportFileChange(event)}
                />
              </>
            )}
            <button
              type="button"
              className="cc-tree-mini-btn"
              data-testid="save-manager-close-btn"
              onClick={onClose}
              disabled={isBusy}
            >
              닫기
            </button>
          </div>
        </div>

        {actionError && (
          <p className="cc-save-modal-error" data-testid="save-manager-error">
            {actionError}
          </p>
        )}

        <div className="cc-save-manager-list" data-testid="save-manager-list">
          {saves.length === 0 ? (
            <p className="cc-save-manager-empty">저장된 세이브 프로필이 없습니다.</p>
          ) : (
            saves.map((save) => {
              const isQuarantined =
                save.status === 'future_version' || save.status === 'corrupt';
              const isActive = save.status === 'ok' && (save.isActive || save.id === lastActiveSaveId);
              const certLabel = formatCertLabel(save.latestCertId);
              const isRenaming = renamingSaveId === save.id;
              const isDeleting = deletingSaveId === save.id;

              return (
                <div
                  key={save.id}
                  className={`cc-save-card ${isActive ? 'is-active' : ''} ${
                    isQuarantined ? 'is-quarantined' : ''
                  }`}
                  data-testid={`save-card-${save.id}`}
                >
                  <div className="cc-save-card-main">
                    <div className="cc-save-card-title-row">
                      {isRenaming ? (
                        <form
                          className="cc-save-rename-row"
                          onSubmit={(event) => {
                            event.preventDefault();
                            void commitRename(save.id);
                          }}
                        >
                          <label
                            htmlFor={`${renameInputIdPrefix}-${save.id}`}
                            className="cc-sr-only"
                          >
                            세이브 이름 변경
                          </label>
                          <input
                            id={`${renameInputIdPrefix}-${save.id}`}
                            name="saveName"
                            type="text"
                            className="cc-save-modal-input"
                            data-testid={`save-rename-input-${save.id}`}
                            enterKeyHint="done"
                            value={renameValue}
                            onChange={(event) => {
                              setRenameValue(event.target.value);
                              if (renameError) {
                                setRenameError(null);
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
                          <button
                            type="submit"
                            className="cc-tree-mini-btn cc-tree-primary-btn"
                            data-testid={`save-rename-confirm-btn-${save.id}`}
                            disabled={isBusy}
                          >
                            저장
                          </button>
                          <button
                            type="button"
                            className="cc-tree-mini-btn"
                            data-testid={`save-rename-cancel-btn-${save.id}`}
                            disabled={isBusy}
                            onClick={() => {
                              setRenamingSaveId(null);
                              setRenameError(null);
                            }}
                          >
                            취소
                          </button>
                        </form>
                      ) : (
                        <>
                          <span
                            className="cc-save-card-name"
                            data-testid={`save-card-name-${save.id}`}
                          >
                            {save.name}
                          </span>
                          {isActive && (
                            <span
                              className="cc-save-badge is-active"
                              data-testid={`save-card-active-badge-${save.id}`}
                            >
                              활성
                            </span>
                          )}
                          {isQuarantined && (
                            <span
                              className="cc-save-badge is-warning"
                              data-testid={`save-card-status-badge-${save.id}`}
                            >
                              {save.status === 'future_version'
                                ? `상위 버전 (v${save.schemaVersion ?? '?'})`
                                : '손상됨'}
                            </span>
                          )}
                        </>
                      )}
                    </div>

                    {isRenaming && renameError && (
                      <p className="cc-save-modal-error" data-testid={`save-rename-error-${save.id}`}>
                        {renameError}
                      </p>
                    )}

                    {isQuarantined ? (
                      <p
                        className="cc-save-card-warning"
                        data-testid={`save-card-warning-${save.id}`}
                      >
                        {save.status === 'future_version'
                          ? `현재 앱보다 상위 버전(v${save.schemaVersion ?? '?'})의 세이브입니다. 데이터 보호를 위해 불러오기·이름 변경·복제가 차단됩니다.${save.error ? ` (${save.error})` : ''}`
                          : `세이브 파일이 손상되어 격리되었습니다. 다른 세이브를 보호하기 위해 삭제만 허용됩니다.${save.error ? ` (${save.error})` : ''}`}
                      </p>
                    ) : (
                      <div className="cc-save-card-meta">
                        <span>
                          Stage {save.activeStageId ?? '0-1'} · {save.clearedCount ?? 0}/
                          {totalStageCount} Cleared
                        </span>
                        {certLabel && <span className="cc-home-cert-pill">{certLabel}</span>}
                        <span className="cc-save-card-updated">
                          최종 수정: {formatUpdatedAt(save.updatedAt)}
                        </span>
                      </div>
                    )}
                  </div>

                  {isDeleting ? (
                    <div
                      className="cc-save-delete-confirm"
                      data-testid={`save-delete-confirm-${save.id}`}
                    >
                      <span className="cc-save-delete-confirm-text">삭제하시겠습니까?</span>
                      <button
                        type="button"
                        className="cc-tree-mini-btn"
                        data-testid={`save-delete-cancel-btn-${save.id}`}
                        disabled={isBusy}
                        onClick={() => setDeletingSaveId(null)}
                      >
                        취소
                      </button>
                      <button
                        type="button"
                        className="cc-tree-mini-btn cc-tree-danger-btn"
                        data-testid={`save-delete-confirm-btn-${save.id}`}
                        disabled={isBusy}
                        onClick={() =>
                          void runAction(async () => {
                            await onDeleteSave(save.id);
                            setDeletingSaveId(null);
                          })
                        }
                      >
                        삭제
                      </button>
                    </div>
                  ) : (
                    <div className="cc-save-card-actions">
                      <button
                        type="button"
                        className="cc-tree-mini-btn cc-tree-primary-btn"
                        data-testid={`save-load-btn-${save.id}`}
                        disabled={isBusy || isQuarantined}
                        onClick={() => void runAction(() => onLoadSave(save.id))}
                      >
                        불러오기
                      </button>
                      <button
                        type="button"
                        className="cc-tree-mini-btn"
                        data-testid={`save-rename-btn-${save.id}`}
                        disabled={isBusy || isQuarantined}
                        onClick={() => startRename(save)}
                      >
                        이름 변경
                      </button>
                      <button
                        type="button"
                        className="cc-tree-mini-btn"
                        data-testid={`save-duplicate-btn-${save.id}`}
                        disabled={isBusy || isQuarantined}
                        onClick={() => void runAction(() => onDuplicateSave(save.id))}
                      >
                        복제
                      </button>
                      {onExportSaveZip && (
                        <button
                          type="button"
                          className="cc-tree-mini-btn"
                          data-testid={`save-export-zip-btn-${save.id}`}
                          disabled={isBusy || isQuarantined}
                          onClick={() => void runAction(() => onExportSaveZip(save.id))}
                        >
                          ZIP 내보내기
                        </button>
                      )}
                      <button
                        type="button"
                        className="cc-tree-mini-btn cc-tree-danger-btn"
                        data-testid={`save-delete-btn-${save.id}`}
                        disabled={isBusy}
                        onClick={() => {
                          setRenamingSaveId(null);
                          setDeletingSaveId(save.id);
                        }}
                      >
                        삭제
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
