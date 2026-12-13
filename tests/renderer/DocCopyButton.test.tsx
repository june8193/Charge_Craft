// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CurriculumRegistry } from '../../src/core/curriculum/CurriculumRegistry';
import {
  ConceptDetailView,
  SectionDetailView,
} from '../../src/renderer/workbench/FloatingDatasheet';
import {
  MERMAID_DEBOUNCE_MS,
  MermaidRendererContext,
} from '../../src/renderer/workbench/MermaidDiagramView';
import type { MermaidRenderer } from '../../src/renderer/workbench/mermaidRenderer';
import {
  formatConceptEntryToMarkdown,
  formatManualSectionToMarkdown,
} from '../../src/renderer/workbench/docMarkdownFormatter';

function mockClipboard(writeText: ReturnType<typeof vi.fn>) {
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText },
    configurable: true,
  });
}

describe('Docs & Help copy all button', () => {
  const originalClipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard');

  afterEach(() => {
    vi.useRealTimers();
    if (originalClipboardDescriptor) {
      Object.defineProperty(navigator, 'clipboard', originalClipboardDescriptor);
    } else {
      delete (navigator as { clipboard?: Clipboard }).clipboard;
    }
  });

  it('copies unlocked SectionDetailView as Markdown without Live values or reading guide and reverts feedback after 1500ms', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    mockClipboard(writeText);

    const registry = new CurriculumRegistry();
    const section = registry.getManualSection('mcu-gpio', '0-1')!;
    expect(section.unlocked).toBe(true);

    render(<SectionDetailView section={section} />);

    const copyBtn = screen.getByTestId('doc-copy-all-btn');
    expect(copyBtn).toHaveTextContent(/^전체 복사$/);
    expect(copyBtn.querySelector('svg[data-icon="copy"][aria-hidden="true"]')).not.toBeNull();

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const copiedText = writeText.mock.calls[0][0] as string;
    expect(copiedText).toBe(formatManualSectionToMarkdown(section));
    expect(copiedText).not.toContain('Live:');
    expect(copiedText).not.toContain('데이터시트 읽는 법');
    expect(copyBtn).toHaveTextContent(/^복사됨!$/);
    expect(copyBtn.querySelector('svg[data-icon="check"][aria-hidden="true"]')).not.toBeNull();

    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(copyBtn).toHaveTextContent(/^전체 복사$/);
  });

  it('does not render copy button when SectionDetailView is locked', () => {
    const registry = new CurriculumRegistry();
    const lockedSection = {
      ...registry.getManualSection('mcu-gpio', '0-1')!,
      unlocked: false,
    };

    render(<SectionDetailView section={lockedSection} />);
    expect(screen.queryByTestId('doc-copy-all-btn')).not.toBeInTheDocument();
  });

  it('copies unlocked ConceptDetailView as Markdown and hides button when locked', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    mockClipboard(writeText);

    const registry = new CurriculumRegistry();
    const concept = registry.getConceptEntry('concept-mmio', '0-1')!;
    expect(concept.unlocked).toBe(true);

    const { rerender } = render(
      <ConceptDetailView
        concept={concept}
        onOpenRelatedSection={vi.fn()}
      />,
    );

    const copyBtn = screen.getByTestId('doc-copy-all-btn');
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(writeText).toHaveBeenCalledWith(formatConceptEntryToMarkdown(concept));
    expect(copyBtn).toHaveTextContent(/^복사됨!$/);
    expect(copyBtn.querySelector('svg[data-icon="check"][aria-hidden="true"]')).not.toBeNull();

    rerender(
      <ConceptDetailView
        concept={{ ...concept, unlocked: false }}
        onOpenRelatedSection={vi.fn()}
      />,
    );
    expect(screen.queryByTestId('doc-copy-all-btn')).not.toBeInTheDocument();
  });

  it('resets copied state immediately when switching to another section', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    mockClipboard(writeText);

    const registry = new CurriculumRegistry();
    const firstSection = registry.getManualSection('mcu-gpio', '0-1')!;
    const secondSection = registry.getManualSection('mcu-memory-map', '0-1')!;

    const { rerender } = render(<SectionDetailView section={firstSection} />);

    await act(async () => {
      fireEvent.click(screen.getByTestId('doc-copy-all-btn'));
      await Promise.resolve();
    });
    expect(screen.getByTestId('doc-copy-all-btn')).toHaveTextContent(/^복사됨!$/);

    rerender(<SectionDetailView section={secondSection} />);
    expect(screen.getByTestId('doc-copy-all-btn')).toHaveTextContent(/^전체 복사$/);
  });

  it('keeps non-copied state and does not throw when clipboard writeText rejects', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('Clipboard blocked'));
    mockClipboard(writeText);

    const registry = new CurriculumRegistry();
    const section = registry.getManualSection('mcu-gpio', '0-1')!;

    render(<SectionDetailView section={section} />);

    const copyBtn = screen.getByTestId('doc-copy-all-btn');
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copyBtn).toHaveTextContent(/^전체 복사$/);
  });

  it('renders MermaidDiagramView for section.mermaidDiagrams and includes them in markdown copy', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    mockClipboard(writeText);

    const renderMock = vi.fn(
      async (def: string) => `<svg data-testid="manual-mermaid-svg" data-def="${def.length}"></svg>`,
    );
    const mockRenderer: MermaidRenderer = {
      render: renderMock,
      clearCache: vi.fn(),
    };

    const registry = new CurriculumRegistry();
    const section = {
      ...registry.getManualSection('mcu-gpio', '0-1')!,
      mermaidDiagrams: [
        {
          label: '테스트 상태 머신',
          code: 'stateDiagram-v2\n  [*] --> Ready',
        },
      ],
    };

    render(
      <MermaidRendererContext.Provider value={mockRenderer}>
        <SectionDetailView section={section} />
      </MermaidRendererContext.Provider>,
    );

    expect(screen.getByText('테스트 상태 머신')).toBeInTheDocument();
    expect(screen.getByTestId('mermaid-viewport')).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(MERMAID_DEBOUNCE_MS);
    });

    expect(renderMock).toHaveBeenCalledWith('stateDiagram-v2\n  [*] --> Ready');
    expect(screen.getByTestId('manual-mermaid-svg')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByTestId('doc-copy-all-btn'));
      await Promise.resolve();
    });
    expect(writeText).toHaveBeenCalledWith(formatManualSectionToMarkdown(section));
  });
});
