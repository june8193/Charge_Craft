// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { DEFAULT_DOCS_MEMO_MD } from '../../src/core/starter/starterFiles';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';
import { AuxiliaryWindowView } from '../../src/renderer/workbench/AuxiliaryWindowView';
import { WorkbenchShell } from '../../src/renderer/workbench/WorkbenchShell';

describe('Docs Explorer UI, .md SVG Icons & Cross-Domain DnD Guards', () => {
  it('renders dedicated .md pure-vector SVG icons in Explorer, Editor Tab Bar, and Auxiliary Window Header with CSS color tokens', async () => {
    const css = readFileSync(resolve(__dirname, '../../src/renderer/styles.css'), 'utf8');
    expect(css).toMatch(/\.cc-tab-icon-markdown\s*\{[^}]*color:\s*var\(--cc-cyan\)\s*;/s);
    expect(css).toMatch(/\.cc-tree-icon-markdown\s*\{[^}]*color:\s*var\(--cc-cyan\)\s*;/s);

    const bridge = createInMemoryWorkspaceBridge();
    const { unmount } = render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('activity-bar-explorer'));
    const memoRowBtn = await screen.findByTestId('explorer-file-docs/memo.md');
    expect(memoRowBtn.textContent).toBe('memo.md');
    const explorerIcon = memoRowBtn.querySelector('svg.cc-tree-icon-markdown');
    expect(explorerIcon).not.toBeNull();
    expect(explorerIcon).toHaveAttribute('aria-hidden', 'true');
    expect(explorerIcon!.querySelectorAll('path').length).toBeGreaterThan(0);
    expect(explorerIcon!.querySelectorAll('text').length).toBe(0);

    // Click docs/memo.md -> opens tab with pure-vector markdown tab icon
    fireEvent.click(memoRowBtn);
    const primaryPane = screen.getByTestId('editor-pane-primary');
    const memoTab = await within(primaryPane).findByTestId('editor-tab-primary-1');
    expect(memoTab.querySelector('.cc-editor-tab-label')?.textContent).toBe('docs/memo.md');
    const tabIcon = memoTab.querySelector('svg[data-tab-icon-variant="markdown"]');
    expect(tabIcon).not.toBeNull();
    expect(tabIcon!.querySelectorAll('path').length).toBeGreaterThan(0);
    expect(tabIcon!.querySelectorAll('text').length).toBe(0);

    unmount();

    // AuxiliaryWindowView header icon for docs/memo.md
    const opened = await bridge.openAuxiliaryWindow!({ kind: 'file', path: 'docs/memo.md' });
    render(
      <AuxiliaryWindowView
        bridge={bridge}
        windowId={opened.windowId}
        target={{ kind: 'file', path: 'docs/memo.md' }}
      />,
    );
    const auxTitle = await screen.findByTestId('aux-editor-title');
    expect(auxTitle.textContent).toBe('docs/memo.md');
    const auxTitleGroup = auxTitle.closest('.cc-aux-title-group')!;
    const auxIcon = auxTitleGroup.querySelector('svg[data-tab-icon-variant="markdown"]');
    expect(auxIcon).not.toBeNull();
    expect(auxIcon!.querySelectorAll('path').length).toBeGreaterThan(0);
    expect(auxIcon!.querySelectorAll('text').length).toBe(0);
  });

  it('protects root docs folder, supports nested docs/ CRUD + filename heading seed, blocks cross-domain DnD, and avoids duplicate memo.md on reload', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const initial = await bridge.loadWorkspace({ width: 1440, height: 900 });
    expect(initial.playerFiles.find((f) => f.path === 'docs/memo.md')?.content).toBe(
      DEFAULT_DOCS_MEMO_MD,
    );
    await bridge.saveWorkspace({
      ...initial,
      playerFiles: [
        ...initial.playerFiles,
        { path: 'src/helper.c', content: 'int helper(void) { return 1; }\n', mtimeSeq: 10 },
      ],
    });

    const { container, unmount } = render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('activity-bar-explorer'));

    const docsFolderBtn = await screen.findByTestId('explorer-folder-docs');
    const docsFolderRow = docsFolderBtn.closest('[role="treeitem"]')!;
    expect(docsFolderRow).toHaveAttribute('draggable', 'false');

    // Context menu on root docs omits Rename and Delete
    fireEvent.contextMenu(docsFolderBtn);
    const docsMenu = screen.getByTestId('explorer-context-menu');
    expect(within(docsMenu).getAllByRole('menuitem').map((m) => m.textContent)).toEqual([
      'New File',
      'New Folder',
      'Copy Path',
    ]);

    // Create nested folder docs/ch1/fsm via context menu New Folder on docs
    fireEvent.click(within(docsMenu).getByRole('menuitem', { name: 'New Folder' }));
    const folderInput = screen.getByLabelText('New folder path');
    fireEvent.change(folderInput, { target: { value: 'ch1/fsm' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add Folder' }));

    await waitFor(() => {
      expect(screen.getByTestId('explorer-folder-docs/ch1')).toBeInTheDocument();
      expect(screen.getByTestId('explorer-folder-docs/ch1/fsm')).toBeInTheDocument();
    });

    // Reject non-.md creation inside docs/ch1/fsm
    fireEvent.click(screen.getByTestId('explorer-new-file-btn'));
    const fileInput = screen.getByLabelText('New file path');
    expect(fileInput).toHaveAttribute('placeholder', 'docs/ch1/fsm/note.md');
    fireEvent.change(fileInput, { target: { value: 'bad.c' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(container.querySelector('.cc-tree-error')).toBeInTheDocument();

    // Create valid docs/ch1/fsm/state_flow.md -> seeds "# state_flow\n\n" and keeps BuildConfig clean
    fireEvent.change(fileInput, { target: { value: 'state_flow.md' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));

    await waitFor(() => {
      expect(screen.getByTestId('explorer-file-docs/ch1/fsm/state_flow.md')).toBeInTheDocument();
    });
    const afterCreate = await bridge.loadWorkspace({ width: 1440, height: 900 });
    expect(
      afterCreate.playerFiles.find((f) => f.path === 'docs/ch1/fsm/state_flow.md')?.content,
    ).toBe('# state_flow\n\n');
    expect(afterCreate.buildConfig?.compileSources).not.toContain('docs/ch1/fsm/state_flow.md');
    expect(afterCreate.buildConfig?.compileSources).not.toContain('docs/memo.md');

    // Drag docs/memo.md into docs/ch1 -> allowed
    const memoRow = screen.getByTestId('explorer-file-docs/memo.md').closest('[role="treeitem"]')!;
    const ch1FolderRow = screen.getByTestId('explorer-folder-docs/ch1').closest('[role="treeitem"]')!;
    fireEvent.dragStart(memoRow);
    fireEvent.dragOver(ch1FolderRow);
    expect(ch1FolderRow).toHaveClass('is-drop-target');
    fireEvent.drop(ch1FolderRow);
    fireEvent.dragEnd(memoRow);

    await waitFor(() => {
      expect(screen.getByTestId('explorer-file-docs/ch1/memo.md')).toBeInTheDocument();
      expect(screen.queryByTestId('explorer-file-docs/memo.md')).not.toBeInTheDocument();
    });

    // Cross-domain drag: docs/ch1/memo.md -> src is blocked without drop highlight and shows clear error
    const movedMemoRow = screen
      .getByTestId('explorer-file-docs/ch1/memo.md')
      .closest('[role="treeitem"]')!;
    const srcFolderRow = screen.getByTestId('explorer-folder-src').closest('[role="treeitem"]')!;
    fireEvent.dragStart(movedMemoRow);
    fireEvent.dragOver(srcFolderRow);
    expect(srcFolderRow).not.toHaveClass('is-drop-target');
    fireEvent.drop(srcFolderRow);
    fireEvent.dragEnd(movedMemoRow);
    expect(container.querySelector('.cc-tree-error')?.textContent).toMatch(/docs\/.*src\//);
    expect(screen.getByTestId('explorer-file-docs/ch1/memo.md')).toBeInTheDocument();

    // Cross-domain drag: src/helper.c -> docs is blocked without drop highlight and shows clear error
    const helperRow = screen.getByTestId('explorer-file-src/helper.c').closest('[role="treeitem"]')!;
    fireEvent.dragStart(helperRow);
    fireEvent.dragOver(docsFolderRow);
    expect(docsFolderRow).not.toHaveClass('is-drop-target');
    fireEvent.drop(docsFolderRow);
    fireEvent.dragEnd(helperRow);
    expect(container.querySelector('.cc-tree-error')?.textContent).toMatch(/src\/.*docs\//);
    expect(screen.getByTestId('explorer-file-src/helper.c')).toBeInTheDocument();

    // Rename docs/ch1/memo.md -> overview.md, delete docs/ch1/fsm subfolder, then remount
    fireEvent.contextMenu(screen.getByTestId('explorer-file-docs/ch1/memo.md'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Rename' }));
    const renameInput = screen.getByLabelText('Rename file path');
    fireEvent.change(renameInput, { target: { value: 'overview.md' } });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));

    await waitFor(() => {
      expect(screen.getByTestId('explorer-file-docs/ch1/overview.md')).toBeInTheDocument();
    });

    fireEvent.contextMenu(screen.getByTestId('explorer-folder-docs/ch1/fsm'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    fireEvent.click(screen.getByTestId('explorer-delete-confirm-btn'));

    await waitFor(() => {
      expect(screen.queryByTestId('explorer-folder-docs/ch1/fsm')).not.toBeInTheDocument();
    });

    // Remount -> docs/ch1/overview.md persists and docs/memo.md is NOT re-seeded
    unmount();
    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
    });
    expect(screen.getByTestId('explorer-file-docs/ch1/overview.md')).toBeInTheDocument();
    expect(screen.queryByTestId('explorer-file-docs/memo.md')).not.toBeInTheDocument();
  });
});
