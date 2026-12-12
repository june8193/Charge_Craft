import { validateVfsPath } from '../vfs/WorkspaceVfs';

/**
 * Storage port for persistent workspace and multi-save directory operations.
 * Implementations must enforce path traversal protection and atomic writes.
 */
export interface StorageBackend {
  readText(key: string): Promise<string | null>;
  writeTextAtomic(key: string, content: string): Promise<void>;
  listKeys(prefix?: string): Promise<string[]>;
  deleteKey(key: string): Promise<void>;
  deleteTree(prefix: string): Promise<void>;
  copyTree(srcPrefix: string, destPrefix: string): Promise<void>;
}

/**
 * Normalizes a storage directory prefix and validates it against VFS path traversal rules.
 */
export function normalizeStoragePrefix(prefix: string): string {
  const trimmed = prefix.length > 1 && prefix.endsWith('/') ? prefix.slice(0, -1) : prefix;
  return validateVfsPath(trimmed);
}

/**
 * Deterministic lexicographical key comparator for storage key listings.
 */
export function compareStorageKeys(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * In-memory StorageBackend adapter for unit tests and isolated headless sessions.
 */
export class InMemoryStorage implements StorageBackend {
  private readonly store = new Map<string, string>();

  async readText(key: string): Promise<string | null> {
    const normalized = validateVfsPath(key);
    return this.store.get(normalized) ?? null;
  }

  async writeTextAtomic(key: string, content: string): Promise<void> {
    const normalized = validateVfsPath(key);
    this.store.set(normalized, content);
  }

  async listKeys(prefix?: string): Promise<string[]> {
    if (prefix === undefined || prefix === '') {
      return [...this.store.keys()].sort(compareStorageKeys);
    }
    const norm = normalizeStoragePrefix(prefix);
    return [...this.store.keys()]
      .filter((k) => k === norm || k.startsWith(`${norm}/`))
      .sort(compareStorageKeys);
  }

  async deleteKey(key: string): Promise<void> {
    const normalized = validateVfsPath(key);
    this.store.delete(normalized);
  }

  async deleteTree(prefix: string): Promise<void> {
    const norm = normalizeStoragePrefix(prefix);
    for (const key of [...this.store.keys()]) {
      if (key === norm || key.startsWith(`${norm}/`)) {
        this.store.delete(key);
      }
    }
  }

  async copyTree(srcPrefix: string, destPrefix: string): Promise<void> {
    const src = normalizeStoragePrefix(srcPrefix);
    const dest = normalizeStoragePrefix(destPrefix);
    const keys = await this.listKeys(src);
    for (const key of keys) {
      const content = this.store.get(key);
      if (content === undefined) {
        continue;
      }
      const targetKey = key === src ? dest : `${dest}/${key.slice(src.length + 1)}`;
      this.store.set(targetKey, content);
    }
  }
}
