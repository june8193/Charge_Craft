// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { EditorState, type Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { basicSetup } from 'codemirror';
import { autocompletion, startCompletion } from '@codemirror/autocomplete';
import {
  CodeMirrorEditor,
  buildModeExtension,
  buildReadOnlyExtension,
} from '../../src/renderer/workbench/CodeMirrorEditor';

afterEach(() => {
  cleanup();
});

function createEditorView(options: {
  doc: string;
  anchor?: number;
  head?: number;
  isMakefile?: boolean;
  readOnly?: boolean;
  extraExtensions?: Extension[];
}) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const state = EditorState.create({
    doc: options.doc,
    selection: {
      anchor: options.anchor ?? 0,
      head: options.head ?? options.anchor ?? 0,
    },
    extensions: [
      basicSetup,
      buildModeExtension(options.isMakefile ?? false),
      buildReadOnlyExtension(options.readOnly ?? false),
      ...(options.extraExtensions ?? []),
    ],
  });
  const view = new EditorView({ state, parent: container });
  view.focus();
  return {
    view,
    destroy: () => {
      view.destroy();
      container.remove();
    },
  };
}

function pressTab(target: HTMLElement, shiftKey = false): KeyboardEvent {
  const event = new KeyboardEvent('keydown', {
    key: 'Tab',
    code: 'Tab',
    shiftKey,
    bubbles: true,
    cancelable: true,
  });
  target.dispatchEvent(event);
  return event;
}

describe('CodeMirrorEditor Tab / Shift+Tab indentation', () => {
  it('inserts 2 spaces at column 0 in C/H mode', () => {
    const { view, destroy } = createEditorView({ doc: 'int x;', anchor: 0 });
    try {
      const ev = pressTab(view.contentDOM);
      expect(ev.defaultPrevented).toBe(true);
      expect(view.state.doc.toString()).toBe('  int x;');
      expect(view.state.selection.main.head).toBe(2);
    } finally {
      destroy();
    }
  });

  it('aligns to the next 2-space tab stop mid-line in C/H mode', () => {
    // col 1 (" ") -> inserts 1 space to col 2
    {
      const { view, destroy } = createEditorView({ doc: ' ', anchor: 1 });
      try {
        pressTab(view.contentDOM);
        expect(view.state.doc.toString()).toBe('  ');
        expect(view.state.selection.main.head).toBe(2);
      } finally {
        destroy();
      }
    }

    // col 3 ("int") -> inserts 1 space to col 4
    {
      const { view, destroy } = createEditorView({ doc: 'int', anchor: 3 });
      try {
        pressTab(view.contentDOM);
        expect(view.state.doc.toString()).toBe('int ');
        expect(view.state.selection.main.head).toBe(4);
      } finally {
        destroy();
      }
    }

    // col 4 ("int ") -> inserts 2 spaces to col 6
    {
      const { view, destroy } = createEditorView({ doc: 'int ', anchor: 4 });
      try {
        pressTab(view.contentDOM);
        expect(view.state.doc.toString()).toBe('int   ');
        expect(view.state.selection.main.head).toBe(6);
      } finally {
        destroy();
      }
    }
  });

  it('indents all selected lines by 2 spaces without overwriting text on multi-line selection in C/H mode', () => {
    const doc = 'int a = 1;\nint b = 2;';
    const { view, destroy } = createEditorView({
      doc,
      anchor: 0,
      head: doc.length,
    });
    try {
      const ev = pressTab(view.contentDOM);
      expect(ev.defaultPrevented).toBe(true);
      expect(view.state.doc.toString()).toBe('  int a = 1;\n  int b = 2;');
    } finally {
      destroy();
    }
  });

  it('outdents current and multi-line selections on Shift+Tab in C/H mode and consumes Tab even at col 0', () => {
    // Multi-line outdent
    {
      const doc = '  int a = 1;\n  int b = 2;';
      const { view, destroy } = createEditorView({
        doc,
        anchor: 0,
        head: doc.length,
      });
      try {
        const ev = pressTab(view.contentDOM, true);
        expect(ev.defaultPrevented).toBe(true);
        expect(view.state.doc.toString()).toBe('int a = 1;\nint b = 2;');
      } finally {
        destroy();
      }
    }

    // Single line with no indentation still consumes Shift+Tab
    {
      const { view, destroy } = createEditorView({ doc: 'int a = 1;', anchor: 0 });
      try {
        const ev = pressTab(view.contentDOM, true);
        expect(ev.defaultPrevented).toBe(true);
        expect(view.state.doc.toString()).toBe('int a = 1;');
      } finally {
        destroy();
      }
    }
  });

  it('inserts literal tab on single cursor in Makefile mode', () => {
    const { view, destroy } = createEditorView({
      doc: '$(CC) -c main.c',
      anchor: 0,
      isMakefile: true,
    });
    try {
      const ev = pressTab(view.contentDOM);
      expect(ev.defaultPrevented).toBe(true);
      expect(view.state.doc.toString()).toBe('\t$(CC) -c main.c');
      expect(view.state.selection.main.head).toBe(1);
    } finally {
      destroy();
    }
  });

  it('prepends literal tab to each selected line on multi-line selection in Makefile mode', () => {
    const doc = '$(CC) -c a.c\n$(CC) -c b.c';
    const { view, destroy } = createEditorView({
      doc,
      anchor: 0,
      head: doc.length,
      isMakefile: true,
    });
    try {
      const ev = pressTab(view.contentDOM);
      expect(ev.defaultPrevented).toBe(true);
      expect(view.state.doc.toString()).toBe('\t$(CC) -c a.c\n\t$(CC) -c b.c');
    } finally {
      destroy();
    }
  });

  it('removes leading tab on Shift+Tab in Makefile mode', () => {
    const doc = '\t$(CC) -c a.c\n\t$(CC) -c b.c';
    const { view, destroy } = createEditorView({
      doc,
      anchor: 0,
      head: doc.length,
      isMakefile: true,
    });
    try {
      const ev = pressTab(view.contentDOM, true);
      expect(ev.defaultPrevented).toBe(true);
      expect(view.state.doc.toString()).toBe('$(CC) -c a.c\n$(CC) -c b.c');
    } finally {
      destroy();
    }
  });

  it('does not mutate or prevent default on Tab / Shift+Tab when readOnly is true', () => {
    const { view, destroy } = createEditorView({
      doc: '  int x = 1;',
      anchor: 2,
      readOnly: true,
    });
    try {
      const tabEv = pressTab(view.contentDOM, false);
      expect(tabEv.defaultPrevented).toBe(false);
      expect(view.state.doc.toString()).toBe('  int x = 1;');

      const shiftTabEv = pressTab(view.contentDOM, true);
      expect(shiftTabEv.defaultPrevented).toBe(false);
      expect(view.state.doc.toString()).toBe('  int x = 1;');
    } finally {
      destroy();
    }
  });

  it('accepts active autocomplete suggestion on Tab instead of inserting spaces', async () => {
    const { view, destroy } = createEditorView({
      doc: 'GPIO_',
      anchor: 5,
      extraExtensions: [
        autocompletion({
          interactionDelay: 0,
          override: [
            () => ({
              from: 0,
              options: [{ label: 'GPIO_OUT', type: 'constant' }],
            }),
          ],
        }),
      ],
    });
    try {
      startCompletion(view);
      // Wait a microtask for async completion source to populate
      await vi.waitFor(() => {
        expect(view.dom.querySelector('.cm-tooltip-autocomplete')).not.toBeNull();
      });

      const ev = pressTab(view.contentDOM);
      expect(ev.defaultPrevented).toBe(true);
      expect(view.state.doc.toString()).toBe('GPIO_OUT');
    } finally {
      destroy();
    }
  });

  it('integrates Tab indentation in the CodeMirrorEditor React component', () => {
    const onChange = vi.fn();
    render(<CodeMirrorEditor value="int main(void) {}" onChange={onChange} />);
    const cmHost = screen.getByTestId('codemirror-editor');
    const content = cmHost.querySelector('.cm-content') as HTMLElement;
    expect(content).not.toBeNull();
    content.focus();

    const ev = pressTab(content);
    expect(ev.defaultPrevented).toBe(true);
    expect(onChange).toHaveBeenCalledWith('  int main(void) {}');
  });
});
