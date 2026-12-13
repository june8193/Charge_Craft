// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import mermaid from 'mermaid';
import { CurriculumRegistry } from '../../src/core/curriculum/CurriculumRegistry';
import { MermaidDiagramView } from '../../src/renderer/workbench/MermaidDiagramView';
import { WysiwygMarkdownEditor } from '../../src/renderer/workbench/WysiwygMarkdownEditor';
import type { MermaidRenderer } from '../../src/renderer/workbench/mermaidRenderer';

afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

function createMockRenderer(
  impl?: (definition: string) => Promise<string>,
): MermaidRenderer & { renderMock: ReturnType<typeof vi.fn> } {
  const renderMock = vi.fn(
    impl ??
      (async (def: string) =>
        `<svg data-testid="mock-mermaid-svg" data-def="${def.replace(/"/g, '&quot;')}"><rect width="100" height="40" /></svg>`),
  );
  return {
    render: renderMock,
    clearCache: vi.fn(),
    renderMock,
  };
}

describe('MermaidDiagramView: debounce, error isolation, zoom/pan/reset, and resize', () => {
  it('debounces rendering by 250ms and retains last valid SVG with inline error banner on syntax error', async () => {
    vi.useFakeTimers();
    const renderer = createMockRenderer(async (def) => {
      if (def.includes('BROKEN')) {
        throw new Error('Syntax error at line 2');
      }
      return `<svg data-testid="rendered-svg"><text>${def}</text></svg>`;
    });

    const onZoomChange = vi.fn();
    const onPanChange = vi.fn();

    const { rerender } = render(
      <MermaidDiagramView
        code={'flowchart TD\n  A --> B'}
        zoom={1}
        pan={{ x: 0, y: 0 }}
        onZoomChange={onZoomChange}
        onPanChange={onPanChange}
        renderer={renderer}
      />,
    );

    // Not rendered immediately before 250ms debounce
    expect(renderer.renderMock).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(249);
    });
    expect(renderer.renderMock).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(renderer.renderMock).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('rendered-svg')).toBeInTheDocument();
    expect(screen.queryByTestId('mermaid-error-banner')).not.toBeInTheDocument();

    // Update with invalid syntax -> after 250ms, error banner appears AND previous valid SVG stays visible
    rerender(
      <MermaidDiagramView
        code={'flowchart TD\n  BROKEN'}
        zoom={1}
        pan={{ x: 0, y: 0 }}
        onZoomChange={onZoomChange}
        onPanChange={onPanChange}
        renderer={renderer}
      />,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });
    expect(screen.getByTestId('rendered-svg')).toBeInTheDocument();
    const banner = screen.getByTestId('mermaid-error-banner');
    expect(banner).toHaveTextContent('Syntax error at line 2');
  });

  it('shows fallback error box when initial render fails without any prior valid SVG', async () => {
    vi.useFakeTimers();
    const renderer = createMockRenderer(async () => {
      throw new Error('Initial parse failure');
    });

    render(
      <MermaidDiagramView
        code={'invalid'}
        zoom={1}
        pan={{ x: 0, y: 0 }}
        onZoomChange={vi.fn()}
        onPanChange={vi.fn()}
        renderer={renderer}
      />,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });

    const fallback = screen.getByTestId('mermaid-error-fallback');
    expect(fallback).toHaveTextContent('Initial parse failure');
    expect(screen.queryByTestId('mermaid-error-banner')).not.toBeInTheDocument();
  });

  it('supports Ctrl+wheel zoom (clamped 0.4x~3.0x), drag pan, and bottom resize handle (140px~760px drag, keyboard, double-click reset)', async () => {
    vi.useFakeTimers();
    const renderer = createMockRenderer();
    const onZoomChange = vi.fn();
    const onPanChange = vi.fn();

    render(
      <MermaidDiagramView
        code={'flowchart TD\n  A --> B'}
        zoom={1}
        pan={{ x: 0, y: 0 }}
        onZoomChange={onZoomChange}
        onPanChange={onPanChange}
        renderer={renderer}
      />,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });

    const viewport = screen.getByTestId('mermaid-viewport');
    expect(viewport.style.height).toBe('280px');

    // Ctrl+wheel zoom in
    fireEvent.wheel(viewport, { deltaY: -100, ctrlKey: true });
    expect(onZoomChange).toHaveBeenCalledWith(1.15);

    // Drag pan
    fireEvent.mouseDown(viewport, { button: 0, clientX: 100, clientY: 100 });
    fireEvent.mouseMove(window, { clientX: 135, clientY: 125 });
    fireEvent.mouseUp(window);
    expect(onPanChange).toHaveBeenLastCalledWith({ x: 35, y: 25 });

    // Resize handle: drag, keyboard, double-click reset
    const handle = screen.getByTestId('mermaid-resize-handle');
    fireEvent.mouseDown(handle, { button: 0, clientY: 300 });
    fireEvent.mouseMove(window, { clientY: 420 }); // +120 -> 400px
    fireEvent.mouseUp(window);
    expect(viewport.style.height).toBe('400px');

    // Clamp to max 760px via End key
    fireEvent.keyDown(handle, { key: 'End' });
    expect(viewport.style.height).toBe('760px');

    // Clamp to min 140px via Home key
    fireEvent.keyDown(handle, { key: 'Home' });
    expect(viewport.style.height).toBe('140px');

    // ArrowDown +20px -> 160px
    fireEvent.keyDown(handle, { key: 'ArrowDown' });
    expect(viewport.style.height).toBe('160px');

    // Double-click resets to default 280px
    fireEvent.doubleClick(handle);
    expect(viewport.style.height).toBe('280px');
  });
});

describe('MarkdownCodeBlockNodeView & WysiwygMarkdownEditor Mermaid integration', () => {
  it('inserts a default flowchart TD block via Mermaid 삽입 button, renders NodeView with code toggle & zoom controls, and supports language switching', async () => {
    vi.useFakeTimers();
    const renderer = createMockRenderer();
    const onChange = vi.fn();

    render(
      <WysiwygMarkdownEditor
        value={'# 메모\n\n본문입니다.\n'}
        onChange={onChange}
        mermaidRenderer={renderer}
      />,
    );

    const insertBtn = screen.getByRole('button', { name: 'Mermaid 삽입' });
    fireEvent.click(insertBtn);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });

    expect(screen.getByTestId('mermaid-codeblock')).toBeInTheDocument();
    expect(screen.getByTestId('mock-mermaid-svg')).toBeInTheDocument();

    // Code editor is collapsed by default for mermaid blocks
    const toggleBtn = screen.getByTestId('mermaid-toggle-code');
    expect(toggleBtn).toHaveTextContent('코드 편집');
    const pre = screen.getByTestId('codeblock-source');
    expect(pre).toHaveAttribute('hidden');

    // Toggle to edit code
    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveTextContent('코드 숨기기');
    expect(pre).not.toHaveAttribute('hidden');

    // Zoom controls (+, -, 100% reset)
    const zoomIn = screen.getByTestId('mermaid-zoom-in');
    const zoomOut = screen.getByTestId('mermaid-zoom-out');
    const zoomReset = screen.getByTestId('mermaid-zoom-reset');
    expect(zoomReset).toHaveTextContent('100%');

    fireEvent.click(zoomIn);
    expect(zoomReset).toHaveTextContent('120%');

    fireEvent.click(zoomOut);
    expect(zoomReset).toHaveTextContent('100%');

    fireEvent.click(zoomIn);
    fireEvent.click(zoomReset);
    expect(zoomReset).toHaveTextContent('100%');

    // Switch language from mermaid to c -> switches to normal code block without MermaidDiagramView
    const langSelect = screen.getByLabelText('코드 블록 언어');
    await act(async () => {
      fireEvent.change(langSelect, { target: { value: 'c' } });
      await Promise.resolve();
    });
    expect(screen.queryByTestId('mermaid-viewport')).not.toBeInTheDocument();
    expect(screen.getByTestId('codeblock-source')).not.toHaveAttribute('hidden');

    // Switch back from c to mermaid -> restores MermaidDiagramView
    await act(async () => {
      fireEvent.change(langSelect, { target: { value: 'mermaid' } });
      await Promise.resolve();
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });
    expect(screen.getByTestId('mermaid-viewport')).toBeInTheDocument();
  });

  it('disables language switching in readOnly mode while keeping diagram viewing and zoom/pan functional', async () => {
    vi.useFakeTimers();
    const renderer = createMockRenderer();

    render(
      <WysiwygMarkdownEditor
        value={'```mermaid\nflowchart TD\n  A --> B\n```\n'}
        onChange={vi.fn()}
        readOnly={true}
        mermaidRenderer={renderer}
      />,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });

    expect(screen.getByTestId('mermaid-codeblock')).toBeInTheDocument();
    expect(screen.getByLabelText('코드 블록 언어')).toBeDisabled();
    expect(screen.getByTestId('mock-mermaid-svg')).toBeInTheDocument();
  });

  it('parses all Reference Manual mermaidDiagrams without syntax errors', async () => {
    mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' });
    const registry = new CurriculumRegistry();
    const sections = registry.getManualSectionsByTab('iec', 'ch5-cert');
    const diagrams = sections.flatMap((s) => s.mermaidDiagrams ?? []);
    expect(diagrams.length).toBeGreaterThanOrEqual(3);

    for (const diagram of diagrams) {
      const result = await mermaid.parse(diagram.code);
      expect(result, `Mermaid syntax check failed for "${diagram.label}"`).toBeTruthy();
    }
  });
});
