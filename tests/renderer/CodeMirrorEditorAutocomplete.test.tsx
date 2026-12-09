// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { CompletionContext, CompletionResult } from '@codemirror/autocomplete';
import { CodeMirrorEditor } from '../../src/renderer/workbench/CodeMirrorEditor';
import { WorkbenchShell } from '../../src/renderer/workbench/WorkbenchShell';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';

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

describe('CodeMirrorEditor workspace autocomplete', () => {
  it('shows workspace completions with detail and icon in C mode when triggered', async () => {
    const getCompletions = vi.fn((context: CompletionContext): CompletionResult | null => ({
      from: 0,
      to: context.pos,
      options: [
        {
          label: 'gpio_init',
          type: 'function',
          detail: 'void gpio_init(int pin) · src/gpio.c',
        },
      ],
    }));

    render(
      <CodeMirrorEditor
        value="gpio"
        filePath="src/main.c"
        isMakefile={false}
        getCompletions={getCompletions}
        onChange={() => {}}
      />,
    );

    const editorHost = screen.getByTestId('codemirror-editor');
    const contentEl = editorHost.querySelector('.cm-content') as HTMLElement;
    expect(contentEl).not.toBeNull();

    // Move cursor to end of "gpio" and trigger Ctrl+Space
    fireEvent.focus(contentEl);
    fireEvent.keyDown(contentEl, { key: ' ', code: 'Space', ctrlKey: true, bubbles: true });

    await waitFor(() => {
      const tooltip = document.querySelector('.cm-tooltip-autocomplete');
      expect(tooltip).not.toBeNull();
      expect(tooltip?.textContent).toContain('gpio_init');
      expect(tooltip?.textContent).toContain('void gpio_init(int pin) · src/gpio.c');
      expect(tooltip?.querySelector('.cm-completionIcon-function')).not.toBeNull();
    });
    expect(getCompletions).toHaveBeenCalled();
  });

  it('disables C workspace completions in Makefile mode', async () => {
    const getCompletions = vi.fn((): CompletionResult | null => ({
      from: 0,
      to: 4,
      options: [{ label: 'gpio_init', type: 'function', detail: 'void gpio_init(int pin)' }],
    }));

    render(
      <CodeMirrorEditor
        value="gpio"
        filePath="Makefile"
        isMakefile={true}
        getCompletions={getCompletions}
        onChange={() => {}}
      />,
    );

    const editorHost = screen.getByTestId('codemirror-editor');
    const contentEl = editorHost.querySelector('.cm-content') as HTMLElement;
    fireEvent.focus(contentEl);
    fireEvent.keyDown(contentEl, { key: ' ', code: 'Space', ctrlKey: true, bubbles: true });

    await new Promise((r) => setTimeout(r, 150));
    expect(getCompletions).not.toHaveBeenCalled();
    expect(document.querySelector('.cm-tooltip-autocomplete')).toBeNull();
  });

  it('integrates with WorkbenchShell to suggest indexed workspace symbols in C files', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });

    await bridge.saveWorkspace({
      playerFiles: [
        {
          path: 'src/main.c',
          content: '#include "helper.h"\n\nint main(void) {\n  return 0;\n}\n',
          mtimeSeq: initial.playerFiles[0]?.mtimeSeq ?? 1,
        },
        {
          path: 'include/helper.h',
          content: 'void helper_init(void);\n',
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
    const contentEl = editorHost.querySelector('.cm-content') as HTMLElement;
    fireEvent.focus(contentEl);
    fireEvent.keyDown(contentEl, { key: ' ', code: 'Space', ctrlKey: true, bubbles: true });

    await waitFor(() => {
      const tooltip = document.querySelector('.cm-tooltip-autocomplete');
      expect(tooltip).not.toBeNull();
      expect(tooltip?.textContent).toContain('helper_init');
      expect(tooltip?.textContent).toContain('src/helper.c');
    });
  });
});
