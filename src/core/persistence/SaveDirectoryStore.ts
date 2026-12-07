import {
  normalizeBuildConfiguration,
  type BuildConfiguration,
} from '../build/BuildConfig';
import {
  WorkspaceVfs,
  validateVfsPath,
  type PlayerFileRecord,
} from '../vfs/WorkspaceVfs';
import {
  applyScenarioRevisionMigration,
  cloneSourceFiles,
  compareStorageKeys,
  isBinaryArtifact,
  migrateLegacyLayoutToDocked,
  type DockedWorkbenchLayout,
  type MilestoneSnapshotRecord,
  type StageProgressEntry,
  type StorageBackend,
  type ViewportSize,
  type WorkbenchLayout,
} from './WorkspacePersistence';
import {
  BACKUPS_ROOT_PREFIX,
  CURRENT_SCHEMA_VERSION,
  LEGACY_WORKSPACE_KEY,
  SAVES_INDEX_KEY,
  SAVES_ROOT_PREFIX,
  SaveQuarantineError,
  isValidSaveManifestV4,
  validateSchemaVersion,
  validateSingleSegmentId,
  type HardwareDomainState,
  type MilestoneSnapshotManifestEntry,
  type SaveIndex,
  type SaveIndexEntry,
  type SaveManifestV4,
  type SaveSummary,
} from './SaveSchema';
import {
  createDefaultSaveMigrationRegistry,
  type MigratedSaveBundle,
  type SaveMigrationRegistry,
} from './SaveMigration';

export {
  BACKUPS_ROOT_PREFIX,
  CURRENT_SCHEMA_VERSION,
  LEGACY_WORKSPACE_KEY,
  SAVES_INDEX_KEY,
  SAVES_ROOT_PREFIX,
  SaveQuarantineError,
  validateSingleSegmentId,
  type FirmwareDomainState,
  type HardwareDomainState,
  type MilestoneSnapshotManifestEntry,
  type SaveHealthStatus,
  type SaveIndex,
  type SaveIndexEntry,
  type SaveManifestV4,
  type SaveSummary,
} from './SaveSchema';

export interface SaveWorkspaceV4Input {
  name: string;
  createdAt?: string;
  updatedAt?: string;
  activeStageId?: string;
  vfs: WorkspaceVfs;
  layout: WorkbenchLayout | DockedWorkbenchLayout;
  stageProgress: Record<string, StageProgressEntry>;
  milestoneSnapshots?: Record<string, MilestoneSnapshotRecord>;
  buildConfig?: BuildConfiguration;
  hardware?: HardwareDomainState;
  circuitFiles?: Record<string, string>;
}

export interface LoadSaveOptions {
  overlayFiles?: Record<string, string>;
  starterFiles?: Record<string, string>;
  viewport: ViewportSize;
  stageScenarioRevs?: Record<string, number>;
}

export interface LoadedSaveV4 {
  manifest: SaveManifestV4;
  vfs: WorkspaceVfs;
  layout: DockedWorkbenchLayout;
  stageProgress: Record<string, StageProgressEntry>;
  milestoneSnapshots: Record<string, MilestoneSnapshotRecord>;
  buildConfig: BuildConfiguration;
  hardware?: HardwareDomainState;
  circuitFiles?: Record<string, string>;
}

export interface ListSavesOptions {
  defaultViewport?: ViewportSize;
  stageScenarioRevs?: Record<string, number>;
}

export interface ListSavesResult {
  lastActiveSaveId: string | null;
  saves: SaveSummary[];
}

export interface LegacyMigrationResult {
  migrated: boolean;
  saveId?: string;
  backupId?: string;
  quarantinedStatus?: 'future_version' | 'corrupt';
  error?: string;
}

type ClassifiedManifest =
  | { kind: 'missing' }
  | { kind: 'corrupt'; name?: string; schemaVersion?: number; error: string }
  | { kind: 'future_version'; name?: string; schemaVersion: number; error: string }
  | { kind: 'legacy'; schemaVersion: number; parsed: Record<string, unknown>; name?: string }
  | { kind: 'v4'; manifest: SaveManifestV4 };

const DEFAULT_FALLBACK_VIEWPORT: ViewportSize = { width: 1280, height: 720 };
let backupSeq = 0;

function createBackupId(prefix: string): string {
  backupSeq += 1;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  return `${prefix}-${stamp}-${backupSeq}`;
}

function saveRootPrefix(saveId: string): string {
  return `${SAVES_ROOT_PREFIX}/${validateSingleSegmentId(saveId, 'saveId')}`;
}

function saveManifestKey(saveId: string): string {
  return `${saveRootPrefix(saveId)}/save.json`;
}

function saveFilesPrefix(saveId: string): string {
  return `${saveRootPrefix(saveId)}/files`;
}

function saveCircuitsPrefix(saveId: string): string {
  return `${saveRootPrefix(saveId)}/circuits`;
}

function saveSnapshotsPrefix(saveId: string): string {
  return `${saveRootPrefix(saveId)}/snapshots`;
}

function countClearedStages(stageProgress: Record<string, StageProgressEntry>): number {
  let count = 0;
  for (const entry of Object.values(stageProgress)) {
    if (entry.status === 'cleared') {
      count += 1;
    }
  }
  return count;
}

function findLatestCertId(
  milestoneSnapshots: Record<string, MilestoneSnapshotManifestEntry>,
): string | undefined {
  let latest: MilestoneSnapshotManifestEntry | undefined;
  for (const entry of Object.values(milestoneSnapshots)) {
    if (!latest || entry.capturedAt >= latest.capturedAt) {
      latest = entry;
    }
  }
  return latest?.certId;
}

function buildIndexEntry(manifest: SaveManifestV4): SaveIndexEntry {
  const latestCertId = findLatestCertId(manifest.milestoneSnapshots);
  return {
    id: manifest.id,
    name: manifest.name,
    createdAt: manifest.createdAt,
    updatedAt: manifest.updatedAt,
    activeStageId: manifest.activeStageId,
    clearedCount: countClearedStages(manifest.stageProgress),
    ...(latestCertId ? { latestCertId } : {}),
    schemaVersion: manifest.schemaVersion,
  };
}

function classifySaveManifestRaw(saveId: string, raw: string | null): ClassifiedManifest {
  if (raw === null) {
    return { kind: 'missing' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { kind: 'corrupt', error: `Invalid JSON in save.json for save "${saveId}"` };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { kind: 'corrupt', error: `Invalid manifest object for save "${saveId}"` };
  }

  const record = parsed as Record<string, unknown>;
  const name = typeof record.name === 'string' ? record.name : undefined;
  const versionCheck = validateSchemaVersion(record.schemaVersion);

  if (!versionCheck.ok) {
    return {
      kind: 'corrupt',
      name,
      error: `Missing or invalid schemaVersion for save "${saveId}"`,
    };
  }

  if (versionCheck.isFuture) {
    return {
      kind: 'future_version',
      name,
      schemaVersion: versionCheck.version,
      error: `Save "${saveId}" requires newer app version (schemaVersion ${versionCheck.version})`,
    };
  }

  const schemaVersion = versionCheck.version;
  if (schemaVersion < CURRENT_SCHEMA_VERSION) {
    return { kind: 'legacy', schemaVersion, parsed: record, name };
  }

  if (!isValidSaveManifestV4(parsed)) {
    return {
      kind: 'corrupt',
      name,
      schemaVersion,
      error: `Missing required fields in save "${saveId}"`,
    };
  }

  return { kind: 'v4', manifest: parsed };
}

function assertNotQuarantined(
  saveId: string,
  classified: ClassifiedManifest,
): asserts classified is Exclude<ClassifiedManifest, { kind: 'corrupt' | 'future_version' }> {
  if (classified.kind === 'corrupt') {
    throw new SaveQuarantineError(saveId, 'corrupt', classified.error);
  }
  if (classified.kind === 'future_version') {
    throw new SaveQuarantineError(saveId, 'future_version', classified.error);
  }
}

/**
 * Directory-based multi-save repository managing `saves/<saveId>/` layouts,
 * `files/` SSOT synchronization, `snapshots/<certId>/files/`, and `saves/index.json`.
 */
export class SaveDirectoryStore {
  private readonly storage: StorageBackend;
  private readonly migrationRegistry: SaveMigrationRegistry;

  constructor(
    storage: StorageBackend,
    migrationRegistry: SaveMigrationRegistry = createDefaultSaveMigrationRegistry(),
  ) {
    this.storage = storage;
    this.migrationRegistry = migrationRegistry;
  }

  private async readIndex(): Promise<SaveIndex> {
    const raw = await this.storage.readText(SAVES_INDEX_KEY);
    if (!raw) {
      return { lastActiveSaveId: null, saves: {} };
    }
    try {
      const parsed = JSON.parse(raw) as Partial<SaveIndex>;
      return {
        lastActiveSaveId: typeof parsed.lastActiveSaveId === 'string' ? parsed.lastActiveSaveId : null,
        saves: parsed.saves && typeof parsed.saves === 'object' ? { ...parsed.saves } : {},
      };
    } catch {
      return { lastActiveSaveId: null, saves: {} };
    }
  }

  private async writeIndex(index: SaveIndex): Promise<void> {
    await this.storage.writeTextAtomic(SAVES_INDEX_KEY, JSON.stringify(index, null, 2));
  }

  private async syncTextEntries(
    prefix: string,
    entries: ReadonlyArray<readonly [string, string]>,
  ): Promise<void> {
    const desiredKeys = new Set<string>();
    for (const [relPath, content] of entries) {
      const normalizedPath = validateVfsPath(relPath);
      const storageKey = `${prefix}/${normalizedPath}`;
      desiredKeys.add(storageKey);
      await this.storage.writeTextAtomic(storageKey, content);
    }

    const existingKeys = await this.storage.listKeys(prefix);
    for (const existingKey of existingKeys) {
      if (!desiredKeys.has(existingKey)) {
        await this.storage.deleteKey(existingKey);
      }
    }
  }

  private async syncFilesDirectory(
    prefix: string,
    files: readonly PlayerFileRecord[],
  ): Promise<Record<string, { mtimeSeq: number }>> {
    const cleanFiles = cloneSourceFiles(files);
    const fileMeta: Record<string, { mtimeSeq: number }> = {};
    const entries: Array<readonly [string, string]> = [];

    for (const file of cleanFiles) {
      const normalizedPath = validateVfsPath(file.path);
      fileMeta[normalizedPath] = { mtimeSeq: file.mtimeSeq };
      entries.push([normalizedPath, file.content]);
    }

    await this.syncTextEntries(prefix, entries);
    return fileMeta;
  }

  private async readFilesFromDirectory(
    prefix: string,
    fileMeta?: Record<string, { mtimeSeq: number }>,
  ): Promise<PlayerFileRecord[]> {
    const keys = await this.storage.listKeys(prefix);
    const dirPrefix = `${prefix}/`;
    const records: PlayerFileRecord[] = [];
    let fallbackSeq = 1;

    for (const key of keys) {
      if (!key.startsWith(dirPrefix)) {
        continue;
      }
      const relPath = key.slice(dirPrefix.length);
      if (isBinaryArtifact(relPath)) {
        continue;
      }
      const content = await this.storage.readText(key);
      if (content === null) {
        continue;
      }
      const mtimeSeq = fileMeta?.[relPath]?.mtimeSeq ?? fallbackSeq++;
      records.push({ path: relPath, content, mtimeSeq });
    }

    return records;
  }

  private async upsertIndexEntry(
    manifest: SaveManifestV4,
    updateLastActive: boolean,
  ): Promise<void> {
    const index = await this.readIndex();
    if (updateLastActive) {
      index.lastActiveSaveId = manifest.id;
    }
    index.saves[manifest.id] = buildIndexEntry(manifest);
    await this.writeIndex(index);
  }

  private async writeMigratedBundle(
    saveId: string,
    bundle: MigratedSaveBundle,
    updateLastActive: boolean,
  ): Promise<SaveManifestV4> {
    const id = validateSingleSegmentId(saveId, 'saveId');
    await this.syncFilesDirectory(saveFilesPrefix(id), bundle.playerFiles);

    for (const [certId, files] of Object.entries(bundle.snapshotFiles)) {
      const safeCertId = validateSingleSegmentId(certId, 'certId');
      const fullPrefix = `${saveRootPrefix(id)}/snapshots/${safeCertId}/files`;
      await this.syncFilesDirectory(fullPrefix, files);
    }

    await this.storage.writeTextAtomic(
      saveManifestKey(id),
      JSON.stringify(bundle.manifest, null, 2),
    );
    await this.upsertIndexEntry(bundle.manifest, updateLastActive);

    return bundle.manifest;
  }

  async saveSave(saveId: string, input: SaveWorkspaceV4Input): Promise<SaveManifestV4> {
    const id = validateSingleSegmentId(saveId, 'saveId');
    const now = input.updatedAt ?? new Date().toISOString();
    const existingRaw = await this.storage.readText(saveManifestKey(id));
    const existing = classifySaveManifestRaw(id, existingRaw);
    assertNotQuarantined(id, existing);

    const existingCreatedAt =
      existing.kind === 'v4' && typeof existing.manifest.createdAt === 'string'
        ? existing.manifest.createdAt
        : undefined;

    const activeStageId = input.activeStageId ?? input.layout.activeStageId ?? '1-1';
    const syncedLayout: WorkbenchLayout | DockedWorkbenchLayout = {
      ...input.layout,
      activeStageId,
    };

    const fileMeta = await this.syncFilesDirectory(
      saveFilesPrefix(id),
      input.vfs.getPlayerFiles(),
    );

    const snapshotManifests: Record<string, MilestoneSnapshotManifestEntry> = {};
    const desiredSnapshotPrefixes = new Set<string>();

    if (input.milestoneSnapshots) {
      for (const [certId, record] of Object.entries(input.milestoneSnapshots)) {
        const safeCertId = validateSingleSegmentId(certId, 'certId');
        const relFilesPath = `snapshots/${safeCertId}/files`;
        const fullSnapshotFilesPrefix = `${saveRootPrefix(id)}/${relFilesPath}`;
        desiredSnapshotPrefixes.add(fullSnapshotFilesPrefix);
        await this.syncFilesDirectory(fullSnapshotFilesPrefix, record.files);
        snapshotManifests[safeCertId] = {
          certId: record.certId || safeCertId,
          capturedAt: record.capturedAt,
          filesPath: relFilesPath,
        };
      }
    }

    const snapshotsPrefix = saveSnapshotsPrefix(id);
    const existingSnapshotKeys = await this.storage.listKeys(snapshotsPrefix);
    for (const key of existingSnapshotKeys) {
      const matched = [...desiredSnapshotPrefixes].some((prefix) => key.startsWith(`${prefix}/`));
      const relFromSnapshots = key.slice(`${snapshotsPrefix}/`.length);
      const isSnapshotCircuitFile = relFromSnapshots.split('/')[1] === 'circuits';
      if (!matched && !isSnapshotCircuitFile) {
        await this.storage.deleteKey(key);
      }
    }

    if (input.circuitFiles) {
      await this.syncTextEntries(saveCircuitsPrefix(id), Object.entries(input.circuitFiles));
    }

    const manifest: SaveManifestV4 = {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      id,
      name: input.name,
      createdAt: input.createdAt ?? existingCreatedAt ?? now,
      updatedAt: now,
      activeStageId,
      stageProgress: input.stageProgress,
      milestoneSnapshots: snapshotManifests,
      workbenchLayout: syncedLayout,
      domains: {
        firmware: {
          schemaVersion: 1,
          ...(input.buildConfig ? { buildConfig: input.buildConfig } : {}),
          fileMeta,
        },
        ...(input.hardware ? { hardware: input.hardware } : {}),
      },
    };

    await this.storage.writeTextAtomic(saveManifestKey(id), JSON.stringify(manifest, null, 2));
    await this.upsertIndexEntry(manifest, true);

    return manifest;
  }

  async ensureLegacyMigrated(options?: {
    defaultViewport?: ViewportSize;
    defaultSaveId?: string;
    defaultSaveName?: string;
    stageScenarioRevs?: Record<string, number>;
  }): Promise<LegacyMigrationResult> {
    const existingSaveKeys = await this.storage.listKeys(SAVES_ROOT_PREFIX);
    if (existingSaveKeys.length > 0) {
      return { migrated: false };
    }

    const legacyRaw = await this.storage.readText(LEGACY_WORKSPACE_KEY);
    if (legacyRaw === null) {
      return { migrated: false };
    }

    const classified = classifySaveManifestRaw('legacy', legacyRaw);
    if (classified.kind === 'corrupt' || classified.kind === 'missing') {
      return {
        migrated: false,
        quarantinedStatus: 'corrupt',
        error: classified.kind === 'corrupt' ? classified.error : 'Missing legacy workspace.json',
      };
    }
    if (classified.kind === 'future_version') {
      return {
        migrated: false,
        quarantinedStatus: 'future_version',
        error: classified.error,
      };
    }

    const schemaVersion =
      classified.kind === 'legacy' ? classified.schemaVersion : CURRENT_SCHEMA_VERSION;
    const rawData = classified.kind === 'legacy' ? classified.parsed : classified.manifest;

    const saveId = validateSingleSegmentId(options?.defaultSaveId ?? 'default', 'saveId');
    const saveName = options?.defaultSaveName ?? '기본 세이브';
    const now = new Date().toISOString();
    const backupId = createBackupId(`legacy-v${schemaVersion}`);

    await this.storage.copyTree(
      LEGACY_WORKSPACE_KEY,
      `${BACKUPS_ROOT_PREFIX}/${backupId}/${LEGACY_WORKSPACE_KEY}`,
    );

    const bundle = this.migrationRegistry.run(rawData, {
      defaultViewport: options?.defaultViewport ?? DEFAULT_FALLBACK_VIEWPORT,
      saveId,
      saveName,
      now,
      stageScenarioRevs: options?.stageScenarioRevs,
    });

    await this.writeMigratedBundle(saveId, bundle, true);
    await this.storage.deleteKey(LEGACY_WORKSPACE_KEY);

    return { migrated: true, saveId, backupId };
  }

  private async inspectSaveSummary(
    saveId: string,
    indexEntry?: SaveIndexEntry,
  ): Promise<SaveSummary> {
    const id = validateSingleSegmentId(saveId, 'saveId');
    const raw = await this.storage.readText(saveManifestKey(id));
    const classified = classifySaveManifestRaw(id, raw);

    if (classified.kind === 'missing') {
      return {
        id,
        name: indexEntry?.name ?? id,
        status: 'corrupt',
        error: `Missing save.json for save "${id}"`,
      };
    }
    if (classified.kind === 'corrupt') {
      return {
        id,
        name: classified.name ?? indexEntry?.name ?? id,
        status: 'corrupt',
        ...(classified.schemaVersion !== undefined ? { schemaVersion: classified.schemaVersion } : {}),
        error: classified.error,
      };
    }
    if (classified.kind === 'future_version') {
      return {
        id,
        name: classified.name ?? indexEntry?.name ?? id,
        status: 'future_version',
        schemaVersion: classified.schemaVersion,
        error: classified.error,
      };
    }
    if (classified.kind === 'legacy') {
      const legacyLayout = classified.parsed.workbenchLayout as { activeStageId?: string } | undefined;
      const legacyProgress = classified.parsed.stageProgress as
        | Record<string, StageProgressEntry>
        | undefined;
      return {
        id,
        name: classified.name ?? indexEntry?.name ?? id,
        status: 'ok',
        schemaVersion: classified.schemaVersion,
        activeStageId:
          typeof legacyLayout?.activeStageId === 'string' ? legacyLayout.activeStageId : '1-1',
        clearedCount:
          legacyProgress && typeof legacyProgress === 'object'
            ? countClearedStages(legacyProgress)
            : 0,
      };
    }

    const { manifest } = classified;
    const latestCertId = findLatestCertId(manifest.milestoneSnapshots ?? {});
    return {
      id: manifest.id,
      name: manifest.name,
      status: 'ok',
      schemaVersion: manifest.schemaVersion,
      createdAt: manifest.createdAt,
      updatedAt: manifest.updatedAt,
      activeStageId: manifest.activeStageId,
      clearedCount: countClearedStages(manifest.stageProgress),
      ...(latestCertId ? { latestCertId } : {}),
    };
  }

  async listSaves(options?: ListSavesOptions): Promise<ListSavesResult> {
    await this.ensureLegacyMigrated({
      defaultViewport: options?.defaultViewport,
      stageScenarioRevs: options?.stageScenarioRevs,
    });

    const index = await this.readIndex();
    const allSaveKeys = await this.storage.listKeys(SAVES_ROOT_PREFIX);
    const discoveredIds = new Set<string>(Object.keys(index.saves));

    for (const key of allSaveKeys) {
      if (key === SAVES_INDEX_KEY) {
        continue;
      }
      const rest = key.slice(`${SAVES_ROOT_PREFIX}/`.length);
      const slashIdx = rest.indexOf('/');
      if (slashIdx > 0) {
        discoveredIds.add(rest.slice(0, slashIdx));
      }
    }

    const saves: SaveSummary[] = [];
    for (const saveId of [...discoveredIds].sort(compareStorageKeys)) {
      saves.push(await this.inspectSaveSummary(saveId, index.saves[saveId]));
    }

    return {
      lastActiveSaveId: index.lastActiveSaveId,
      saves,
    };
  }

  async loadSave(saveId: string, options: LoadSaveOptions): Promise<LoadedSaveV4> {
    const id = validateSingleSegmentId(saveId, 'saveId');
    const raw = await this.storage.readText(saveManifestKey(id));
    const classified = classifySaveManifestRaw(id, raw);

    if (classified.kind === 'missing') {
      throw new SaveQuarantineError(id, 'corrupt', `Missing save.json for save "${id}"`);
    }
    assertNotQuarantined(id, classified);

    let manifest: SaveManifestV4;
    if (classified.kind === 'legacy') {
      const backupId = createBackupId(`save-${id}-v${classified.schemaVersion}`);
      await this.storage.copyTree(saveRootPrefix(id), `${BACKUPS_ROOT_PREFIX}/${backupId}`);
      const index = await this.readIndex();
      const bundle = this.migrationRegistry.run(classified.parsed, {
        defaultViewport: options.viewport,
        saveId: id,
        saveName: classified.name ?? index.saves[id]?.name ?? id,
        now: new Date().toISOString(),
        stageScenarioRevs: options.stageScenarioRevs,
      });
      manifest = await this.writeMigratedBundle(id, bundle, false);
    } else {
      manifest = classified.manifest;
    }

    const playerFiles = await this.readFilesFromDirectory(
      saveFilesPrefix(id),
      manifest.domains?.firmware?.fileMeta,
    );

    const vfs = new WorkspaceVfs({
      overlayFiles: options.overlayFiles,
      playerFiles,
    });
    if (options.starterFiles) {
      for (const [path, content] of Object.entries(options.starterFiles)) {
        vfs.seedIfAbsent(path, content);
      }
    }

    const milestoneSnapshots: Record<string, MilestoneSnapshotRecord> = {};
    if (manifest.milestoneSnapshots && typeof manifest.milestoneSnapshots === 'object') {
      for (const [certId, entry] of Object.entries(manifest.milestoneSnapshots)) {
        if (!entry || typeof entry.filesPath !== 'string') {
          continue;
        }
        const filesPrefix = `${saveRootPrefix(id)}/${validateVfsPath(entry.filesPath)}`;
        const files = await this.readFilesFromDirectory(filesPrefix);
        milestoneSnapshots[certId] = {
          certId: entry.certId || certId,
          capturedAt: entry.capturedAt,
          files,
        };
      }
    }

    const circuitsPrefix = saveCircuitsPrefix(id);
    const circuitRecords = await this.readFilesFromDirectory(circuitsPrefix);
    const circuitFiles =
      circuitRecords.length > 0
        ? Object.fromEntries(circuitRecords.map((r) => [r.path, r.content]))
        : undefined;

    const buildConfig = normalizeBuildConfiguration(
      manifest.domains?.firmware?.buildConfig,
      vfs.getPlayerFiles(),
    );

    const layout = migrateLegacyLayoutToDocked(manifest.workbenchLayout, options.viewport);
    const activeStageId = manifest.activeStageId || layout.activeStageId;
    layout.activeStageId = activeStageId;

    const stageProgress = applyScenarioRevisionMigration(
      manifest.stageProgress,
      options.stageScenarioRevs,
    );

    return {
      manifest,
      vfs,
      layout,
      stageProgress,
      milestoneSnapshots,
      buildConfig,
      ...(manifest.domains?.hardware ? { hardware: manifest.domains.hardware } : {}),
      ...(circuitFiles ? { circuitFiles } : {}),
    };
  }
}
