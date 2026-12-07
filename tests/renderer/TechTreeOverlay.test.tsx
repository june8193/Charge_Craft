// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CurriculumRegistry } from '../../src/core/curriculum/CurriculumRegistry';
import type { StageProgressEntry } from '../../src/core/persistence/WorkspacePersistence';
import { TechTreeOverlay } from '../../src/renderer/workbench/TechTreeOverlay';

function buildMidGameTree() {
  const registry = new CurriculumRegistry();
  const progress: Record<string, StageProgressEntry> = {
    '1-1': { status: 'cleared', verifiedScenarioRev: 1 },
    '1-2': { status: 'cleared', verifiedScenarioRev: 1 },
    '1-3': { status: 'cleared', verifiedScenarioRev: 1 },
    '1-4': { status: 'cleared', verifiedScenarioRev: 1 },
    'ch1-cert': { status: 'cleared', verifiedScenarioRev: 1 },
    '2-1': { status: 'cleared', verifiedScenarioRev: 1 },
    '2-2': { status: 'cleared', verifiedScenarioRev: 1 },
    b1: { status: 'cleared', verifiedScenarioRev: 1 },
    '2-3': { status: 'needs_reverify', verifiedScenarioRev: 1 },
    '2-4': { status: 'cleared', verifiedScenarioRev: 1 },
    'ch2-cert': { status: 'cleared', verifiedScenarioRev: 1 },
    '3-1': { status: 'cleared', verifiedScenarioRev: 1 },
  };
  return {
    tree: registry.getTechTree(progress),
    playableStageIds: new Set(registry.getPlayableStageIds()),
  };
}

describe('TechTreeOverlay (Vertical PCB Tech Tree)', () => {
  it('renders SVG dependency edges, navigation guide, and chapter quick-jump buttons', () => {
    const { tree, playableStageIds } = buildMidGameTree();

    render(
      <TechTreeOverlay
        tree={tree}
        activeStageId="3-2"
        playableStageIds={playableStageIds}
        playerFiles={[]}
        milestoneSnapshots={{}}
        onSelectStage={vi.fn()}
        onRestoreSnapshotFiles={vi.fn()}
        onExportZip={vi.fn()}
        onImportZip={vi.fn().mockResolvedValue(undefined)}
        onReturnToLab={vi.fn()}
      />,
    );

    expect(screen.getByTestId('tech-tree-edges')).toBeInTheDocument();
    expect(screen.getByTestId('tech-edge-3-1-3-2')).toBeInTheDocument();
    expect(screen.getByTestId('tech-edge-3-2-ch3-cert')).toBeInTheDocument();
    expect(screen.getByTestId('tech-edge-3-1-b2')).toHaveAttribute('stroke-dasharray');

    const guide = screen.getByTestId('tech-nav-guide');
    expect(guide).toHaveTextContent('휠 스크롤');
    expect(guide).toHaveTextContent('드래그');
    expect(guide).toHaveTextContent('Ctrl + 휠');

    expect(screen.getByTestId('tech-chapter-jump-ch1')).toBeInTheDocument();
    expect(screen.getByTestId('tech-chapter-jump-ch5')).toBeInTheDocument();

    const bonusNode = screen.getByTestId('tech-node-b1');
    const bonusBadge = bonusNode.querySelector('.cc-tech-node-id');
    expect(bonusBadge).not.toBeNull();
    expect(bonusBadge).toHaveTextContent(/^BONUS$/);
    expect(bonusBadge!.textContent).not.toContain('⭐');
    expect(bonusBadge!.querySelector('svg[data-icon="star"][aria-hidden="true"]')).not.toBeNull();
    expect(screen.getByTestId('milestone-snapshots-panel')).toBeInTheDocument();
  });

  it('supports zoom controls, single-click inspector selection, double-click navigation, and hover dimming', () => {
    const { tree, playableStageIds } = buildMidGameTree();
    const onSelectStage = vi.fn();

    render(
      <TechTreeOverlay
        tree={tree}
        activeStageId="3-2"
        playableStageIds={playableStageIds}
        playerFiles={[]}
        milestoneSnapshots={{}}
        onSelectStage={onSelectStage}
        onRestoreSnapshotFiles={vi.fn()}
        onExportZip={vi.fn()}
        onImportZip={vi.fn().mockResolvedValue(undefined)}
        onReturnToLab={vi.fn()}
      />,
    );

    // Zoom controls
    expect(screen.getByTestId('tech-zoom-readout')).toHaveTextContent('100%');
    fireEvent.click(screen.getByTestId('tech-zoom-in'));
    expect(screen.getByTestId('tech-zoom-readout')).toHaveTextContent('112%');
    fireEvent.click(screen.getByTestId('tech-zoom-out'));
    expect(screen.getByTestId('tech-zoom-readout')).toHaveTextContent('100%');

    // Single-click selects in inspector without navigating away
    fireEvent.click(screen.getByTestId('tech-node-3-3'));
    expect(onSelectStage).not.toHaveBeenCalled();
    expect(screen.getByTestId('tech-node-inspector')).toHaveTextContent('3-3');
    expect(screen.getByTestId('tech-inspector-go-btn')).not.toBeDisabled();

    // Clicking Go CTA navigates
    fireEvent.click(screen.getByTestId('tech-inspector-go-btn'));
    expect(onSelectStage).toHaveBeenCalledWith('3-3');

    // Double-click unlocked node navigates directly
    onSelectStage.mockClear();
    fireEvent.doubleClick(screen.getByTestId('tech-node-3-2'));
    expect(onSelectStage).toHaveBeenCalledWith('3-2');

    // Locked node can be inspected, CTA is disabled, double-click does not navigate
    onSelectStage.mockClear();
    fireEvent.click(screen.getByTestId('tech-node-4-1'));
    expect(screen.getByTestId('tech-node-inspector')).toHaveTextContent('4-1');
    expect(screen.getByTestId('tech-inspector-go-btn')).toBeDisabled();
    fireEvent.doubleClick(screen.getByTestId('tech-node-4-1'));
    expect(onSelectStage).not.toHaveBeenCalled();

    // Hovering 3-2 dims unrelated branch 3-3 while keeping 3-1 undimmed
    fireEvent.mouseEnter(screen.getByTestId('tech-node-3-2'));
    expect(screen.getByTestId('tech-node-3-3')).toHaveClass('is-dimmed');
    expect(screen.getByTestId('tech-node-3-1')).not.toHaveClass('is-dimmed');
    fireEvent.mouseLeave(screen.getByTestId('tech-node-3-2'));
    expect(screen.getByTestId('tech-node-3-3')).not.toHaveClass('is-dimmed');
  });
});
