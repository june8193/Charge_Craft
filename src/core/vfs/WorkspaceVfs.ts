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

export type VfsErrorCode = 'INVALID_PATH' | 'READONLY_FILE' | 'NOT_FOUND' | 'FILE_EXISTS';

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

  rename(oldRawPath: string, newRawPath: string): VfsFileEntry {
    const oldPath = validateVfsPath(oldRawPath);
    const newPath = validateVfsPath(newRawPath);

    if (this.overlay.has(oldPath) || this.overlay.has(newPath)) {
      throw new VfsError('READONLY_FILE', `Cannot rename read-only overlay file: "${oldPath}"`);
    }

    const existing = this.player.get(oldPath);
    if (!existing) {
      throw new VfsError('NOT_FOUND', `Source file not found: "${oldPath}"`);
    }

    if (oldPath === newPath) {
      return {
        path: existing.path,
        content: existing.content,
        readonly: false,
        mtimeSeq: existing.mtimeSeq,
      };
    }

    if (this.player.has(newPath)) {
      throw new VfsError('FILE_EXISTS', `Destination file already exists: "${newPath}"`);
    }

    const mtimeSeq = this.nextMtimeSeq++;
    const nextRecord: PlayerFileRecord = {
      path: newPath,
      content: existing.content,
      mtimeSeq,
    };
    this.player.delete(oldPath);
    this.player.set(newPath, nextRecord);

    return {
      path: nextRecord.path,
      content: nextRecord.content,
      readonly: false,
      mtimeSeq,
    };
  }

  delete(rawPath: string): boolean {
    const path = validateVfsPath(rawPath);
    if (this.overlay.has(path)) {
      throw new VfsError('READONLY_FILE', `Cannot delete read-only overlay file: "${path}"`);
    }
    return this.player.delete(path);
  }

  list(): VfsFileEntry[] {
    const entries: VfsFileEntry[] = [];

    for (const record of this.player.values()) {
      entries.push({
        path: record.path,
        content: record.content,
        readonly: false,
        mtimeSeq: record.mtimeSeq,
      });
    }

    for (const [path, content] of this.overlay.entries()) {
      entries.push({
        path,
        content,
        readonly: true,
        mtimeSeq: 0,
      });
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
