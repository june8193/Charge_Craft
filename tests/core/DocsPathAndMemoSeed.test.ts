import { describe, expect, it } from 'vitest';
import {
  addSourceToBuildConfig,
  createDefaultBuildConfiguration,
  normalizeBuildConfiguration,
  renameSourcesInBuildConfig,
  validateEditableSourcePath,
} from '../../src/core/build/BuildConfig';
import { createDefaultDockedWorkbenchLayout } from '../../src/core/persistence/DockedWorkbenchLayout';
import { SaveDirectoryStore } from '../../src/core/persistence/SaveDirectoryStore';
import { DEFAULT_SAVE_ID } from '../../src/core/persistence/SaveSchema';
import { InMemoryStorage } from '../../src/core/persistence/StorageBackend';
import {
  DEFAULT_DOCS_MEMO_MD,
  STARTER_FILES,
  SYSTEM_OVERLAY_FILES,
} from '../../src/core/starter/starterFiles';
import { createStarterFileContent, WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { createWorkspaceService } from '../../src/main/workspaceService';

const VIEWPORT = { width: 1280, height: 720 };

describe('Docs Workspace Path Validation & BuildConfig Isolation', () => {
  it('allows .md files at any depth under docs/, blocks non-.md under docs/, and keeps .c/.h rules under src/ and include/', () => {
    const existing = ['src/main.c', 'docs/memo.md'];
    const overlay = { 'system/crt0.s': '.globl _start\n' };

    // Valid docs/ .md paths
    expect(validateEditableSourcePath('docs/notes.md', existing, overlay)).toEqual({
      ok: true,
      path: 'docs/notes.md',
    });
    expect(validateEditableSourcePath('  docs/ch1/fsm/cp_flow.md  ', existing, overlay)).toEqual({
      ok: true,
      path: 'docs/ch1/fsm/cp_flow.md',
    });

    // Duplicate under docs/ blocked
    expect(validateEditableSourcePath('docs/memo.md', existing, overlay).ok).toBe(false);
    // File under existing file blocked
    expect(validateEditableSourcePath('docs/memo.md/sub.md', existing, overlay).ok).toBe(false);
    // Bare ".md" without filename stem blocked
    expect(validateEditableSourcePath('docs/.md', existing, overlay).ok).toBe(false);
    expect(validateEditableSourcePath('docs/sub/.md', existing, overlay).ok).toBe(false);

    // Non-.md extensions under docs/ blocked
    expect(validateEditableSourcePath('docs/helper.c', existing, overlay)).toEqual({
      ok: false,
      error: expect.stringMatching(/\.md/),
    });
    expect(validateEditableSourcePath('docs/helper.h', existing, overlay).ok).toBe(false);
    expect(validateEditableSourcePath('docs/readme.txt', existing, overlay).ok).toBe(false);

    // .md under src/ or include/ blocked; .c/.h still allowed
    expect(validateEditableSourcePath('src/design.md', existing, overlay).ok).toBe(false);
    expect(validateEditableSourcePath('include/design.md', existing, overlay).ok).toBe(false);
    expect(validateEditableSourcePath('src/driver.c', existing, overlay)).toEqual({
      ok: true,
      path: 'src/driver.c',
    });
    expect(validateEditableSourcePath('include/driver.h', existing, overlay)).toEqual({
      ok: true,
      path: 'include/driver.h',
    });

    // Root or unknown top-level directory blocked
    expect(validateEditableSourcePath('memo.md', existing, overlay).ok).toBe(false);
    expect(validateEditableSourcePath('docs', existing, overlay).ok).toBe(false);
    expect(validateEditableSourcePath('notes/memo.md', existing, overlay).ok).toBe(false);
    expect(validateEditableSourcePath('system/crt0.s', existing, overlay).ok).toBe(false);
  });

  it('generates filename-based heading initial content for newly created .md files while preserving .h and .c defaults', () => {
    expect(createStarterFileContent('docs/state-machine.md')).toBe('# state-machine\n\n');
    expect(createStarterFileContent('docs/ch1/핀배정 메모.md')).toBe('# 핀배정 메모\n\n');
    expect(createStarterFileContent('include/hal/gpio.h')).toBe('#pragma once\n\n');
    expect(createStarterFileContent('src/hal/gpio.c')).toBe('\n');
  });

  it('excludes .md files from BuildConfig compileSources and linkObjects across default, normalize, add, and rename', () => {
    const def = createDefaultBuildConfiguration([
      { path: 'docs/memo.md' },
      { path: 'docs/ch1/fsm.md' },
      { path: 'include/hal.h' },
      { path: 'src/main.c' },
      { path: 'src/hal.c' },
    ]);
    expect(def.compileSources).toEqual(['src/hal.c', 'src/main.c']);
    expect(def.linkObjects).toEqual(['build/src/hal.o', 'build/src/main.o']);

    const afterAdd = addSourceToBuildConfig(def, 'docs/new_note.md');
    expect(afterAdd.compileSources).toEqual(['src/hal.c', 'src/main.c']);
    expect(afterAdd.linkObjects).toEqual(['build/src/hal.o', 'build/src/main.o']);

    const normalized = normalizeBuildConfiguration(
      {
        compileSources: ['src/main.c', 'docs/memo.md'],
        linkObjects: ['build/src/main.o', 'build/docs/memo.md', 'docs/memo.md'],
      },
      [{ path: 'src/main.c' }, { path: 'docs/memo.md' }],
    );
    expect(normalized.compileSources).toEqual(['src/main.c']);
    expect(normalized.linkObjects).toEqual(['build/src/main.o']);

    const afterDocsRename = renameSourcesInBuildConfig(def, [
      { oldPath: 'docs/memo.md', newPath: 'docs/architecture.md' },
      { oldPath: 'src/hal.c', newPath: 'docs/hal.md' },
    ]);
    expect(afterDocsRename.compileSources).toEqual(['src/main.c']);
    expect(afterDocsRename.linkObjects).toEqual(['build/src/main.o']);
  });
});

describe('docs/memo.md Initial Template & Conditional Save Seeding', () => {
  it('defines DEFAULT_DOCS_MEMO_MD with usage guide, checklist items, and a flowchart TD Mermaid block', () => {
    expect(STARTER_FILES['docs/memo.md']).toBe(DEFAULT_DOCS_MEMO_MD);
    expect(DEFAULT_DOCS_MEMO_MD).toMatch(/^#\s+/m);
    expect(DEFAULT_DOCS_MEMO_MD).toContain('docs/');
    expect(DEFAULT_DOCS_MEMO_MD).toMatch(/- \[[ x]\] /);
    expect(DEFAULT_DOCS_MEMO_MD).toMatch(/```mermaid[\s\S]*?flowchart TD[\s\S]*?```/);
  });

  it('seeds docs/memo.md automatically on new save creation and when loading existing saves without docs/ files', async () => {
    const storage = new InMemoryStorage();
    const store = new SaveDirectoryStore(storage);
    const service = createWorkspaceService(storage);

    // 1. New save creation seeds docs/memo.md and excludes it from BuildConfig
    const created = await service.createSave({ name: 'New Campaign', viewport: VIEWPORT });
    expect(created.playerFiles.find((f) => f.path === 'docs/memo.md')?.content).toBe(
      DEFAULT_DOCS_MEMO_MD,
    );
    expect(created.buildConfig?.compileSources).toEqual(['src/main.c']);
    expect(created.buildConfig?.linkObjects).toEqual(['build/src/main.o']);
    expect(await storage.readText(`saves/${created.activeSaveId}/files/docs/memo.md`)).toBe(
      DEFAULT_DOCS_MEMO_MD,
    );

    // 2. Existing pre-feature save with no docs/ files gets docs/memo.md seeded on loadSave
    await store.saveSave('legacy-nodocs', {
      name: 'Pre-Docs Save',
      activeStageId: '1-2',
      vfs: new WorkspaceVfs({
        playerFiles: [
          { path: 'src/main.c', content: 'int main(void) { return 0; }\n', mtimeSeq: 1 },
          { path: 'include/hal.h', content: '#pragma once\n', mtimeSeq: 2 },
        ],
      }),
      layout: createDefaultDockedWorkbenchLayout(VIEWPORT),
      stageProgress: { '0-1': { status: 'cleared' } },
    });

    const loadedLegacy = await service.loadSave('legacy-nodocs', VIEWPORT);
    expect(loadedLegacy.playerFiles.map((f) => f.path)).toEqual([
      'docs/memo.md',
      'include/hal.h',
      'src/main.c',
    ]);
    expect(loadedLegacy.playerFiles.find((f) => f.path === 'docs/memo.md')?.content).toBe(
      DEFAULT_DOCS_MEMO_MD,
    );
    expect(loadedLegacy.buildConfig?.compileSources).toEqual(['src/main.c']);
  });

  it('does not re-create docs/memo.md on reload after renaming docs/memo.md or leaving only other .md files under docs/', async () => {
    const storage = new InMemoryStorage();
    const store = new SaveDirectoryStore(storage);

    // Case A: User renamed docs/memo.md -> docs/fsm-notes.md
    await store.saveSave('renamed-memo', {
      name: 'Renamed Memo Save',
      activeStageId: '1-1',
      vfs: new WorkspaceVfs({
        playerFiles: [
          { path: 'src/main.c', content: 'int main(void) { return 0; }\n', mtimeSeq: 1 },
          { path: 'docs/fsm-notes.md', content: '# FSM Notes\n\nCustom design.\n', mtimeSeq: 2 },
        ],
      }),
      layout: createDefaultDockedWorkbenchLayout(VIEWPORT),
      stageProgress: {},
    });

    const reloadedRenamed = await store.loadSave('renamed-memo', {
      viewport: VIEWPORT,
      overlayFiles: SYSTEM_OVERLAY_FILES,
      starterFiles: STARTER_FILES,
    });
    expect(reloadedRenamed.vfs.getPlayerFiles().map((f) => f.path)).toEqual([
      'docs/fsm-notes.md',
      'src/main.c',
    ]);
    expect(reloadedRenamed.vfs.read('docs/memo.md')).toBeNull();
    expect(reloadedRenamed.vfs.read('docs/fsm-notes.md')?.content).toBe(
      '# FSM Notes\n\nCustom design.\n',
    );

    // Case B: Only a nested subfolder .md file exists (docs/ch2/pinout.md) via SaveDirectoryStore
    const nestedStorage = new InMemoryStorage();
    const nestedStore = new SaveDirectoryStore(nestedStorage);
    const nestedVfs = new WorkspaceVfs({
      playerFiles: [
        { path: 'src/main.c', content: 'int main(void) { return 0; }\n', mtimeSeq: 1 },
        { path: 'docs/ch2/pinout.md', content: '# Pinout\n', mtimeSeq: 2 },
      ],
    });
    await nestedStore.saveSave(DEFAULT_SAVE_ID, {
      name: 'Default Save',
      vfs: nestedVfs,
      layout: createDefaultDockedWorkbenchLayout(VIEWPORT),
      stageProgress: {},
    });

    const reloadedNested = await nestedStore.loadSave(DEFAULT_SAVE_ID, {
      viewport: VIEWPORT,
      overlayFiles: SYSTEM_OVERLAY_FILES,
      starterFiles: STARTER_FILES,
    });
    expect(reloadedNested.vfs.getPlayerFiles().map((f: { path: string }) => f.path)).toEqual([
      'docs/ch2/pinout.md',
      'src/main.c',
    ]);
    expect(reloadedNested.vfs.read('docs/memo.md')).toBeNull();
  });
});

