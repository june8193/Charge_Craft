import {
  normalizeBuildConfiguration,
  type BuildConfiguration,
} from '../build/BuildConfig';
import {
  WorkspaceVfs,
  type PlayerFileRecord,
} from '../vfs/WorkspaceVfs';
import {
  clampWorkbenchLayout,
  createDefaultWorkbenchLayout,
  type ViewportSize,
  type WorkbenchLayout,
} from './WorkbenchLayout';

export {
  clampWindowToViewport,
  clampWorkbenchLayout,
  createDefaultWorkbenchLayout,
  toggleMainEditorSnapLeft,
  toggleOscilloscopeSnapBottom,
  withFocusedWindow,
  type FloatingWindowState,
  type ViewportSize,
  type WorkbenchLayout,
  type WorkbenchMode,
  type WorkbenchWindowId,
} from './WorkbenchLayout';

export interface StorageBackend {
  readText(key: string): Promise<string | null>;
  writeTextAtomic(key: string, content: string): Promise<void>;
}

export class InMemoryStorage implements StorageBackend {
  private readonly store = new Map<string, string>();

  async readText(key: string): Promise<string | null> {
    return this.store.get(key) ?? null;
  }

  async writeTextAtomic(key: string, content: string): Promise<void> {
    this.store.set(key, content);
  }
}

export type StageProgressStatus = 'not_started' | 'cleared' | 'needs_reverify';

export interface StageProgressEntry {
  status: StageProgressStatus;
  clearedAt?: string;
}

export interface SaveEnvelopeV1 {
  schemaVersion: 1;
  playerFiles: PlayerFileRecord[];
  stageProgress: Record<string, StageProgressEntry>;
  workbenchLayout: WorkbenchLayout;
  buildConfig?: BuildConfiguration;
}

export interface SaveWorkspaceInput {
  vfs: WorkspaceVfs;
  layout: WorkbenchLayout;
  stageProgress: Record<string, StageProgressEntry>;
  buildConfig?: BuildConfiguration;
}

export interface LoadWorkspaceOptions {
  overlayFiles?: Record<string, string>;
  starterFiles?: Record<string, string>;
  viewport: ViewportSize;
}

export interface LoadedWorkspace {
  vfs: WorkspaceVfs;
  layout: WorkbenchLayout;
  stageProgress: Record<string, StageProgressEntry>;
  buildConfig: BuildConfiguration;
}

const BINARY_ARTIFACT_EXTENSIONS = ['.i', '.o', '.elf'] as const;
const WORKSPACE_STORAGE_KEY = 'workspace.json';

function isBinaryArtifact(path: string): boolean {
  return BINARY_ARTIFACT_EXTENSIONS.some((ext) => path.endsWith(ext));
}

/**
 * Persists and restores player workspace files (excluding build artifacts),
 * stage progress, and viewport-clamped floating workbench layout as SaveEnvelope v1.
 */
export class WorkspacePersistence {
  private readonly storage: StorageBackend;
  private readonly key: string;

  constructor(storage: StorageBackend, key = WORKSPACE_STORAGE_KEY) {
    this.storage = storage;
    this.key = key;
  }

  async save(input: SaveWorkspaceInput): Promise<void> {
    const playerFiles = input.vfs
      .getPlayerFiles()
      .filter((file) => !isBinaryArtifact(file.path));

    const envelope: SaveEnvelopeV1 = {
      schemaVersion: 1,
      playerFiles,
      stageProgress: input.stageProgress,
      workbenchLayout: input.layout,
      ...(input.buildConfig ? { buildConfig: input.buildConfig } : {}),
    };

    await this.storage.writeTextAtomic(this.key, JSON.stringify(envelope, null, 2));
  }

  async load(options: LoadWorkspaceOptions): Promise<LoadedWorkspace> {
    const raw = await this.storage.readText(this.key);
    let envelope: SaveEnvelopeV1 | null = null;

    if (raw !== null) {
      const parsed = JSON.parse(raw) as Partial<SaveEnvelopeV1>;
      if (parsed.schemaVersion === 1) {
        envelope = {
          schemaVersion: 1,
          playerFiles: Array.isArray(parsed.playerFiles) ? parsed.playerFiles : [],
          stageProgress: parsed.stageProgress ?? {},
          workbenchLayout:
            parsed.workbenchLayout ?? createDefaultWorkbenchLayout(options.viewport),
          buildConfig: parsed.buildConfig,
        };
      }
    }

    const vfs = new WorkspaceVfs({
      overlayFiles: options.overlayFiles,
      playerFiles: envelope?.playerFiles,
    });

    if (options.starterFiles) {
      for (const [path, content] of Object.entries(options.starterFiles)) {
        vfs.seedIfAbsent(path, content);
      }
    }

    const rawLayout = envelope?.workbenchLayout ?? createDefaultWorkbenchLayout(options.viewport);
    const layout = clampWorkbenchLayout(rawLayout, options.viewport);
    const buildConfig = normalizeBuildConfiguration(envelope?.buildConfig, vfs.getPlayerFiles());

    return {
      vfs,
      layout,
      stageProgress: envelope?.stageProgress ?? {},
      buildConfig,
    };
  }
}
