import { describe, expect, it } from 'vitest';
import { createDefaultBuildConfiguration } from '../../src/core/build/BuildConfig';
import {
  SaveQuarantineError,
  type SaveManifestV4,
} from '../../src/core/persistence/SaveSchema';
import {
  createDefaultDockedWorkbenchLayout,
  isDockedWorkbenchLayout,
} from '../../src/core/persistence/DockedWorkbenchLayout';
import { createDefaultWorkbenchLayout } from '../../src/core/persistence/WorkspacePersistence';
import {
  createZipArchive,
  exportSaveV4Zip,
  importSaveV4Zip,
  parseZipArchive,
} from '../../src/core/persistence/ZipArchive';

const VIEWPORT = { width: 1280, height: 720 };

describe('v1~v4 ZIP Portability (SaveManifestV4)', () => {
  it('exports v4 ZIP with .chargecraft/save.json, files/, snapshots/, circuits/ and excludes .i/.o/.elf artifacts', async () => {
    const layout = createDefaultDockedWorkbenchLayout(VIEWPORT);
    layout.activeStageId = '2-1';
    const buildConfig = createDefaultBuildConfiguration();

    const manifest: SaveManifestV4 = {
      schemaVersion: 4,
      id: 'save-alpha',
      name: 'Alpha Campaign',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-02T00:00:00.000Z',
      activeStageId: '2-1',
      stageProgress: {
        '1-1': { status: 'cleared', clearedAt: '2026-12-01T01:00:00.000Z', verifiedScenarioRev: 1 },
        'ch1-cert': { status: 'cleared', clearedAt: '2026-12-01T02:00:00.000Z', verifiedScenarioRev: 1 },
      },
      milestoneSnapshots: {
        'ch1-cert': {
          certId: 'ch1-cert',
          capturedAt: '2026-12-01T02:00:00.000Z',
          filesPath: 'snapshots/ch1-cert/files',
          circuitsPath: 'snapshots/ch1-cert/circuits',
        },
      },
      workbenchLayout: layout,
      domains: {
        firmware: {
          schemaVersion: 1,
          buildConfig,
          fileMeta: {
            'include/hal.h': { mtimeSeq: 2 },
            'src/main.c': { mtimeSeq: 5 },
          },
        },
        hardware: {
          schemaVersion: 1,
          boardCircuitPath: 'circuits/board.json',
          stageCircuits: {
            '1-1': { path: 'circuits/stages/1-1.json', rev: 1 },
          },
        },
      },
    };

    const zipBytes = exportSaveV4Zip({
      manifest,
      playerFiles: [
        { path: 'include/hal.h', content: '#pragma once\n', mtimeSeq: 2 },
        { path: 'src/main.c', content: 'int main(void) { return 0; }\n', mtimeSeq: 5 },
        { path: 'build/main.i', content: 'preprocessed', mtimeSeq: 6 },
        { path: 'build/main.o', content: 'object', mtimeSeq: 7 },
        { path: 'build/firmware.elf', content: 'elf', mtimeSeq: 8 },
      ],
      milestoneSnapshots: {
        'ch1-cert': {
          certId: 'ch1-cert',
          capturedAt: '2026-12-01T02:00:00.000Z',
          files: [
            { path: 'src/main.c', content: '// cert snapshot', mtimeSeq: 3 },
            { path: 'build/cert.elf', content: 'elf', mtimeSeq: 4 },
          ],
        },
      },
      circuitFiles: {
        'board.json': '{"nodes":["mcu"]}',
        'stages/1-1.json': '{"led":1}',
      },
    });

    const entries = parseZipArchive(zipBytes);
    const keys = Array.from(entries.keys()).sort();
    expect(keys).toEqual([
      '.chargecraft/save.json',
      'circuits/board.json',
      'circuits/stages/1-1.json',
      'files/include/hal.h',
      'files/src/main.c',
      'snapshots/ch1-cert/files/src/main.c',
    ]);

    const imported = await importSaveV4Zip(zipBytes, {
      viewport: VIEWPORT,
      saveId: 'imported-1',
      stageScenarioRevs: { '1-1': 2, 'ch1-cert': 1 },
    });

    expect(imported.manifest.schemaVersion).toBe(4);
    expect(imported.manifest.id).toBe('imported-1');
    expect(imported.manifest.name).toBe('Alpha Campaign');
    expect(imported.manifest.activeStageId).toBe('2-1');
    expect(imported.manifest.domains.hardware).toEqual(manifest.domains.hardware);
    expect(imported.manifest.stageProgress['1-1']?.status).toBe('needs_reverify');
    expect(imported.manifest.stageProgress['ch1-cert']?.status).toBe('cleared');
    expect(imported.playerFiles.map((f) => f.path)).toEqual(['include/hal.h', 'src/main.c']);
    expect(imported.snapshotFiles['ch1-cert']?.map((f) => f.path)).toEqual(['src/main.c']);
    expect(imported.circuitFiles).toEqual({
      'board.json': '{"nodes":["mcu"]}',
      'stages/1-1.json': '{"led":1}',
    });
  });

  it('imports legacy v1, v2, and v3 ZIP archives through the migration pipeline with scenario revision check', async () => {
    const enc = new TextEncoder();

    const v1Zip = createZipArchive([
      { path: 'src/main.c', data: enc.encode('int main(void) { return 1; }\n') },
      {
        path: '.chargecraft/save.json',
        data: enc.encode(
          JSON.stringify({
            schemaVersion: 1,
            playerFiles: [{ path: 'src/main.c', content: 'int main(void) { return 1; }\n', mtimeSeq: 1 }],
            stageProgress: { '1-1': { status: 'cleared', verifiedScenarioRev: 1 } },
            workbenchLayout: createDefaultWorkbenchLayout(VIEWPORT),
          }),
        ),
      },
    ]);

    const importedV1 = await importSaveV4Zip(v1Zip, {
      viewport: VIEWPORT,
      saveId: 'from-v1',
      saveName: 'From V1',
      stageScenarioRevs: { '1-2': 2 },
    });
    expect(importedV1.manifest.schemaVersion).toBe(4);
    expect(isDockedWorkbenchLayout(importedV1.manifest.workbenchLayout)).toBe(true);
    expect(importedV1.manifest.stageProgress['1-2']?.status).toBe('needs_reverify');
    expect(importedV1.playerFiles[0]?.content).toBe('int main(void) { return 1; }\n');

    const v2Zip = createZipArchive([
      { path: 'src/main.c', data: enc.encode('int main(void) { return 2; }\n') },
      {
        path: '.chargecraft/save.json',
        data: enc.encode(
          JSON.stringify({
            schemaVersion: 2,
            playerFiles: [{ path: 'src/main.c', content: 'int main(void) { return 2; }\n', mtimeSeq: 2 }],
            stageProgress: { '1-2': { status: 'cleared', verifiedScenarioRev: 1 } },
            milestoneSnapshots: {
              'ch1-cert': {
                certId: 'ch1-cert',
                capturedAt: '2026-11-01T00:00:00Z',
                files: [{ path: 'src/main.c', content: '// v2 cert', mtimeSeq: 1 }],
              },
            },
            workbenchLayout: createDefaultWorkbenchLayout(VIEWPORT),
          }),
        ),
      },
    ]);

    const importedV2 = await importSaveV4Zip(v2Zip, {
      viewport: VIEWPORT,
      saveId: 'from-v2',
      saveName: 'From V2',
    });
    expect(importedV2.manifest.schemaVersion).toBe(4);
    expect(importedV2.snapshotFiles['ch1-cert']?.[0]?.content).toBe('// v2 cert');

    const v3Zip = createZipArchive([
      { path: 'src/main.c', data: enc.encode('int main(void) { return 3; }\n') },
      {
        path: '.chargecraft/save.json',
        data: enc.encode(
          JSON.stringify({
            schemaVersion: 3,
            playerFiles: [{ path: 'src/main.c', content: 'int main(void) { return 3; }\n', mtimeSeq: 3 }],
            stageProgress: { '2-1': { status: 'cleared', verifiedScenarioRev: 1 } },
            milestoneSnapshots: {},
            workbenchLayout: createDefaultDockedWorkbenchLayout(VIEWPORT),
          }),
        ),
      },
    ]);

    const importedV3 = await importSaveV4Zip(v3Zip, {
      viewport: VIEWPORT,
      saveId: 'from-v3',
      saveName: 'From V3',
      stageScenarioRevs: { '2-1': 3 },
    });
    expect(importedV3.manifest.schemaVersion).toBe(4);
    expect(importedV3.manifest.stageProgress['2-1']?.status).toBe('needs_reverify');
  });

  it('rejects future_version (schemaVersion > 4) ZIP archives with SaveQuarantineError', async () => {
    const enc = new TextEncoder();
    const futureZip = createZipArchive([
      { path: 'files/src/main.c', data: enc.encode('int main(void) { return 0; }\n') },
      {
        path: '.chargecraft/save.json',
        data: enc.encode(
          JSON.stringify({
            schemaVersion: 99,
            id: 'future-save',
            name: 'Future Save',
          }),
        ),
      },
    ]);

    await expect(
      importSaveV4Zip(futureZip, {
        viewport: VIEWPORT,
        saveId: 'rejected',
      }),
    ).rejects.toBeInstanceOf(SaveQuarantineError);
  });

  it('normalizes old schemaVersion 4 ZIP archives containing legacy floating workbenchLayout into DockedWorkbenchLayout', async () => {
    const enc = new TextEncoder();
    const legacyFloating = createDefaultWorkbenchLayout(VIEWPORT);
    legacyFloating.activeStageId = '2-3';
    legacyFloating.activeFilePath = 'src/driver.c';

    const oldV4Zip = createZipArchive([
      { path: 'files/src/driver.c', data: enc.encode('void drv(void) {}\n') },
      {
        path: '.chargecraft/save.json',
        data: enc.encode(
          JSON.stringify({
            schemaVersion: 4,
            id: 'old-v4-zip',
            name: 'Old V4 Zip',
            createdAt: '2026-11-01T00:00:00.000Z',
            updatedAt: '2026-11-02T00:00:00.000Z',
            activeStageId: '2-3',
            stageProgress: {},
            milestoneSnapshots: {},
            workbenchLayout: legacyFloating,
            domains: {
              firmware: {
                schemaVersion: 1,
                fileMeta: { 'src/driver.c': { mtimeSeq: 1 } },
              },
            },
          }),
        ),
      },
    ]);

    const imported = await importSaveV4Zip(oldV4Zip, {
      viewport: VIEWPORT,
      saveId: 'normalized-v4',
    });

    expect(imported.manifest.schemaVersion).toBe(4);
    expect(isDockedWorkbenchLayout(imported.manifest.workbenchLayout)).toBe(true);
    expect(imported.manifest.workbenchLayout.schemaVersion).toBe(2);
    expect(imported.manifest.workbenchLayout.activeStageId).toBe('2-3');
    expect(imported.manifest.workbenchLayout.editor.primaryPane.tabs).toEqual([
      { kind: 'file', path: 'src/driver.c' },
    ]);
  });
});
