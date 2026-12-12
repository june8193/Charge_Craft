import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { TechTreeNodeStatus, TechTreeSnapshot } from '../../core/curriculum/CurriculumRegistry';
import { STAGE_DEFINITIONS } from '../../core/curriculum/curriculumData';
import {
  computeVerticalTechTreeLayout,
  getRelatedNodeIds,
} from '../../core/curriculum/techTreeLayout';
import {
  CERT_STAGE_IDS,
  diffSnapshotFiles,
} from '../../core/persistence/MilestoneSnapshots';
import type { MilestoneSnapshotRecord } from '../../core/persistence/WorkspacePersistence';
import type { PlayerFileRecord } from '../../core/vfs/WorkspaceVfs';
import { WorkbenchIcon } from './WorkbenchIcons';

interface TechTreeOverlayProps {
  tree: TechTreeSnapshot;
  activeStageId: string;
  playableStageIds: ReadonlySet<string>;
  playerFiles: readonly PlayerFileRecord[];
  milestoneSnapshots: Record<string, MilestoneSnapshotRecord>;
  onSelectStage: (stageId: string) => void;
  onRestoreSnapshotFiles: (certId: string, selectedPaths?: readonly string[]) => void;
  onExportZip: () => Promise<void> | void;
  onImportZip: (zipBytes: Uint8Array, mode: 'overwrite' | 'new') => Promise<void>;
  onReturnToLab: () => void;
  onReturnToHome?: () => void;
}

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 1.4;

function getStatusBadgeLabel(status: TechTreeNodeStatus, isCert: boolean): string {
  if (status === 'cleared') {
    return isCert ? 'CERTIFIED · 인증 완료' : 'CLEARED';
  }
  if (status === 'needs_reverify') {
    return '회귀 경고 (재검증 필요)';
  }
  if (status === 'active') {
    return 'ACTIVE';
  }
  return 'LOCKED';
}

function getEdgeStatusClass(
  srcStatus: TechTreeNodeStatus,
  dstStatus: TechTreeNodeStatus,
): string {
  if (srcStatus === 'needs_reverify' || dstStatus === 'needs_reverify') {
    return 'is-needs_reverify';
  }
  if (srcStatus === 'cleared' && dstStatus === 'cleared') {
    return 'is-cleared';
  }
  if (srcStatus === 'cleared' && dstStatus === 'active') {
    return 'is-active';
  }
  if (dstStatus !== 'locked') {
    return 'is-active';
  }
  return 'is-locked';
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
  onReturnToHome,
}: TechTreeOverlayProps) {
  const [selectedCertId, setSelectedCertId] = useState<string | null>(null);
  const [zipStatusMessage, setZipStatusMessage] = useState<string | null>(null);
  const [pendingImportZip, setPendingImportZip] = useState<{
    fileName: string;
    zipBytes: Uint8Array;
  } | null>(null);
  const [isImportingZip, setIsImportingZip] = useState(false);
  const [isExportingZip, setIsExportingZip] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string>(activeStageId);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [isPanning, setIsPanning] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const sizerRef = useRef<HTMLDivElement | null>(null);
  const panStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  }>({ active: false, startX: 0, startY: 0, scrollLeft: 0, scrollTop: 0 });

  useEffect(() => {
    setSelectedNodeId(activeStageId);
  }, [activeStageId]);

  const layout = useMemo(() => computeVerticalTechTreeLayout(tree), [tree]);

  const nodeLayoutById = useMemo(
    () => new Map(layout.nodes.map((n) => [n.node.id, n])),
    [layout],
  );

  const chapterById = useMemo(
    () => new Map(tree.chapters.map((c) => [c.id, c])),
    [tree],
  );

  const relatedNodeIds = useMemo(
    () => (hoveredNodeId ? getRelatedNodeIds(tree, hoveredNodeId) : null),
    [tree, hoveredNodeId],
  );

  const totalCleared = useMemo(
    () => layout.nodes.filter((n) => n.node.status === 'cleared').length,
    [layout],
  );

  const selectedLayout =
    nodeLayoutById.get(selectedNodeId) ?? nodeLayoutById.get(activeStageId) ?? layout.nodes[0];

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

  const applyZoom = useCallback(
    (nextRawZoom: number, anchorClientX?: number, anchorClientY?: number) => {
      const clamped = Math.round(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextRawZoom)) * 100) / 100;
      const vp = viewportRef.current;
      const sizer = sizerRef.current;
      if (!vp || !sizer || anchorClientX === undefined || anchorClientY === undefined) {
        setZoom(clamped);
        return;
      }

      const rect = vp.getBoundingClientRect();
      const sizerRect = sizer.getBoundingClientRect();
      const ax = anchorClientX - rect.left;
      const ay = anchorClientY - rect.top;
      const offsetX = Math.max(0, sizerRect.left - rect.left + vp.scrollLeft);
      const worldX = (vp.scrollLeft + ax - offsetX) / zoom;
      const worldY = (vp.scrollTop + ay) / zoom;

      setZoom(clamped);
      requestAnimationFrame(() => {
        const nextVp = viewportRef.current;
        const nextSizer = sizerRef.current;
        if (!nextVp || !nextSizer) return;
        const nextSizerRect = nextSizer.getBoundingClientRect();
        const nextRect = nextVp.getBoundingClientRect();
        const nextOffsetX = Math.max(0, nextSizerRect.left - nextRect.left + nextVp.scrollLeft);
        nextVp.scrollLeft = worldX * clamped + nextOffsetX - ax;
        nextVp.scrollTop = worldY * clamped - ay;
      });
    },
    [zoom],
  );

  const handleFitWidth = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp || layout.width <= 0) return;
    const availW = Math.max(320, vp.clientWidth - 32);
    const fit = Math.max(MIN_ZOOM, Math.min(1.15, availW / layout.width));
    setZoom(Math.round(fit * 100) / 100);
    vp.scrollLeft = 0;
  }, [layout.width]);

  const scrollToNode = useCallback(
    (nodeId: string) => {
      const vp = viewportRef.current;
      const target = nodeLayoutById.get(nodeId);
      if (!vp || !target || typeof vp.scrollTo !== 'function') return;
      const targetTop = Math.max(0, (target.y + target.h / 2) * zoom - vp.clientHeight / 2);
      vp.scrollTo({ top: targetTop, behavior: 'smooth' });
    },
    [nodeLayoutById, zoom],
  );

  useEffect(() => {
    scrollToNode(activeStageId);
  }, [activeStageId, scrollToNode]);

  const scrollToChapter = useCallback(
    (chapterId: string) => {
      const vp = viewportRef.current;
      const band = layout.chapterBands.find((b) => b.id === chapterId);
      if (!vp || !band || typeof vp.scrollTo !== 'function') return;
      vp.scrollTo({ top: Math.max(0, band.y * zoom - 16), behavior: 'smooth' });
    },
    [layout.chapterBands, zoom],
  );

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      const pan = panStateRef.current;
      const vp = viewportRef.current;
      if (!pan.active || !vp) return;
      vp.scrollLeft = pan.scrollLeft - (e.clientX - pan.startX);
      vp.scrollTop = pan.scrollTop - (e.clientY - pan.startY);
    };
    const onMouseUp = () => {
      if (panStateRef.current.active) {
        panStateRef.current.active = false;
        setIsPanning(false);
      }
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  const handleViewportWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.09 : 0.92;
      applyZoom(zoom * factor, e.clientX, e.clientY);
    }
  };

  const handleViewportMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) {
      return;
    }
    const vp = viewportRef.current;
    if (!vp) return;
    panStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      scrollLeft: vp.scrollLeft,
      scrollTop: vp.scrollTop,
    };
    setIsPanning(true);
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    try {
      const buffer = await file.arrayBuffer();
      setPendingImportZip({
        fileName: file.name,
        zipBytes: new Uint8Array(buffer),
      });
    } catch (err) {
      setZipStatusMessage(
        err instanceof Error ? `백업 가져오기 실패: ${err.message}` : '백업 가져오기 실패',
      );
    }
  };

  const handleExportZip = async () => {
    if (isExportingZip) {
      return;
    }
    setIsExportingZip(true);
    try {
      await onExportZip();
      setZipStatusMessage('.zip 백업 내보내기 완료');
    } catch (err) {
      setZipStatusMessage(
        err instanceof Error ? `백업 내보내기 실패: ${err.message}` : '백업 내보내기 실패',
      );
    } finally {
      setIsExportingZip(false);
    }
  };

  const handleConfirmImportZip = async (mode: 'overwrite' | 'new') => {
    if (!pendingImportZip || isImportingZip) {
      return;
    }
    const { fileName, zipBytes } = pendingImportZip;
    setIsImportingZip(true);
    try {
      await onImportZip(zipBytes, mode);
      setZipStatusMessage(
        mode === 'new' ? `새 세이브로 가져오기 완료: ${fileName}` : `백업 복원 완료: ${fileName}`,
      );
    } catch (err) {
      setZipStatusMessage(
        err instanceof Error ? `백업 가져오기 실패: ${err.message}` : '백업 가져오기 실패',
      );
    } finally {
      setIsImportingZip(false);
      setPendingImportZip(null);
    }
  };

  const selectedStageDef = selectedLayout ? STAGE_DEFINITIONS[selectedLayout.node.id] : undefined;
  const selectedChapter = selectedLayout ? chapterById.get(selectedLayout.node.chapterId) : undefined;
  const isSelectedSelectable =
    selectedLayout !== undefined &&
    selectedLayout.node.status !== 'locked' &&
    playableStageIds.has(selectedLayout.node.id);

  const downstreamNodes = useMemo(() => {
    if (!selectedLayout) return [];
    return layout.nodes.filter((n) => n.node.requires.includes(selectedLayout.node.id));
  }, [layout.nodes, selectedLayout]);

  return (
    <section
      className="cc-tech-overlay"
      data-testid="tech-tree-overlay"
      aria-label="Tech Tree & Certification"
    >
      <header className="cc-tech-header">
        <div className="cc-tech-header-title-wrap">
          <div className="cc-tech-title-row">
            <h2 className="cc-tech-title">
              Abstraction Ladder — 5-Chapter Tech Tree &amp; Certification
            </h2>
            <span className="cc-tech-progress-pill" data-testid="tech-overall-progress">
              {totalCleared} / {layout.nodes.length} Cleared
            </span>
          </div>
          <p className="cc-tech-sub">
            원시 레지스터 제어(1-1)부터 통합 EVSE 펌웨어 인증까지 5개 챕터의 의존성 트리를
            확인합니다.
          </p>
        </div>
        <div className="cc-tech-header-actions">
          <button
            type="button"
            className="cc-hud-btn"
            data-testid="backup-export-zip-btn"
            disabled={isExportingZip}
            onClick={() => void handleExportZip()}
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
          <button
            type="button"
            className="cc-hud-btn"
            data-testid="tech-return-home-btn"
            onClick={() => onReturnToHome?.()}
          >
            ← 홈 화면
          </button>
        </div>
      </header>

      {zipStatusMessage && (
        <div className="cc-zip-status" data-testid="backup-zip-status">
          {zipStatusMessage}
        </div>
      )}

      {pendingImportZip && (
        <div
          className="cc-explorer-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="ZIP 가져오기 확인"
          data-testid="zip-import-confirm-modal"
          onKeyDown={(event) => {
            if (event.key === 'Escape' && !isImportingZip) {
              setPendingImportZip(null);
            }
          }}
        >
          <div className="cc-explorer-modal">
            <h3 className="cc-explorer-modal-title">ZIP 가져오기 확인</h3>
            <p className="cc-explorer-modal-message">
              선택한 백업 파일(<strong>{pendingImportZip.fileName}</strong>)을 어떻게 가져오시겠습니까?
            </p>
            <div className="cc-explorer-modal-actions">
              <button
                type="button"
                className="cc-tree-mini-btn"
                data-testid="zip-import-cancel-btn"
                disabled={isImportingZip}
                onClick={() => setPendingImportZip(null)}
              >
                취소
              </button>
              <button
                type="button"
                className="cc-tree-mini-btn"
                data-testid="zip-import-new-save-btn"
                disabled={isImportingZip}
                onClick={() => void handleConfirmImportZip('new')}
              >
                새 세이브로 가져오기
              </button>
              <button
                type="button"
                className="cc-tree-mini-btn cc-tree-primary-btn"
                data-testid="zip-import-overwrite-btn"
                disabled={isImportingZip}
                onClick={() => void handleConfirmImportZip('overwrite')}
              >
                현재 세이브에 덮어쓰기
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="cc-tech-workspace">
        <div className="cc-tech-canvas-col">
          {/* Top Toolbar: Chapter Quick Jump + Explicit Navigation Guide */}
          <div className="cc-tech-toolbar">
            <div className="cc-tech-jump-group">
              {layout.chapterBands.map((band) => {
                const chNodes = layout.nodes.filter((n) => n.node.chapterId === band.id);
                const hasActive = chNodes.some((n) => n.node.id === activeStageId);
                const hasReverify = chNodes.some((n) => n.node.status === 'needs_reverify');
                return (
                  <button
                    key={band.id}
                    type="button"
                    data-testid={`tech-chapter-jump-${band.id}`}
                    className={`cc-tech-jump-btn ${hasActive ? 'is-active' : ''} ${
                      hasReverify ? 'is-warning' : ''
                    }`}
                    onClick={() => scrollToChapter(band.id)}
                  >
                    <span className="cc-tech-jump-short">{band.shortLabel}</span>
                    <span className="cc-tech-jump-count">
                      {band.clearedCount}/{band.totalCount}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="cc-tech-nav-guide" data-testid="tech-nav-guide">
              <span>이동: 휠 스크롤 / 빈 공간 드래그</span>
              <span className="cc-tech-guide-sep">|</span>
              <span>줌: Ctrl + 휠 또는 좌측 하단 버튼</span>
              <span className="cc-tech-guide-sep">|</span>
              <span>열기: 더블클릭</span>
            </div>
          </div>

          {/* Scrollable & Zoomable PCB Tree Viewport */}
          <div
            ref={viewportRef}
            className={`cc-tech-viewport ${isPanning ? 'is-panning' : ''}`}
            data-testid="tech-tree-viewport"
            onWheel={handleViewportWheel}
            onMouseDown={handleViewportMouseDown}
          >
            <div
              ref={sizerRef}
              className="cc-tech-zoom-sizer"
              style={{
                width: `${Math.ceil(layout.width * zoom)}px`,
                height: `${Math.ceil(layout.height * zoom)}px`,
              }}
            >
              <div
                className="cc-tech-world"
                style={{
                  width: `${layout.width}px`,
                  height: `${layout.height}px`,
                  transform: `scale(${zoom})`,
                }}
              >
                {/* Chapter Zone Bands */}
                <div className="cc-tech-bands-layer">
                  {layout.chapterBands.map((band) => {
                    const pct =
                      band.totalCount > 0
                        ? Math.round((band.clearedCount / band.totalCount) * 100)
                        : 0;
                    return (
                      <div
                        key={band.id}
                        data-testid={`tech-chapter-band-${band.id}`}
                        className="cc-tech-chapter-band"
                        style={{
                          left: `${band.x}px`,
                          top: `${band.y}px`,
                          width: `${band.w}px`,
                          height: `${band.h}px`,
                        }}
                      >
                        <div
                          className="cc-tech-chapter-sidebar"
                          style={{ width: `${layout.sidebarWidth}px` }}
                        >
                          <div>
                            <div className="cc-tech-chapter-short">{band.shortLabel}</div>
                            <h3 className="cc-tech-chapter-title">{band.title}</h3>
                            <p className="cc-tech-chapter-sub">{band.subtitle}</p>
                          </div>
                          <div className="cc-tech-chapter-progress">
                            <div className="cc-tech-chapter-progress-meta">
                              <span>진행도</span>
                              <span>
                                {band.clearedCount}/{band.totalCount}
                              </span>
                            </div>
                            <div className="cc-tech-progress-track">
                              <div
                                className="cc-tech-progress-fill"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* SVG PCB Dependency Edges */}
                <svg
                  className="cc-tech-edges-svg"
                  data-testid="tech-tree-edges"
                  width={layout.width}
                  height={layout.height}
                >
                  {layout.edges.map((edge) => {
                    const src = nodeLayoutById.get(edge.fromId);
                    const dst = nodeLayoutById.get(edge.toId);
                    const statusClass =
                      src && dst
                        ? getEdgeStatusClass(src.node.status, dst.node.status)
                        : 'is-locked';
                    const isHighlighted =
                      relatedNodeIds !== null &&
                      relatedNodeIds.has(edge.fromId) &&
                      relatedNodeIds.has(edge.toId);
                    const isDimmed = relatedNodeIds !== null && !isHighlighted;

                    return (
                      <g
                        key={edge.id}
                        className={`cc-tech-edge-group ${statusClass} ${
                          edge.isBonus ? 'is-bonus' : ''
                        } ${isHighlighted ? 'is-highlighted' : ''} ${
                          isDimmed ? 'is-dimmed' : ''
                        }`}
                      >
                        <path
                          data-testid={`tech-edge-${edge.id}`}
                          d={edge.path}
                          fill="none"
                          strokeDasharray={edge.isBonus ? '5 4' : undefined}
                          className="cc-tech-edge-path"
                        />
                        <circle cx={edge.x1} cy={edge.y1} r={isHighlighted ? 4 : 3} className="cc-tech-edge-pad" />
                        <circle cx={edge.x2} cy={edge.y2} r={isHighlighted ? 4 : 3} className="cc-tech-edge-pad" />
                      </g>
                    );
                  })}
                </svg>

                {/* Node Cards */}
                <div className="cc-tech-nodes-layer">
                  {layout.nodes.map((item) => {
                    const { node } = item;
                    const isSelectable =
                      node.status !== 'locked' && playableStageIds.has(node.id);
                    const isSelected = node.id === selectedNodeId;
                    const isCurrent = node.id === activeStageId;
                    const isDimmed = relatedNodeIds !== null && !relatedNodeIds.has(node.id);
                    const statusLabel = getStatusBadgeLabel(node.status, node.isCert);

                    return (
                      <button
                        key={node.id}
                        type="button"
                        aria-current={isCurrent ? 'step' : undefined}
                        aria-disabled={!isSelectable}
                        data-testid={`tech-node-${node.id}`}
                        className={`cc-tech-node is-${node.status} ${
                          node.isCert ? 'is-cert' : ''
                        } ${item.isBonus ? 'is-bonus' : ''} ${
                          isSelected ? 'is-selected' : ''
                        } ${isCurrent ? 'is-current' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
                        style={{
                          left: `${item.x}px`,
                          top: `${item.y}px`,
                          width: `${item.w}px`,
                          height: `${item.h}px`,
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedNodeId(node.id);
                        }}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          if (isSelectable) {
                            onSelectStage(node.id);
                          }
                        }}
                        onMouseEnter={() => setHoveredNodeId(node.id)}
                        onMouseLeave={() =>
                          setHoveredNodeId((prev) => (prev === node.id ? null : prev))
                        }
                      >
                        <div className="cc-tech-node-top">
                          <div className="cc-tech-node-tags">
                            <span className="cc-tech-node-id">
                              {node.isCert ? (
                                'CERT GATE'
                              ) : item.isBonus ? (
                                <span className="cc-inline-icon-label">
                                  <WorkbenchIcon name="star" size={11} />
                                  <span>BONUS</span>
                                </span>
                              ) : (
                                node.id
                              )}
                            </span>
                            {isCurrent && <span className="cc-tech-node-now">NOW</span>}
                          </div>
                          <span className={`cc-tech-node-pill is-${node.status}`}>
                            {node.status === 'cleared'
                              ? node.isCert
                                ? 'CERTIFIED'
                                : 'CLEARED'
                              : node.status === 'needs_reverify'
                                ? '회귀 경고'
                                : node.status === 'active'
                                  ? 'ACTIVE'
                                  : 'LOCKED'}
                          </span>
                        </div>
                        <div className="cc-tech-node-title">{node.title}</div>
                        <span className="cc-sr-only">{statusLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Floating Bottom-Left Zoom Controls */}
          <div className="cc-tech-zoom-bar">
            <button
              type="button"
              className="cc-tech-zoom-btn"
              data-testid="tech-zoom-out"
              title="축소 (Ctrl + 휠 아래)"
              onClick={() => applyZoom(zoom - 0.12)}
            >
              −
            </button>
            <span className="cc-tech-zoom-readout" data-testid="tech-zoom-readout">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              className="cc-tech-zoom-btn"
              data-testid="tech-zoom-in"
              title="확대 (Ctrl + 휠 위)"
              onClick={() => applyZoom(zoom + 0.12)}
            >
              +
            </button>
            <div className="cc-tech-zoom-sep" />
            <button
              type="button"
              className="cc-tech-zoom-btn is-text"
              data-testid="tech-zoom-fit"
              onClick={handleFitWidth}
            >
              폭 맞춤
            </button>
            <button
              type="button"
              className="cc-tech-zoom-btn is-text is-accent"
              data-testid="tech-focus-active"
              onClick={() => {
                setSelectedNodeId(activeStageId);
                scrollToNode(activeStageId);
              }}
            >
              현재 스테이지
            </button>
          </div>
        </div>

        {/* Right Node Inspector Panel */}
        {selectedLayout && (
          <aside className="cc-tech-inspector" data-testid="tech-node-inspector">
            <div className="cc-tech-inspector-header">
              <div className="cc-tech-inspector-chapter">
                {selectedChapter
                  ? selectedChapter.title.replace(/^Chapter (\d+)\.\s*/, 'CH $1 · ')
                  : selectedLayout.node.chapterId}
              </div>
              <div className="cc-tech-inspector-badges">
                <span className="cc-tech-inspector-id">{selectedLayout.node.id}</span>
                <span className={`cc-tech-node-pill is-${selectedLayout.node.status}`}>
                  {getStatusBadgeLabel(selectedLayout.node.status, selectedLayout.node.isCert)}
                </span>
              </div>
              <h3 className="cc-tech-inspector-title">{selectedLayout.node.title}</h3>
            </div>

            <div className="cc-tech-inspector-body">
              <div className="cc-tech-inspector-block">
                <div className="cc-tech-inspector-label">학습 목표 / 요약</div>
                <p className="cc-tech-inspector-summary">
                  {selectedStageDef?.briefing.summary ?? selectedLayout.node.unlockMilestone}
                </p>
              </div>

              <div className="cc-tech-inspector-milestone">
                <div className="cc-tech-inspector-label">해금 조건 (Milestone)</div>
                <div className="cc-tech-inspector-milestone-val">
                  {selectedLayout.node.unlockMilestone}
                </div>
              </div>

              <div className="cc-tech-inspector-block">
                <div className="cc-tech-inspector-label">선행 노드 (Requires)</div>
                <div className="cc-tech-inspector-chips">
                  {selectedLayout.node.requires.length === 0 ? (
                    <span className="cc-tech-inspector-empty">없음 (시작 스테이지)</span>
                  ) : (
                    selectedLayout.node.requires.map((reqId) => {
                      const reqLayout = nodeLayoutById.get(reqId);
                      const done = reqLayout?.node.status === 'cleared';
                      return (
                        <button
                          key={reqId}
                          type="button"
                          className={`cc-tech-inspector-chip ${done ? 'is-done' : ''}`}
                          onClick={() => {
                            setSelectedNodeId(reqId);
                            scrollToNode(reqId);
                          }}
                        >
                          {done ? '✓' : '○'} {reqId}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="cc-tech-inspector-block">
                <div className="cc-tech-inspector-label">후속 해금 노드 (Unlocks)</div>
                <div className="cc-tech-inspector-chips">
                  {downstreamNodes.length === 0 ? (
                    <span className="cc-tech-inspector-empty">최종 인증 노드</span>
                  ) : (
                    downstreamNodes.map((dn) => (
                      <button
                        key={dn.node.id}
                        type="button"
                        className="cc-tech-inspector-chip"
                        onClick={() => {
                          setSelectedNodeId(dn.node.id);
                          scrollToNode(dn.node.id);
                        }}
                      >
                        → {dn.node.id}
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div className="cc-tech-inspector-footer">
              <button
                type="button"
                className="cc-tech-go-btn"
                data-testid="tech-inspector-go-btn"
                disabled={!isSelectedSelectable}
                onClick={() => isSelectedSelectable && onSelectStage(selectedLayout.node.id)}
              >
                {isSelectedSelectable
                  ? `이 스테이지로 이동 (${selectedLayout.node.id} · Lab & Code)`
                  : `잠김 (${selectedLayout.node.unlockMilestone})`}
              </button>
            </div>
          </aside>
        )}
      </div>

      {/* Compact Bottom Milestone Snapshots Strip */}
      <section
        className="cc-snapshots-panel"
        data-testid="milestone-snapshots-panel"
        aria-label="Chapter Certification Milestone Snapshots"
      >
        <div className="cc-snapshots-header">
          <div className="cc-snapshots-strip-left">
            <h3 className="cc-snapshots-title">
              Chapter Certification 마일스톤 스냅샷
            </h3>
            {availableSnapshots.length === 0 ? (
              <span className="cc-snapshots-empty">
                아직 저장된 스냅샷이 없습니다. 각 챕터 인증 통과 시 자동 보존됩니다.
              </span>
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
                    onClick={() =>
                      setSelectedCertId((prev) => (prev === snap.certId ? null : snap.certId))
                    }
                  >
                    {snap.certId} ({snap.files.length} files · {snap.capturedAt.slice(0, 10)})
                  </button>
                ))}
              </div>
            )}
          </div>
          {activeSnapshot && (
            <div className="cc-snapshots-actions">
              <button
                type="button"
                className="cc-hud-btn is-active"
                data-testid="snapshot-restore-all-btn"
                onClick={() => onRestoreSnapshotFiles(activeSnapshot.certId)}
              >
                전체 파일 복원
              </button>
              <button
                type="button"
                className="cc-hud-btn"
                onClick={() => setSelectedCertId(null)}
              >
                접기 ✕
              </button>
            </div>
          )}
        </div>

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
