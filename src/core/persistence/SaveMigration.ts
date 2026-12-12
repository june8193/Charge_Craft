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
  isValidSaveManifestV4,
  normalizeManifestDockedLayout,
  resolveDockedLayoutWithStage,
  validateSchemaVersion,
  validateSingleSegmentId,
  type HardwareDomainState,
  type MilestoneSnapshotManifestEntry,
  type MilestoneSnapshotRecord,
  type SaveManifestV4,
} from './SaveSchema';
import {
  upcastV1ToV2,
  upcastV2ToV3,
  type SaveEnvelopeV1,
  type SaveEnvelopeV2,
  type SaveEnvelopeV3,
} from './WorkspacePersistence';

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

export interface MigratedSaveBundle {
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
): MigratedSaveBundle {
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

/**
 * Declarative sequential schema migration registry (`v1 -> v2 -> v3 -> v4`).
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
            manifest: current as SaveManifestV4,
            playerFiles: [],
            snapshotFiles: {},
          }
        : (current as MigratedSaveBundle);

    if (!isValidSaveManifestV4(bundle.manifest)) {
      throw new SaveQuarantineError(
        context.saveId,
        'corrupt',
        `Migrated v4 manifest is missing required fields for "${context.saveId}"`,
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
    .register<Partial<SaveEnvelopeV3> & { hardware?: HardwareDomainState }, MigratedSaveBundle>({
      fromVersion: 3,
      toVersion: 4,
      migrate: (v3, ctx) => upcastV3ToV4Bundle(v3, ctx),
    });
}
