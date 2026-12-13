import { describe, expect, it } from 'vitest';
import {
  aggregateExplorerDiagnostics,
  buildExplorerTree,
  collectFolderPaths,
  flattenExplorerTree,
  getExplorerContextMenuItems,
  isProtectedExplorerPath,
  isValidExplorerDropTarget,
  planExplorerMove,
  planFolderDelete,
  planFolderRename,
  resolveBasenameRenamePath,
  resolveExplorerArrowNavigation,
  resolveNewFilePath,
  resolveNewFolderPath,
  resolveTargetFolder,
} from '../../src/renderer/workbench/explorerTreeModel';

describe('explorerTreeModel', () => {
  it('always includes docs, include, and src folders even when empty, and places locked Makefile below folders', () => {
    const tree = buildExplorerTree([], [], { showLockedMakefile: true });

    expect(tree.map((n) => ({ kind: n.kind, name: n.name, path: n.path, depth: n.depth }))).toEqual([
      { kind: 'folder', name: 'docs', path: 'docs', depth: 0 },
      { kind: 'folder', name: 'include', path: 'include', depth: 0 },
      { kind: 'folder', name: 'src', path: 'src', depth: 0 },
      { kind: 'locked', name: 'Makefile', path: 'Makefile', depth: 0 },
    ]);
    expect(tree[3].unlockHint).toBe('Ch 4 해금');
  });

  it('builds arbitrary-depth nested folders without Compact Folders and merges empty folders', () => {
    const tree = buildExplorerTree(
      ['src/main.c', 'include/hal/gpio/pin.h', 'src/hal/led.c'],
      ['src/drivers/pwm'],
      { showLockedMakefile: false },
    );

    const includeNode = tree.find((n) => n.path === 'include')!;
    expect(includeNode.children.map((c) => c.name)).toEqual(['hal']);
    const halInclude = includeNode.children[0];
    expect(halInclude.path).toBe('include/hal');
    expect(halInclude.depth).toBe(1);
    expect(halInclude.children.map((c) => c.name)).toEqual(['gpio']);
    const gpioInclude = halInclude.children[0];
    expect(gpioInclude.path).toBe('include/hal/gpio');
    expect(gpioInclude.depth).toBe(2);
    expect(gpioInclude.children.map((c) => ({ name: c.name, path: c.path, depth: c.depth }))).toEqual([
      { name: 'pin.h', path: 'include/hal/gpio/pin.h', depth: 3 },
    ]);

    const srcNode = tree.find((n) => n.path === 'src')!;
    expect(srcNode.children.map((c) => `${c.kind}:${c.name}`)).toEqual([
      'folder:drivers',
      'folder:hal',
      'file:main.c',
    ]);
    const driversNode = srcNode.children[0];
    expect(driversNode.children.map((c) => `${c.kind}:${c.path}`)).toEqual([
      'folder:src/drivers/pwm',
    ]);
  });

  it('sorts folders alphabetically before files alphabetically at every depth, with root Makefile after folders', () => {
    const tree = buildExplorerTree(
      ['Makefile', 'src/z_last.c', 'src/a_first.c', 'src/zeta/z.c', 'src/alpha/a.c'],
      [],
      { showLockedMakefile: true },
    );

    expect(tree.map((n) => `${n.kind}:${n.name}`)).toEqual([
      'folder:docs',
      'folder:include',
      'folder:src',
      'file:Makefile',
    ]);

    const srcNode = tree.find((n) => n.path === 'src')!;
    expect(srcNode.children.map((c) => `${c.kind}:${c.name}`)).toEqual([
      'folder:alpha',
      'folder:zeta',
      'file:a_first.c',
      'file:z_last.c',
    ]);
  });

  it('flattens tree respecting collapsedFolders, marks protected paths, and collects all folder paths', () => {
    const tree = buildExplorerTree(
      ['src/main.c', 'src/hal/led.c', 'include/hal/board_defs.h', 'Makefile'],
      ['src/empty_sub'],
      { showLockedMakefile: false },
    );

    expect(collectFolderPaths(tree)).toEqual([
      'docs',
      'include',
      'include/hal',
      'src',
      'src/empty_sub',
      'src/hal',
    ]);

    const expandedRows = flattenExplorerTree(tree, new Set());
    expect(expandedRows.map((r) => `${r.depth}:${r.kind}:${r.path}:${r.isExpanded}`)).toEqual([
      '0:folder:docs:true',
      '0:folder:include:true',
      '1:folder:include/hal:true',
      '2:file:include/hal/board_defs.h:false',
      '0:folder:src:true',
      '1:folder:src/empty_sub:true',
      '1:folder:src/hal:true',
      '2:file:src/hal/led.c:false',
      '1:file:src/main.c:false',
      '0:file:Makefile:false',
    ]);

    expect(expandedRows.filter((r) => r.isProtected).map((r) => r.path)).toEqual([
      'docs',
      'include',
      'src',
      'src/main.c',
      'Makefile',
    ]);

    const collapsedRows = flattenExplorerTree(tree, new Set(['src', 'include/hal']));
    expect(collapsedRows.map((r) => `${r.depth}:${r.kind}:${r.path}:${r.isExpanded}`)).toEqual([
      '0:folder:docs:true',
      '0:folder:include:true',
      '1:folder:include/hal:false',
      '0:folder:src:false',
      '0:file:Makefile:false',
    ]);
  });

  it('resolves target folder from selection (defaulting to src) and resolves new file/folder paths', () => {
    const files = ['src/main.c', 'include/hal/led.h', 'Makefile'];
    const emptyFolders = ['src/drivers'];

    expect(resolveTargetFolder(null, files, emptyFolders)).toBe('src');
    expect(resolveTargetFolder('Makefile', files, emptyFolders)).toBe('src');
    expect(resolveTargetFolder('include', files, emptyFolders)).toBe('include');
    expect(resolveTargetFolder('src/drivers', files, emptyFolders)).toBe('src/drivers');
    expect(resolveTargetFolder('include/hal/led.h', files, emptyFolders)).toBe('include/hal');

    // Relative to target folder
    expect(resolveNewFilePath('include/hal', 'gpio.h')).toEqual({
      ok: true,
      path: 'include/hal/gpio.h',
    });
    expect(resolveNewFilePath('src', 'drivers/pwm.c')).toEqual({
      ok: true,
      path: 'src/drivers/pwm.c',
    });
    // Explicit workspace-prefixed input
    expect(resolveNewFilePath('src', 'include/hal_led.h')).toEqual({
      ok: true,
      path: 'include/hal_led.h',
    });
    expect(resolveNewFilePath('src', 'system/crt0.s')).toEqual({
      ok: true,
      path: 'system/crt0.s',
    });
    // Reject invalid segments
    expect(resolveNewFilePath('src', '../evil.c').ok).toBe(false);
    expect(resolveNewFilePath('src', '/abs.c').ok).toBe(false);
    expect(resolveNewFilePath('src', '').ok).toBe(false);

    // New folder validation
    expect(resolveNewFolderPath('src', 'hal', files, emptyFolders)).toEqual({
      ok: true,
      path: 'src/hal',
    });
    expect(resolveNewFolderPath('src', 'include/gpio', files, emptyFolders)).toEqual({
      ok: true,
      path: 'include/gpio',
    });
    expect(resolveNewFolderPath('src', 'drivers', files, emptyFolders).ok).toBe(false);
    expect(resolveNewFolderPath('include', 'hal', files, emptyFolders).ok).toBe(false);
    expect(resolveNewFolderPath('src', 'system/boot', files, emptyFolders).ok).toBe(false);
    expect(resolveNewFolderPath('src', 'main.c/sub', files, emptyFolders).ok).toBe(false);
  });

  it('resolves basename rename paths and blocks slashes or protected files', () => {
    expect(resolveBasenameRenamePath('include/hal/led.h', 'gpio.h')).toEqual({
      ok: true,
      path: 'include/hal/gpio.h',
    });
    expect(resolveBasenameRenamePath('src/main.c', 'app.c').ok).toBe(false);
    expect(resolveBasenameRenamePath('Makefile', 'Makefile2').ok).toBe(false);
    expect(resolveBasenameRenamePath('include/led.h', 'sub/led.h').ok).toBe(false);
    expect(resolveBasenameRenamePath('include/led.h', '').ok).toBe(false);
  });

  it('plans atomic folder rename and delete while blocking protected paths and collisions', () => {
    const files = [
      'src/main.c',
      'src/drivers/pwm.c',
      'src/drivers/nested/adc.c',
      'src/hal/led.c',
      'Makefile',
    ];
    const emptyFolders = ['src/drivers/empty_sub'];

    // Protected folders cannot be renamed or deleted
    expect(planFolderRename('src', 'src2', files, emptyFolders, {}).ok).toBe(false);
    expect(planFolderRename('include', 'inc', files, emptyFolders, {}).ok).toBe(false);
    expect(planFolderDelete('src', files, emptyFolders).ok).toBe(false);
    expect(planFolderDelete('include', files, emptyFolders).ok).toBe(false);

    // Collision with existing folder is blocked
    expect(planFolderRename('src/drivers', 'hal', files, emptyFolders, {}).ok).toBe(false);

    // Valid folder rename produces atomic file & emptyFolder renames
    const renameResult = planFolderRename('src/drivers', 'periph', files, emptyFolders, {});
    expect(renameResult).toEqual({
      ok: true,
      plan: {
        oldFolderPath: 'src/drivers',
        newFolderPath: 'src/periph',
        fileRenames: [
          { oldPath: 'src/drivers/pwm.c', newPath: 'src/periph/pwm.c' },
          { oldPath: 'src/drivers/nested/adc.c', newPath: 'src/periph/nested/adc.c' },
        ],
        emptyFolderRenames: [
          { oldPath: 'src/drivers/empty_sub', newPath: 'src/periph/empty_sub' },
        ],
      },
    });

    // Valid folder delete collects nested files and empty folders
    const deleteResult = planFolderDelete('src/drivers', files, emptyFolders);
    expect(deleteResult).toEqual({
      ok: true,
      plan: {
        folderPath: 'src/drivers',
        deletedFilePaths: ['src/drivers/pwm.c', 'src/drivers/nested/adc.c'],
        deletedEmptyFolders: ['src/drivers/empty_sub'],
      },
    });
  });

  it('branches context menu items by target kind and protection status', () => {
    expect(getExplorerContextMenuItems({ kind: 'folder', isProtected: false }).map((i) => i.label)).toEqual([
      'New File',
      'New Folder',
      'Rename',
      'Delete',
      'Copy Path',
    ]);
    expect(getExplorerContextMenuItems({ kind: 'folder', isProtected: true }).map((i) => i.label)).toEqual([
      'New File',
      'New Folder',
      'Copy Path',
    ]);
    expect(getExplorerContextMenuItems({ kind: 'file', isProtected: false }).map((i) => i.label)).toEqual([
      'Rename',
      'Delete',
      'Copy Path',
    ]);
    expect(getExplorerContextMenuItems({ kind: 'file', isProtected: true }).map((i) => i.label)).toEqual([
      'Copy Path',
    ]);
    expect(getExplorerContextMenuItems({ kind: 'empty' }).map((i) => i.label)).toEqual([
      'New File',
      'New Folder',
    ]);
  });

  it('resolves arrow key navigation for vertical movement, expand/collapse, and parent/first-child jumps', () => {
    const tree = buildExplorerTree(['src/main.c', 'src/drivers/pwm.c'], [], {
      showLockedMakefile: false,
    });
    // Collapsed src/drivers initially
    const rowsCollapsed = flattenExplorerTree(tree, new Set(['src/drivers']));
    // Rows: docs, include, src, src/drivers (collapsed), src/main.c
    expect(resolveExplorerArrowNavigation('ArrowDown', rowsCollapsed, null)).toEqual({
      type: 'select',
      path: 'docs',
    });
    expect(resolveExplorerArrowNavigation('ArrowDown', rowsCollapsed, 'docs')).toEqual({
      type: 'select',
      path: 'include',
    });
    expect(resolveExplorerArrowNavigation('ArrowDown', rowsCollapsed, 'include')).toEqual({
      type: 'select',
      path: 'src',
    });
    expect(resolveExplorerArrowNavigation('ArrowUp', rowsCollapsed, 'src')).toEqual({
      type: 'select',
      path: 'include',
    });
    // ArrowRight on collapsed folder expands it
    expect(resolveExplorerArrowNavigation('ArrowRight', rowsCollapsed, 'src/drivers')).toEqual({
      type: 'expand',
      folderPath: 'src/drivers',
    });
    // ArrowLeft on collapsed folder jumps to parent folder
    expect(resolveExplorerArrowNavigation('ArrowLeft', rowsCollapsed, 'src/drivers')).toEqual({
      type: 'select',
      path: 'src',
    });

    // Expanded src/drivers
    const rowsExpanded = flattenExplorerTree(tree, new Set());
    // ArrowRight on expanded folder moves to first child
    expect(resolveExplorerArrowNavigation('ArrowRight', rowsExpanded, 'src/drivers')).toEqual({
      type: 'select',
      path: 'src/drivers/pwm.c',
    });
    // ArrowLeft on file moves to parent folder
    expect(resolveExplorerArrowNavigation('ArrowLeft', rowsExpanded, 'src/drivers/pwm.c')).toEqual({
      type: 'select',
      path: 'src/drivers',
    });
    // ArrowLeft on expanded folder collapses it
    expect(resolveExplorerArrowNavigation('ArrowLeft', rowsExpanded, 'src/drivers')).toEqual({
      type: 'collapse',
      folderPath: 'src/drivers',
    });
  });

  it('aggregates file diagnostics and bubbles severity up to all ancestor folders with error priority', () => {
    const summary = aggregateExplorerDiagnostics([
      { file: 'src/hal/gpio/pin.c', severity: 'warning' },
      { file: 'src/hal/gpio/pin.c', severity: 'warning' },
      { file: 'src/hal/pwm.c', severity: 'error' },
      { file: 'src/hal/pwm.c', severity: 'warning' },
      { file: 'include/hal/board.h', severity: 'warning' },
      { file: null, severity: 'error' },
    ]);

    expect(summary.get('src/hal/gpio/pin.c')).toEqual({
      errorCount: 0,
      warningCount: 2,
      severity: 'warning',
    });
    expect(summary.get('src/hal/pwm.c')).toEqual({
      errorCount: 1,
      warningCount: 1,
      severity: 'error',
    });
    expect(summary.get('src/hal/gpio')).toEqual({
      errorCount: 0,
      warningCount: 2,
      severity: 'warning',
    });
    expect(summary.get('src/hal')).toEqual({
      errorCount: 1,
      warningCount: 3,
      severity: 'error',
    });
    expect(summary.get('src')).toEqual({
      errorCount: 1,
      warningCount: 3,
      severity: 'error',
    });
    expect(summary.get('include/hal')).toEqual({
      errorCount: 0,
      warningCount: 1,
      severity: 'warning',
    });
    expect(summary.get('include')).toEqual({
      errorCount: 0,
      warningCount: 1,
      severity: 'warning',
    });
    expect(summary.get('include/hal/board.h')).toEqual({
      errorCount: 0,
      warningCount: 1,
      severity: 'warning',
    });
    expect(summary.size).toBe(8);
  });

  it('plans file and folder moves while blocking protected, root, self/descendant, and colliding targets', () => {
    const files = [
      'src/main.c',
      'src/hal/led.c',
      'src/drivers/pwm.c',
      'src/drivers/nested/adc.c',
      'include/hal/led.h',
      'Makefile',
    ];
    const emptyFolders = ['src/drivers/empty_sub', 'include/empty_inc'];

    // Valid drop target checks
    expect(isValidExplorerDropTarget('file', 'src/hal/led.c', 'src/drivers')).toBe(true);
    expect(isValidExplorerDropTarget('folder', 'src/drivers', 'include')).toBe(true);
    expect(isValidExplorerDropTarget('file', 'src/hal/led.c', 'src/hal')).toBe(false); // same parent
    expect(isValidExplorerDropTarget('folder', 'src/drivers', 'src/drivers')).toBe(false); // self
    expect(isValidExplorerDropTarget('folder', 'src/drivers', 'src/drivers/nested')).toBe(false); // descendant
    expect(isValidExplorerDropTarget('file', 'src/hal/led.c', '')).toBe(false); // root

    // Protected sources blocked
    expect(planExplorerMove('file', 'src/main.c', 'src/drivers', files, emptyFolders, {}).ok).toBe(false);
    expect(planExplorerMove('file', 'Makefile', 'src', files, emptyFolders, {}).ok).toBe(false);
    expect(planExplorerMove('folder', 'src', 'include', files, emptyFolders, {}).ok).toBe(false);
    expect(planExplorerMove('folder', 'include', 'src', files, emptyFolders, {}).ok).toBe(false);

    // Root-level drop blocked
    expect(planExplorerMove('file', 'src/hal/led.c', '', files, emptyFolders, {}).ok).toBe(false);
    expect(planExplorerMove('folder', 'src/drivers', '', files, emptyFolders, {}).ok).toBe(false);

    // Self / descendant drop blocked
    expect(planExplorerMove('folder', 'src/drivers', 'src/drivers', files, emptyFolders, {}).ok).toBe(false);
    expect(
      planExplorerMove('folder', 'src/drivers', 'src/drivers/nested', files, emptyFolders, {}).ok,
    ).toBe(false);

    // Name collision blocked
    expect(
      planExplorerMove('file', 'src/hal/led.c', 'src/drivers', ['src/drivers/led.c', ...files], emptyFolders, {})
        .ok,
    ).toBe(false);
    expect(
      planExplorerMove('folder', 'src/hal', 'include', files, emptyFolders, {}).ok,
    ).toBe(false); // include/hal already exists

    // Valid file move
    expect(planExplorerMove('file', 'src/hal/led.c', 'src/drivers', files, emptyFolders, {})).toEqual({
      ok: true,
      plan: {
        sourceKind: 'file',
        sourcePath: 'src/hal/led.c',
        targetFolderPath: 'src/drivers',
        newPath: 'src/drivers/led.c',
        changed: true,
        fileRenames: [{ oldPath: 'src/hal/led.c', newPath: 'src/drivers/led.c' }],
        emptyFolderRenames: [],
      },
    });

    // Valid folder move with nested files and empty folders
    expect(planExplorerMove('folder', 'src/drivers', 'include', files, emptyFolders, {})).toEqual({
      ok: true,
      plan: {
        sourceKind: 'folder',
        sourcePath: 'src/drivers',
        targetFolderPath: 'include',
        newPath: 'include/drivers',
        changed: true,
        fileRenames: [
          { oldPath: 'src/drivers/pwm.c', newPath: 'include/drivers/pwm.c' },
          { oldPath: 'src/drivers/nested/adc.c', newPath: 'include/drivers/nested/adc.c' },
        ],
        emptyFolderRenames: [
          { oldPath: 'src/drivers/empty_sub', newPath: 'include/drivers/empty_sub' },
        ],
      },
    });
  });

  it('protects root docs folder while supporting docs/ subfolder CRUD, internal moves, and blocking cross-domain moves with src/include', () => {
    const files = [
      'docs/memo.md',
      'docs/ch1/fsm.md',
      'docs/ch1/deep/pinout.md',
      'include/hal/led.h',
      'src/main.c',
      'src/hal/led.c',
    ];
    const emptyFolders = ['docs/ch1/empty_notes', 'docs/archive', 'src/drivers'];

    // Root docs is protected; docs/memo.md and docs/ch1 are NOT protected
    expect(isProtectedExplorerPath('docs')).toBe(true);
    expect(isProtectedExplorerPath('docs/memo.md')).toBe(false);
    expect(isProtectedExplorerPath('docs/ch1')).toBe(false);

    expect(planFolderRename('docs', 'notes', files, emptyFolders, {}).ok).toBe(false);
    expect(planFolderDelete('docs', files, emptyFolders).ok).toBe(false);
    expect(planExplorerMove('folder', 'docs', 'src', files, emptyFolders, {}).ok).toBe(false);
    expect(planExplorerMove('folder', 'docs', 'docs/archive', files, emptyFolders, {}).ok).toBe(false);

    // Target folder resolution for docs
    expect(resolveTargetFolder('docs', files, emptyFolders)).toBe('docs');
    expect(resolveTargetFolder('docs/memo.md', files, emptyFolders)).toBe('docs');
    expect(resolveTargetFolder('docs/ch1/fsm.md', files, emptyFolders)).toBe('docs/ch1');
    expect(resolveTargetFolder('docs/archive', files, emptyFolders)).toBe('docs/archive');

    // New file and arbitrary-depth new folder resolution under docs/
    expect(resolveNewFilePath('docs', 'plan.md')).toEqual({ ok: true, path: 'docs/plan.md' });
    expect(resolveNewFilePath('src', 'docs/ch2/plan.md')).toEqual({
      ok: true,
      path: 'docs/ch2/plan.md',
    });
    expect(resolveNewFolderPath('docs', 'ch2/diagrams', files, emptyFolders)).toEqual({
      ok: true,
      path: 'docs/ch2/diagrams',
    });
    expect(resolveNewFolderPath('src', 'docs/specs', files, emptyFolders)).toEqual({
      ok: true,
      path: 'docs/specs',
    });

    // Subfolder rename & delete inside docs/
    expect(planFolderRename('docs/ch1', 'chapter-1', files, emptyFolders, {})).toEqual({
      ok: true,
      plan: {
        oldFolderPath: 'docs/ch1',
        newFolderPath: 'docs/chapter-1',
        fileRenames: [
          { oldPath: 'docs/ch1/fsm.md', newPath: 'docs/chapter-1/fsm.md' },
          { oldPath: 'docs/ch1/deep/pinout.md', newPath: 'docs/chapter-1/deep/pinout.md' },
        ],
        emptyFolderRenames: [
          { oldPath: 'docs/ch1/empty_notes', newPath: 'docs/chapter-1/empty_notes' },
        ],
      },
    });
    expect(planFolderDelete('docs/ch1', files, emptyFolders)).toEqual({
      ok: true,
      plan: {
        folderPath: 'docs/ch1',
        deletedFilePaths: ['docs/ch1/fsm.md', 'docs/ch1/deep/pinout.md'],
        deletedEmptyFolders: ['docs/ch1/empty_notes'],
      },
    });

    // Internal moves within docs/ are allowed
    expect(isValidExplorerDropTarget('file', 'docs/memo.md', 'docs/archive')).toBe(true);
    expect(isValidExplorerDropTarget('file', 'docs/ch1/fsm.md', 'docs')).toBe(true);
    expect(isValidExplorerDropTarget('folder', 'docs/ch1', 'docs/archive')).toBe(true);

    expect(planExplorerMove('file', 'docs/memo.md', 'docs/archive', files, emptyFolders, {})).toEqual({
      ok: true,
      plan: {
        sourceKind: 'file',
        sourcePath: 'docs/memo.md',
        targetFolderPath: 'docs/archive',
        newPath: 'docs/archive/memo.md',
        changed: true,
        fileRenames: [{ oldPath: 'docs/memo.md', newPath: 'docs/archive/memo.md' }],
        emptyFolderRenames: [],
      },
    });
    expect(planExplorerMove('folder', 'docs/ch1', 'docs/archive', files, emptyFolders, {})).toEqual({
      ok: true,
      plan: {
        sourceKind: 'folder',
        sourcePath: 'docs/ch1',
        targetFolderPath: 'docs/archive',
        newPath: 'docs/archive/ch1',
        changed: true,
        fileRenames: [
          { oldPath: 'docs/ch1/fsm.md', newPath: 'docs/archive/ch1/fsm.md' },
          { oldPath: 'docs/ch1/deep/pinout.md', newPath: 'docs/archive/ch1/deep/pinout.md' },
        ],
        emptyFolderRenames: [
          { oldPath: 'docs/ch1/empty_notes', newPath: 'docs/archive/ch1/empty_notes' },
        ],
      },
    });

    // Cross-domain moves between docs/ and src/ or include/ are blocked in both directions
    expect(isValidExplorerDropTarget('file', 'docs/memo.md', 'src')).toBe(false);
    expect(isValidExplorerDropTarget('file', 'docs/memo.md', 'include')).toBe(false);
    expect(isValidExplorerDropTarget('folder', 'docs/ch1', 'src/drivers')).toBe(false);
    expect(isValidExplorerDropTarget('file', 'src/hal/led.c', 'docs')).toBe(false);
    expect(isValidExplorerDropTarget('file', 'include/hal/led.h', 'docs/ch1')).toBe(false);
    expect(isValidExplorerDropTarget('folder', 'src/hal', 'docs')).toBe(false);

    const docsToSrc = planExplorerMove('file', 'docs/memo.md', 'src', files, emptyFolders, {});
    expect(docsToSrc.ok).toBe(false);
    if (!docsToSrc.ok) {
      expect(docsToSrc.error).toMatch(/docs\/.*(?:src\/|include\/)/);
    }

    const docsFolderToInc = planExplorerMove('folder', 'docs/ch1', 'include', files, emptyFolders, {});
    expect(docsFolderToInc.ok).toBe(false);

    const srcToDocs = planExplorerMove('file', 'src/hal/led.c', 'docs', files, emptyFolders, {});
    expect(srcToDocs.ok).toBe(false);
    if (!srcToDocs.ok) {
      expect(srcToDocs.error).toMatch(/(?:src\/|include\/).*docs\//);
    }

    const incFolderToDocs = planExplorerMove('folder', 'include/hal', 'docs/archive', files, emptyFolders, {});
    expect(incFolderToDocs.ok).toBe(false);
  });
});
