import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import {
  compareStorageKeys,
  normalizeStoragePrefix,
  type StorageBackend,
} from '../core/persistence/WorkspacePersistence';
import { validateVfsPath } from '../core/vfs/WorkspaceVfs';

let atomicTempCounter = 0;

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

  private async writeBufferAtomic(filePath: string, content: string | Buffer): Promise<void> {
    const dir = dirname(filePath);
    await mkdir(dir, { recursive: true });

    atomicTempCounter += 1;
    const tempPath = `${filePath}.${process.pid}.${Date.now()}.${atomicTempCounter}.tmp`;
    try {
      await writeFile(tempPath, content);
      await rename(tempPath, filePath);
    } catch (error) {
      await rm(tempPath, { force: true }).catch(() => {});
      throw error;
    }
  }

  private async collectFilesRecursive(dirPath: string, keyPrefix: string, out: string[]): Promise<void> {
    let entries;
    try {
      entries = await readdir(dirPath, { withFileTypes: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return;
      }
      throw error;
    }

    for (const entry of entries) {
      if (entry.name.endsWith('.tmp')) {
        continue;
      }
      const nextKey = keyPrefix ? `${keyPrefix}/${entry.name}` : entry.name;
      const fullPath = join(dirPath, entry.name);
      if (entry.isDirectory()) {
        await this.collectFilesRecursive(fullPath, nextKey, out);
      } else if (entry.isFile()) {
        out.push(nextKey);
      }
    }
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
    await this.writeBufferAtomic(filePath, Buffer.from(content, 'utf8'));
  }

  async listKeys(prefix?: string): Promise<string[]> {
    const out: string[] = [];
    if (prefix === undefined || prefix === '') {
      await this.collectFilesRecursive(this.rootDir, '', out);
      return out.sort(compareStorageKeys);
    }

    const norm = normalizeStoragePrefix(prefix);
    const targetPath = this.resolveSafePath(norm);
    try {
      const info = await stat(targetPath);
      if (info.isFile()) {
        return [norm];
      }
      if (info.isDirectory()) {
        await this.collectFilesRecursive(targetPath, norm, out);
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return [];
      }
      throw error;
    }
    return out.sort(compareStorageKeys);
  }

  async deleteKey(key: string): Promise<void> {
    const filePath = this.resolveSafePath(key);
    await rm(filePath, { force: true });
  }

  async deleteTree(prefix: string): Promise<void> {
    const norm = normalizeStoragePrefix(prefix);
    const targetPath = this.resolveSafePath(norm);
    await rm(targetPath, { recursive: true, force: true });
  }

  async copyTree(srcPrefix: string, destPrefix: string): Promise<void> {
    const src = normalizeStoragePrefix(srcPrefix);
    const dest = normalizeStoragePrefix(destPrefix);
    const keys = await this.listKeys(src);
    for (const key of keys) {
      const srcPath = this.resolveSafePath(key);
      const targetKey = key === src ? dest : `${dest}/${key.slice(src.length + 1)}`;
      const destPath = this.resolveSafePath(targetKey);
      const buf = await readFile(srcPath);
      await this.writeBufferAtomic(destPath, buf);
    }
  }
}
