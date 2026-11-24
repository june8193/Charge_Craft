import { useEffect, useRef, useState } from 'react';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { basicSetup } from 'codemirror';
import { cpp } from '@codemirror/lang-cpp';
import { oneDark } from '@codemirror/theme-one-dark';

export interface EditorJumpLocation {
  line: number;
  column?: number | null;
  seq: number;
}

interface CodeMirrorEditorProps {
  value: string;
  onChange: (nextValue: string) => void;
  jumpToLocation?: EditorJumpLocation | null;
}

export function CodeMirrorEditor({ value, onChange, jumpToLocation }: CodeMirrorEditorProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const [cursorLine, setCursorLine] = useState(1);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) {
      return;
    }

    const state = EditorState.create({
      doc: value,
      extensions: [
        basicSetup,
        cpp(),
        oneDark,
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            onChangeRef.current(update.state.doc.toString());
          }
          if (update.selectionSet || update.docChanged) {
            const head = update.state.selection.main.head;
            setCursorLine(update.state.doc.lineAt(head).number);
          }
        }),
        EditorView.theme(
          {
            '&': {
              height: '100%',
              fontSize: '13px',
              backgroundColor: '#1a1a1e',
              color: '#d4d4d8',
            },
            '.cm-scroller': {
              overflow: 'auto',
              fontFamily: "'JetBrains Mono', Consolas, 'Courier New', monospace",
            },
            '.cm-gutters': {
              backgroundColor: '#1f1f23',
              color: '#71717a',
              borderRight: '1px solid #2b2b31',
            },
            '.cm-activeLine': {
              backgroundColor: 'rgba(255, 255, 255, 0.04)',
            },
            '.cm-activeLineGutter': {
              backgroundColor: '#27272a',
              color: '#d4d4d8',
            },
            '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {
              backgroundColor: 'rgba(78, 139, 201, 0.28)',
            },
            '.cm-cursor': {
              borderLeftColor: '#f4f4f5',
            },
          },
          { dark: true },
        ),
      ],
    });

    const view = new EditorView({
      state,
      parent: container,
    });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) {
      return;
    }
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
      });
    }
  }, [value]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || !jumpToLocation) {
      return;
    }
    const clampedLine = Math.max(1, Math.min(jumpToLocation.line, view.state.doc.lines));
    const lineInfo = view.state.doc.line(clampedLine);
    const colOffset = Math.max(0, (jumpToLocation.column ?? 1) - 1);
    const pos = Math.min(lineInfo.from + colOffset, lineInfo.to);

    view.dispatch({
      selection: { anchor: pos },
      effects: EditorView.scrollIntoView(pos, { y: 'center' }),
    });
    view.focus();
    setCursorLine(clampedLine);
  }, [jumpToLocation]);

  return (
    <div
      ref={hostRef}
      className="cc-codemirror-host"
      data-testid="codemirror-editor"
      data-cursor-line={String(cursorLine)}
    />
  );
}
