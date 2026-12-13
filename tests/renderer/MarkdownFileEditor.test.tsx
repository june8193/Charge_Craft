// @vitest-environment jsdom
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { CompletionContext, CompletionResult } from '@codemirror/autocomplete';
import type { EditorView } from '@codemirror/view';
import { DEFAULT_DOCS_MEMO_MD } from '../../src/core/starter/starterFiles';
import { CodeMirrorEditor } from '../../src/renderer/workbench/CodeMirrorEditor';
import { MarkdownFileEditor } from '../../src/renderer/workbench/MarkdownFileEditor';

afterEach(() => {
  cleanup();
});

describe('Slice 1: CodeMirrorEditor markdown Raw mode', () => {
  it('applies markdown syntax highlighting, disables C-only features (breakpoint gutter, diagnostics, hover, goto-def, autocomplete), and respects readOnly', () => {
    const onToggleBreakpoint = vi.fn();
    const onGoToDefinition = vi.fn();
    const onFindReferences = vi.fn();
    const getHoverLinkRange = vi.fn(() => ({ from: 0, to: 5 }));
    const getSymbolHoverInfo = vi.fn(() => ({
      name: 'Memo',
      kind: 'function' as const,
      kindLabel: 'function',
      signature: 'void Memo(void)',
      file: 'src/main.c',
      line: 1,
      docComment: null,
    }));
    const getCompletions = vi.fn(
      (_ctx: CompletionContext): CompletionResult => ({
        from: 0,
        options: [{ label: 'gpio_init', type: 'function' }],
      }),
    );
    const onChange = vi.fn();

    const { rerender } = render(
      <CodeMirrorEditor
        value={'# Heading Title\n\n- [ ] Task item\n\n```c\nint x = 1;\n```\n'}
        filePath="docs/memo.md"
        languageMode="markdown"
        breakpoints={[1]}
        diagnostics={[
          {
            stage: 'compile',
            stageLabel: '컴파일',
            severity: 'error',
            file: 'docs/memo.md',
            line: 1,
            column: 1,
            message: 'should not render in markdown mode',
            explanation: 'should not render in markdown mode',
            manualSectionId: 'c-basics',
          },
        ]}
        onToggleBreakpoint={onToggleBreakpoint}
        onGoToDefinition={onGoToDefinition}
        onFindReferences={onFindReferences}
        getHoverLinkRange={getHoverLinkRange}
        getSymbolHoverInfo={getSymbolHoverInfo}
        getCompletions={getCompletions}
        onChange={onChange}
      />,
    );

    const host = screen.getByTestId('codemirror-editor');
    expect(host).toHaveAttribute('data-language-mode', 'markdown');

    // Breakpoint gutter must not be rendered in markdown mode, and F9 must not toggle breakpoints
    expect(host.querySelector('.cm-breakpoint-gutter')).toBeNull();
    expect(host.querySelector('.cm-breakpoint-dot')).toBeNull();

    const content = host.querySelector('.cm-content') as HTMLElement;
    expect(content).not.toBeNull();
    fireEvent.focus(content);
    fireEvent.keyDown(content, { key: 'F9', code: 'F9', bubbles: true });
    expect(onToggleBreakpoint).not.toHaveBeenCalled();

    // F12 / Shift+F12 / right-click context menu / hover card must be disabled
    fireEvent.keyDown(content, { key: 'F12', code: 'F12', bubbles: true });
    fireEvent.keyDown(content, { key: 'F12', code: 'F12', shiftKey: true, bubbles: true });
    expect(onGoToDefinition).not.toHaveBeenCalled();
    expect(onFindReferences).not.toHaveBeenCalled();

    fireEvent.mouseMove(content, { clientX: 20, clientY: 20, ctrlKey: true });
    expect(getHoverLinkRange).not.toHaveBeenCalled();
    expect(getSymbolHoverInfo).not.toHaveBeenCalled();
    expect(screen.queryByTestId('editor-hover-card')).not.toBeInTheDocument();

    fireEvent.contextMenu(content, { clientX: 20, clientY: 20 });
    expect(screen.queryByTestId('editor-context-menu')).not.toBeInTheDocument();

    // Build diagnostics underlines must not be rendered
    expect(host.querySelector('.cm-diagnostic-error')).toBeNull();
    expect(host.querySelector('.cm-diagnostic-warning')).toBeNull();

    // Ctrl+Space must not invoke C workspace autocomplete
    fireEvent.keyDown(content, { key: ' ', code: 'Space', ctrlKey: true, bubbles: true });
    expect(getCompletions).not.toHaveBeenCalled();

    // Markdown syntax highlighting token spans exist inside .cm-line
    expect(host.querySelectorAll('.cm-line span').length).toBeGreaterThan(0);

    // readOnly locks editing in Raw markdown mode
    rerender(
      <CodeMirrorEditor
        value={'# Heading Title\n'}
        filePath="docs/memo.md"
        languageMode="markdown"
        readOnly={true}
        onChange={onChange}
      />,
    );
    expect(host).toHaveAttribute('data-readonly', 'true');
    expect(content).toHaveAttribute('contenteditable', 'false');
  });
});

describe('Slice 2: MarkdownFileEditor default WYSIWYG mode, [위지윅 | Raw] switch, and lossless sync', () => {
  it('defaults to 위지윅 mode without emitting onChange on mount, roundtrips 위지윅 <-> Raw losslessly, and prevents infinite update loops via lastEmittedMarkdown', () => {
    const onChangeSpy = vi.fn();

    function ControlledHarness({
      externalValue,
      filePath = 'docs/memo.md',
    }: {
      externalValue?: string;
      filePath?: string;
    }) {
      const [val, setVal] = useState(DEFAULT_DOCS_MEMO_MD);
      const effective = externalValue ?? val;
      return (
        <MarkdownFileEditor
          value={effective}
          filePath={filePath}
          onChange={(next) => {
            onChangeSpy(next);
            setVal(next);
          }}
        />
      );
    }

    const { rerender } = render(<ControlledHarness />);

    const modeGroup = screen.getByRole('group', { name: '마크다운 에디터 모드 전환' });
    const wysiwygBtn = within(modeGroup).getByRole('button', { name: '위지윅' });
    const rawBtn = within(modeGroup).getByRole('button', { name: 'Raw' });

    expect(wysiwygBtn).toHaveAttribute('aria-pressed', 'true');
    expect(rawBtn).toHaveAttribute('aria-pressed', 'false');

    const wysiwygSurface = screen.getByTestId('wysiwyg-markdown-editor');
    expect(wysiwygSurface).toHaveAttribute('spellcheck', 'false');
    expect(wysiwygSurface).toHaveTextContent('설계 메모 (Design Memo)');
    expect(wysiwygSurface).toHaveTextContent('flowchart TD');
    expect(onChangeSpy).not.toHaveBeenCalled();

    // Toggle first checklist item in WYSIWYG -> emits once, parent re-render does NOT loop
    const checkboxes = wysiwygSurface.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
    expect(checkboxes.length).toBe(3);
    expect(checkboxes[0].checked).toBe(false);
    fireEvent.click(checkboxes[0]);

    expect(onChangeSpy).toHaveBeenCalledTimes(1);
    const afterCheckMd = onChangeSpy.mock.calls[0][0] as string;
    expect(afterCheckMd).toContain('- [x] 미션 브리핑과 Reference Manual에서 대상 핀·레지스터 주소 확인');
    expect(afterCheckMd).toContain('```mermaid');
    expect(afterCheckMd).toContain('flowchart TD');

    // Switch to Raw mode -> shows CodeMirror markdown editor with exact updated markdown & no extra onChange
    fireEvent.click(rawBtn);
    expect(rawBtn).toHaveAttribute('aria-pressed', 'true');
    expect(wysiwygBtn).toHaveAttribute('aria-pressed', 'false');
    expect(onChangeSpy).toHaveBeenCalledTimes(1);

    const cmHost = screen.getByTestId('codemirror-editor') as HTMLDivElement & {
      __cmView?: EditorView;
    };
    expect(cmHost).toHaveAttribute('data-language-mode', 'markdown');
    expect(cmHost.querySelector('.cm-breakpoint-gutter')).toBeNull();
    expect(cmHost.__cmView?.state.doc.toString()).toBe(afterCheckMd);

    // Edit in Raw mode -> switch back to 위지윅 -> renders new heading & preserves mermaid block without loop
    const rawEdited = `${afterCheckMd}\n### Raw에서 추가한 섹션\n\n본문 메모 추가\n`;
    act(() => {
      cmHost.__cmView!.dispatch({
        changes: {
          from: 0,
          to: cmHost.__cmView!.state.doc.length,
          insert: rawEdited,
        },
      });
    });
    expect(onChangeSpy).toHaveBeenCalledTimes(2);

    fireEvent.click(wysiwygBtn);
    expect(wysiwygBtn).toHaveAttribute('aria-pressed', 'true');
    expect(onChangeSpy).toHaveBeenCalledTimes(2);

    const restoredWysiwyg = screen.getByTestId('wysiwyg-markdown-editor');
    expect(restoredWysiwyg.querySelector('h3')).toHaveTextContent('Raw에서 추가한 섹션');
    expect(restoredWysiwyg).toHaveTextContent('본문 메모 추가');
    expect(restoredWysiwyg).toHaveTextContent('flowchart TD');

    // External value update on the same filePath (e.g. auxiliary window IPC sync) updates WYSIWYG without echoing onChange
    onChangeSpy.mockClear();
    rerender(
      <ControlledHarness
        filePath="docs/memo.md"
        externalValue={'# 동일 파일 외부 동기화\n\n보조 창에서 갱신된 본문입니다.\n'}
      />,
    );
    expect(screen.getByTestId('wysiwyg-markdown-editor').querySelector('h1')).toHaveTextContent(
      '동일 파일 외부 동기화',
    );
    expect(screen.getByTestId('wysiwyg-markdown-editor')).toHaveTextContent(
      '보조 창에서 갱신된 본문입니다.',
    );
    expect(onChangeSpy).not.toHaveBeenCalled();

    // External value update on file switch updates WYSIWYG without echoing onChange
    rerender(
      <ControlledHarness
        filePath="docs/architecture.md"
        externalValue={'# 외부 동기화 제목\n\n외부에서 갱신된 본문입니다.\n'}
      />,
    );
    expect(screen.getByTestId('wysiwyg-markdown-editor').querySelector('h1')).toHaveTextContent(
      '외부 동기화 제목',
    );
    expect(screen.getByTestId('wysiwyg-markdown-editor')).toHaveTextContent(
      '외부에서 갱신된 본문입니다.',
    );
    expect(onChangeSpy).not.toHaveBeenCalled();
  });
});

function selectAllTextInElement(editorEl: HTMLElement, targetEl: Element): void {
  act(() => {
    editorEl.focus();
    const range = document.createRange();
    range.selectNodeContents(targetEl);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
  });
}

describe('Slice 3: WYSIWYG formatting toolbar actions', () => {
  it('renders all 12 formatting buttons, toggles block and inline formats into valid Markdown, reflects active states, and prevents link navigation', () => {
    let latestMd = '기본 문단 텍스트\n\n[외부 링크](https://example.com)\n';
    const onChange = vi.fn((next: string) => {
      latestMd = next;
    });

    render(<MarkdownFileEditor value={latestMd} filePath="docs/memo.md" onChange={onChange} />);

    const toolbar = screen.getByRole('toolbar', { name: '위지윅 서식 툴바' });
    const expectedLabels = [
      'H1',
      'H2',
      'H3',
      '굵게',
      '기울임',
      '인라인 코드',
      '코드 블록',
      '글머리 목록',
      '번호 목록',
      '체크리스트',
      '인용',
      '표 삽입',
    ] as const;

    for (const label of expectedLabels) {
      expect(within(toolbar).getByRole('button', { name: label })).toBeInTheDocument();
    }

    const editorEl = screen.getByTestId('wysiwyg-markdown-editor');
    const firstParagraph = editorEl.querySelector('p')!;
    selectAllTextInElement(editorEl, firstParagraph);

    // Heading H1 -> H2 -> H3 -> back to paragraph
    fireEvent.click(within(toolbar).getByRole('button', { name: 'H1' }));
    expect(latestMd).toContain('# 기본 문단 텍스트');
    expect(within(toolbar).getByRole('button', { name: 'H1' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    fireEvent.click(within(toolbar).getByRole('button', { name: 'H2' }));
    expect(latestMd).toContain('## 기본 문단 텍스트');
    expect(within(toolbar).getByRole('button', { name: 'H2' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    fireEvent.click(within(toolbar).getByRole('button', { name: 'H3' }));
    expect(latestMd).toContain('### 기본 문단 텍스트');
    expect(within(toolbar).getByRole('button', { name: 'H3' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    // Toggle H3 off back to paragraph
    fireEvent.click(within(toolbar).getByRole('button', { name: 'H3' }));

    // Bold & Italic on selected paragraph text
    selectAllTextInElement(editorEl, editorEl.querySelector('p')!);
    fireEvent.click(within(toolbar).getByRole('button', { name: '굵게' }));
    expect(latestMd).toMatch(/\*\*기본 문단 텍스트\*\*/);
    expect(within(toolbar).getByRole('button', { name: '굵게' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.click(within(toolbar).getByRole('button', { name: '굵게' }));

    selectAllTextInElement(editorEl, editorEl.querySelector('p')!);
    fireEvent.click(within(toolbar).getByRole('button', { name: '기울임' }));
    expect(latestMd).toMatch(/(?:\*|_)\s*기본 문단 텍스트\s*(?:\*|_)/);
    fireEvent.click(within(toolbar).getByRole('button', { name: '기울임' }));

    // Inline code
    selectAllTextInElement(editorEl, editorEl.querySelector('p')!);
    fireEvent.click(within(toolbar).getByRole('button', { name: '인라인 코드' }));
    expect(latestMd).toContain('`기본 문단 텍스트`');
    fireEvent.click(within(toolbar).getByRole('button', { name: '인라인 코드' }));

    // Bullet list -> Ordered list -> Task list -> off
    selectAllTextInElement(editorEl, editorEl.querySelector('p')!);
    fireEvent.click(within(toolbar).getByRole('button', { name: '글머리 목록' }));
    expect(latestMd).toMatch(/^[-*]\s+기본 문단 텍스트/m);
    expect(within(toolbar).getByRole('button', { name: '글머리 목록' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    fireEvent.click(within(toolbar).getByRole('button', { name: '번호 목록' }));
    expect(latestMd).toMatch(/^1\.\s+기본 문단 텍스트/m);
    expect(within(toolbar).getByRole('button', { name: '번호 목록' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    fireEvent.click(within(toolbar).getByRole('button', { name: '체크리스트' }));
    expect(latestMd).toMatch(/^-\s+\[\s\]\s+기본 문단 텍스트/m);
    expect(within(toolbar).getByRole('button', { name: '체크리스트' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.click(within(toolbar).getByRole('button', { name: '체크리스트' }));

    // Blockquote
    selectAllTextInElement(editorEl, editorEl.querySelector('p')!);
    fireEvent.click(within(toolbar).getByRole('button', { name: '인용' }));
    expect(latestMd).toMatch(/^>\s+기본 문단 텍스트/m);
    expect(within(toolbar).getByRole('button', { name: '인용' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.click(within(toolbar).getByRole('button', { name: '인용' }));

    // Code block
    selectAllTextInElement(editorEl, editorEl.querySelector('p')!);
    fireEvent.click(within(toolbar).getByRole('button', { name: '코드 블록' }));
    expect(latestMd).toContain('```\n기본 문단 텍스트\n```');
    expect(within(toolbar).getByRole('button', { name: '코드 블록' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // Clicking anchor inside WYSIWYG prevents Electron browser navigation
    const linkEl = editorEl.querySelector('a');
    expect(linkEl).not.toBeNull();
    const defaultAllowed = fireEvent.click(linkEl!);
    expect(defaultAllowed).toBe(false);
  });
});

describe('Slice 4: Table insertion and contextual row/column sub-toolbar', () => {
  it('shows contextual table sub-toolbar only inside a table, supports row/column add & delete while preserving GFM single-header invariant, and roundtrips via Raw mode', () => {
    let latestMd = '# 핀 배정 표\n\n설계 메모 본문\n';
    const onChange = vi.fn((next: string) => {
      latestMd = next;
    });

    render(<MarkdownFileEditor value={latestMd} filePath="docs/pins.md" onChange={onChange} />);

    // Hidden when cursor is outside a table
    expect(screen.queryByRole('toolbar', { name: '표 편집 툴바' })).not.toBeInTheDocument();

    const mainToolbar = screen.getByRole('toolbar', { name: '위지윅 서식 툴바' });
    fireEvent.click(within(mainToolbar).getByRole('button', { name: '표 삽입' }));

    expect(latestMd).toContain('|');
    expect(latestMd).toContain('---');

    const editorEl = screen.getByTestId('wysiwyg-markdown-editor');
    expect(editorEl.querySelectorAll('tr')).toHaveLength(3);
    expect(editorEl.querySelectorAll('th')).toHaveLength(3);

    const tableToolbar = screen.getByRole('toolbar', { name: '표 편집 툴바' });

    // Cursor starts in row 0 header cell (th) right after 표 삽입:
    // Clicking 행 위 추가 inserts a body row below header to preserve GFM single-header invariant
    fireEvent.click(within(tableToolbar).getByRole('button', { name: '행 위 추가' }));
    expect(editorEl.querySelectorAll('tr')).toHaveLength(4);
    expect(editorEl.querySelectorAll('th')).toHaveLength(3);

    // Add row below and column right -> 5 rows x 4 cols
    fireEvent.click(within(tableToolbar).getByRole('button', { name: '행 아래 추가' }));
    fireEvent.click(within(tableToolbar).getByRole('button', { name: '열 우 추가' }));
    expect(editorEl.querySelectorAll('tr')).toHaveLength(5);
    expect(editorEl.querySelectorAll('th')).toHaveLength(4);

    // Add column left and delete current column -> 5 cols then back to 4 cols
    fireEvent.click(within(tableToolbar).getByRole('button', { name: '열 좌 추가' }));
    expect(editorEl.querySelectorAll('th')).toHaveLength(5);
    fireEvent.click(within(tableToolbar).getByRole('button', { name: '현재 열 삭제' }));
    expect(editorEl.querySelectorAll('th')).toHaveLength(4);

    // Deleting current row while cursor is still in header row promotes the next row to tableHeader
    fireEvent.click(within(tableToolbar).getByRole('button', { name: '현재 행 삭제' }));
    expect(editorEl.querySelectorAll('tr')).toHaveLength(4);
    expect(editorEl.querySelectorAll('th')).toHaveLength(4);

    // Switch to Raw -> edit populated table -> switch back to 위지윅 -> promote body row on header delete & delete table
    const modeGroup = screen.getByRole('group', { name: '마크다운 에디터 모드 전환' });
    fireEvent.click(within(modeGroup).getByRole('button', { name: 'Raw' }));
    const cmHost = screen.getByTestId('codemirror-editor') as HTMLDivElement & {
      __cmView?: EditorView;
    };
    expect(cmHost.__cmView?.state.doc.toString()).toContain('| --- |');

    const populatedTableMd = [
      '# 핀 배정 표',
      '',
      '| 구헤더1 | 구헤더2 |',
      '| --- | --- |',
      '| Pin1 | STATUS_LED |',
      '| Pin2 | FAULT_LED |',
      '',
    ].join('\n');
    act(() => {
      cmHost.__cmView!.dispatch({
        changes: {
          from: 0,
          to: cmHost.__cmView!.state.doc.length,
          insert: populatedTableMd,
        },
      });
    });

    fireEvent.click(within(modeGroup).getByRole('button', { name: '위지윅' }));
    const restoredEditor = screen.getByTestId('wysiwyg-markdown-editor');
    expect(restoredEditor.querySelectorAll('tr')).toHaveLength(3);

    // Select text inside first th ("구헤더1") -> sub-toolbar appears -> delete header row -> Pin1/STATUS_LED promoted to header
    selectAllTextInElement(restoredEditor, restoredEditor.querySelector('th p')!);
    const restoredTableToolbar = screen.getByRole('toolbar', { name: '표 편집 툴바' });
    fireEvent.click(within(restoredTableToolbar).getByRole('button', { name: '현재 행 삭제' }));
    expect(latestMd).not.toContain('구헤더1');
    expect(latestMd).toMatch(/\|\s*Pin1\s*\|\s*STATUS\\?_LED\s*\|/);
    expect(latestMd).toMatch(/\|\s*-+\s*\|\s*-+\s*\|/);
    expect(
      Array.from(restoredEditor.querySelectorAll('th'), (th) => th.textContent?.trim()),
    ).toEqual(['Pin1', 'STATUS_LED']);

    // Delete entire table -> table removed and sub-toolbar hidden
    fireEvent.click(within(restoredTableToolbar).getByRole('button', { name: '표 삭제' }));
    expect(restoredEditor.querySelector('table')).toBeNull();
    expect(screen.queryByRole('toolbar', { name: '표 편집 툴바' })).not.toBeInTheDocument();
  });
});

describe('Slice 5: readOnly locking in WYSIWYG and Raw modes', () => {
  it('locks editing, disables formatting/table toolbars and task checkboxes when readOnly is true, allows switching between 위지윅 and Raw to read, and unlocks when readOnly becomes false', () => {
    const initialMd = [
      '# 읽기 전용 문서',
      '',
      '- [ ] 잠금 체크 항목',
      '',
      '| 컬럼A | 컬럼B |',
      '| --- | --- |',
      '| 값1 | 값2 |',
      '',
    ].join('\n');
    const onChange = vi.fn();

    const { rerender } = render(
      <MarkdownFileEditor
        value={initialMd}
        filePath="docs/memo.md"
        readOnly={false}
        onChange={onChange}
      />,
    );

    const editorEl = screen.getByTestId('wysiwyg-markdown-editor');
    expect(editorEl).toHaveAttribute('contenteditable', 'true');

    // Place selection inside table so table sub-toolbar is visible
    selectAllTextInElement(editorEl, editorEl.querySelector('th p')!);
    expect(screen.getByRole('toolbar', { name: '표 편집 툴바' })).toBeInTheDocument();

    // Dynamic transition to readOnly=true (e.g. Snapshot Cursor activated)
    rerender(
      <MarkdownFileEditor
        value={initialMd}
        filePath="docs/memo.md"
        readOnly={true}
        onChange={onChange}
      />,
    );

    expect(onChange).not.toHaveBeenCalled();
    expect(editorEl).toHaveAttribute('contenteditable', 'false');

    const formatButtons = within(
      screen.getByRole('toolbar', { name: '위지윅 서식 툴바' }),
    ).getAllByRole('button');
    for (const btn of formatButtons) {
      expect(btn).toBeDisabled();
    }

    const tableButtons = within(
      screen.getByRole('toolbar', { name: '표 편집 툴바' }),
    ).getAllByRole('button');
    for (const btn of tableButtons) {
      expect(btn).toBeDisabled();
    }

    // Task list checkbox is disabled and clicking it does not mutate markdown
    const checkbox = editorEl.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    expect(checkbox).toBeDisabled();
    fireEvent.click(checkbox);
    expect(checkbox.checked).toBe(false);
    expect(onChange).not.toHaveBeenCalled();

    // Switching to Raw mode while readOnly=true remains allowed for viewing, with Raw editing locked
    const modeGroup = screen.getByRole('group', { name: '마크다운 에디터 모드 전환' });
    fireEvent.click(within(modeGroup).getByRole('button', { name: 'Raw' }));

    const cmHost = screen.getByTestId('codemirror-editor');
    expect(cmHost).toHaveAttribute('data-readonly', 'true');
    expect(cmHost.querySelector('.cm-content')).toHaveAttribute('contenteditable', 'false');

    // Switch back to 위지윅 and unlock readOnly=false -> editing & toolbar resume without spurious onChange
    fireEvent.click(within(modeGroup).getByRole('button', { name: '위지윅' }));
    rerender(
      <MarkdownFileEditor
        value={initialMd}
        filePath="docs/memo.md"
        readOnly={false}
        onChange={onChange}
      />,
    );
    expect(onChange).not.toHaveBeenCalled();

    const unlockedEditor = screen.getByTestId('wysiwyg-markdown-editor');
    expect(unlockedEditor).toHaveAttribute('contenteditable', 'true');
    const unlockedCheckbox = unlockedEditor.querySelector<HTMLInputElement>(
      'input[type="checkbox"]',
    )!;
    expect(unlockedCheckbox).not.toBeDisabled();
    fireEvent.click(unlockedCheckbox);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0]).toContain('- [x] 잠금 체크 항목');
  });

  it('switches to Raw mode and jumps cursor when jumpToLocation is provided, and invokes onJumpHandled once', () => {
    const onChange = vi.fn();
    const onJumpHandled = vi.fn();
    const md = '# Title\n\nCheck CP_VOLT here\n';

    const { rerender } = render(
      <MarkdownFileEditor
        value={md}
        filePath="docs/memo.md"
        onChange={onChange}
        jumpToLocation={null}
        onJumpHandled={onJumpHandled}
      />,
    );

    expect(screen.getByTestId('markdown-file-editor')).toHaveAttribute('data-editor-mode', 'wysiwyg');

    rerender(
      <MarkdownFileEditor
        value={md}
        filePath="docs/memo.md"
        onChange={onChange}
        jumpToLocation={{ line: 3, column: 7, seq: 1, filePath: 'docs/memo.md' }}
        onJumpHandled={onJumpHandled}
      />,
    );

    expect(screen.getByTestId('markdown-file-editor')).toHaveAttribute('data-editor-mode', 'raw');
    const cmHost = screen.getByTestId('codemirror-editor');
    expect(cmHost).toHaveAttribute('data-cursor-line', '3');
    expect(onJumpHandled).toHaveBeenCalledTimes(1);
    expect(onJumpHandled).toHaveBeenCalledWith(1);
    expect(onChange).not.toHaveBeenCalled();

    // Switching back to 위지윅 and then Raw without a new jump does not re-call onJumpHandled
    const modeGroup = screen.getByRole('group', { name: '마크다운 에디터 모드 전환' });
    fireEvent.click(within(modeGroup).getByRole('button', { name: '위지윅' }));
    expect(screen.getByTestId('markdown-file-editor')).toHaveAttribute('data-editor-mode', 'wysiwyg');
    fireEvent.click(within(modeGroup).getByRole('button', { name: 'Raw' }));
    expect(onJumpHandled).toHaveBeenCalledTimes(1);
  });
});




