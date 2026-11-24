import { useMemo, useRef, useState } from 'react';
import type { TechTreeSnapshot } from '../../core/curriculum/CurriculumRegistry';
import {
  CERT_STAGE_IDS,
  diffSnapshotFiles,
} from '../../core/persistence/MilestoneSnapshots';
import type { MilestoneSnapshotRecord } from '../../core/persistence/WorkspacePersistence';
import type { PlayerFileRecord } from '../../core/vfs/WorkspaceVfs';

interface TechTreeOverlayProps {
  tree: TechTreeSnapshot;
  activeStageId: string;
  playableStageIds: ReadonlySet<string>;
  playerFiles: readonly PlayerFileRecord[];
  milestoneSnapshots: Record<string, MilestoneSnapshotRecord>;
  onSelectStage: (stageId: string) => void;
  onRestoreSnapshotFiles: (certId: string, selectedPaths?: readonly string[]) => void;
  onExportZip: () => void;
  onImportZip: (zipBytes: Uint8Array) => Promise<void>;
  onReturnToLab: () => void;
}

export function TechTreeOverlay({
  tree,
  activeStageId,
  playableStageIds,
  playerFiles,
  milestoneSnapshots,
  onSelectStage,
  onRestoreSnapshotFiles,
  onExportZip,
  onImportZip,
  onReturnToLab,
}: TechTreeOverlayProps) {
  const [selectedCertId, setSelectedCertId] = useState<string | null>(null);
  const [zipStatusMessage, setZipStatusMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const availableSnapshots = useMemo(
    () =>
      CERT_STAGE_IDS.map((certId) => milestoneSnapshots[certId]).filter(
        (snap): snap is MilestoneSnapshotRecord => snap !== undefined,
      ),
    [milestoneSnapshots],
  );

  const activeSnapshot =
    selectedCertId && milestoneSnapshots[selectedCertId]
      ? milestoneSnapshots[selectedCertId]
      : null;

  const snapshotDiffs = useMemo(
    () => (activeSnapshot ? diffSnapshotFiles(playerFiles, activeSnapshot) : []),
    [activeSnapshot, playerFiles],
  );

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    try {
      const buffer = await file.arrayBuffer();
      await onImportZip(new Uint8Array(buffer));
      setZipStatusMessage(`백업 복원 완료: ${file.name}`);
    } catch (err) {
      setZipStatusMessage(
        err instanceof Error ? `백업 가져오기 실패: ${err.message}` : '백업 가져오기 실패',
      );
    }
  };

  return (
    <section
      className="cc-tech-overlay"
      data-testid="tech-tree-overlay"
      aria-label="Tech Tree & Certification"
    >
      <header className="cc-tech-header">
        <div>
          <h2 className="cc-tech-title">
            Abstraction Ladder — 5-Chapter Tech Tree &amp; Certification
          </h2>
          <p className="cc-tech-sub">
            원시 레지스터 제어(1-1)부터 통합 EVSE 펌웨어 인증까지 5개 챕터의 진행 구조를
            확인합니다.
          </p>
        </div>
        <div className="cc-tech-header-actions">
          <button
            type="button"
            className="cc-hud-btn"
            data-testid="backup-export-zip-btn"
            onClick={() => {
              onExportZip();
              setZipStatusMessage('.zip 백업 내보내기 완료');
            }}
          >
            .zip 백업 내보내기
          </button>
          <button
            type="button"
            className="cc-hud-btn"
            data-testid="backup-import-zip-btn"
            onClick={() => fileInputRef.current?.click()}
          >
            .zip 백업 가져오기
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".zip"
            style={{ display: 'none' }}
            data-testid="backup-import-zip-input"
            onChange={(e) => void handleFileChange(e)}
          />
          <button type="button" className="cc-hud-btn is-active" onClick={onReturnToLab}>
            Lab &amp; Code로 돌아가기
          </button>
        </div>
      </header>

      {zipStatusMessage && (
        <div className="cc-zip-status" data-testid="backup-zip-status">
          {zipStatusMessage}
        </div>
      )}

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

      <section
        className="cc-snapshots-panel"
        data-testid="milestone-snapshots-panel"
        aria-label="Chapter Certification Milestone Snapshots"
      >
        <div className="cc-snapshots-header">
          <h3 className="cc-tech-chapter-title">
            Chapter Certification 마일스톤 스냅샷 (읽기 전용 · Diff &amp; 복원)
          </h3>
          {activeSnapshot && (
            <button
              type="button"
              className="cc-hud-btn is-active"
              data-testid="snapshot-restore-all-btn"
              onClick={() => onRestoreSnapshotFiles(activeSnapshot.certId)}
            >
              전체 파일 복원
            </button>
          )}
        </div>

        {availableSnapshots.length === 0 ? (
          <p className="cc-tech-sub">
            아직 저장된 Chapter Certification 스냅샷이 없습니다. 각 챕터 인증 통과 시 자동으로
            보존됩니다.
          </p>
        ) : (
          <div className="cc-snapshots-list">
            {availableSnapshots.map((snap) => (
              <button
                key={snap.certId}
                type="button"
                className={`cc-hud-btn ${
                  activeSnapshot?.certId === snap.certId ? 'is-active' : ''
                }`}
                data-testid={`snapshot-item-${snap.certId}`}
                onClick={() => setSelectedCertId(snap.certId)}
              >
                {snap.certId} ({snap.files.length} files · {snap.capturedAt.slice(0, 10)})
              </button>
            ))}
          </div>
        )}

        {activeSnapshot && (
          <div className="cc-snapshot-diff-viewer" data-testid="snapshot-diff-viewer">
            {snapshotDiffs.map((fileDiff) => (
              <div key={fileDiff.path} className="cc-snapshot-diff-file">
                <div className="cc-snapshot-diff-file-header">
                  <span>
                    {fileDiff.path} ({fileDiff.status})
                  </span>
                  {fileDiff.status !== 'current_only' && (
                    <button
                      type="button"
                      className="cc-hud-btn"
                      data-testid={`snapshot-restore-file-${fileDiff.path}`}
                      onClick={() =>
                        onRestoreSnapshotFiles(activeSnapshot.certId, [fileDiff.path])
                      }
                    >
                      이 파일 복원
                    </button>
                  )}
                </div>
                <pre className="cc-snapshot-diff-lines">
                  {fileDiff.lines.map((line, idx) => (
                    <div
                      key={`${fileDiff.path}-${idx}`}
                      className={`cc-diff-line is-${line.type}`}
                    >
                      {line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' '}{' '}
                      {line.text}
                    </div>
                  ))}
                </pre>
              </div>
            ))}
          </div>
        )}
      </section>
    </section>
  );
}
