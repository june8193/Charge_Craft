import { useCallback, useEffect, useRef } from 'react';
import type { AnyExtension, Editor } from '@tiptap/core';
import CodeBlock from '@tiptap/extension-code-block';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import { TableKit } from '@tiptap/extension-table';
import { Markdown } from '@tiptap/markdown';
import { EditorContent, ReactNodeViewRenderer, useEditor, useEditorState } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { MarkdownCodeBlockNodeView } from './MarkdownCodeBlockNodeView';
import { MermaidRendererContext } from './MermaidDiagramView';
import type { MermaidRenderer } from './mermaidRenderer';
import {
  addTableRowBeforeSafely,
  deleteTableRowPreservingHeader,
} from './markdownTableCommands';
import { useExternalMarkdownSync } from './useExternalMarkdownSync';

export interface WysiwygMarkdownEditorProps {
  value: string;
  onChange: (nextValue: string) => void;
  filePath?: string;
  readOnly?: boolean;
  mermaidRenderer?: MermaidRenderer;
}

export const DEFAULT_MERMAID_DIAGRAM_TEMPLATE = [
  'flowchart TD',
  '  Start([시작]) --> Init[초기화]',
  '  Init --> Check{상태 확인}',
  '  Check -->|정상| Run[동작 실행]',
  '  Check -->|오류| Fault[폴트 래치]',
].join('\n');

interface ToolbarStateSnapshot {
  h1: boolean;
  h2: boolean;
  h3: boolean;
  bold: boolean;
  italic: boolean;
  code: boolean;
  codeBlock: boolean;
  bulletList: boolean;
  orderedList: boolean;
  taskList: boolean;
  blockquote: boolean;
  isTable: boolean;
}

type FormatToolbarItem =
  | { kind: 'divider'; id: string }
  | {
      kind: 'button';
      id: string;
      label: string;
      activeKey?: Exclude<keyof ToolbarStateSnapshot, 'isTable'>;
      run: (editor: Editor) => boolean;
    };

const FORMAT_TOOLBAR_ITEMS: readonly FormatToolbarItem[] = [
  {
    kind: 'button',
    id: 'h1',
    label: 'H1',
    activeKey: 'h1',
    run: (editor) => editor.chain().focus().toggleHeading({ level: 1 }).run(),
  },
  {
    kind: 'button',
    id: 'h2',
    label: 'H2',
    activeKey: 'h2',
    run: (editor) => editor.chain().focus().toggleHeading({ level: 2 }).run(),
  },
  {
    kind: 'button',
    id: 'h3',
    label: 'H3',
    activeKey: 'h3',
    run: (editor) => editor.chain().focus().toggleHeading({ level: 3 }).run(),
  },
  { kind: 'divider', id: 'div-heading' },
  {
    kind: 'button',
    id: 'bold',
    label: '굵게',
    activeKey: 'bold',
    run: (editor) => editor.chain().focus().toggleBold().run(),
  },
  {
    kind: 'button',
    id: 'italic',
    label: '기울임',
    activeKey: 'italic',
    run: (editor) => editor.chain().focus().toggleItalic().run(),
  },
  {
    kind: 'button',
    id: 'code',
    label: '인라인 코드',
    activeKey: 'code',
    run: (editor) => editor.chain().focus().toggleCode().run(),
  },
  {
    kind: 'button',
    id: 'codeBlock',
    label: '코드 블록',
    activeKey: 'codeBlock',
    run: (editor) => editor.chain().focus().toggleCodeBlock().run(),
  },
  { kind: 'divider', id: 'div-inline' },
  {
    kind: 'button',
    id: 'bulletList',
    label: '글머리 목록',
    activeKey: 'bulletList',
    run: (editor) => editor.chain().focus().toggleBulletList().run(),
  },
  {
    kind: 'button',
    id: 'orderedList',
    label: '번호 목록',
    activeKey: 'orderedList',
    run: (editor) => editor.chain().focus().toggleOrderedList().run(),
  },
  {
    kind: 'button',
    id: 'taskList',
    label: '체크리스트',
    activeKey: 'taskList',
    run: (editor) => editor.chain().focus().toggleTaskList().run(),
  },
  {
    kind: 'button',
    id: 'blockquote',
    label: '인용',
    activeKey: 'blockquote',
    run: (editor) => editor.chain().focus().toggleBlockquote().run(),
  },
  { kind: 'divider', id: 'div-block' },
  {
    kind: 'button',
    id: 'insertTable',
    label: '표 삽입',
    run: (editor) =>
      editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
  },
  {
    kind: 'button',
    id: 'insertMermaid',
    label: 'Mermaid 삽입',
    run: (editor) =>
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'codeBlock',
          attrs: { language: 'mermaid' },
          content: [{ type: 'text', text: DEFAULT_MERMAID_DIAGRAM_TEMPLATE }],
        })
        .run(),
  },
];

type TableToolbarItem =
  | { kind: 'divider'; id: string }
  | {
      kind: 'button';
      id: string;
      label: string;
      danger?: boolean;
      run: (editor: Editor) => boolean;
    };

const TABLE_TOOLBAR_ITEMS: readonly TableToolbarItem[] = [
  {
    kind: 'button',
    id: 'addRowBefore',
    label: '행 위 추가',
    run: (editor) => addTableRowBeforeSafely(editor),
  },
  {
    kind: 'button',
    id: 'addRowAfter',
    label: '행 아래 추가',
    run: (editor) => editor.chain().focus().addRowAfter().run(),
  },
  { kind: 'divider', id: 'div-table-row' },
  {
    kind: 'button',
    id: 'addColumnBefore',
    label: '열 좌 추가',
    run: (editor) => editor.chain().focus().addColumnBefore().run(),
  },
  {
    kind: 'button',
    id: 'addColumnAfter',
    label: '열 우 추가',
    run: (editor) => editor.chain().focus().addColumnAfter().run(),
  },
  { kind: 'divider', id: 'div-table-col' },
  {
    kind: 'button',
    id: 'deleteRow',
    label: '현재 행 삭제',
    danger: true,
    run: (editor) => deleteTableRowPreservingHeader(editor),
  },
  {
    kind: 'button',
    id: 'deleteColumn',
    label: '현재 열 삭제',
    danger: true,
    run: (editor) => editor.chain().focus().deleteColumn().run(),
  },
  { kind: 'divider', id: 'div-table-del' },
  {
    kind: 'button',
    id: 'deleteTable',
    label: '표 삭제',
    danger: true,
    run: (editor) => editor.chain().focus().deleteTable().run(),
  },
];

function findEventAnchor(target: EventTarget | null): HTMLAnchorElement | null {
  return target instanceof Element ? target.closest('a') : null;
}

function syncTaskCheckboxDisabledState(editor: Editor | null, readOnly: boolean): void {
  if (!editor || editor.isDestroyed) {
    return;
  }
  const checkboxes = editor.view.dom.querySelectorAll<HTMLInputElement>(
    'ul[data-type="taskList"] input[type="checkbox"]',
  );
  for (const checkbox of checkboxes) {
    checkbox.disabled = readOnly;
  }
}

export function normalizeMarkdownForTiptap(markdown: string): string {
  if (!markdown) {
    return '';
  }
  return markdown.endsWith('\n') ? markdown : `${markdown}\n`;
}

const MermaidAwareCodeBlock = CodeBlock.extend({
  addNodeView() {
    return ReactNodeViewRenderer(MarkdownCodeBlockNodeView);
  },
});

export function createWysiwygMarkdownExtensions(): AnyExtension[] {
  return [
    StarterKit.configure({
      codeBlock: false,
      link: {
        openOnClick: false,
      },
    }),
    MermaidAwareCodeBlock.configure({
      enableTabIndentation: true,
      tabSize: 2,
    }),
    Markdown.configure({
      markedOptions: {
        gfm: true,
        breaks: false,
      },
    }),
    TableKit.configure({
      table: {
        resizable: false,
      },
    }),
    TaskList,
    TaskItem.configure({
      nested: true,
    }),
  ];
}

export function WysiwygMarkdownEditor({
  value,
  onChange,
  filePath,
  readOnly = false,
  mermaidRenderer,
}: WysiwygMarkdownEditorProps) {
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const readOnlyRef = useRef(readOnly);
  readOnlyRef.current = readOnly;
  const isProgrammaticSyncRef = useRef(false);
  const recordLocalChangeRef = useRef<(nextValue: string) => boolean>(() => true);

  const editor = useEditor(
    {
      immediatelyRender: true,
      editable: !readOnly,
      extensions: createWysiwygMarkdownExtensions(),
      content: normalizeMarkdownForTiptap(value),
      contentType: 'markdown',
      editorProps: {
        attributes: {
          class: 'cc-wysiwyg-prosemirror',
          'data-testid': 'wysiwyg-markdown-editor',
          'aria-label': '위지윅 마크다운 에디터',
          spellcheck: 'false',
        },
      },
      onUpdate: ({ editor: instance, transaction }) => {
        if (isProgrammaticSyncRef.current || !transaction.docChanged || readOnlyRef.current) {
          return;
        }
        const serialized = instance.getMarkdown();
        if (!recordLocalChangeRef.current(serialized)) {
          return;
        }
        onChangeRef.current(serialized);
      },
    },
    [],
  );

  const syncEditorContent = useCallback(
    (nextMarkdown: string) => {
      if (!editor || editor.isDestroyed) {
        return;
      }
      isProgrammaticSyncRef.current = true;
      try {
        editor.commands.setContent(normalizeMarkdownForTiptap(nextMarkdown), {
          emitUpdate: false,
          contentType: 'markdown',
        });
        syncTaskCheckboxDisabledState(editor, readOnlyRef.current);
      } finally {
        isProgrammaticSyncRef.current = false;
      }
    },
    [editor],
  );

  const { recordLocalChange } = useExternalMarkdownSync(value, filePath, syncEditorContent);
  recordLocalChangeRef.current = recordLocalChange;

  useEffect(() => {
    if (!editor || editor.isDestroyed) {
      return;
    }
    if (editor.isEditable !== !readOnly) {
      editor.setEditable(!readOnly, false);
    }
    syncTaskCheckboxDisabledState(editor, readOnly);
  }, [editor, readOnly]);

  const toolbarState = useEditorState({
    editor,
    selector: ({ editor: instance }): ToolbarStateSnapshot => ({
      h1: instance.isActive('heading', { level: 1 }),
      h2: instance.isActive('heading', { level: 2 }),
      h3: instance.isActive('heading', { level: 3 }),
      bold: instance.isActive('bold'),
      italic: instance.isActive('italic'),
      code: instance.isActive('code'),
      codeBlock: instance.isActive('codeBlock'),
      bulletList: instance.isActive('bulletList'),
      orderedList: instance.isActive('orderedList'),
      taskList: instance.isActive('taskList'),
      blockquote: instance.isActive('blockquote'),
      isTable: instance.isActive('table'),
    }),
  });

  return (
    <div
      className="cc-wysiwyg-shell"
      data-testid="wysiwyg-markdown-shell"
      data-readonly={readOnly ? 'true' : undefined}
    >
      <div className="cc-md-toolbar" role="toolbar" aria-label="위지윅 서식 툴바">
        {FORMAT_TOOLBAR_ITEMS.map((item) => {
          if (item.kind === 'divider') {
            return <span key={item.id} className="cc-md-toolbar-divider" aria-hidden="true" />;
          }
          const isActive = item.activeKey ? toolbarState[item.activeKey] : false;
          return (
            <button
              key={item.id}
              type="button"
              className={`cc-md-toolbar-btn ${isActive ? 'is-active' : ''}`}
              aria-pressed={item.activeKey ? isActive : undefined}
              disabled={readOnly}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                if (!readOnly) {
                  item.run(editor);
                }
              }}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {toolbarState.isTable && (
        <div className="cc-md-table-toolbar" role="toolbar" aria-label="표 편집 툴바">
          {TABLE_TOOLBAR_ITEMS.map((item) => {
            if (item.kind === 'divider') {
              return <span key={item.id} className="cc-md-toolbar-divider" aria-hidden="true" />;
            }
            return (
              <button
                key={item.id}
                type="button"
                className={`cc-md-toolbar-btn ${item.danger ? 'is-danger' : ''}`}
                disabled={readOnly}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  if (!readOnly) {
                    item.run(editor);
                  }
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      )}

      <div
        className="cc-wysiwyg-scroll"
        onClick={(event) => {
          if (findEventAnchor(event.target)) {
            event.preventDefault();
          }
        }}
        onAuxClick={(event) => {
          if (findEventAnchor(event.target)) {
            event.preventDefault();
          }
        }}
      >
        <MermaidRendererContext.Provider value={mermaidRenderer}>
          <EditorContent editor={editor} className="cc-wysiwyg-editor-content" />
        </MermaidRendererContext.Provider>
      </div>
    </div>
  );
}
