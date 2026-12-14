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
  createInitialDockedLayout,
  type DockedWorkbenchLayout,
  type ViewportSize,
} from './DockedWorkbenchLayout';
import { compareStorageKeys, type StorageBackend } from './StorageBackend';
import {
  BACKUPS_ROOT_PREFIX,
  CURRENT_SCHEMA_VERSION,
  DEFAULT_FALLBACK_VIEWPORT,
  DEFAULT_SAVE_ID,
  DEFAULT_SAVE_NAME,
  LEGACY_WORKSPACE_KEY,
  SAVES_INDEX_KEY,
  SAVES_ROOT_PREFIX,
  SaveQuarantineError,
  applyScenarioRevisionMigration,
  cloneSourceFiles,
  createSeededWorkspaceVfs,
  isBinaryArtifact,
  isValidSaveManifestV5,
  normalizeManifestDockedLayout,
  validateSchemaVersion,
  validateSingleSegmentId,
  type HardwareDomainState,
  type MilestoneSnapshotManifestEntry,
  type MilestoneSnapshotRecord,
  type SaveIndex,
  type SaveIndexEntry,
  type SaveManifestV5,
  type SaveSummary,
  type StageProgressEntry,
} from './SaveSchema';
import {
  createDefaultSaveMigrationRegistry,
  type MigratedSaveBundle,
  type SaveMigrationRegistry,
} from './SaveMigration';
import { exportSaveV4Zip, formatSaveZipFileName, importSaveV4Zip } from './ZipArchive';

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
  type SaveManifest,
  type SaveManifestV4,
  type SaveManifestV5,
  type SaveSummary,
} from './SaveSchema';

export interface SaveWorkspaceV4Input {
  name: string;
  createdAt?: string;
  updatedAt?: string;
  activeStageId?: string;
  vfs: WorkspaceVfs;
  layout: DockedWorkbenchLayout;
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
  setActive?: boolean;
}

export interface LoadedSaveV4 {
  manifest: SaveManifestV5;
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

export interface CreateSaveOptions {
  name?: string;
  viewport: ViewportSize;
  overlayFiles?: Record<string, string>;
  starterFiles?: Record<string, string>;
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
  | { kind: 'v5'; manifest: SaveManifestV5 };

let backupSeq = 0;
let saveIdSeq = 0;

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

function buildIndexEntry(manifest: SaveManifestV5): SaveIndexEntry {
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

  if (!isValidSaveManifestV5(parsed)) {
    return {
      kind: 'corrupt',
      name,
      schemaVersion,
      error: `Missing required fields in save "${saveId}"`,
    };
  }

  return { kind: 'v5', manifest: parsed };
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

  private async allocateUniqueSaveId(prefix = 'save'): Promise<string> {
    const existingKeys = await this.storage.listKeys(SAVES_ROOT_PREFIX);
    const existingIds = new Set<string>();
    for (const key of existingKeys) {
      if (key === SAVES_INDEX_KEY) {
        continue;
      }
      const rest = key.slice(`${SAVES_ROOT_PREFIX}/`.length);
      const slashIdx = rest.indexOf('/');
      if (slashIdx > 0) {
        existingIds.add(rest.slice(0, slashIdx));
      }
    }

    let candidate = '';
    do {
      saveIdSeq += 1;
      candidate = `${prefix}-${Date.now()}-${saveIdSeq}`;
    } while (existingIds.has(candidate));

    return validateSingleSegmentId(candidate, 'saveId');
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
      const existingContent = await this.storage.readText(storageKey);
      if (existingContent !== content) {
        await this.storage.writeTextAtomic(storageKey, content);
      }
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
    manifest: SaveManifestV5,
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
    bundle: MigratedSaveBundle & { circuitFiles?: Record<string, string> },
    updateLastActive: boolean,
    preserveDirectoryAssets = false,
  ): Promise<SaveManifestV5> {
    const id = validateSingleSegmentId(saveId, 'saveId');
    if (!preserveDirectoryAssets) {
      await this.syncFilesDirectory(saveFilesPrefix(id), bundle.playerFiles);

      for (const [certId, files] of Object.entries(bundle.snapshotFiles)) {
        const safeCertId = validateSingleSegmentId(certId, 'certId');
        const fullPrefix = `${saveRootPrefix(id)}/snapshots/${safeCertId}/files`;
        await this.syncFilesDirectory(fullPrefix, files);
      }

      if (bundle.circuitFiles) {
        await this.syncTextEntries(saveCircuitsPrefix(id), Object.entries(bundle.circuitFiles));
      }
    }

    await this.storage.writeTextAtomic(
      saveManifestKey(id),
      JSON.stringify(bundle.manifest, null, 2),
    );
    await this.upsertIndexEntry(bundle.manifest, updateLastActive);

    return bundle.manifest;
  }

  async createSave(options: CreateSaveOptions): Promise<LoadedSaveV4> {
    const index = await this.readIndex();
    const saveId = await this.allocateUniqueSaveId('save');
    const trimmedName = options.name?.trim();
    const existingCount = Object.keys(index.saves).length;
    const name = trimmedName && trimmedName.length > 0 ? trimmedName : `새 세이브 ${existingCount + 1}`;

    const vfs = createSeededWorkspaceVfs(options.overlayFiles, options.starterFiles);

    const buildConfig = normalizeBuildConfiguration(undefined, vfs.getPlayerFiles());
    const layout = createInitialDockedLayout(options.viewport);
    const stageProgress: Record<string, StageProgressEntry> = {};
    const milestoneSnapshots: Record<string, MilestoneSnapshotRecord> = {};

    const manifest = await this.saveSave(saveId, {
      name,
      activeStageId: layout.activeStageId,
      vfs,
      layout,
      stageProgress,
      milestoneSnapshots,
      buildConfig,
    });

    return {
      manifest,
      vfs,
      layout,
      stageProgress,
      milestoneSnapshots,
      buildConfig,
    };
  }

  async saveSave(saveId: string, input: SaveWorkspaceV4Input): Promise<SaveManifestV5> {
    const id = validateSingleSegmentId(saveId, 'saveId');
    const now = input.updatedAt ?? new Date().toISOString();
    const existingRaw = await this.storage.readText(saveManifestKey(id));
    const existing = classifySaveManifestRaw(id, existingRaw);
    assertNotQuarantined(id, existing);

    const existingCreatedAt =
      existing.kind === 'v5' && typeof existing.manifest.createdAt === 'string'
        ? existing.manifest.createdAt
        : undefined;

    const activeStageId = input.activeStageId ?? input.layout.activeStageId ?? '1-1';
    const syncedLayout: DockedWorkbenchLayout = {
      ...input.layout,
      activeStageId,
    };

    const fileMeta = await this.syncFilesDirectory(
      saveFilesPrefix(id),
      input.vfs.getPlayerFiles(),
    );

    const snapshotsPrefix = saveSnapshotsPrefix(id);
    const existingSnapshotKeys = await this.storage.listKeys(snapshotsPrefix);
    const snapshotManifests: Record<string, MilestoneSnapshotManifestEntry> = {};
    const desiredSnapshotPrefixes = new Set<string>();

    if (input.milestoneSnapshots) {
      for (const [certId, record] of Object.entries(input.milestoneSnapshots)) {
        const safeCertId = validateSingleSegmentId(certId, 'certId');
        const relFilesPath = `snapshots/${safeCertId}/files`;
        const fullSnapshotFilesPrefix = `${saveRootPrefix(id)}/${relFilesPath}`;
        desiredSnapshotPrefixes.add(fullSnapshotFilesPrefix);

        const existingSnapEntry =
          existing.kind === 'v5' ? existing.manifest.milestoneSnapshots?.[safeCertId] : undefined;
        const hasSnapshotFilesOnDisk =
          record.files.length === 0 ||
          existingSnapshotKeys.some((key) => key.startsWith(`${fullSnapshotFilesPrefix}/`));

        if (
          !existingSnapEntry ||
          existingSnapEntry.capturedAt !== record.capturedAt ||
          !hasSnapshotFilesOnDisk
        ) {
          await this.syncFilesDirectory(fullSnapshotFilesPrefix, record.files);
        }

        const existingSnapCircuitsPath = existingSnapEntry?.circuitsPath;
        snapshotManifests[safeCertId] = {
          certId: record.certId || safeCertId,
          capturedAt: record.capturedAt,
          filesPath: relFilesPath,
          ...(existingSnapCircuitsPath ? { circuitsPath: existingSnapCircuitsPath } : {}),
        };
      }
    }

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

    const resolvedHardware =
      input.hardware ?? (existing.kind === 'v5' ? existing.manifest.domains?.hardware : undefined);

    const manifest: SaveManifestV5 = {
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
        ...(resolvedHardware ? { hardware: resolvedHardware } : {}),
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

    const saveId = validateSingleSegmentId(options?.defaultSaveId ?? DEFAULT_SAVE_ID, 'saveId');
    const saveName = options?.defaultSaveName ?? DEFAULT_SAVE_NAME;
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
    isActive = false,
  ): Promise<SaveSummary> {
    const id = validateSingleSegmentId(saveId, 'saveId');
    const raw = await this.storage.readText(saveManifestKey(id));
    const classified = classifySaveManifestRaw(id, raw);

    if (classified.kind === 'missing') {
      return {
        id,
        name: indexEntry?.name ?? id,
        status: 'corrupt',
        isActive,
        error: `Missing save.json for save "${id}"`,
      };
    }
    if (classified.kind === 'corrupt') {
      return {
        id,
        name: classified.name ?? indexEntry?.name ?? id,
        status: 'corrupt',
        isActive,
        ...(classified.schemaVersion !== undefined ? { schemaVersion: classified.schemaVersion } : {}),
        error: classified.error,
      };
    }
    if (classified.kind === 'future_version') {
      return {
        id,
        name: classified.name ?? indexEntry?.name ?? id,
        status: 'future_version',
        isActive,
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
        isActive,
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
      isActive,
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
      saves.push(
        await this.inspectSaveSummary(
          saveId,
          index.saves[saveId],
          saveId === index.lastActiveSaveId,
        ),
      );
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

    let manifest: SaveManifestV5;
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
      manifest = await this.writeMigratedBundle(id, bundle, false, classified.schemaVersion >= 4);
    } else {
      manifest = classified.manifest;
    }

    const playerFiles = await this.readFilesFromDirectory(
      saveFilesPrefix(id),
      manifest.domains?.firmware?.fileMeta,
    );

    const vfs = createSeededWorkspaceVfs(
      options.overlayFiles,
      options.starterFiles,
      playerFiles,
    );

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

    manifest = normalizeManifestDockedLayout(manifest, options.viewport);
    const layout = manifest.workbenchLayout;

    const stageProgress = applyScenarioRevisionMigration(
      manifest.stageProgress,
      options.stageScenarioRevs,
    );

    if (options.setActive) {
      await this.upsertIndexEntry(manifest, true);
    }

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

  private async readNonQuarantinedManifest(
    saveId: string,
  ): Promise<{ id: string; classified: Exclude<ClassifiedManifest, { kind: 'missing' | 'corrupt' | 'future_version' }> }> {
    const id = validateSingleSegmentId(saveId, 'saveId');
    const raw = await this.storage.readText(saveManifestKey(id));
    const classified = classifySaveManifestRaw(id, raw);
    if (classified.kind === 'missing') {
      throw new SaveQuarantineError(id, 'corrupt', `Missing save.json for save "${id}"`);
    }
    assertNotQuarantined(id, classified);
    return { id, classified };
  }

  private async writeUpdatedOrMigratedManifest(
    targetId: string,
    classified: Exclude<ClassifiedManifest, { kind: 'missing' | 'corrupt' | 'future_version' }>,
    options: { name: string; createdAt?: string; now: string },
  ): Promise<SaveManifestV5> {
    if (classified.kind === 'legacy') {
      const bundle = this.migrationRegistry.run(classified.parsed, {
        defaultViewport: DEFAULT_FALLBACK_VIEWPORT,
        saveId: targetId,
        saveName: options.name,
        now: options.now,
      });
      return this.writeMigratedBundle(targetId, bundle, false, classified.schemaVersion >= 4);
    }

    const manifest: SaveManifestV5 = {
      ...classified.manifest,
      id: targetId,
      name: options.name,
      ...(options.createdAt ? { createdAt: options.createdAt } : {}),
      updatedAt: options.now,
    };
    await this.storage.writeTextAtomic(
      saveManifestKey(targetId),
      JSON.stringify(manifest, null, 2),
    );
    await this.upsertIndexEntry(manifest, false);
    return manifest;
  }

  private async readAndInspectSaveSummary(saveId: string): Promise<SaveSummary> {
    const index = await this.readIndex();
    return this.inspectSaveSummary(saveId, index.saves[saveId], index.lastActiveSaveId === saveId);
  }

  async renameSave(saveId: string, newName: string): Promise<SaveSummary> {
    const trimmedName = newName.trim();
    if (!trimmedName) {
      throw new Error('Save name must not be empty');
    }

    const { id, classified } = await this.readNonQuarantinedManifest(saveId);
    const now = new Date().toISOString();
    if (classified.kind === 'legacy') {
      const backupId = createBackupId(`save-${id}-v${classified.schemaVersion}`);
      await this.storage.copyTree(saveRootPrefix(id), `${BACKUPS_ROOT_PREFIX}/${backupId}`);
    }
    await this.writeUpdatedOrMigratedManifest(id, classified, {
      name: trimmedName,
      now,
    });

    return this.readAndInspectSaveSummary(id);
  }

  async duplicateSave(saveId: string, newName?: string): Promise<SaveSummary> {
    const { id, classified } = await this.readNonQuarantinedManifest(saveId);

    const sourceName =
      classified.kind === 'v5'
        ? classified.manifest.name
        : classified.name ?? (await this.readIndex()).saves[id]?.name ?? id;
    const trimmedName = newName?.trim();
    const targetName =
      trimmedName && trimmedName.length > 0 ? trimmedName : `${sourceName} (복사본)`;

    const newId = await this.allocateUniqueSaveId('save');
    await this.storage.copyTree(saveRootPrefix(id), saveRootPrefix(newId));

    const now = new Date().toISOString();
    await this.writeUpdatedOrMigratedManifest(newId, classified, {
      name: targetName,
      createdAt: now,
      now,
    });

    return this.readAndInspectSaveSummary(newId);
  }

  async deleteSave(saveId: string): Promise<ListSavesResult> {
    const id = validateSingleSegmentId(saveId, 'saveId');
    await this.storage.deleteTree(saveRootPrefix(id));

    const index = await this.readIndex();
    delete index.saves[id];

    if (index.lastActiveSaveId === id) {
      index.lastActiveSaveId = null;
      await this.writeIndex(index);
      const listed = await this.listSaves();
      const okSaves = listed.saves.filter((s) => s.status === 'ok');
      okSaves.sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
      const nextActive = okSaves[0]?.id ?? null;
      if (nextActive) {
        const refreshed = await this.readIndex();
        refreshed.lastActiveSaveId = nextActive;
        await this.writeIndex(refreshed);
        return this.listSaves();
      }
      return listed;
    }

    await this.writeIndex(index);
    return this.listSaves();
  }

  async exportSaveZip(
    saveId: string,
    options?: {
      defaultViewport?: ViewportSize;
      stageScenarioRevs?: Record<string, number>;
    },
  ): Promise<{ fileName: string; zipBytes: Uint8Array }> {
    const loaded = await this.loadSave(saveId, {
      viewport: options?.defaultViewport ?? DEFAULT_FALLBACK_VIEWPORT,
      stageScenarioRevs: options?.stageScenarioRevs,
      setActive: false,
    });
    const zipBytes = exportSaveV4Zip({
      manifest: loaded.manifest,
      playerFiles: loaded.vfs.getPlayerFiles(),
      milestoneSnapshots: loaded.milestoneSnapshots,
      circuitFiles: loaded.circuitFiles,
    });
    const fileName = formatSaveZipFileName(loaded.manifest.name, loaded.manifest.id);
    return { fileName, zipBytes };
  }

  async importSaveZip(
    zipBytes: Uint8Array,
    options: {
      mode: 'new' | 'overwrite';
      targetSaveId?: string;
      saveName?: string;
      viewport: ViewportSize;
      overlayFiles?: Record<string, string>;
      starterFiles?: Record<string, string>;
      stageScenarioRevs?: Record<string, number>;
      setActive?: boolean;
    },
  ): Promise<LoadedSaveV4> {
    let targetId: string;
    let fallbackName: string | undefined = options.saveName;

    if (options.mode === 'overwrite') {
      if (!options.targetSaveId) {
        throw new Error('targetSaveId is required when mode is "overwrite"');
      }
      targetId = validateSingleSegmentId(options.targetSaveId, 'saveId');
      const existingRaw = await this.storage.readText(saveManifestKey(targetId));
      const existing = classifySaveManifestRaw(targetId, existingRaw);
      assertNotQuarantined(targetId, existing);
      if (!fallbackName) {
        if (existing.kind === 'v5') {
          fallbackName = existing.manifest.name;
        } else if (existing.kind === 'legacy') {
          fallbackName = existing.name;
        }
      }
      if (existing.kind !== 'missing') {
        const backupId = createBackupId(`pre-zip-overwrite-${targetId}`);
        await this.storage.copyTree(saveRootPrefix(targetId), `${BACKUPS_ROOT_PREFIX}/${backupId}`);
      }
    } else {
      targetId = await this.allocateUniqueSaveId('save');
    }

    const imported = await importSaveV4Zip(zipBytes, {
      viewport: options.viewport,
      saveId: targetId,
      saveName: fallbackName,
      stageScenarioRevs: options.stageScenarioRevs,
    });

    await this.writeMigratedBundle(targetId, imported, options.setActive ?? true);

    return this.loadSave(targetId, {
      overlayFiles: options.overlayFiles,
      starterFiles: options.starterFiles,
      viewport: options.viewport,
      stageScenarioRevs: options.stageScenarioRevs,
      setActive: options.setActive ?? true,
    });
  }
}
