import type { BuildConfiguration } from '../build/BuildConfig';
import type { PlayerFileRecord } from '../vfs/WorkspaceVfs';
import {
  createDefaultDockedWorkbenchLayout,
  type ViewportSize,
} from './DockedWorkbenchLayout';
import {
  CURRENT_SCHEMA_VERSION,
  SaveQuarantineError,
  applyScenarioRevisionMigration,
  cloneSourceFiles,
  isValidSaveManifestV5,
  normalizeManifestDockedLayout,
  resolveDockedLayoutWithStage,
  validateSchemaVersion,
  validateSingleSegmentId,
  type HardwareDomainState,
  type MilestoneSnapshotManifestEntry,
  type MilestoneSnapshotRecord,
  type SaveManifestV4,
  type SaveManifestV5,
  type StageProgressEntry,
  type StageProgressStatus,
} from './SaveSchema';

interface LegacyEnvelopeLayout {
  activeStageId?: string;
  [key: string]: unknown;
}

interface SaveEnvelopeV1 {
  schemaVersion: 1;
  playerFiles: PlayerFileRecord[];
  stageProgress: Record<string, StageProgressEntry>;
  workbenchLayout: LegacyEnvelopeLayout;
  buildConfig?: BuildConfiguration;
}

interface SaveEnvelopeV2 {
  schemaVersion: 2;
  playerFiles: PlayerFileRecord[];
  stageProgress: Record<string, StageProgressEntry>;
  milestoneSnapshots: Record<string, MilestoneSnapshotRecord>;
  workbenchLayout: LegacyEnvelopeLayout;
  buildConfig?: BuildConfiguration;
}

interface SaveEnvelopeV3 {
  schemaVersion: 3;
  playerFiles: PlayerFileRecord[];
  stageProgress: Record<string, StageProgressEntry>;
  milestoneSnapshots: Record<string, MilestoneSnapshotRecord>;
  workbenchLayout: LegacyEnvelopeLayout;
  buildConfig?: BuildConfiguration;
}

const V2_TO_V3_CH1_STAGE_MAP: Record<string, string> = {
  '1-1': '1-2',
  '1-2': '1-3',
  '1-3': '1-4',
  '1-4': '1-5',
  '1-5': 'ch1-cert',
};

const STAGE_PROGRESS_PRIORITY: Record<StageProgressStatus, number> = {
  not_started: 0,
  needs_reverify: 1,
  cleared: 2,
};

function shiftCh1StageIdV2ToV3(stageId: string): string {
  return V2_TO_V3_CH1_STAGE_MAP[stageId] ?? stageId;
}

function shiftStageProgressV2ToV3(
  stageProgress: Record<string, StageProgressEntry>,
): Record<string, StageProgressEntry> {
  const next: Record<string, StageProgressEntry> = {};
  for (const [stageId, entry] of Object.entries(stageProgress)) {
    const mappedId = shiftCh1StageIdV2ToV3(stageId);
    const existing = next[mappedId];
    if (
      !existing ||
      STAGE_PROGRESS_PRIORITY[entry.status] > STAGE_PROGRESS_PRIORITY[existing.status]
    ) {
      next[mappedId] = entry;
    }
  }
  return next;
}

function shiftMilestoneSnapshotsV2ToV3(
  snapshots: Record<string, MilestoneSnapshotRecord>,
): Record<string, MilestoneSnapshotRecord> {
  const next: Record<string, MilestoneSnapshotRecord> = {};
  for (const [certId, record] of Object.entries(snapshots)) {
    const mappedId = shiftCh1StageIdV2ToV3(certId);
    if (!next[mappedId]) {
      next[mappedId] = {
        ...record,
        certId: shiftCh1StageIdV2ToV3(record.certId),
      };
    }
  }
  return next;
}

function upcastV1ToV2(
  v1: Partial<SaveEnvelopeV1>,
  defaultViewport: ViewportSize,
): SaveEnvelopeV2 {
  return {
    schemaVersion: 2,
    playerFiles: Array.isArray(v1.playerFiles) ? v1.playerFiles : [],
    stageProgress: v1.stageProgress ?? {},
    milestoneSnapshots: {},
    workbenchLayout: (v1.workbenchLayout ?? createDefaultDockedWorkbenchLayout(defaultViewport)) as unknown as LegacyEnvelopeLayout,
    ...(v1.buildConfig ? { buildConfig: v1.buildConfig } : {}),
  };
}

function upcastV2ToV3(v2: SaveEnvelopeV2): SaveEnvelopeV3 {
  const activeStageId =
    typeof v2.workbenchLayout?.activeStageId === 'string'
      ? shiftCh1StageIdV2ToV3(v2.workbenchLayout.activeStageId)
      : v2.workbenchLayout?.activeStageId;
  const workbenchLayout =
    activeStageId !== v2.workbenchLayout?.activeStageId
      ? { ...v2.workbenchLayout, activeStageId }
      : v2.workbenchLayout;

  return {
    schemaVersion: 3,
    playerFiles: v2.playerFiles,
    stageProgress: shiftStageProgressV2ToV3(v2.stageProgress),
    milestoneSnapshots: shiftMilestoneSnapshotsV2ToV3(v2.milestoneSnapshots),
    workbenchLayout,
    ...(v2.buildConfig ? { buildConfig: v2.buildConfig } : {}),
  };
}

export interface MigrationContext {
  defaultViewport: ViewportSize;
  saveId: string;
  saveName: string;
  now: string;
  stageScenarioRevs?: Record<string, number>;
}

export interface MigrationStep<TFrom = unknown, TTo = unknown> {
  fromVersion: number;
  toVersion: number;
  migrate: (data: TFrom, context: MigrationContext) => TTo;
}

const PRESERVED_CH0_TO_CH2_STAGE_IDS = new Set<string>([
  '0-1',
  '1-1',
  '1-2',
  '1-3',
  '1-4',
  '1-5',
  'ch1-cert',
  '2-1',
  '2-2',
  'b1',
  '2-3',
  '2-4',
  'ch2-cert',
]);

export interface MigratedSaveBundle {
  manifest: SaveManifestV5;
  playerFiles: PlayerFileRecord[];
  snapshotFiles: Record<string, PlayerFileRecord[]>;
}

interface IntermediateV4Bundle {
  manifest: SaveManifestV4;
  playerFiles: PlayerFileRecord[];
  snapshotFiles: Record<string, PlayerFileRecord[]>;
}

function normalizeV2Input(
  raw: Partial<SaveEnvelopeV2>,
  defaultViewport: ViewportSize,
): SaveEnvelopeV2 {
  const snapshots: Record<string, MilestoneSnapshotRecord> = {};
  if (raw.milestoneSnapshots && typeof raw.milestoneSnapshots === 'object') {
    for (const [certId, entry] of Object.entries(raw.milestoneSnapshots)) {
      if (entry && typeof entry.capturedAt === 'string' && Array.isArray(entry.files)) {
        snapshots[certId] = {
          certId: typeof entry.certId === 'string' ? entry.certId : certId,
          capturedAt: entry.capturedAt,
          files: cloneSourceFiles(entry.files),
        };
      }
    }
  }
  return {
    schemaVersion: 2,
    playerFiles: Array.isArray(raw.playerFiles) ? raw.playerFiles : [],
    stageProgress: raw.stageProgress ?? {},
    milestoneSnapshots: snapshots,
    workbenchLayout: (raw.workbenchLayout ?? createDefaultDockedWorkbenchLayout(defaultViewport)) as SaveEnvelopeV2['workbenchLayout'],
    ...(raw.buildConfig ? { buildConfig: raw.buildConfig } : {}),
  };
}

function upcastV3ToV4Bundle(
  rawV3: Partial<SaveEnvelopeV3> & { hardware?: HardwareDomainState },
  context: MigrationContext,
): IntermediateV4Bundle {
  const saveId = validateSingleSegmentId(context.saveId, 'saveId');
  const playerFiles = cloneSourceFiles(Array.isArray(rawV3.playerFiles) ? rawV3.playerFiles : []);
  const fileMeta: Record<string, { mtimeSeq: number }> = {};
  for (const file of playerFiles) {
    fileMeta[file.path] = { mtimeSeq: file.mtimeSeq };
  }

  const snapshotFiles: Record<string, PlayerFileRecord[]> = {};
  const milestoneSnapshots: Record<string, MilestoneSnapshotManifestEntry> = {};
  if (rawV3.milestoneSnapshots && typeof rawV3.milestoneSnapshots === 'object') {
    for (const [certId, record] of Object.entries(rawV3.milestoneSnapshots)) {
      if (!record || typeof record.capturedAt !== 'string' || !Array.isArray(record.files)) {
        continue;
      }
      const safeCertId = validateSingleSegmentId(certId, 'certId');
      const cleanFiles = cloneSourceFiles(record.files);
      snapshotFiles[safeCertId] = cleanFiles;
      milestoneSnapshots[safeCertId] = {
        certId: typeof record.certId === 'string' ? record.certId : safeCertId,
        capturedAt: record.capturedAt,
        filesPath: `snapshots/${safeCertId}/files`,
      };
    }
  }

  const { activeStageId, workbenchLayout: dockedLayout } = resolveDockedLayoutWithStage(
    rawV3.workbenchLayout,
    undefined,
    context.defaultViewport,
  );

  const manifest: SaveManifestV4 = {
    schemaVersion: 4,
    id: saveId,
    name: context.saveName,
    createdAt: context.now,
    updatedAt: context.now,
    activeStageId,
    stageProgress: rawV3.stageProgress && typeof rawV3.stageProgress === 'object'
      ? rawV3.stageProgress
      : {},
    milestoneSnapshots,
    workbenchLayout: dockedLayout,
    domains: {
      firmware: {
        schemaVersion: 1,
        ...(rawV3.buildConfig ? { buildConfig: rawV3.buildConfig } : {}),
        fileMeta,
      },
      ...(rawV3.hardware ? { hardware: rawV3.hardware } : {}),
    },
  };

  return {
    manifest,
    playerFiles,
    snapshotFiles,
  };
}

function transitionCh3PlusClearedToNeedsReverify(
  stageProgress: Record<string, StageProgressEntry>,
): Record<string, StageProgressEntry> {
  const next: Record<string, StageProgressEntry> = {};
  for (const [stageId, entry] of Object.entries(stageProgress)) {
    if (entry.status === 'cleared' && !PRESERVED_CH0_TO_CH2_STAGE_IDS.has(stageId)) {
      next[stageId] = {
        ...entry,
        status: 'needs_reverify',
      };
    } else {
      next[stageId] = entry;
    }
  }
  return next;
}

function isIntermediateV4Bundle(input: unknown): input is IntermediateV4Bundle {
  return (
    !!input &&
    typeof input === 'object' &&
    'manifest' in input &&
    'playerFiles' in input &&
    Array.isArray((input as IntermediateV4Bundle).playerFiles)
  );
}

function upcastV4ToV5Bundle(
  input: IntermediateV4Bundle | Partial<SaveManifestV4>,
  context: MigrationContext,
): MigratedSaveBundle {
  const bundle: IntermediateV4Bundle = isIntermediateV4Bundle(input)
    ? input
    : {
        manifest: input as SaveManifestV4,
        playerFiles: [],
        snapshotFiles: {},
      };

  const rawManifest = bundle.manifest;
  if (
    !rawManifest ||
    typeof rawManifest !== 'object' ||
    !rawManifest.stageProgress ||
    typeof rawManifest.stageProgress !== 'object'
  ) {
    throw new SaveQuarantineError(
      context.saveId,
      'corrupt',
      `Invalid v4 manifest for "${context.saveId}"`,
    );
  }

  const saveId = validateSingleSegmentId(
    typeof rawManifest.id === 'string' && rawManifest.id.length > 0
      ? rawManifest.id
      : context.saveId,
    'saveId',
  );
  const { activeStageId, workbenchLayout } = resolveDockedLayoutWithStage(
    rawManifest.workbenchLayout,
    rawManifest.activeStageId,
    context.defaultViewport,
  );

  const manifest: SaveManifestV5 = {
    schemaVersion: 5,
    id: saveId,
    name:
      typeof rawManifest.name === 'string' && rawManifest.name.length > 0
        ? rawManifest.name
        : context.saveName,
    createdAt:
      typeof rawManifest.createdAt === 'string' ? rawManifest.createdAt : context.now,
    updatedAt:
      typeof rawManifest.updatedAt === 'string' ? rawManifest.updatedAt : context.now,
    activeStageId,
    stageProgress: transitionCh3PlusClearedToNeedsReverify(rawManifest.stageProgress),
    milestoneSnapshots:
      rawManifest.milestoneSnapshots && typeof rawManifest.milestoneSnapshots === 'object'
        ? rawManifest.milestoneSnapshots
        : {},
    workbenchLayout,
    domains:
      rawManifest.domains && typeof rawManifest.domains === 'object'
        ? rawManifest.domains
        : {
            firmware: {
              schemaVersion: 1,
              fileMeta: {},
            },
          },
  };

  return {
    manifest,
    playerFiles: bundle.playerFiles,
    snapshotFiles: bundle.snapshotFiles,
  };
}

/**
 * Declarative sequential schema migration registry (`v1 -> v2 -> v3 -> v4 -> v5`).
 */
export class SaveMigrationRegistry {
  private readonly steps = new Map<number, MigrationStep<unknown, unknown>>();

  register<TFrom, TTo>(step: MigrationStep<TFrom, TTo>): this {
    if (step.toVersion !== step.fromVersion + 1) {
      throw new Error(
        `MigrationStep must advance exactly 1 version: ${step.fromVersion} -> ${step.toVersion}`,
      );
    }
    this.steps.set(step.fromVersion, step as MigrationStep<unknown, unknown>);
    return this;
  }

  run(raw: unknown, context: MigrationContext): MigratedSaveBundle {
    if (!raw || typeof raw !== 'object') {
      throw new SaveQuarantineError(context.saveId, 'corrupt', 'Save data is not an object');
    }

    const candidate = raw as { schemaVersion?: unknown };
    const versionCheck = validateSchemaVersion(candidate.schemaVersion);
    if (!versionCheck.ok) {
      throw new SaveQuarantineError(context.saveId, 'corrupt', versionCheck.error);
    }
    if (versionCheck.isFuture) {
      throw new SaveQuarantineError(
        context.saveId,
        'future_version',
        `Unsupported future schemaVersion ${versionCheck.version} (max supported: ${CURRENT_SCHEMA_VERSION})`,
      );
    }
    const version = versionCheck.version;

    let current: unknown = raw;
    let currentVersion = version;

    while (currentVersion < CURRENT_SCHEMA_VERSION) {
      const step = this.steps.get(currentVersion);
      if (!step) {
        throw new SaveQuarantineError(
          context.saveId,
          'corrupt',
          `No migration step registered from v${currentVersion}`,
        );
      }
      current = step.migrate(current, context);
      currentVersion = step.toVersion;
    }

    const bundle: MigratedSaveBundle =
      version === CURRENT_SCHEMA_VERSION
        ? {
            manifest: current as SaveManifestV5,
            playerFiles: [],
            snapshotFiles: {},
          }
        : (current as MigratedSaveBundle);

    if (!isValidSaveManifestV5(bundle.manifest)) {
      throw new SaveQuarantineError(
        context.saveId,
        'corrupt',
        `Migrated v5 manifest is missing required fields for "${context.saveId}"`,
      );
    }

    const migratedProgress = applyScenarioRevisionMigration(
      bundle.manifest.stageProgress,
      context.stageScenarioRevs,
    );

    return {
      ...bundle,
      manifest: normalizeManifestDockedLayout(
        {
          ...bundle.manifest,
          stageProgress: migratedProgress,
        },
        context.defaultViewport,
      ),
    };
  }
}

export function createDefaultSaveMigrationRegistry(): SaveMigrationRegistry {
  return new SaveMigrationRegistry()
    .register<Partial<SaveEnvelopeV1>, SaveEnvelopeV2>({
      fromVersion: 1,
      toVersion: 2,
      migrate: (v1, ctx) => upcastV1ToV2(v1, ctx.defaultViewport),
    })
    .register<Partial<SaveEnvelopeV2>, SaveEnvelopeV3>({
      fromVersion: 2,
      toVersion: 3,
      migrate: (v2, ctx) => upcastV2ToV3(normalizeV2Input(v2, ctx.defaultViewport)),
    })
    .register<Partial<SaveEnvelopeV3> & { hardware?: HardwareDomainState }, IntermediateV4Bundle>({
      fromVersion: 3,
      toVersion: 4,
      migrate: (v3, ctx) => upcastV3ToV4Bundle(v3, ctx),
    })
    .register<IntermediateV4Bundle | Partial<SaveManifestV4>, MigratedSaveBundle>({
      fromVersion: 4,
      toVersion: 5,
      migrate: (v4, ctx) => upcastV4ToV5Bundle(v4, ctx),
    });
}
