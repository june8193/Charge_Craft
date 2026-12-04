import { describe, expect, it } from 'vitest';
import {
  buildExplorerTree,
  collectFolderPaths,
  flattenExplorerTree,
} from '../../src/renderer/workbench/explorerTreeModel';

describe('explorerTreeModel', () => {
  it('always includes include and src folders even when empty, and places locked Makefile below folders', () => {
    const tree = buildExplorerTree([], [], { showLockedMakefile: true });

    expect(tree.map((n) => ({ kind: n.kind, name: n.name, path: n.path, depth: n.depth }))).toEqual([
      { kind: 'folder', name: 'include', path: 'include', depth: 0 },
      { kind: 'folder', name: 'src', path: 'src', depth: 0 },
      { kind: 'locked', name: 'Makefile', path: 'Makefile', depth: 0 },
    ]);
    expect(tree[2].unlockHint).toBe('Ch 4 해금');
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
      'include',
      'include/hal',
      'src',
      'src/empty_sub',
      'src/hal',
    ]);

    const expandedRows = flattenExplorerTree(tree, new Set());
    expect(expandedRows.map((r) => `${r.depth}:${r.kind}:${r.path}:${r.isExpanded}`)).toEqual([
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
      'include',
      'src',
      'src/main.c',
      'Makefile',
    ]);

    const collapsedRows = flattenExplorerTree(tree, new Set(['src', 'include/hal']));
    expect(collapsedRows.map((r) => `${r.depth}:${r.kind}:${r.path}:${r.isExpanded}`)).toEqual([
      '0:folder:include:true',
      '1:folder:include/hal:false',
      '0:folder:src:false',
      '0:file:Makefile:false',
    ]);
  });
});
