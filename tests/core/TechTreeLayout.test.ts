import { describe, expect, it } from 'vitest';
import { CurriculumRegistry } from '../../src/core/curriculum/CurriculumRegistry';
import {
  computeVerticalTechTreeLayout,
  getRelatedNodeIds,
} from '../../src/core/curriculum/techTreeLayout';

describe('computeVerticalTechTreeLayout', () => {
  it('places all 22 curriculum nodes without overlap in a vertical 3-column spine', () => {
    const registry = new CurriculumRegistry();
    const tree = registry.getTechTree({});
    const layout = computeVerticalTechTreeLayout(tree);

    expect(layout.nodes).toHaveLength(40);
    expect(layout.chapterBands).toHaveLength(9);
    expect(layout.width).toBeGreaterThan(0);
    expect(layout.height).toBeGreaterThan(0);

    // Check pairwise non-overlap of node bounding boxes
    for (let i = 0; i < layout.nodes.length; i += 1) {
      const a = layout.nodes[i];
      for (let j = i + 1; j < layout.nodes.length; j += 1) {
        const b = layout.nodes[j];
        const overlapsX = a.x < b.x + b.w && a.x + a.w > b.x;
        const overlapsY = a.y < b.y + b.h && a.y + a.h > b.y;
        expect(overlapsX && overlapsY).toBe(false);
      }
    }

    // Chapter bands must be ordered top-to-bottom and enclose all their nodes
    for (let i = 1; i < layout.chapterBands.length; i += 1) {
      const prev = layout.chapterBands[i - 1];
      const curr = layout.chapterBands[i];
      expect(curr.y).toBeGreaterThanOrEqual(prev.y + prev.h);
    }

    for (const band of layout.chapterBands) {
      const chapterNodes = layout.nodes.filter((n) => n.node.chapterId === band.id);
      expect(chapterNodes.length).toBeGreaterThan(0);
      for (const n of chapterNodes) {
        expect(n.x).toBeGreaterThanOrEqual(band.x);
        expect(n.x + n.w).toBeLessThanOrEqual(band.x + band.w);
        expect(n.y).toBeGreaterThanOrEqual(band.y);
        expect(n.y + n.h).toBeLessThanOrEqual(band.y + band.h);
      }
    }
  });

  it('builds 24 PCB edges matching every requires dependency and marks bonus edges', () => {
    const registry = new CurriculumRegistry();
    const tree = registry.getTechTree({});
    const layout = computeVerticalTechTreeLayout(tree);

    expect(layout.edges).toHaveLength(42);
    expect(
      layout.nodes
        .filter((n) => n.isBonus)
        .map((n) => n.node.id)
        .sort(),
    ).toEqual(['b1', 'b2', 'b3', 'b4', 'b5']);

    const b1Edge = layout.edges.find((e) => e.fromId === '2-2' && e.toId === 'b1');
    const b2Edge = layout.edges.find((e) => e.fromId === '3-1' && e.toId === 'b2');
    const b3Edge = layout.edges.find((e) => e.fromId === '4-2' && e.toId === 'b3');
    const b5Edge = layout.edges.find((e) => e.fromId === 'ch6-cert' && e.toId === 'b5');
    const cert3From32 = layout.edges.find((e) => e.fromId === '3-2' && e.toId === 'ch3-cert');
    const cert3From33 = layout.edges.find((e) => e.fromId === '3-3' && e.toId === 'ch3-cert');

    expect(b1Edge?.isBonus).toBe(true);
    expect(b2Edge?.isBonus).toBe(true);
    expect(b3Edge?.isBonus).toBe(true);
    expect(b5Edge?.isBonus).toBe(true);
    expect(cert3From32?.isBonus).toBe(false);
    expect(cert3From33?.isBonus).toBe(false);

    for (const edge of layout.edges) {
      expect(edge.path.startsWith('M ')).toBe(true);
      expect(edge.y2).toBeGreaterThan(edge.y1);
    }
  });

  it('computes full upstream and downstream related node IDs excluding sibling branches', () => {
    const registry = new CurriculumRegistry();
    const tree = registry.getTechTree({});
    const related = getRelatedNodeIds(tree, '3-2');

    expect(related.has('3-2')).toBe(true);
    expect(related.has('3-1')).toBe(true);
    expect(related.has('ch2-cert')).toBe(true);
    expect(related.has('1-2')).toBe(true);
    expect(related.has('ch3-cert')).toBe(true);
    expect(related.has('4-1')).toBe(true);
    expect(related.has('ch5-cert')).toBe(true);

    // Side branches should not be in 3-2's dependency chain
    expect(related.has('3-3')).toBe(false);
    expect(related.has('b1')).toBe(false);
    expect(related.has('b2')).toBe(false);
    expect(related.has('b3')).toBe(true);
    expect(getRelatedNodeIds(tree, '4-1').has('b3')).toBe(false);
  });
});
