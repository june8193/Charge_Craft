import { useEffect, useRef, useState } from 'react';
import { Compartment, EditorState, RangeSet, StateEffect, StateField } from '@codemirror/state';
import {
  Decoration,
  EditorView,
  GutterMarker,
  gutter,
  highlightWhitespace,
  keymap,
  type DecorationSet,
} from '@codemirror/view';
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
  isMakefile?: boolean;
  jumpToLocation?: EditorJumpLocation | null;
  breakpoints?: readonly number[];
  onToggleBreakpoint?: (line: number) => void;
  executionLine?: number | null;
}

class BreakpointMarker extends GutterMarker {
  toDOM(): HTMLElement {
    const el = document.createElement('span');
    el.className = 'cm-breakpoint-dot';
    el.textContent = '●';
    el.title = 'Breakpoint';
    return el;
  }
}

const breakpointMarker = new BreakpointMarker();
const setBreakpointsEffect = StateEffect.define<readonly number[]>();
const setExecutionLineEffect = StateEffect.define<number | null>();

const breakpointField = StateField.define<RangeSet<GutterMarker>>({
  create() {
    return RangeSet.empty;
  },
  update(markers, tr) {
    let next = markers.map(tr.changes);
    for (const effect of tr.effects) {
      if (effect.is(setBreakpointsEffect)) {
        const sorted = [...effect.value]
          .filter((line) => line >= 1 && line <= tr.state.doc.lines)
          .sort((a, b) => a - b);
        const ranges = sorted.map((line) =>
          breakpointMarker.range(tr.state.doc.line(line).from),
        );
        next = RangeSet.of(ranges, true);
      }
    }
    return next;
  },
});

const executionLineDecoration = Decoration.line({ class: 'cm-active-debug-line' });

const executionLineField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(decos, tr) {
    let next = decos.map(tr.changes);
    for (const effect of tr.effects) {
      if (effect.is(setExecutionLineEffect)) {
        if (
          effect.value !== null &&
          effect.value >= 1 &&
          effect.value <= tr.state.doc.lines
        ) {
          const lineFrom = tr.state.doc.line(effect.value).from;
          next = Decoration.set([executionLineDecoration.range(lineFrom)]);
        } else {
          next = Decoration.none;
        }
      }
    }
    return next;
  },
  provide: (f) => EditorView.decorations.from(f),
});

const modeCompartment = new Compartment();

function buildModeExtension(isMakefile: boolean) {
  if (!isMakefile) {
    return [cpp()];
  }
  return [
    highlightWhitespace(),
    keymap.of([
      {
        key: 'Tab',
        run(view) {
          view.dispatch(view.state.replaceSelection('\t'));
          return true;
        },
      },
    ]),
  ];
}

export function CodeMirrorEditor({
  value,
  onChange,
  isMakefile = false,
  jumpToLocation,
  breakpoints = [],
  onToggleBreakpoint,
  executionLine = null,
}: CodeMirrorEditorProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onToggleBreakpointRef = useRef(onToggleBreakpoint);
  onToggleBreakpointRef.current = onToggleBreakpoint;
  const [cursorLine, setCursorLine] = useState(1);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) {
      return;
    }

    const breakpointGutter = gutter({
      class: 'cm-breakpoint-gutter',
      markers: (v) => v.state.field(breakpointField),
      initialSpacer: () => breakpointMarker,
      domEventHandlers: {
        mousedown(view, line) {
          const lineNo = view.state.doc.lineAt(line.from).number;
          onToggleBreakpointRef.current?.(lineNo);
          return true;
        },
      },
    });

    const breakpointKeymap = keymap.of([
      {
        key: 'F9',
        run(view) {
          const lineNo = view.state.doc.lineAt(view.state.selection.main.head).number;
          onToggleBreakpointRef.current?.(lineNo);
          return true;
        },
      },
    ]);

    const state = EditorState.create({
      doc: value,
      extensions: [
        breakpointField,
        executionLineField,
        breakpointGutter,
        breakpointKeymap,
        basicSetup,
        modeCompartment.of(buildModeExtension(isMakefile)),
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
        EditorView.theme({
          '&': { height: '100%', fontSize: '13px' },
          '.cm-scroller': { overflow: 'auto', fontFamily: 'Consolas, "Courier New", monospace' },
        }),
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
    view.dispatch({
      effects: modeCompartment.reconfigure(buildModeExtension(isMakefile)),
    });
  }, [isMakefile]);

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
    if (!view) {
      return;
    }
    view.dispatch({
      effects: setBreakpointsEffect.of(breakpoints),
    });
  }, [breakpoints]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) {
      return;
    }
    view.dispatch({
      effects: setExecutionLineEffect.of(executionLine),
    });
  }, [executionLine]);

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
      data-tab-visualization={isMakefile ? 'true' : 'false'}
      data-cursor-line={String(cursorLine)}
      data-breakpoints={breakpoints.join(',')}
      data-execution-line={executionLine !== null && executionLine !== undefined ? String(executionLine) : ''}
    />
  );
}
