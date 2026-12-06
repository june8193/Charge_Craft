import { useEffect, useRef, useState } from 'react';
import {
  Annotation,
  Compartment,
  EditorSelection,
  EditorState,
  RangeSet,
  StateEffect,
  StateField,
} from '@codemirror/state';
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
import { acceptCompletion } from '@codemirror/autocomplete';
import { indentLess, indentMore } from '@codemirror/commands';
import { cpp } from '@codemirror/lang-cpp';
import { indentUnit } from '@codemirror/language';
import { oneDark } from '@codemirror/theme-one-dark';
import {
  findManualSymbolAtOffset,
  type ManualSymbolMatch,
} from '../../core/curriculum/ManualSymbolIndex';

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
  readOnly?: boolean;
  onOpenManualSection?: (manualSectionId: string) => void;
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
const readOnlyCompartment = new Compartment();
const externalSyncAnnotation = Annotation.define<boolean>();

const C_INDENT_SIZE = 2;
const C_INDENT_UNIT = '  ';
const MAKEFILE_TAB_SIZE = 4;

export function buildReadOnlyExtension(readOnly: boolean) {
  return [EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly)];
}

function isMultiLineSelection(state: EditorState): boolean {
  return state.selection.ranges.some(
    (range) =>
      !range.empty &&
      state.doc.lineAt(range.from).number !== state.doc.lineAt(range.to).number,
  );
}

function computeSpaceTabInsert(lineTextBeforeCursor: string, tabSize: number): string {
  let col = 0;
  for (const ch of lineTextBeforeCursor) {
    if (ch === '\t') {
      col += tabSize - (col % tabSize);
    } else {
      col += 1;
    }
  }
  const spaces = tabSize - (col % tabSize);
  return ' '.repeat(spaces);
}

function buildTabIndentKeymap(isMakefile: boolean) {
  return keymap.of([
    {
      key: 'Tab',
      run(view) {
        if (view.state.readOnly) {
          return false;
        }
        if (acceptCompletion(view)) {
          return true;
        }
        if (isMultiLineSelection(view.state)) {
          indentMore(view);
          return true;
        }
        if (isMakefile) {
          view.dispatch(view.state.replaceSelection('\t'));
          return true;
        }
        const tr = view.state.changeByRange((range) => {
          const line = view.state.doc.lineAt(range.from);
          const beforeCursor = line.text.slice(0, range.from - line.from);
          const insert = computeSpaceTabInsert(beforeCursor, C_INDENT_SIZE);
          return {
            changes: { from: range.from, to: range.to, insert },
            range: EditorSelection.cursor(range.from + insert.length),
          };
        });
        view.dispatch(tr);
        return true;
      },
    },
    {
      key: 'Shift-Tab',
      run(view) {
        if (view.state.readOnly) {
          return false;
        }
        indentLess(view);
        return true;
      },
    },
  ]);
}

export function buildModeExtension(isMakefile: boolean) {
  if (!isMakefile) {
    return [
      cpp(),
      indentUnit.of(C_INDENT_UNIT),
      EditorState.tabSize.of(C_INDENT_SIZE),
      buildTabIndentKeymap(false),
    ];
  }
  return [
    highlightWhitespace(),
    indentUnit.of('\t'),
    EditorState.tabSize.of(MAKEFILE_TAB_SIZE),
    buildTabIndentKeymap(true),
  ];
}

function resolveHoveredSymbol(view: EditorView, event: MouseEvent): ManualSymbolMatch | null {
  const docText = view.state.doc.toString();
  const contentRect = view.contentDOM.getBoundingClientRect();
  if (contentRect.width > 0 && contentRect.height > 0) {
    const coordPos = view.posAtCoords({ x: event.clientX, y: event.clientY });
    if (coordPos !== null) {
      return findManualSymbolAtOffset(docText, coordPos);
    }
  }
  const target = event.target;
  if (target instanceof Node && view.contentDOM.contains(target)) {
    const domPos = view.posAtDOM(target);
    const direct = findManualSymbolAtOffset(docText, domPos);
    if (direct) {
      return direct;
    }
    const line = view.state.doc.lineAt(domPos);
    for (let offset = line.from; offset < line.to; offset += 1) {
      const match = findManualSymbolAtOffset(docText, offset);
      if (match) {
        return match;
      }
    }
  }
  return null;
}

export function CodeMirrorEditor({
  value,
  onChange,
  isMakefile = false,
  jumpToLocation,
  breakpoints = [],
  onToggleBreakpoint,
  executionLine = null,
  readOnly = false,
  onOpenManualSection,
}: CodeMirrorEditorProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onToggleBreakpointRef = useRef(onToggleBreakpoint);
  onToggleBreakpointRef.current = onToggleBreakpoint;
  const onOpenManualSectionRef = useRef(onOpenManualSection);
  onOpenManualSectionRef.current = onOpenManualSection;
  const [cursorLine, setCursorLine] = useState(1);
  const [hoveredSymbol, setHoveredSymbol] = useState<{
    match: ManualSymbolMatch;
    x: number;
    y: number;
  } | null>(null);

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
        readOnlyCompartment.of(buildReadOnlyExtension(readOnly)),
        oneDark,
        EditorView.updateListener.of((update) => {
          if (
            update.docChanged &&
            !update.transactions.some((tr) => tr.annotation(externalSyncAnnotation))
          ) {
            onChangeRef.current(update.state.doc.toString());
          }
          if (update.selectionSet || update.docChanged) {
            const head = update.state.selection.main.head;
            setCursorLine(update.state.doc.lineAt(head).number);
          }
        }),
        EditorView.domEventHandlers({
          mousemove(event, view) {
            const match = resolveHoveredSymbol(view, event);
            if (!match) {
              setHoveredSymbol(null);
              return;
            }
            const rect = container.getBoundingClientRect();
            const relX = Math.max(8, Math.min(event.clientX - rect.left + 8, Math.max(8, rect.width - 280)));
            const relY = Math.max(8, event.clientY - rect.top + 18);
            setHoveredSymbol({ match, x: relX, y: relY });
          },
          mousedown(event, view) {
            if ((event.ctrlKey || event.metaKey) && onOpenManualSectionRef.current) {
              const match = resolveHoveredSymbol(view, event);
              if (match) {
                event.preventDefault();
                onOpenManualSectionRef.current(match.manualSectionId);
                setHoveredSymbol(null);
                return true;
              }
            }
            return false;
          },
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
    view.dispatch({
      effects: modeCompartment.reconfigure(buildModeExtension(isMakefile)),
    });
  }, [isMakefile]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) {
      return;
    }
    view.dispatch({
      effects: readOnlyCompartment.reconfigure(buildReadOnlyExtension(readOnly)),
    });
  }, [readOnly]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) {
      return;
    }
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
        annotations: externalSyncAnnotation.of(true),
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
      className="cc-codemirror-wrap"
      onMouseLeave={() => setHoveredSymbol(null)}
    >
      <div
        ref={hostRef}
        className="cc-codemirror-host"
        data-testid="codemirror-editor"
        data-tab-visualization={isMakefile ? 'true' : 'false'}
        data-cursor-line={String(cursorLine)}
        data-breakpoints={breakpoints.join(',')}
        data-execution-line={executionLine !== null && executionLine !== undefined ? String(executionLine) : ''}
        data-readonly={readOnly ? 'true' : undefined}
      />
      {hoveredSymbol && (
        <div
          className="cc-editor-symbol-tooltip"
          data-testid="editor-symbol-tooltip"
          style={{ left: `${hoveredSymbol.x}px`, top: `${hoveredSymbol.y}px` }}
        >
          <div className="cc-editor-symbol-title">{hoveredSymbol.match.title}</div>
          <div className="cc-editor-symbol-summary">{hoveredSymbol.match.summary}</div>
          {onOpenManualSection && (
            <button
              type="button"
              className="cc-editor-symbol-jump"
              data-testid="editor-symbol-jump"
              onClick={() => {
                onOpenManualSection(hoveredSymbol.match.manualSectionId);
                setHoveredSymbol(null);
              }}
            >
              Datasheet에서 열기 →
            </button>
          )}
        </div>
      )}
    </div>
  );
}
