import {
  WorkspaceVfs,
  type PlayerFileRecord,
} from '../vfs/WorkspaceVfs';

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

export interface ViewportSize {
  width: number;
  height: number;
}

export interface FloatingWindowState {
  x: number;
  y: number;
  width: number;
  height: number;
  isOpen: boolean;
  isMinimized: boolean;
  isSnappedLeft: boolean;
  zIndex: number;
}

export type WorkbenchMode = 'lab' | 'tech_tree';

export interface WorkbenchLayout {
  windows: {
    mainEditor: FloatingWindowState;
  };
  peekActive: boolean;
  activeMode: WorkbenchMode;
  activeFilePath: string;
  folderTreeExpanded: boolean;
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
}

export interface SaveWorkspaceInput {
  vfs: WorkspaceVfs;
  layout: WorkbenchLayout;
  stageProgress: Record<string, StageProgressEntry>;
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
}

const BINARY_ARTIFACT_EXTENSIONS = ['.i', '.o', '.elf'] as const;
const WORKSPACE_STORAGE_KEY = 'workspace.json';

function isBinaryArtifact(path: string): boolean {
  return BINARY_ARTIFACT_EXTENSIONS.some((ext) => path.endsWith(ext));
}

function clampNumber(value: number, min: number, max: number): number {
  if (max < min) {
    return min;
  }
  return Math.min(Math.max(value, min), max);
}

export function clampWindowToViewport(
  win: FloatingWindowState,
  viewport: ViewportSize,
): FloatingWindowState {
  const safeViewportW = Math.max(1, Math.floor(viewport.width));
  const safeViewportH = Math.max(1, Math.floor(viewport.height));

  const minWidth = Math.min(320, safeViewportW);
  const minHeight = Math.min(220, safeViewportH);

  const width = clampNumber(Math.round(win.width), minWidth, safeViewportW);
  const height = clampNumber(Math.round(win.height), minHeight, safeViewportH);
  const x = clampNumber(Math.round(win.x), 0, safeViewportW - width);
  const y = clampNumber(Math.round(win.y), 0, safeViewportH - height);

  return {
    ...win,
    x,
    y,
    width,
    height,
  };
}

export function clampWorkbenchLayout(
  layout: WorkbenchLayout,
  viewport: ViewportSize,
): WorkbenchLayout {
  return {
    ...layout,
    windows: {
      mainEditor: clampWindowToViewport(layout.windows.mainEditor, viewport),
    },
  };
}

export function createDefaultWorkbenchLayout(viewport: ViewportSize): WorkbenchLayout {
  const width = Math.min(720, Math.max(360, Math.round(viewport.width * 0.52)));
  const height = Math.min(620, Math.max(320, Math.round(viewport.height * 0.72)));
  const defaultLayout: WorkbenchLayout = {
    windows: {
      mainEditor: {
        x: 24,
        y: 64,
        width,
        height,
        isOpen: true,
        isMinimized: false,
        isSnappedLeft: false,
        zIndex: 10,
      },
    },
    peekActive: false,
    activeMode: 'lab',
    activeFilePath: 'src/main.c',
    folderTreeExpanded: true,
  };

  return clampWorkbenchLayout(defaultLayout, viewport);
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

    return {
      vfs,
      layout,
      stageProgress: envelope?.stageProgress ?? {},
    };
  }
}
