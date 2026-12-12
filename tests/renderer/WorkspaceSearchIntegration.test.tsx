// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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

async function setupSearchWorkbench() {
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
    '  int helper_init_count = 1;',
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

  return { bridge };
}

function getActivePrimaryTabLabel(): string | null {
  const activeTab = screen
    .getByTestId('editor-tab-bar-primary')
    .querySelector('.cc-editor-tab.is-active .cc-editor-tab-label');
  return activeTab?.textContent?.trim() ?? null;
}

describe('Workspace Search Sidebar Integration', () => {
  it('orders activity bar icons as Explorer -> Search -> Briefing -> Docs & Help and opens Search on Ctrl+Shift+F with input focus', async () => {
    const { bridge } = await setupSearchWorkbench();
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
    });

    const activityBar = screen.getByLabelText('Activity Bar');
    const buttons = Array.from(activityBar.querySelectorAll('button'));
    expect(buttons.map((b) => b.getAttribute('data-testid'))).toEqual([
      'activity-bar-explorer',
      'activity-bar-search',
      'activity-bar-briefing',
      'activity-bar-docs',
    ]);

    fireEvent.keyDown(window, {
      key: 'F',
      code: 'KeyF',
      ctrlKey: true,
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });

    await waitFor(() => {
      expect(screen.getByTestId('search-sidebar')).toBeInTheDocument();
    });
    expect(screen.getByTestId('workspace-search-input')).toHaveFocus();
  }, 15000);

  it('supports Aa/\\b/.* toggles, inline regex error, collapsible file groups, match highlight, and jump with Alt+Left history', async () => {
    const { bridge } = await setupSearchWorkbench();
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
      expect(getActivePrimaryTabLabel()).toBe('src/main.c');
    });

    fireEvent.click(screen.getByTestId('activity-bar-search'));

    const input = await screen.findByTestId('workspace-search-input');
    fireEvent.change(input, { target: { value: 'helper_init' } });

    await waitFor(() => {
      expect(screen.getByTestId('workspace-search-summary')).toHaveTextContent('4 results in 3 files');
    });

    const highlights = screen.getByTestId('workspace-search-results').querySelectorAll('mark.cc-search-match');
    expect(highlights.length).toBe(4);
    expect(highlights[0].textContent).toBe('helper_init');

    // Whole word toggle excludes helper_init_count
    fireEvent.click(screen.getByTestId('search-toggle-word'));
    await waitFor(() => {
      expect(screen.getByTestId('workspace-search-summary')).toHaveTextContent('3 results in 3 files');
    });

    // Case sensitive toggle with uppercase query returns 0 results
    fireEvent.click(screen.getByTestId('search-toggle-case'));
    fireEvent.change(input, { target: { value: 'HELPER_INIT' } });
    await waitFor(() => {
      expect(screen.getByTestId('workspace-search-summary')).toHaveTextContent('0 results in 0 files');
    });

    // Regex toggle with invalid regex shows inline error
    fireEvent.click(screen.getByTestId('search-toggle-regex'));
    fireEvent.change(input, { target: { value: '[unclosed' } });
    await waitFor(() => {
      expect(screen.getByTestId('workspace-search-error')).toBeInTheDocument();
    });

    // Reset toggles and search valid query again
    fireEvent.click(screen.getByTestId('search-toggle-regex'));
    fireEvent.click(screen.getByTestId('search-toggle-case'));
    fireEvent.click(screen.getByTestId('search-toggle-word'));
    fireEvent.change(input, { target: { value: 'helper_init_count' } });

    await waitFor(() => {
      expect(screen.getByTestId('workspace-search-summary')).toHaveTextContent('1 result in 1 file');
    });

    // Collapse and expand file group
    const fileHeader = screen.getByTestId('search-file-header-src/helper.c');
    fireEvent.click(fileHeader);
    expect(screen.queryAllByTestId('search-match-row')).toHaveLength(0);
    fireEvent.click(fileHeader);
    expect(screen.getAllByTestId('search-match-row')).toHaveLength(1);

    // Click match row -> opens src/helper.c at line 4, column 7
    fireEvent.click(screen.getByTestId('search-match-row'));
    await waitFor(() => {
      expect(getActivePrimaryTabLabel()).toBe('src/helper.c');
    });
    expect(screen.getByTestId('codemirror-editor')).toHaveAttribute('data-cursor-line', '4');

    // Alt+ArrowLeft -> returns to src/main.c
    const cmContent = screen.getByTestId('codemirror-editor').querySelector('.cm-content')!;
    fireEvent.keyDown(cmContent, {
      key: 'ArrowLeft',
      code: 'ArrowLeft',
      altKey: true,
      bubbles: true,
      cancelable: true,
    });
    await waitFor(() => {
      expect(getActivePrimaryTabLabel()).toBe('src/main.c');
    });
  }, 15000);

  it('searches docs/ markdown files via Ctrl+Shift+F and jumps to Raw mode at exact line/column', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    await bridge.saveWorkspace({
      playerFiles: [
        { path: 'src/main.c', content: 'int main(void) { return 0; }\n', mtimeSeq: 1 },
        { path: 'docs/memo.md', content: '# Design Notes\n\nVerify CP_STATE_C transition timing.\n', mtimeSeq: 2 },
      ],
      stageProgress: initial.stageProgress,
      milestoneSnapshots: initial.milestoneSnapshots,
      layout: initial.layout,
    });
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('activity-bar-search')).toBeInTheDocument();
    });

    fireEvent.keyDown(window, {
      key: 'F',
      code: 'KeyF',
      ctrlKey: true,
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });

    const input = await screen.findByTestId('workspace-search-input');
    fireEvent.change(input, { target: { value: 'CP_STATE_C' } });

    await waitFor(() => {
      expect(screen.getByTestId('workspace-search-summary')).toHaveTextContent('1 result in 1 file');
    });
    expect(screen.getByTestId('search-file-header-docs/memo.md')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('search-match-row'));

    await waitFor(() => {
      expect(getActivePrimaryTabLabel()).toBe('docs/memo.md');
    });
    const mdEditor = await screen.findByTestId('markdown-file-editor');
    expect(mdEditor).toHaveAttribute('data-editor-mode', 'raw');
    expect(screen.getByTestId('codemirror-editor')).toHaveAttribute('data-cursor-line', '3');
  }, 15000);
});
