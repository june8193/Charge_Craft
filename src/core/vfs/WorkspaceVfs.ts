export interface PlayerFileRecord {
  path: string;
  content: string;
  mtimeSeq: number;
}

export interface VfsFileEntry {
  path: string;
  content: string;
  readonly: boolean;
  mtimeSeq: number;
}

export interface WorkspaceVfsOptions {
  overlayFiles?: Record<string, string>;
  playerFiles?: readonly PlayerFileRecord[];
}

export type VfsErrorCode = 'INVALID_PATH' | 'READONLY_FILE';

export class VfsError extends Error {
  readonly code: VfsErrorCode;

  constructor(code: VfsErrorCode, message: string) {
    super(message);
    this.name = 'VfsError';
    this.code = code;
  }
}

export function validateVfsPath(rawPath: string): string {
  if (
    !rawPath ||
    rawPath.includes('\0') ||
    rawPath.includes('\\') ||
    rawPath.startsWith('/') ||
    /^[A-Za-z]:/.test(rawPath)
  ) {
    throw new VfsError('INVALID_PATH', `Invalid VFS path: "${rawPath}"`);
  }

  const segments = rawPath.split('/');
  for (const segment of segments) {
    if (segment === '' || segment === '.' || segment === '..') {
      throw new VfsError('INVALID_PATH', `Invalid VFS path segment in "${rawPath}"`);
    }
  }

  return segments.join('/');
}

/**
 * Pure TypeScript overlay VFS merging a read-only system overlay layer
 * and a player-writable layer with monotonic mtimeSeq tracking.
 */
export class WorkspaceVfs {
  private readonly overlay = new Map<string, string>();
  private readonly player = new Map<string, PlayerFileRecord>();
  private nextMtimeSeq = 1;

  constructor(options: WorkspaceVfsOptions = {}) {
    if (options.overlayFiles) {
      for (const [rawPath, content] of Object.entries(options.overlayFiles)) {
        const path = validateVfsPath(rawPath);
        this.overlay.set(path, content);
      }
    }

    if (options.playerFiles) {
      let maxSeq = 0;
      for (const record of options.playerFiles) {
        const path = validateVfsPath(record.path);
        if (this.overlay.has(path)) {
          throw new VfsError(
            'READONLY_FILE',
            `Player file cannot shadow read-only overlay path: "${path}"`,
          );
        }
        this.player.set(path, {
          path,
          content: record.content,
          mtimeSeq: record.mtimeSeq,
        });
        if (record.mtimeSeq > maxSeq) {
          maxSeq = record.mtimeSeq;
        }
      }
      this.nextMtimeSeq = maxSeq + 1;
    }
  }

  read(rawPath: string): VfsFileEntry | null {
    const path = validateVfsPath(rawPath);
    const overlayContent = this.overlay.get(path);
    if (overlayContent !== undefined) {
      return {
        path,
        content: overlayContent,
        readonly: true,
        mtimeSeq: 0,
      };
    }

    const playerRecord = this.player.get(path);
    if (playerRecord !== undefined) {
      return {
        path: playerRecord.path,
        content: playerRecord.content,
        readonly: false,
        mtimeSeq: playerRecord.mtimeSeq,
      };
    }

    return null;
  }

  exists(rawPath: string): boolean {
    return this.read(rawPath) !== null;
  }

  write(rawPath: string, content: string): VfsFileEntry {
    const path = validateVfsPath(rawPath);
    if (this.overlay.has(path)) {
      throw new VfsError('READONLY_FILE', `Cannot modify read-only overlay file: "${path}"`);
    }

    const mtimeSeq = this.nextMtimeSeq++;
    const record: PlayerFileRecord = { path, content, mtimeSeq };
    this.player.set(path, record);

    return {
      path,
      content,
      readonly: false,
      mtimeSeq,
    };
  }

  seedIfAbsent(rawPath: string, content: string): boolean {
    const path = validateVfsPath(rawPath);
    if (this.overlay.has(path) || this.player.has(path)) {
      return false;
    }
    this.write(path, content);
    return true;
  }

  list(prefix?: string): VfsFileEntry[] {
    const entries: VfsFileEntry[] = [];

    for (const record of this.player.values()) {
      if (!prefix || record.path.startsWith(prefix)) {
        entries.push({
          path: record.path,
          content: record.content,
          readonly: false,
          mtimeSeq: record.mtimeSeq,
        });
      }
    }

    for (const [path, content] of this.overlay.entries()) {
      if (!prefix || path.startsWith(prefix)) {
        entries.push({
          path,
          content,
          readonly: true,
          mtimeSeq: 0,
        });
      }
    }

    entries.sort((a, b) => a.path.localeCompare(b.path));
    return entries;
  }

  getPlayerFiles(): PlayerFileRecord[] {
    return Array.from(this.player.values())
      .map((r) => ({ ...r }))
      .sort((a, b) => a.path.localeCompare(b.path));
  }
}
