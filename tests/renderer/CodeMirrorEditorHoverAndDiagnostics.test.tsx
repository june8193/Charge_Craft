// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CodeMirrorEditor } from '../../src/renderer/workbench/CodeMirrorEditor';
import { WorkbenchShell } from '../../src/renderer/workbench/WorkbenchShell';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';
import type { BuildDiagnostic } from '../../src/core/build/DiagnosticsParser';
import type { SymbolHoverInfo } from '../../src/core/editor/SymbolHover';

if (typeof window.PointerEvent === 'undefined') {
  class PolyfillPointerEvent extends MouseEvent {
    readonly pointerId: number;
    constructor(type: string, params: PointerEventInit = {}) {
      super(type, params);
      this.pointerId = params.pointerId ?? 0;
    }
  }
  window.PointerEvent = PolyfillPointerEvent as unknown as typeof PointerEvent;
}

afterEach(() => {
  cleanup();
});

describe('CodeMirrorEditor inline diagnostics and unified hover card', () => {
  it('renders error and warning squiggly decorations and tracks their positions across document edits', () => {
    const code = 'int main(void) {\n  bad_call();\n  warn_var;\n  return 0;\n}\n';
    const diagnostics: BuildDiagnostic[] = [
      {
        stage: 'compile',
        stageLabel: '컴파일',
        severity: 'error',
        message: "use of undeclared identifier 'bad_call'",
        explanation: 'manual explanation should not appear in hover',
        file: 'src/main.c',
        line: 2,
        column: 3,
        manualSectionId: 'c-syntax',
      },
      {
        stage: 'compile',
        stageLabel: '컴파일',
        severity: 'warning',
        message: 'expression result unused',
        explanation: 'manual explanation should not appear in hover',
        file: 'src/main.c',
        line: 3,
        column: 3,
        manualSectionId: 'c-syntax',
      },
    ];

    render(
      <CodeMirrorEditor
        value={code}
        filePath="src/main.c"
        diagnostics={diagnostics}
        onChange={() => {}}
      />,
    );

    const editorHost = screen.getByTestId('codemirror-editor');
    const errorEl = editorHost.querySelector('.cm-diagnostic-error');
    const warningEl = editorHost.querySelector('.cm-diagnostic-warning');
    expect(errorEl).not.toBeNull();
    expect(errorEl?.textContent).toBe('bad_call');
    expect(warningEl).not.toBeNull();
    expect(warningEl?.textContent).toBe('warn_var');

    // Simulate hovering over the error decoration
    fireEvent.mouseMove(errorEl!, { clientX: 20, clientY: 20, bubbles: true });
    const hoverCard = screen.getByTestId('editor-hover-card');
    expect(hoverCard).toHaveTextContent("use of undeclared identifier 'bad_call'");
    expect(hoverCard).not.toHaveTextContent('Datasheet');
    expect(hoverCard).not.toHaveTextContent('manual explanation should not appear in hover');

    // Leave clears hover card
    fireEvent.mouseLeave(editorHost.querySelector('.cm-editor') ?? editorHost);
    expect(screen.queryByTestId('editor-hover-card')).toBeNull();
  });

  it('shows unified hover card with both diagnostic and symbol signature, kind badge, file:line, and doc comment', () => {
    const code = 'gpio_init(1);\n';
    const diagnostics: BuildDiagnostic[] = [
      {
        stage: 'compile',
        stageLabel: '컴파일',
        severity: 'warning',
        message: 'implicit conversion loses integer precision',
        explanation: 'Should not appear',
        file: 'src/main.c',
        line: 1,
        column: 1,
        manualSectionId: 'mcu-gpio',
      },
    ];
    const symbolInfo: SymbolHoverInfo = {
      name: 'gpio_init',
      kind: 'function',
      kindLabel: 'function',
      signature: 'void gpio_init(uint8_t pin)',
      file: 'src/gpio.c',
      line: 12,
      docComment: 'Initializes the target GPIO pin.',
    };

    render(
      <CodeMirrorEditor
        value={code}
        filePath="src/main.c"
        diagnostics={diagnostics}
        getSymbolHoverInfo={(offset) => (offset >= 0 && offset <= 9 ? symbolInfo : null)}
        onChange={() => {}}
      />,
    );

    const editorHost = screen.getByTestId('codemirror-editor');
    const targetEl = editorHost.querySelector('.cm-diagnostic-warning')!;
    fireEvent.mouseMove(targetEl, { clientX: 15, clientY: 15, bubbles: true });

    const hoverCard = screen.getByTestId('editor-hover-card');
    expect(hoverCard).toHaveTextContent('implicit conversion loses integer precision');
    expect(hoverCard).toHaveTextContent('function');
    expect(hoverCard).toHaveTextContent('void gpio_init(uint8_t pin)');
    expect(hoverCard).toHaveTextContent('src/gpio.c:12');
    expect(hoverCard).toHaveTextContent('Initializes the target GPIO pin.');
    expect(hoverCard).not.toHaveTextContent('Datasheet');
    expect(hoverCard).not.toHaveTextContent('Should not appear');
  });

  it('tracks diagnostic spans through CodeMirror document change transactions', async () => {
    const { EditorState } = await import('@codemirror/state');
    const { EditorView } = await import('@codemirror/view');
    const { diagnosticField, setDiagnosticSpansEffect } = await import(
      '../../src/renderer/workbench/CodeMirrorEditor'
    );
    const { computeDiagnosticSpans } = await import('../../src/core/editor/InlineDiagnostics');

    const initialDoc = 'int main(void) {\n  bad_call();\n}\n';
    const diags: BuildDiagnostic[] = [
      {
        stage: 'compile',
        stageLabel: '컴파일',
        severity: 'error',
        message: 'undeclared',
        explanation: '',
        file: 'src/main.c',
        line: 2,
        column: 3,
        manualSectionId: 'c-syntax',
      },
    ];
    const spans = computeDiagnosticSpans(initialDoc, 'src/main.c', diags);
    const container = document.createElement('div');
    document.body.appendChild(container);
    const view = new EditorView({
      state: EditorState.create({
        doc: initialDoc,
        extensions: [diagnosticField],
      }),
      parent: container,
    });

    view.dispatch({ effects: setDiagnosticSpansEffect.of(spans) });
    expect(view.state.field(diagnosticField).spans[0].from).toBe(initialDoc.indexOf('bad_call'));

    // Insert a comment line at the top of the document
    const inserted = '// header\n';
    view.dispatch({ changes: { from: 0, insert: inserted } });

    const updatedSpan = view.state.field(diagnosticField).spans[0];
    expect(updatedSpan.from).toBe(initialDoc.indexOf('bad_call') + inserted.length);
    expect(view.state.doc.sliceString(updatedSpan.from, updatedSpan.to)).toBe('bad_call');

    view.destroy();
    container.remove();
  });

  it('integrates with WorkbenchShell to display symbol hover signature card without Datasheet links', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });

    await bridge.saveWorkspace({
      playerFiles: [
        {
          path: 'src/main.c',
          content: '#include "helper.h"\n\nint main(void) {\n  helper_init();\n  return 0;\n}\n',
          mtimeSeq: initial.playerFiles[0]?.mtimeSeq ?? 1,
        },
        {
          path: 'include/helper.h',
          content: '/** Initializes helper module. */\nvoid helper_init(void);\n',
          mtimeSeq: 1,
        },
        {
          path: 'src/helper.c',
          content: '#include "helper.h"\n\nvoid helper_init(void) {}\n',
          mtimeSeq: 1,
        },
      ],
      layout: initial.layout,
      stageProgress: initial.stageProgress,
    });

    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('codemirror-editor')).toBeInTheDocument();
    });

    const editorHost = screen.getByTestId('codemirror-editor');
    const lines = Array.from(editorHost.querySelectorAll('.cm-line'));
    const callLine = lines.find((l) => l.textContent?.includes('helper_init()'));
    expect(callLine).toBeDefined();

    // Find the text node containing 'helper_init'
    const walker = document.createTreeWalker(callLine!, NodeFilter.SHOW_TEXT);
    let targetNode: Node | null = null;
    while (walker.nextNode()) {
      if (walker.currentNode.textContent?.includes('helper_init')) {
        targetNode = walker.currentNode;
        break;
      }
    }
    expect(targetNode).not.toBeNull();

    fireEvent.mouseMove(targetNode!, { clientX: 20, clientY: 20, bubbles: true });
    const hoverCard = await screen.findByTestId('editor-hover-card');
    expect(hoverCard).toHaveTextContent('function');
    expect(hoverCard).toHaveTextContent('void helper_init(void)');
    expect(hoverCard).toHaveTextContent('src/helper.c:3');
    expect(hoverCard).toHaveTextContent('Initializes helper module.');
    expect(hoverCard).not.toHaveTextContent('Datasheet');
  });
});
