import type { BuildConfiguration } from '../build/BuildConfig';
import { validateVfsPath, type PlayerFileRecord } from '../vfs/WorkspaceVfs';
import {
  createDefaultSaveMigrationRegistry,
  type MigratedSaveBundle,
} from './SaveMigration';
import {
  CURRENT_SCHEMA_VERSION,
  SaveQuarantineError,
  validateSchemaVersion,
  validateSingleSegmentId,
  type HardwareDomainState,
  type MilestoneSnapshotManifestEntry,
  type SaveManifestV4,
} from './SaveSchema';
import {
  cloneSourceFiles,
  createDefaultDockedWorkbenchLayout,
  hydrateLoadedDockedWorkspace,
  hydrateLoadedWorkspace,
  isBinaryArtifact,
  migrateLegacyLayoutToDocked,
  upcastSaveEnvelope,
  type DockedWorkbenchLayout,
  type LoadedDockedWorkspace,
  type LoadedWorkspace,
  type MilestoneSnapshotRecord,
  type SaveEnvelopeV3,
  type StageProgressEntry,
  type ViewportSize,
  type WorkbenchLayout,
} from './WorkspacePersistence';

const LOCAL_FILE_HEADER_SIG = 0x04034b50;
const CENTRAL_DIR_HEADER_SIG = 0x02014b50;
const EOCD_SIG = 0x06054b50;
const UTF8_FLAG = 0x0800;
const METHOD_STORE = 0;
const METHOD_DEFLATE = 8;
const SAVE_JSON_PATH = '.chargecraft/save.json';

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8');

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let crc = i;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc & 1) !== 0 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
    }
    table[i] = crc >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ bytes[i]!) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export interface ZipEntryInput {
  path: string;
  data: Uint8Array;
}

/**
 * Encodes entries into a standard PKZIP (method 0 STORE, UTF-8, CRC-32) archive.
 */
export function createZipArchive(entries: readonly ZipEntryInput[]): Uint8Array {
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let localOffset = 0;

  for (const entry of entries) {
    const normalizedPath = entry.path.replace(/^\/+/, '');
    const nameBytes = textEncoder.encode(normalizedPath);
    const dataBytes = entry.data;
    const checksum = crc32(dataBytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lhv = new DataView(localHeader.buffer);
    lhv.setUint32(0, LOCAL_FILE_HEADER_SIG, true);
    lhv.setUint16(4, 20, true); // version needed: 2.0
    lhv.setUint16(6, UTF8_FLAG, true);
    lhv.setUint16(8, METHOD_STORE, true);
    lhv.setUint16(10, 0, true); // mod time
    lhv.setUint16(12, 0x5421, true); // mod date
    lhv.setUint32(14, checksum, true);
    lhv.setUint32(18, dataBytes.length, true);
    lhv.setUint32(22, dataBytes.length, true);
    lhv.setUint16(26, nameBytes.length, true);
    lhv.setUint16(28, 0, true); // extra length
    localHeader.set(nameBytes, 30);

    localChunks.push(localHeader, dataBytes);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const chv = new DataView(centralHeader.buffer);
    chv.setUint32(0, CENTRAL_DIR_HEADER_SIG, true);
    chv.setUint16(4, 20, true); // version made by
    chv.setUint16(6, 20, true); // version needed
    chv.setUint16(8, UTF8_FLAG, true);
    chv.setUint16(10, METHOD_STORE, true);
    chv.setUint16(12, 0, true);
    chv.setUint16(14, 0x5421, true);
    chv.setUint32(16, checksum, true);
    chv.setUint32(20, dataBytes.length, true);
    chv.setUint32(24, dataBytes.length, true);
    chv.setUint16(28, nameBytes.length, true);
    chv.setUint16(30, 0, true); // extra length
    chv.setUint16(32, 0, true); // comment length
    chv.setUint16(34, 0, true); // disk number
    chv.setUint16(36, 0, true); // internal attrs
    chv.setUint32(38, 0, true); // external attrs
    chv.setUint32(42, localOffset, true);
    centralHeader.set(nameBytes, 46);

    centralChunks.push(centralHeader);
    localOffset += localHeader.length + dataBytes.length;
  }

  const centralDirSize = centralChunks.reduce((sum, c) => sum + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, EOCD_SIG, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralDirSize, true);
  ev.setUint32(16, localOffset, true);
  ev.setUint16(20, 0, true);

  const totalSize = localOffset + centralDirSize + eocd.length;
  const output = new Uint8Array(totalSize);
  let cursor = 0;
  for (const chunk of localChunks) {
    output.set(chunk, cursor);
    cursor += chunk.length;
  }
  for (const chunk of centralChunks) {
    output.set(chunk, cursor);
    cursor += chunk.length;
  }
  output.set(eocd, cursor);
  return output;
}

interface ParsedRawZipEntry {
  path: string;
  method: number;
  compressedBytes: Uint8Array;
}

function scanZipDirectory(bytes: Uint8Array): ParsedRawZipEntry[] {
  if (bytes.length < 22) {
    throw new Error('Invalid zip archive: buffer too small.');
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocdOffset = -1;
  const minOffset = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minOffset; i -= 1) {
    if (view.getUint32(i, true) === EOCD_SIG) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Invalid zip archive: End of Central Directory not found.');
  }

  const entryCount = view.getUint16(eocdOffset + 10, true);
  let cdOffset = view.getUint32(eocdOffset + 16, true);
  const rawEntries: ParsedRawZipEntry[] = [];

  for (let idx = 0; idx < entryCount; idx += 1) {
    if (cdOffset + 46 > bytes.length || view.getUint32(cdOffset, true) !== CENTRAL_DIR_HEADER_SIG) {
      throw new Error('Invalid zip archive: corrupt central directory header.');
    }
    const method = view.getUint16(cdOffset + 10, true);
    const compressedSize = view.getUint32(cdOffset + 20, true);
    const nameLen = view.getUint16(cdOffset + 28, true);
    const extraLen = view.getUint16(cdOffset + 30, true);
    const commentLen = view.getUint16(cdOffset + 32, true);
    const localHeaderOffset = view.getUint32(cdOffset + 42, true);
    const path = textDecoder.decode(bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen));

    cdOffset += 46 + nameLen + extraLen + commentLen;

    if (path.endsWith('/')) {
      continue;
    }
    if (
      localHeaderOffset + 30 > bytes.length ||
      view.getUint32(localHeaderOffset, true) !== LOCAL_FILE_HEADER_SIG
    ) {
      throw new Error(`Invalid zip archive: corrupt local header for "${path}".`);
    }
    const localNameLen = view.getUint16(localHeaderOffset + 26, true);
    const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > bytes.length) {
      throw new Error(`Invalid zip archive: truncated entry "${path}".`);
    }

    rawEntries.push({
      path,
      method,
      compressedBytes: bytes.slice(dataStart, dataEnd),
    });
  }

  return rawEntries;
}

async function inflateRawBytes(compressedBytes: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('DEFLATE decompression requires DecompressionStream in this runtime.');
  }
  const stream = new Blob([new Uint8Array(compressedBytes)])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'));
  const buffer = await new Response(stream).arrayBuffer();
  return new Uint8Array(buffer);
}

/**
 * Parses a standard PKZIP (STORE method 0) archive synchronously into a path -> bytes map.
 */
export function parseZipArchive(bytes: Uint8Array): Map<string, Uint8Array> {
  const entries = new Map<string, Uint8Array>();
  for (const raw of scanZipDirectory(bytes)) {
    if (raw.method !== METHOD_STORE) {
      throw new Error(`Unsupported zip compression method ${raw.method} for "${raw.path}".`);
    }
    entries.set(raw.path, raw.compressedBytes);
  }
  return entries;
}

/**
 * Parses a standard PKZIP (STORE method 0 or DEFLATE method 8) archive into a path -> bytes map.
 */
export async function parseZipArchiveAsync(bytes: Uint8Array): Promise<Map<string, Uint8Array>> {
  const entries = new Map<string, Uint8Array>();
  for (const raw of scanZipDirectory(bytes)) {
    if (raw.method === METHOD_STORE) {
      entries.set(raw.path, raw.compressedBytes);
    } else if (raw.method === METHOD_DEFLATE) {
      entries.set(raw.path, await inflateRawBytes(raw.compressedBytes));
    } else {
      throw new Error(`Unsupported zip compression method ${raw.method} for "${raw.path}".`);
    }
  }
  return entries;
}

export interface ExportWorkspaceZipInput {
  playerFiles: readonly PlayerFileRecord[];
  layout: WorkbenchLayout | DockedWorkbenchLayout;
  stageProgress: Record<string, StageProgressEntry>;
  milestoneSnapshots?: Record<string, MilestoneSnapshotRecord>;
  buildConfig?: BuildConfiguration;
}

export interface ImportWorkspaceZipOptions {
  viewport: ViewportSize;
  overlayFiles?: Record<string, string>;
  stageScenarioRevs?: Record<string, number>;
}

/**
 * Exports player source files (preserving include/, src/, Makefile structure) and
 * .chargecraft/save.json (SaveEnvelopeV3) into a portable .zip archive.
 */
export function exportWorkspaceZip(input: ExportWorkspaceZipInput): Uint8Array {
  const sourceFiles = cloneSourceFiles(input.playerFiles);

  const envelope = {
    schemaVersion: 3 as const,
    playerFiles: sourceFiles,
    stageProgress: input.stageProgress,
    milestoneSnapshots: input.milestoneSnapshots ?? {},
    workbenchLayout: input.layout,
    ...(input.buildConfig ? { buildConfig: input.buildConfig } : {}),
  };

  const entries: ZipEntryInput[] = sourceFiles.map((file) => ({
    path: file.path,
    data: textEncoder.encode(file.content),
  }));
  entries.push({
    path: SAVE_JSON_PATH,
    data: textEncoder.encode(JSON.stringify(envelope, null, 2)),
  });

  return createZipArchive(entries);
}

async function parseZipImportPayload(
  zipBytes: Uint8Array,
  options: ImportWorkspaceZipOptions,
): Promise<{ envelope: SaveEnvelopeV3 | null; extractedFiles: PlayerFileRecord[] }> {
  const rawEntries = await parseZipArchiveAsync(zipBytes);
  const saveBytes = rawEntries.get(SAVE_JSON_PATH);
  let envelope: SaveEnvelopeV3 | null = null;

  if (saveBytes) {
    const parsed = JSON.parse(textDecoder.decode(saveBytes)) as unknown;
    envelope = upcastSaveEnvelope(parsed, options.viewport);
  }

  const savedSeqMap = new Map(
    (envelope?.playerFiles ?? []).map((f) => [f.path, f.mtimeSeq]),
  );
  let fallbackSeq = 1;
  const { playerEntries } = partitionZipEntries(rawEntries, false);
  const extractedFiles: PlayerFileRecord[] = playerEntries.map((entry) => ({
    path: entry.path,
    content: entry.content,
    mtimeSeq: savedSeqMap.get(entry.path) ?? fallbackSeq++,
  }));

  return { envelope, extractedFiles };
}

interface PartitionedZipEntries {
  playerEntries: Array<{ path: string; content: string }>;
  snapshotEntries: Record<string, Array<{ path: string; content: string }>>;
  circuitFiles: Record<string, string>;
}

function partitionZipEntries(
  rawEntries: Map<string, Uint8Array>,
  validatePaths: boolean,
): PartitionedZipEntries {
  const hasFilesPrefix = Array.from(rawEntries.keys()).some((p) => p.startsWith('files/'));
  const playerEntries: Array<{ path: string; content: string }> = [];
  const snapshotEntries: Record<string, Array<{ path: string; content: string }>> = {};
  const circuitFiles: Record<string, string> = {};

  for (const [rawPath, data] of Array.from(rawEntries.entries()).sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    const safePath = validatePaths ? validateVfsPath(rawPath) : rawPath;
    if (safePath.startsWith('.chargecraft/')) {
      continue;
    }
    if (safePath.startsWith('circuits/')) {
      const rel = safePath.slice('circuits/'.length);
      if (rel) {
        circuitFiles[rel] = textDecoder.decode(data);
      }
      continue;
    }
    if (safePath.startsWith('snapshots/')) {
      const rest = safePath.slice('snapshots/'.length);
      const parts = rest.split('/');
      if (parts.length >= 3 && parts[1] === 'files') {
        const certId = validateSingleSegmentId(parts[0]!, 'certId');
        const rel = parts.slice(2).join('/');
        if (rel && !isBinaryArtifact(rel)) {
          snapshotEntries[certId] ??= [];
          snapshotEntries[certId]!.push({ path: rel, content: textDecoder.decode(data) });
        }
      }
      continue;
    }
    if (isBinaryArtifact(safePath)) {
      continue;
    }
    if (hasFilesPrefix && !safePath.startsWith('files/')) {
      continue;
    }
    const rel = hasFilesPrefix ? safePath.slice('files/'.length) : safePath;
    if (rel) {
      playerEntries.push({ path: rel, content: textDecoder.decode(data) });
    }
  }

  return { playerEntries, snapshotEntries, circuitFiles };
}

/**
 * Formats a filesystem-safe `.zip` download/export filename from a save name.
 */
export function formatSaveZipFileName(name: string | undefined, fallback: string): string {
  const safeName = (name ?? '').replace(/[<>:"/\\|?*]+/g, '_').trim();
  return `${safeName || fallback}.zip`;
}

export interface ExportSaveV4ZipManifestInput {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  activeStageId: string;
  stageProgress: SaveManifestV4['stageProgress'];
  milestoneSnapshots?: Record<string, MilestoneSnapshotManifestEntry>;
  workbenchLayout: SaveManifestV4['workbenchLayout'];
  domains: {
    firmware: {
      schemaVersion: 1;
      buildConfig?: BuildConfiguration;
      fileMeta?: Record<string, { mtimeSeq: number }>;
    };
    hardware?: HardwareDomainState;
  };
}

export interface ExportSaveV4ZipInput {
  manifest: ExportSaveV4ZipManifestInput;
  playerFiles: readonly PlayerFileRecord[];
  milestoneSnapshots?: Record<string, MilestoneSnapshotRecord>;
  circuitFiles?: Record<string, string>;
}

export interface ImportSaveV4ZipOptions {
  viewport: ViewportSize;
  saveId: string;
  saveName?: string;
  now?: string;
  stageScenarioRevs?: Record<string, number>;
}

export interface ImportedSaveV4Bundle extends MigratedSaveBundle {
  circuitFiles?: Record<string, string>;
}

/**
 * Exports a v4 save into a portable .zip archive containing .chargecraft/save.json (SaveManifestV4),
 * files/ (SW sources), snapshots/<certId>/files/, and reserved circuits/, excluding .i/.o/.elf artifacts.
 */
export function exportSaveV4Zip(input: ExportSaveV4ZipInput): Uint8Array {
  const sourceFiles = cloneSourceFiles(input.playerFiles);
  const fileMeta: Record<string, { mtimeSeq: number }> = {};
  const entries: ZipEntryInput[] = [];

  for (const file of sourceFiles) {
    const safePath = validateVfsPath(file.path);
    fileMeta[safePath] = { mtimeSeq: file.mtimeSeq };
    entries.push({
      path: `files/${safePath}`,
      data: textEncoder.encode(file.content),
    });
  }

  const snapshotManifests: Record<string, MilestoneSnapshotManifestEntry> = {
    ...(input.manifest.milestoneSnapshots ?? {}),
  };
  if (input.milestoneSnapshots) {
    for (const [certId, record] of Object.entries(input.milestoneSnapshots)) {
      const safeCertId = validateSingleSegmentId(certId, 'certId');
      const snapFiles = cloneSourceFiles(record.files);
      for (const file of snapFiles) {
        const safePath = validateVfsPath(file.path);
        entries.push({
          path: `snapshots/${safeCertId}/files/${safePath}`,
          data: textEncoder.encode(file.content),
        });
      }
      const existingEntry = snapshotManifests[safeCertId];
      snapshotManifests[safeCertId] = {
        certId: record.certId || safeCertId,
        capturedAt: record.capturedAt,
        filesPath: `snapshots/${safeCertId}/files`,
        ...(existingEntry?.circuitsPath ? { circuitsPath: existingEntry.circuitsPath } : {}),
      };
    }
  }

  if (input.circuitFiles) {
    for (const [relPath, content] of Object.entries(input.circuitFiles).sort(([a], [b]) =>
      a.localeCompare(b),
    )) {
      const safePath = validateVfsPath(relPath);
      entries.push({
        path: `circuits/${safePath}`,
        data: textEncoder.encode(content),
      });
    }
  }

  const manifest: SaveManifestV4 = {
    ...input.manifest,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    milestoneSnapshots: snapshotManifests,
    domains: {
      ...input.manifest.domains,
      firmware: {
        schemaVersion: 1,
        ...(input.manifest.domains.firmware?.buildConfig
          ? { buildConfig: input.manifest.domains.firmware.buildConfig }
          : {}),
        fileMeta,
      },
    },
  };

  entries.push({
    path: SAVE_JSON_PATH,
    data: textEncoder.encode(JSON.stringify(manifest, null, 2)),
  });

  return createZipArchive(entries);
}

/**
 * Imports a v1~v4 .zip archive, running the declarative migration pipeline and scenario revision
 * checks to produce a SaveManifestV4 bundle. Rejects schemaVersion > 4 with SaveQuarantineError.
 */
export async function importSaveV4Zip(
  zipBytes: Uint8Array,
  options: ImportSaveV4ZipOptions,
): Promise<ImportedSaveV4Bundle> {
  const saveId = validateSingleSegmentId(options.saveId, 'saveId');
  const now = options.now ?? new Date().toISOString();
  const rawEntries = await parseZipArchiveAsync(zipBytes);
  const {
    playerEntries: zipPlayerEntries,
    snapshotEntries: zipSnapshotEntries,
    circuitFiles,
  } = partitionZipEntries(rawEntries, true);

  const saveBytes = rawEntries.get(SAVE_JSON_PATH);
  let migratedBundle: MigratedSaveBundle;

  if (saveBytes) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(textDecoder.decode(saveBytes)) as unknown;
    } catch {
      throw new SaveQuarantineError(saveId, 'corrupt', 'Invalid JSON in .chargecraft/save.json');
    }

    if (!parsed || typeof parsed !== 'object') {
      throw new SaveQuarantineError(saveId, 'corrupt', 'Invalid manifest in .chargecraft/save.json');
    }

    const rawRecord = parsed as Record<string, unknown>;
    const versionCheck = validateSchemaVersion(rawRecord.schemaVersion);
    if (!versionCheck.ok) {
      throw new SaveQuarantineError(saveId, 'corrupt', versionCheck.error);
    }
    if (versionCheck.isFuture) {
      throw new SaveQuarantineError(
        saveId,
        'future_version',
        `Unsupported future schemaVersion ${versionCheck.version} (max supported: ${CURRENT_SCHEMA_VERSION})`,
      );
    }

    const parsedName =
      typeof rawRecord.name === 'string' && rawRecord.name.trim().length > 0
        ? rawRecord.name.trim()
        : undefined;
    const resolvedName = options.saveName?.trim() || parsedName || saveId;

    migratedBundle = createDefaultSaveMigrationRegistry().run(parsed, {
      defaultViewport: options.viewport,
      saveId,
      saveName: resolvedName,
      now,
      stageScenarioRevs: options.stageScenarioRevs,
    });
  } else {
    const defaultLayout = createDefaultDockedWorkbenchLayout(options.viewport);
    const resolvedName = options.saveName?.trim() || saveId;
    migratedBundle = {
      manifest: {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        id: saveId,
        name: resolvedName,
        createdAt: now,
        updatedAt: now,
        activeStageId: defaultLayout.activeStageId ?? '1-1',
        stageProgress: {},
        milestoneSnapshots: {},
        workbenchLayout: defaultLayout,
        domains: {
          firmware: {
            schemaVersion: 1,
            fileMeta: {},
          },
        },
      },
      playerFiles: [],
      snapshotFiles: {},
    };
  }

  const savedFileMeta = migratedBundle.manifest.domains?.firmware?.fileMeta ?? {};
  const bundleSeqMap = new Map(migratedBundle.playerFiles.map((f) => [f.path, f.mtimeSeq]));
  let fallbackSeq = 1;
  const finalPlayerFiles: PlayerFileRecord[] =
    zipPlayerEntries.length > 0
      ? zipPlayerEntries.map((entry) => ({
          path: entry.path,
          content: entry.content,
          mtimeSeq: savedFileMeta[entry.path]?.mtimeSeq ?? bundleSeqMap.get(entry.path) ?? fallbackSeq++,
        }))
      : cloneSourceFiles(migratedBundle.playerFiles);

  const finalFileMeta: Record<string, { mtimeSeq: number }> = {};
  for (const file of finalPlayerFiles) {
    finalFileMeta[file.path] = { mtimeSeq: file.mtimeSeq };
  }

  const finalSnapshotFiles: Record<string, PlayerFileRecord[]> = { ...migratedBundle.snapshotFiles };
  const finalMilestoneSnapshots: Record<string, MilestoneSnapshotManifestEntry> = {
    ...migratedBundle.manifest.milestoneSnapshots,
  };
  for (const [certId, entries] of Object.entries(zipSnapshotEntries)) {
    let snapSeq = 1;
    finalSnapshotFiles[certId] = entries.map((e) => ({
      path: e.path,
      content: e.content,
      mtimeSeq: snapSeq++,
    }));
    if (!finalMilestoneSnapshots[certId]) {
      finalMilestoneSnapshots[certId] = {
        certId,
        capturedAt: now,
        filesPath: `snapshots/${certId}/files`,
      };
    }
  }

  const dockedLayout = migrateLegacyLayoutToDocked(
    migratedBundle.manifest.workbenchLayout,
    options.viewport,
  );
  const activeStageId =
    migratedBundle.manifest.activeStageId || dockedLayout.activeStageId || '1-1';
  dockedLayout.activeStageId = activeStageId;

  const finalManifest: SaveManifestV4 = {
    ...migratedBundle.manifest,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: saveId,
    name: options.saveName?.trim() || migratedBundle.manifest.name || saveId,
    updatedAt: now,
    activeStageId,
    milestoneSnapshots: finalMilestoneSnapshots,
    workbenchLayout: dockedLayout,
    domains: {
      ...migratedBundle.manifest.domains,
      firmware: {
        schemaVersion: 1,
        ...(migratedBundle.manifest.domains?.firmware?.buildConfig
          ? { buildConfig: migratedBundle.manifest.domains.firmware.buildConfig }
          : {}),
        fileMeta: finalFileMeta,
      },
    },
  };

  return {
    manifest: finalManifest,
    playerFiles: finalPlayerFiles,
    snapshotFiles: finalSnapshotFiles,
    ...(Object.keys(circuitFiles).length > 0 ? { circuitFiles } : {}),
  };
}

/**
 * Imports a portable .zip backup (STORE or DEFLATE), restoring include/, src/, Makefile
 * sources and .chargecraft/save.json metadata (with v1->v2 upcasting & scenarioRev migration).
 */
export async function importWorkspaceZip(
  zipBytes: Uint8Array,
  options: ImportWorkspaceZipOptions,
): Promise<LoadedWorkspace> {
  const { envelope, extractedFiles } = await parseZipImportPayload(zipBytes, options);
  return hydrateLoadedWorkspace(envelope, options, extractedFiles);
}

/**
 * Imports a portable .zip backup into a DockedWorkbenchLayout workspace.
 */
export async function importDockedWorkspaceZip(
  zipBytes: Uint8Array,
  options: ImportWorkspaceZipOptions,
): Promise<LoadedDockedWorkspace> {
  const { envelope, extractedFiles } = await parseZipImportPayload(zipBytes, options);
  return hydrateLoadedDockedWorkspace(envelope, options, extractedFiles);
}
