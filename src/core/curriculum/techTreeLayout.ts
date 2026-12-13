import type { TechTreeNodeState, TechTreeSnapshot } from './CurriculumRegistry';

export interface TechTreeNodeLayout {
  node: TechTreeNodeState;
  x: number;
  y: number;
  w: number;
  h: number;
  row: number;
  lane: number;
  isBonus: boolean;
}

export interface TechTreeChapterBand {
  id: string;
  shortLabel: string;
  title: string;
  subtitle: string;
  x: number;
  y: number;
  w: number;
  h: number;
  clearedCount: number;
  totalCount: number;
}

export interface TechTreeEdgeLayout {
  id: string;
  fromId: string;
  toId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  path: string;
  isBonus: boolean;
}

export interface TechTreeGraphLayout {
  width: number;
  height: number;
  sidebarWidth: number;
  nodes: readonly TechTreeNodeLayout[];
  chapterBands: readonly TechTreeChapterBand[];
  edges: readonly TechTreeEdgeLayout[];
}

export const TECH_TREE_GEOMETRY = {
  chapterSidebarWidth: 184,
  nodeWidth: 216,
  nodeHeight: 82,
  colGap: 38,
  rowGap: 54,
  padX: 32,
  padY: 28,
  chapterGap: 26,
} as const;

const KNOWN_NODE_SLOTS: Record<string, { row: number; lane: number }> = {
  // Chapter 0
  '0-1': { row: 0, lane: 1 },
  // Chapter 1
  '1-1': { row: 1, lane: 1 },
  '1-2': { row: 2, lane: 1 },
  '1-3': { row: 3, lane: 1 },
  '1-4': { row: 4, lane: 1 },
  '1-5': { row: 5, lane: 1 },
  'ch1-cert': { row: 6, lane: 1 },
  // Chapter 2
  '2-1': { row: 7, lane: 1 },
  '2-2': { row: 8, lane: 1 },
  '2-3': { row: 9, lane: 1 },
  b1: { row: 9, lane: 2 },
  '2-4': { row: 10, lane: 1 },
  'ch2-cert': { row: 11, lane: 1 },
  // Chapter 3
  '3-1': { row: 12, lane: 1 },
  '3-2': { row: 13, lane: 0 },
  '3-3': { row: 13, lane: 1 },
  b2: { row: 13, lane: 2 },
  'ch3-cert': { row: 14, lane: 1 },
  // Chapter 4
  '4-1': { row: 15, lane: 0 },
  '4-2': { row: 15, lane: 1 },
  '4-3': { row: 15, lane: 2 },
  b4: { row: 16, lane: 0 },
  'ch4-cert': { row: 16, lane: 1 },
  b3: { row: 16, lane: 2 },
  // Chapter 5
  '5-1': { row: 17, lane: 1 },
  '5-2': { row: 18, lane: 1 },
  '5-3': { row: 19, lane: 1 },
  'ch5-cert': { row: 20, lane: 1 },
  // Chapter 6
  '6-1': { row: 21, lane: 1 },
  '6-2': { row: 22, lane: 1 },
  '6-3': { row: 23, lane: 1 },
  'ch6-cert': { row: 24, lane: 1 },
  // Chapter 7
  '7-1': { row: 25, lane: 1 },
  b5: { row: 25, lane: 2 },
  '7-2': { row: 26, lane: 1 },
  'ch7-cert': { row: 27, lane: 1 },
  // Chapter 8
  '8-1': { row: 28, lane: 1 },
  '8-2': { row: 29, lane: 1 },
  '8-3': { row: 30, lane: 1 },
  'ch8-cert': { row: 31, lane: 1 },
};

export function isBonusStageId(stageId: string): boolean {
  return stageId === 'b1' || stageId === 'b2' || stageId === 'b3' || stageId === 'b4' || stageId === 'b5';
}

function buildPcbEdgePath(
  src: TechTreeNodeLayout,
  dst: TechTreeNodeLayout,
): { path: string; x1: number; y1: number; x2: number; y2: number } {
  const x1 = src.x + src.w / 2;
  const y1 = src.y + src.h;
  const x2 = dst.x + dst.w / 2;
  const y2 = dst.y;

  if (Math.abs(x1 - x2) < 2) {
    return { path: `M ${x1} ${y1} L ${x2} ${y2}`, x1, y1, x2, y2 };
  }

  const midY = y1 + (y2 - y1) * 0.48;
  const radius = Math.min(10, Math.abs(x2 - x1) / 2, Math.abs(midY - y1), Math.abs(y2 - midY));
  const dirX = x2 > x1 ? 1 : -1;
  const path = [
    `M ${x1} ${y1}`,
    `L ${x1} ${midY - radius}`,
    `Q ${x1} ${midY} ${x1 + dirX * radius} ${midY}`,
    `L ${x2 - dirX * radius} ${midY}`,
    `Q ${x2} ${midY} ${x2} ${midY + radius}`,
    `L ${x2} ${y2}`,
  ].join(' ');

  return { path, x1, y1, x2, y2 };
}

/**
 * Computes deterministic vertical 3-column PCB coordinates, chapter bands,
 * and orthogonal rounded-corner SVG edges for the 5-chapter Tech Tree.
 */
export function computeVerticalTechTreeLayout(tree: TechTreeSnapshot): TechTreeGraphLayout {
  const {
    chapterSidebarWidth,
    nodeWidth,
    nodeHeight,
    colGap,
    rowGap,
    padX,
    padY,
    chapterGap,
  } = TECH_TREE_GEOMETRY;

  const width = padX * 2 + chapterSidebarWidth + 24 + 3 * nodeWidth + 2 * colGap + 24;
  const nodeLayouts: TechTreeNodeLayout[] = [];
  const nodeById = new Map<string, TechTreeNodeLayout>();
  const chapterBands: TechTreeChapterBand[] = [];

  let fallbackRow = 0;

  tree.chapters.forEach((chapter, chIdx) => {
    const chNodes: TechTreeNodeLayout[] = [];

    for (const node of chapter.nodes) {
      const slot = KNOWN_NODE_SLOTS[node.id] ?? { row: fallbackRow++, lane: 1 };
      if (KNOWN_NODE_SLOTS[node.id]) {
        fallbackRow = Math.max(fallbackRow, slot.row + 1);
      }

      const x = padX + chapterSidebarWidth + 24 + slot.lane * (nodeWidth + colGap);
      const y = padY + slot.row * (nodeHeight + rowGap) + chIdx * chapterGap;

      const layout: TechTreeNodeLayout = {
        node,
        x,
        y,
        w: nodeWidth,
        h: nodeHeight,
        row: slot.row,
        lane: slot.lane,
        isBonus: isBonusStageId(node.id),
      };
      nodeLayouts.push(layout);
      nodeById.set(node.id, layout);
      chNodes.push(layout);
    }

    if (chNodes.length > 0) {
      const minY = Math.min(...chNodes.map((n) => n.y));
      const maxY = Math.max(...chNodes.map((n) => n.y + n.h));
      const clearedCount = chNodes.filter((n) => n.node.status === 'cleared').length;

      const shortLabel = chapter.id.startsWith('ch')
        ? `CH ${chapter.id.slice(2)}`
        : `CH ${chIdx + 1}`;
      chapterBands.push({
        id: chapter.id,
        shortLabel,
        title: chapter.title,
        subtitle: chapter.subtitle,
        x: padX,
        y: minY - 16,
        w: width - padX * 2,
        h: maxY - minY + 32,
        clearedCount,
        totalCount: chNodes.length,
      });
    }
  });

  const edges: TechTreeEdgeLayout[] = [];
  for (const dstLayout of nodeLayouts) {
    for (const reqId of dstLayout.node.requires) {
      const srcLayout = nodeById.get(reqId);
      if (!srcLayout) continue;
      const { path, x1, y1, x2, y2 } = buildPcbEdgePath(srcLayout, dstLayout);
      edges.push({
        id: `${reqId}-${dstLayout.node.id}`,
        fromId: reqId,
        toId: dstLayout.node.id,
        x1,
        y1,
        x2,
        y2,
        path,
        isBonus: dstLayout.isBonus,
      });
    }
  }

  const maxY = nodeLayouts.reduce((acc, n) => Math.max(acc, n.y + n.h), 0);
  const height = maxY + padY + 24;

  return {
    width,
    height,
    sidebarWidth: chapterSidebarWidth,
    nodes: nodeLayouts,
    chapterBands,
    edges,
  };
}

/**
 * Returns the set of all upstream prerequisites and downstream dependents
 * connected to rootId (inclusive).
 */
export function getRelatedNodeIds(tree: TechTreeSnapshot, rootId: string): Set<string> {
  const allNodes = tree.chapters.flatMap((ch) => ch.nodes);
  const byId = new Map(allNodes.map((n) => [n.id, n]));
  const related = new Set<string>([rootId]);

  const upQueue = [rootId];
  while (upQueue.length > 0) {
    const cur = upQueue.shift()!;
    const node = byId.get(cur);
    if (!node) continue;
    for (const req of node.requires) {
      if (!related.has(req)) {
        related.add(req);
        upQueue.push(req);
      }
    }
  }

  const downQueue = [rootId];
  while (downQueue.length > 0) {
    const cur = downQueue.shift()!;
    for (const candidate of allNodes) {
      if (candidate.requires.includes(cur) && !related.has(candidate.id)) {
        related.add(candidate.id);
        downQueue.push(candidate.id);
      }
    }
  }

  return related;
}
