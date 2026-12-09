// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { CodeMirrorEditor } from '../../src/renderer/workbench/CodeMirrorEditor';

afterEach(() => {
  cleanup();
});

describe('CodeMirrorEditor navigation (F12, Ctrl+Click, Ctrl+Hover, Context Menu)', () => {
  it('triggers onGoToDefinition on F12 at current cursor position', () => {
    const onGoToDefinition = vi.fn();
    render(
      <CodeMirrorEditor
        value={'void gpio_set(void);\nint main(void) {\n  gpio_set();\n  return 0;\n}\n'}
        onChange={() => {}}
        jumpToLocation={{ line: 3, column: 5, seq: 1 }}
        onGoToDefinition={onGoToDefinition}
      />,
    );

    const cmContent = screen.getByTestId('codemirror-editor').querySelector('.cm-content')!;
    fireEvent.keyDown(cmContent, { key: 'F12', code: 'F12', bubbles: true, cancelable: true });

    expect(onGoToDefinition).toHaveBeenCalledTimes(1);
    // Line 3, column 5 is inside "gpio_set"
    const calledOffset = onGoToDefinition.mock.calls[0][0] as number;
    const doc = 'void gpio_set(void);\nint main(void) {\n  gpio_set();\n  return 0;\n}\n';
    expect(doc.slice(calledOffset - 2, calledOffset + 6)).toBe('gpio_set');
  });

  it('shows underline link decoration and pointer class on Ctrl+hover over navigable symbol and triggers onGoToDefinition on Ctrl+click', () => {
    const code = 'gpio_set();\n';
    const onGoToDefinition = vi.fn();
    const getHoverLinkRange = vi.fn((offset: number) =>
      offset >= 0 && offset <= 8 ? { from: 0, to: 8 } : null,
    );

    const { container } = render(
      <CodeMirrorEditor
        value={code}
        onChange={() => {}}
        onGoToDefinition={onGoToDefinition}
        getHoverLinkRange={getHoverLinkRange}
      />,
    );

    const editorHost = screen.getByTestId('codemirror-editor');
    const cmLine = editorHost.querySelector('.cm-line')!;
    const textNode = cmLine.firstChild ?? cmLine;

    // Hover with Ctrl held
    fireEvent.mouseMove(textNode, { ctrlKey: true, clientX: 10, clientY: 10, bubbles: true });

    expect(container.querySelector('.cc-codemirror-wrap.is-ctrl-link-hover')).not.toBeNull();
    expect(editorHost.querySelector('.cm-definition-link')).not.toBeNull();

    // Release Ctrl -> clears link decoration
    fireEvent.keyUp(window, { key: 'Control', bubbles: true });
    expect(container.querySelector('.cc-codemirror-wrap.is-ctrl-link-hover')).toBeNull();
    expect(editorHost.querySelector('.cm-definition-link')).toBeNull();

    // Ctrl+click triggers onGoToDefinition
    fireEvent.mouseDown(textNode, {
      ctrlKey: true,
      button: 0,
      clientX: 10,
      clientY: 10,
      bubbles: true,
      cancelable: true,
    });
    expect(onGoToDefinition).toHaveBeenCalledTimes(1);
  });

  it('opens custom context menu on right-click with "정의로 이동 (F12)" and triggers onGoToDefinition', () => {
    const code = 'gpio_set();\n';
    const onGoToDefinition = vi.fn();

    render(
      <CodeMirrorEditor
        value={code}
        onChange={() => {}}
        onGoToDefinition={onGoToDefinition}
      />,
    );

    const editorHost = screen.getByTestId('codemirror-editor');
    const cmLine = editorHost.querySelector('.cm-line')!;
    fireEvent.contextMenu(cmLine, { clientX: 40, clientY: 50, bubbles: true, cancelable: true });

    const menu = screen.getByTestId('editor-context-menu');
    expect(menu).toBeInTheDocument();
    const gotoItem = screen.getByTestId('editor-context-goto-definition');
    expect(gotoItem).toHaveTextContent('정의로 이동 (F12)');

    fireEvent.click(gotoItem);
    expect(onGoToDefinition).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('editor-context-menu')).not.toBeInTheDocument();
  });

  it('triggers onFindReferences on Shift+F12 and via context menu "레퍼런스 찾기 (Shift+F12)"', () => {
    const onFindReferences = vi.fn();
    render(
      <CodeMirrorEditor
        value={'void gpio_set(void);\nint main(void) {\n  gpio_set();\n  return 0;\n}\n'}
        onChange={() => {}}
        jumpToLocation={{ line: 3, column: 5, seq: 1 }}
        onGoToDefinition={() => {}}
        onFindReferences={onFindReferences}
      />,
    );

    const editorHost = screen.getByTestId('codemirror-editor');
    const cmContent = editorHost.querySelector('.cm-content')!;
    fireEvent.keyDown(cmContent, {
      key: 'F12',
      code: 'F12',
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });

    expect(onFindReferences).toHaveBeenCalledTimes(1);

    const cmLine = editorHost.querySelector('.cm-line')!;
    fireEvent.contextMenu(cmLine, { clientX: 40, clientY: 50, bubbles: true, cancelable: true });

    const findRefsItem = screen.getByTestId('editor-context-find-references');
    expect(findRefsItem).toHaveTextContent('레퍼런스 찾기 (Shift+F12)');
    fireEvent.click(findRefsItem);

    expect(onFindReferences).toHaveBeenCalledTimes(2);
    expect(screen.queryByTestId('editor-context-menu')).not.toBeInTheDocument();
  });

  it('does not show C navigation context menu or Ctrl hover links in Makefile mode', () => {
    const onGoToDefinition = vi.fn();
    render(
      <CodeMirrorEditor
        value={'all:\n\tclang main.c\n'}
        onChange={() => {}}
        isMakefile
        onGoToDefinition={onGoToDefinition}
        getHoverLinkRange={() => ({ from: 0, to: 3 })}
      />,
    );

    const cmLine = screen.getByTestId('codemirror-editor').querySelector('.cm-line')!;
    fireEvent.mouseMove(cmLine, { ctrlKey: true, clientX: 10, clientY: 10, bubbles: true });
    expect(screen.getByTestId('codemirror-editor').querySelector('.cm-definition-link')).toBeNull();

    fireEvent.contextMenu(cmLine, { clientX: 20, clientY: 20, bubbles: true });
    expect(screen.queryByTestId('editor-context-menu')).not.toBeInTheDocument();
  });

  it('reports cursor (line, column) via onCursorChange and triggers Alt+ArrowLeft / Alt+ArrowRight navigation', () => {
    const onCursorChange = vi.fn();
    const onNavigateBack = vi.fn();
    const onNavigateForward = vi.fn();

    render(
      <CodeMirrorEditor
        value={'int a = 1;\nint b = 2;\n'}
        onChange={() => {}}
        jumpToLocation={{ line: 2, column: 5, seq: 1 }}
        onCursorChange={onCursorChange}
        onNavigateBack={onNavigateBack}
        onNavigateForward={onNavigateForward}
      />,
    );

    expect(onCursorChange).toHaveBeenLastCalledWith(2, 5);

    const cmContent = screen.getByTestId('codemirror-editor').querySelector('.cm-content')!;
    const backEvent = new KeyboardEvent('keydown', {
      key: 'ArrowLeft',
      code: 'ArrowLeft',
      altKey: true,
      bubbles: true,
      cancelable: true,
    });
    cmContent.dispatchEvent(backEvent);
    expect(onNavigateBack).toHaveBeenCalledTimes(1);
    expect(backEvent.defaultPrevented).toBe(true);

    const forwardEvent = new KeyboardEvent('keydown', {
      key: 'ArrowRight',
      code: 'ArrowRight',
      altKey: true,
      bubbles: true,
      cancelable: true,
    });
    cmContent.dispatchEvent(forwardEvent);
    expect(onNavigateForward).toHaveBeenCalledTimes(1);
    expect(forwardEvent.defaultPrevented).toBe(true);
  });
});
