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
import {
  acceptCompletion,
  type CompletionContext,
  type CompletionResult,
} from '@codemirror/autocomplete';
import { indentLess, indentMore } from '@codemirror/commands';
import { cpp, cppLanguage } from '@codemirror/lang-cpp';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { indentUnit } from '@codemirror/language';
import { oneDark } from '@codemirror/theme-one-dark';
import type { BuildDiagnostic } from '../../core/build/DiagnosticsParser';
import {
  computeDiagnosticSpans,
  type DiagnosticSpan,
} from '../../core/editor/InlineDiagnostics';
import type { SymbolHoverInfo } from '../../core/editor/SymbolHover';

export interface EditorJumpLocation {
  line: number;
  column?: number | null;
  seq: number;
  filePath?: string;
}

export type CodeEditorLanguageMode = 'c' | 'makefile' | 'markdown';

interface CodeEditorCapabilities {
  readonly cFeatures: boolean;
  readonly breakpoints: boolean;
}

const CODE_EDITOR_CAPABILITIES: Record<CodeEditorLanguageMode, CodeEditorCapabilities> = {
  c: { cFeatures: true, breakpoints: true },
  makefile: { cFeatures: false, breakpoints: true },
  markdown: { cFeatures: false, breakpoints: false },
};

export function resolveCodeEditorLanguageMode(
  languageMode?: CodeEditorLanguageMode,
  isMakefile = false,
): CodeEditorLanguageMode {
  if (languageMode) {
    return languageMode;
  }
  return isMakefile ? 'makefile' : 'c';
}

interface CodeMirrorEditorProps {
  value: string;
  onChange: (nextValue: string) => void;
  filePath?: string;
  diagnostics?: readonly BuildDiagnostic[];
  isMakefile?: boolean;
  languageMode?: CodeEditorLanguageMode;
  jumpToLocation?: EditorJumpLocation | null;
  onJumpHandled?: (seq: number) => void;
  breakpoints?: readonly number[];
  onToggleBreakpoint?: (line: number) => void;
  executionLine?: number | null;
  readOnly?: boolean;
  onGoToDefinition?: (offset: number) => void;
  onFindReferences?: (offset: number) => void;
  getHoverLinkRange?: (offset: number) => { from: number; to: number } | null;
  getSymbolHoverInfo?: (offset: number) => SymbolHoverInfo | null;
  getCompletions?: (context: CompletionContext) => CompletionResult | null;
  onCursorChange?: (line: number, column: number) => void;
  onNavigateBack?: () => void;
  onNavigateForward?: () => void;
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
const setHoverLinkEffect = StateEffect.define<{ from: number; to: number } | null>();
export const setDiagnosticSpansEffect = StateEffect.define<readonly DiagnosticSpan[]>();

const errorDiagDecoration = Decoration.mark({ class: 'cm-diagnostic-error' });
const warningDiagDecoration = Decoration.mark({ class: 'cm-diagnostic-warning' });

interface DiagnosticFieldState {
  decorations: DecorationSet;
  spans: DiagnosticSpan[];
}

export const diagnosticField = StateField.define<DiagnosticFieldState>({
  create() {
    return { decorations: Decoration.none, spans: [] };
  },
  update(prev, tr) {
    let spans = prev.spans;
    let decorations = prev.decorations;

    if (tr.docChanged) {
      decorations = decorations.map(tr.changes);
      spans = spans
        .map((span) => ({
          diagnostic: span.diagnostic,
          from: tr.changes.mapPos(span.from, 1),
          to: tr.changes.mapPos(span.to, -1),
        }))
        .filter((span) => span.from < span.to);
    }

    for (const effect of tr.effects) {
      if (effect.is(setDiagnosticSpansEffect)) {
        const valid = effect.value.filter(
          (s) => s.from >= 0 && s.to > s.from && s.to <= tr.state.doc.length,
        );
        spans = valid;
        decorations = Decoration.set(
          valid.map((s) =>
            (s.diagnostic.severity === 'warning'
              ? warningDiagDecoration
              : errorDiagDecoration
            ).range(s.from, s.to),
          ),
          true,
        );
      }
    }

    return { decorations, spans };
  },
  provide: (f) => EditorView.decorations.from(f, (s) => s.decorations),
});

const hoverLinkDecoration = Decoration.mark({ class: 'cm-definition-link' });

const hoverLinkField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(decos, tr) {
    let next = decos.map(tr.changes);
    for (const effect of tr.effects) {
      if (effect.is(setHoverLinkEffect)) {
        if (
          effect.value &&
          effect.value.from >= 0 &&
          effect.value.to > effect.value.from &&
          effect.value.to <= tr.state.doc.length
        ) {
          next = Decoration.set([hoverLinkDecoration.range(effect.value.from, effect.value.to)]);
        } else {
          next = Decoration.none;
        }
      }
    }
    return next;
  },
  provide: (f) => EditorView.decorations.from(f),
});

function resolvePointerOffset(
  view: EditorView,
  clientX: number,
  clientY: number,
  target: EventTarget | null,
): number | null {
  const contentRect = view.contentDOM.getBoundingClientRect();
  if (contentRect.width > 0 && contentRect.height > 0) {
    const byCoords = view.posAtCoords({ x: clientX, y: clientY });
    if (byCoords !== null) {
      return byCoords;
    }
  }
  if (target instanceof Node && view.contentDOM.contains(target)) {
    try {
      return view.posAtDOM(target);
    } catch {
      return null;
    }
  }
  return null;
}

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
const breakpointGutterCompartment = new Compartment();
const readOnlyCompartment = new Compartment();
const externalSyncAnnotation = Annotation.define<boolean>();

const C_INDENT_SIZE = 2;
const C_INDENT_UNIT = '  ';
const MAKEFILE_TAB_SIZE = 4;

export function buildReadOnlyExtension(readOnly: boolean) {
  return [EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly)];
}

function buildBreakpointGutterExtension(
  mode: CodeEditorLanguageMode,
  getLanguageMode: () => CodeEditorLanguageMode,
  getOnToggleBreakpoint: () => ((line: number) => void) | undefined,
) {
  if (!CODE_EDITOR_CAPABILITIES[mode].breakpoints) {
    return [];
  }
  return [
    gutter({
      class: 'cm-breakpoint-gutter',
      markers: (v) => v.state.field(breakpointField),
      initialSpacer: () => breakpointMarker,
      domEventHandlers: {
        mousedown(view, line) {
          if (!CODE_EDITOR_CAPABILITIES[getLanguageMode()].breakpoints) {
            return false;
          }
          const lineNo = view.state.doc.lineAt(line.from).number;
          getOnToggleBreakpoint()?.(lineNo);
          return true;
        },
      },
    }),
  ];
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

export function buildModeExtension(
  modeOrIsMakefile: CodeEditorLanguageMode | boolean,
  getCompletions?: (context: CompletionContext) => CompletionResult | null,
) {
  const mode: CodeEditorLanguageMode =
    typeof modeOrIsMakefile === 'boolean'
      ? modeOrIsMakefile
        ? 'makefile'
        : 'c'
      : modeOrIsMakefile;

  if (mode === 'c') {
    const extensions = [
      cpp(),
      indentUnit.of(C_INDENT_UNIT),
      EditorState.tabSize.of(C_INDENT_SIZE),
      buildTabIndentKeymap(false),
    ];
    if (getCompletions) {
      extensions.push(
        cppLanguage.data.of({
          autocomplete: (context: CompletionContext) => {
            if (context.state.readOnly) {
              return null;
            }
            return getCompletions(context);
          },
        }),
      );
    }
    return extensions;
  }

  if (mode === 'markdown') {
    return [
      markdown({
        base: markdownLanguage,
        completeHTMLTags: false,
        codeLanguages: (info) =>
          /^(?:c|cpp|c\+\+|h|hpp)$/i.test(info.trim()) ? cppLanguage : null,
      }),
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

export function CodeMirrorEditor({
  value,
  onChange,
  filePath,
  diagnostics = [],
  isMakefile = false,
  languageMode,
  jumpToLocation,
  onJumpHandled,
  breakpoints = [],
  onToggleBreakpoint,
  executionLine = null,
  readOnly = false,
  onGoToDefinition,
  onFindReferences,
  getHoverLinkRange,
  getSymbolHoverInfo,
  getCompletions,
  onCursorChange,
  onNavigateBack,
  onNavigateForward,
}: CodeMirrorEditorProps) {
  const effectiveLanguageMode = resolveCodeEditorLanguageMode(languageMode, isMakefile);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onToggleBreakpointRef = useRef(onToggleBreakpoint);
  onToggleBreakpointRef.current = onToggleBreakpoint;
  const onGoToDefinitionRef = useRef(onGoToDefinition);
  onGoToDefinitionRef.current = onGoToDefinition;
  const onFindReferencesRef = useRef(onFindReferences);
  onFindReferencesRef.current = onFindReferences;
  const getHoverLinkRangeRef = useRef(getHoverLinkRange);
  getHoverLinkRangeRef.current = getHoverLinkRange;
  const getSymbolHoverInfoRef = useRef(getSymbolHoverInfo);
  getSymbolHoverInfoRef.current = getSymbolHoverInfo;
  const getCompletionsRef = useRef(getCompletions);
  getCompletionsRef.current = getCompletions;
  const onCursorChangeRef = useRef(onCursorChange);
  onCursorChangeRef.current = onCursorChange;
  const onJumpHandledRef = useRef(onJumpHandled);
  onJumpHandledRef.current = onJumpHandled;
  const onNavigateBackRef = useRef(onNavigateBack);
  onNavigateBackRef.current = onNavigateBack;
  const onNavigateForwardRef = useRef(onNavigateForward);
  onNavigateForwardRef.current = onNavigateForward;
  const languageModeRef = useRef<CodeEditorLanguageMode>(effectiveLanguageMode);
  languageModeRef.current = effectiveLanguageMode;
  const lastPointerRef = useRef<{ x: number; y: number; target: EventTarget | null } | null>(null);
  const activeHoverRangeRef = useRef<{ from: number; to: number } | null>(null);
  const [cursorLine, setCursorLine] = useState(1);
  const [hasHoverLink, setHasHoverLink] = useState(false);
  const [hoverState, setHoverState] = useState<{
    x: number;
    y: number;
    diagnostics: BuildDiagnostic[];
    symbol: SymbolHoverInfo | null;
  } | null>(null);
  const [editorContextMenu, setEditorContextMenu] = useState<{
    x: number;
    y: number;
    offset: number;
  } | null>(null);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) {
      return;
    }

    const breakpointKeymap = keymap.of([
      {
        key: 'F9',
        run(view) {
          if (!CODE_EDITOR_CAPABILITIES[languageModeRef.current].breakpoints) {
            return false;
          }
          const lineNo = view.state.doc.lineAt(view.state.selection.main.head).number;
          onToggleBreakpointRef.current?.(lineNo);
          return true;
        },
      },
      {
        key: 'F12',
        run(view) {
          if (!CODE_EDITOR_CAPABILITIES[languageModeRef.current].cFeatures || !onGoToDefinitionRef.current) {
            return false;
          }
          onGoToDefinitionRef.current(view.state.selection.main.head);
          return true;
        },
      },
      {
        key: 'Shift-F12',
        run(view) {
          if (!CODE_EDITOR_CAPABILITIES[languageModeRef.current].cFeatures || !onFindReferencesRef.current) {
            return false;
          }
          onFindReferencesRef.current(view.state.selection.main.head);
          return true;
        },
      },
      {
        key: 'Alt-ArrowLeft',
        run() {
          if (!onNavigateBackRef.current) {
            return false;
          }
          onNavigateBackRef.current();
          return true;
        },
      },
      {
        key: 'Alt-ArrowRight',
        run() {
          if (!onNavigateForwardRef.current) {
            return false;
          }
          onNavigateForwardRef.current();
          return true;
        },
      },
    ]);

    const state = EditorState.create({
      doc: value,
      extensions: [
        breakpointField,
        executionLineField,
        hoverLinkField,
        diagnosticField,
        breakpointGutterCompartment.of(
          buildBreakpointGutterExtension(
            effectiveLanguageMode,
            () => languageModeRef.current,
            () => onToggleBreakpointRef.current,
          ),
        ),
        breakpointKeymap,
        basicSetup,
        modeCompartment.of(
          buildModeExtension(
            effectiveLanguageMode,
            (context) => getCompletionsRef.current?.(context) ?? null,
          ),
        ),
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
            const lineObj = update.state.doc.lineAt(head);
            setCursorLine(lineObj.number);
            onCursorChangeRef.current?.(lineObj.number, head - lineObj.from + 1);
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
              fontVariantLigatures: 'none',
              fontFeatureSettings: '"liga" 0, "calt" 0',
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
    (container as HTMLDivElement & { __cmView?: EditorView }).__cmView = view;

    const applyHoverLink = (range: { from: number; to: number } | null) => {
      const prev = activeHoverRangeRef.current;
      if (prev?.from === range?.from && prev?.to === range?.to) {
        return;
      }
      activeHoverRangeRef.current = range;
      setHasHoverLink(range !== null);
      view.dispatch({ effects: setHoverLinkEffect.of(range) });
    };

    const refreshHoverAtPointer = (modifierHeld: boolean) => {
      if (
        !modifierHeld ||
        !CODE_EDITOR_CAPABILITIES[languageModeRef.current].cFeatures ||
        !getHoverLinkRangeRef.current ||
        !lastPointerRef.current
      ) {
        applyHoverLink(null);
        return;
      }
      const { x, y, target } = lastPointerRef.current;
      const pos = resolvePointerOffset(view, x, y, target);
      if (pos === null) {
        applyHoverLink(null);
        return;
      }
      const range = getHoverLinkRangeRef.current(pos);
      applyHoverLink(range && range.from < range.to ? range : null);
    };

    const handleMouseMove = (e: MouseEvent) => {
      lastPointerRef.current = { x: e.clientX, y: e.clientY, target: e.target };
      refreshHoverAtPointer(e.ctrlKey || e.metaKey);

      if (!CODE_EDITOR_CAPABILITIES[languageModeRef.current].cFeatures) {
        setHoverState(null);
        return;
      }
      const pos = resolvePointerOffset(view, e.clientX, e.clientY, e.target);
      if (pos === null) {
        setHoverState(null);
        return;
      }
      const diagSpans = view.state.field(diagnosticField).spans;
      const matchingDiags = diagSpans
        .filter((s) => pos >= s.from && pos <= s.to)
        .map((s) => s.diagnostic);
      const symbol = getSymbolHoverInfoRef.current?.(pos) ?? null;
      if (matchingDiags.length === 0 && !symbol) {
        setHoverState(null);
        return;
      }
      const wrapRect = wrapRef.current?.getBoundingClientRect();
      const x =
        wrapRect && wrapRect.width > 0
          ? Math.max(8, Math.min(e.clientX - wrapRect.left + 8, Math.max(8, wrapRect.width - 340)))
          : e.clientX;
      const y =
        wrapRect && wrapRect.height > 0
          ? Math.max(8, Math.min(e.clientY - wrapRect.top + 16, Math.max(8, wrapRect.height - 160)))
          : e.clientY;
      setHoverState({ x, y, diagnostics: matchingDiags, symbol });
    };

    const handleMouseLeave = () => {
      lastPointerRef.current = null;
      applyHoverLink(null);
      setHoverState(null);
    };

    const handleMouseDown = (e: MouseEvent) => {
      if (
        !(e.ctrlKey || e.metaKey) ||
        e.button !== 0 ||
        !CODE_EDITOR_CAPABILITIES[languageModeRef.current].cFeatures ||
        !onGoToDefinitionRef.current
      ) {
        return;
      }
      const pos = resolvePointerOffset(view, e.clientX, e.clientY, e.target);
      if (pos === null) {
        return;
      }
      if (getHoverLinkRangeRef.current && !getHoverLinkRangeRef.current(pos)) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      onGoToDefinitionRef.current(pos);
    };

    const handleWindowKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Control' || e.key === 'Meta') {
        refreshHoverAtPointer(true);
      }
    };

    const handleWindowKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Control' || e.key === 'Meta') {
        applyHoverLink(null);
      }
    };

    const handleWindowBlur = () => {
      applyHoverLink(null);
    };

    const dom = view.dom;
    dom.addEventListener('mousemove', handleMouseMove);
    dom.addEventListener('mouseleave', handleMouseLeave);
    dom.addEventListener('mousedown', handleMouseDown, true);
    window.addEventListener('keydown', handleWindowKeyDown);
    window.addEventListener('keyup', handleWindowKeyUp);
    window.addEventListener('blur', handleWindowBlur);

    return () => {
      dom.removeEventListener('mousemove', handleMouseMove);
      dom.removeEventListener('mouseleave', handleMouseLeave);
      dom.removeEventListener('mousedown', handleMouseDown, true);
      window.removeEventListener('keydown', handleWindowKeyDown);
      window.removeEventListener('keyup', handleWindowKeyUp);
      window.removeEventListener('blur', handleWindowBlur);
      view.destroy();
      viewRef.current = null;
      delete (container as HTMLDivElement & { __cmView?: EditorView }).__cmView;
    };
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) {
      return;
    }
    view.dispatch({
      effects: [
        modeCompartment.reconfigure(
          buildModeExtension(
            effectiveLanguageMode,
            (context) => getCompletionsRef.current?.(context) ?? null,
          ),
        ),
        breakpointGutterCompartment.reconfigure(
          buildBreakpointGutterExtension(
            effectiveLanguageMode,
            () => languageModeRef.current,
            () => onToggleBreakpointRef.current,
          ),
        ),
      ],
    });
  }, [effectiveLanguageMode]);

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
    const spans =
      filePath && diagnostics.length > 0 && CODE_EDITOR_CAPABILITIES[effectiveLanguageMode].cFeatures
        ? computeDiagnosticSpans(view.state.doc.toString(), filePath, diagnostics)
        : [];
    view.dispatch({
      effects: setDiagnosticSpansEffect.of(spans),
    });
  }, [diagnostics, filePath, effectiveLanguageMode]);

  useEffect(() => {
    setHoverState(null);
  }, [filePath, effectiveLanguageMode]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) {
      return;
    }
    view.dispatch({
      effects: setBreakpointsEffect.of(
        CODE_EDITOR_CAPABILITIES[effectiveLanguageMode].breakpoints ? breakpoints : [],
      ),
    });
  }, [breakpoints, effectiveLanguageMode]);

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
    onJumpHandledRef.current?.(jumpToLocation.seq);
  }, [jumpToLocation]);

  useEffect(() => {
    if (!editorContextMenu) {
      return;
    }
    const dismiss = () => setEditorContextMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEditorContextMenu(null);
      }
    };
    window.addEventListener('click', dismiss);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', dismiss);
      window.removeEventListener('keydown', onKey);
    };
  }, [editorContextMenu]);

  return (
    <div
      ref={wrapRef}
      className={`cc-codemirror-wrap ${hasHoverLink ? 'is-ctrl-link-hover' : ''}`}
      onContextMenu={(e) => {
        if (
          !CODE_EDITOR_CAPABILITIES[effectiveLanguageMode].cFeatures ||
          (!onGoToDefinitionRef.current && !onFindReferencesRef.current)
        ) {
          return;
        }
        const view = viewRef.current;
        if (!view) {
          return;
        }
        e.preventDefault();
        const pos =
          resolvePointerOffset(view, e.clientX, e.clientY, e.target) ??
          view.state.selection.main.head;
        setEditorContextMenu({ x: e.clientX, y: e.clientY, offset: pos });
      }}
    >
      <div
        ref={hostRef}
        className="cc-codemirror-host"
        data-testid="codemirror-editor"
        data-language-mode={effectiveLanguageMode}
        data-tab-visualization={effectiveLanguageMode === 'makefile' ? 'true' : 'false'}
        data-cursor-line={String(cursorLine)}
        data-breakpoints={breakpoints.join(',')}
        data-execution-line={executionLine !== null && executionLine !== undefined ? String(executionLine) : ''}
        data-readonly={readOnly ? 'true' : undefined}
      />
      {hoverState && (
        <div
          className="cc-editor-hover-card"
          data-testid="editor-hover-card"
          role="tooltip"
          style={{ left: hoverState.x, top: hoverState.y }}
        >
          {hoverState.diagnostics.length > 0 && (
            <div className="cc-hover-diagnostics">
              {hoverState.diagnostics.map((diag, idx) => (
                <div
                  key={`${diag.severity}-${diag.line ?? 0}-${diag.column ?? 0}-${idx}`}
                  className={`cc-hover-diag-item is-${diag.severity}`}
                  data-testid="editor-hover-diagnostic"
                >
                  <span className="cc-hover-diag-severity">{diag.severity}</span>
                  <span className="cc-hover-diag-message">{diag.message}</span>
                </div>
              ))}
            </div>
          )}
          {hoverState.symbol && (
            <div className="cc-hover-symbol" data-testid="editor-hover-symbol">
              <div className="cc-hover-symbol-header">
                <span className={`cc-hover-symbol-kind is-${hoverState.symbol.kind}`}>
                  {hoverState.symbol.kindLabel}
                </span>
                <span className="cc-hover-symbol-location">
                  {hoverState.symbol.file}:{hoverState.symbol.line}
                </span>
              </div>
              <pre className="cc-hover-symbol-signature">{hoverState.symbol.signature}</pre>
              {hoverState.symbol.docComment && (
                <div className="cc-hover-symbol-doc">{hoverState.symbol.docComment}</div>
              )}
            </div>
          )}
        </div>
      )}
      {editorContextMenu && (
        <div
          className="cc-editor-context-menu"
          data-testid="editor-context-menu"
          style={{ left: editorContextMenu.x, top: editorContextMenu.y }}
          role="menu"
          onClick={(e) => e.stopPropagation()}
        >
          {onGoToDefinitionRef.current && (
            <button
              type="button"
              role="menuitem"
              className="cc-editor-context-item"
              data-testid="editor-context-goto-definition"
              onClick={() => {
                const targetOffset = editorContextMenu.offset;
                setEditorContextMenu(null);
                onGoToDefinitionRef.current?.(targetOffset);
              }}
            >
              정의로 이동 (F12)
            </button>
          )}
          {onFindReferencesRef.current && (
            <button
              type="button"
              role="menuitem"
              className="cc-editor-context-item"
              data-testid="editor-context-find-references"
              onClick={() => {
                const targetOffset = editorContextMenu.offset;
                setEditorContextMenu(null);
                onFindReferencesRef.current?.(targetOffset);
              }}
            >
              레퍼런스 찾기 (Shift+F12)
            </button>
          )}
        </div>
      )}
    </div>
  );
}
