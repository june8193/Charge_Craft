// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { EditorView } from '@codemirror/view';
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

async function setupMultiFileWorkbench() {
  const bridge = createInMemoryWorkspaceBridge();
  const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });

  const mainCode = [
    '#include "helper.h"',
    '',
    'int main(void) {',
    '  helper_init();',
    '  return 0;',
    '}',
    '',
  ].join('\n');

  const helperHeader = [
    '#ifndef HELPER_H',
    '#define HELPER_H',
    'void helper_init(void);',
    '#endif',
    '',
  ].join('\n');

  const helperSource = [
    '#include "helper.h"',
    '',
    'void helper_init(void) {',
    '  /* init */',
    '}',
    '',
  ].join('\n');

  await bridge.saveWorkspace({
    playerFiles: [
      { path: 'src/main.c', content: mainCode, mtimeSeq: initial.playerFiles[0]?.mtimeSeq ?? 1 },
      { path: 'include/helper.h', content: helperHeader, mtimeSeq: 1 },
      { path: 'src/helper.c', content: helperSource, mtimeSeq: 1 },
    ],
    layout: initial.layout,
    stageProgress: initial.stageProgress,
  });

  return { bridge, mainCode, helperSource };
}

async function getEditorView(): Promise<EditorView> {
  let view: EditorView | null = null;
  await waitFor(() => {
    const cmEditor = screen.getByTestId('codemirror-editor').querySelector('.cm-editor');
    expect(cmEditor).not.toBeNull();
    view = EditorView.findFromDOM(cmEditor as HTMLElement);
    expect(view).not.toBeNull();
  });
  return view!;
}

function getActivePrimaryTabLabel(): string | null {
  const activeTab = screen
    .getByTestId('editor-tab-bar-primary')
    .querySelector('.cc-editor-tab.is-active .cc-editor-tab-label');
  return activeTab?.textContent?.trim() ?? null;
}

describe('Navigation History Back/Forward Integration', () => {
  it('records pre-jump position on Go to Definition (F12) and navigates back/forward with Alt+ArrowLeft / Alt+ArrowRight', async () => {
    const { bridge, mainCode } = await setupMultiFileWorkbench();
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
      expect(getActivePrimaryTabLabel()).toBe('src/main.c');
    });

    // Place cursor on helper_init() at line 4 in src/main.c
    const view = await getEditorView();
    const callOffset = mainCode.indexOf('helper_init();') + 2;
    view.dispatch({ selection: { anchor: callOffset } });

    const cmContent = screen.getByTestId('codemirror-editor').querySelector('.cm-content')!;
    fireEvent.keyDown(cmContent, { key: 'F12', code: 'F12', bubbles: true, cancelable: true });

    // Should jump to src/helper.c line 3
    await waitFor(() => {
      expect(getActivePrimaryTabLabel()).toBe('src/helper.c');
    });
    expect(screen.getByTestId('codemirror-editor')).toHaveAttribute('data-cursor-line', '3');

    // Alt+ArrowLeft -> back to src/main.c line 4
    const cmContentHelper = screen.getByTestId('codemirror-editor').querySelector('.cm-content')!;
    fireEvent.keyDown(cmContentHelper, {
      key: 'ArrowLeft',
      code: 'ArrowLeft',
      altKey: true,
      bubbles: true,
      cancelable: true,
    });

    await waitFor(() => {
      expect(getActivePrimaryTabLabel()).toBe('src/main.c');
    });
    await waitFor(() => {
      expect(screen.getByTestId('codemirror-editor')).toHaveAttribute('data-cursor-line', '4');
    });

    // Alt+ArrowRight -> forward to src/helper.c line 3
    const cmContentMain = screen.getByTestId('codemirror-editor').querySelector('.cm-content')!;
    fireEvent.keyDown(cmContentMain, {
      key: 'ArrowRight',
      code: 'ArrowRight',
      altKey: true,
      bubbles: true,
      cancelable: true,
    });

    await waitFor(() => {
      expect(getActivePrimaryTabLabel()).toBe('src/helper.c');
    });
    await waitFor(() => {
      expect(screen.getByTestId('codemirror-editor')).toHaveAttribute('data-cursor-line', '3');
    });
  });

  it('records pre-jump position on References Peek selection and supports mouse side buttons (Back/Forward)', async () => {
    const { bridge, mainCode } = await setupMultiFileWorkbench();
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(getActivePrimaryTabLabel()).toBe('src/main.c');
    });

    // Place cursor on helper_init() at line 4 in src/main.c and open Peek (Shift+F12)
    const view = await getEditorView();
    const callOffset = mainCode.indexOf('helper_init();') + 2;
    view.dispatch({ selection: { anchor: callOffset } });

    const cmContent = screen.getByTestId('codemirror-editor').querySelector('.cm-content')!;
    fireEvent.keyDown(cmContent, {
      key: 'F12',
      code: 'F12',
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });

    await waitFor(() => {
      expect(screen.getByTestId('references-peek-overlay')).toBeInTheDocument();
    });

    // Click the definition reference item in src/helper.c
    const peekItems = screen.getAllByTestId(/^peek-item-\d+$/);
    const helperItem = peekItems.find((el) => el.textContent?.includes('def') && el.textContent?.includes('helper_init'));
    expect(helperItem).toBeDefined();
    fireEvent.click(helperItem!);

    await waitFor(() => {
      expect(getActivePrimaryTabLabel()).toBe('src/helper.c');
    });

    // Mouse side button Back (button: 3) -> returns to src/main.c line 4
    fireEvent.mouseUp(window, { button: 3, bubbles: true, cancelable: true });

    await waitFor(() => {
      expect(getActivePrimaryTabLabel()).toBe('src/main.c');
    });
    await waitFor(() => {
      expect(screen.getByTestId('codemirror-editor')).toHaveAttribute('data-cursor-line', '4');
    });

    // Mouse side button Forward (button: 4) -> returns to src/helper.c
    fireEvent.mouseUp(window, { button: 4, bubbles: true, cancelable: true });

    await waitFor(() => {
      expect(getActivePrimaryTabLabel()).toBe('src/helper.c');
    });
  });

  it('records pre-jump position when clicking a diagnostic card in DiagnosticsDrawer', async () => {
    const { bridge } = await setupMultiFileWorkbench();
    const buildSpy = vi.spyOn(bridge, 'buildVerify').mockResolvedValue({
      ok: false,
      failedStage: 'compile',
      diagnostics: [
        {
          severity: 'error',
          file: 'src/helper.c',
          line: 4,
          column: 3,
          message: 'synthetic error in helper.c',
          stage: 'compile',
          stageLabel: 'Compile',
          explanation: 'synthetic explanation',
          manualSectionId: 'c-syntax',
        },
      ],
      rawLog: 'error',
    });

    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(getActivePrimaryTabLabel()).toBe('src/main.c');
    });

    // Move cursor to line 5 in src/main.c
    const view = await getEditorView();
    const line5From = view.state.doc.line(5).from + 2;
    view.dispatch({ selection: { anchor: line5From } });

    // Trigger Verify (which triggers buildVerify) to populate DiagnosticsDrawer
    fireEvent.click(screen.getByTestId('verify-btn'));

    await waitFor(() => {
      expect(buildSpy).toHaveBeenCalled();
      expect(screen.getByTestId('bottom-panel')).toBeInTheDocument();
    });

    // Click the diagnostic card to jump to src/helper.c line 4
    const diagCard = await screen.findByTestId('diagnostic-card-0');
    fireEvent.click(diagCard);

    await waitFor(() => {
      expect(getActivePrimaryTabLabel()).toBe('src/helper.c');
    });
    await waitFor(() => {
      expect(screen.getByTestId('codemirror-editor')).toHaveAttribute('data-cursor-line', '4');
    });

    // Alt+ArrowLeft -> returns to src/main.c line 5
    fireEvent.keyDown(window, {
      key: 'ArrowLeft',
      code: 'ArrowLeft',
      altKey: true,
      bubbles: true,
      cancelable: true,
    });

    await waitFor(() => {
      expect(getActivePrimaryTabLabel()).toBe('src/main.c');
    });
    await waitFor(() => {
      expect(screen.getByTestId('codemirror-editor')).toHaveAttribute('data-cursor-line', '5');
    });
  });

  it('steps exactly one history entry per Alt+ArrowLeft / Alt+ArrowRight when editor has focus across multiple jumps', async () => {
    const { bridge, mainCode, helperSource } = await setupMultiFileWorkbench();
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(getActivePrimaryTabLabel()).toBe('src/main.c');
    });

    // Jump 1: src/main.c (line 4) -> src/helper.c (line 3) via F12 on helper_init()
    const view1 = await getEditorView();
    view1.dispatch({ selection: { anchor: mainCode.indexOf('helper_init();') + 2 } });
    fireEvent.keyDown(
      screen.getByTestId('codemirror-editor').querySelector('.cm-content')!,
      { key: 'F12', code: 'F12', bubbles: true, cancelable: true },
    );
    await waitFor(() => {
      expect(getActivePrimaryTabLabel()).toBe('src/helper.c');
    });

    // Jump 2: src/helper.c (line 3) -> include/helper.h (line 2) via F12 on helper_init definition
    const view2 = await getEditorView();
    view2.dispatch({ selection: { anchor: helperSource.indexOf('helper_init(void)') + 2 } });
    fireEvent.keyDown(
      screen.getByTestId('codemirror-editor').querySelector('.cm-content')!,
      { key: 'F12', code: 'F12', bubbles: true, cancelable: true },
    );
    await waitFor(() => {
      expect(getActivePrimaryTabLabel()).toBe('include/helper.h');
    });

    // Alt+ArrowLeft from focused editor -> must land on src/helper.c (1 step back), NOT src/main.c
    fireEvent.keyDown(
      screen.getByTestId('codemirror-editor').querySelector('.cm-content')!,
      { key: 'ArrowLeft', code: 'ArrowLeft', altKey: true, bubbles: true, cancelable: true },
    );
    await waitFor(() => {
      expect(getActivePrimaryTabLabel()).toBe('src/helper.c');
    });

    // Second Alt+ArrowLeft -> now lands on src/main.c
    fireEvent.keyDown(
      screen.getByTestId('codemirror-editor').querySelector('.cm-content')!,
      { key: 'ArrowLeft', code: 'ArrowLeft', altKey: true, bubbles: true, cancelable: true },
    );
    await waitFor(() => {
      expect(getActivePrimaryTabLabel()).toBe('src/main.c');
    });

    // Alt+ArrowRight from focused editor -> must land on src/helper.c (1 step forward), NOT include/helper.h
    fireEvent.keyDown(
      screen.getByTestId('codemirror-editor').querySelector('.cm-content')!,
      { key: 'ArrowRight', code: 'ArrowRight', altKey: true, bubbles: true, cancelable: true },
    );
    await waitFor(() => {
      expect(getActivePrimaryTabLabel()).toBe('src/helper.c');
    });
  });
});
