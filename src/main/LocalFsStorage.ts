import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import type { StorageBackend } from '../core/persistence/WorkspacePersistence';
import { validateVfsPath } from '../core/vfs/WorkspaceVfs';

/**
 * Atomic local filesystem storage adapter for Electron Main Process.
 * Writes to a temporary file in the same directory and renames atomically.
 */
export class LocalFsStorage implements StorageBackend {
  private readonly rootDir: string;

  constructor(rootDir: string) {
    this.rootDir = resolve(rootDir);
  }

  private resolveSafePath(key: string): string {
    const normalized = validateVfsPath(key);
    const target = resolve(this.rootDir, normalized);
    if (target !== this.rootDir && !target.startsWith(this.rootDir + sep)) {
      throw new Error(`Path escapes storage root: "${key}"`);
    }
    return target;
  }

  async readText(key: string): Promise<string | null> {
    const filePath = this.resolveSafePath(key);
    try {
      return await readFile(filePath, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return null;
      }
      throw error;
    }
  }

  async writeTextAtomic(key: string, content: string): Promise<void> {
    const filePath = this.resolveSafePath(key);
    const dir = dirname(filePath);
    await mkdir(dir, { recursive: true });

    const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(tempPath, content, 'utf8');
    await rename(tempPath, filePath);
  }
}
