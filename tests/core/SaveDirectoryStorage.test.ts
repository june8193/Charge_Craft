import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  InMemoryStorage,
  type StorageBackend,
} from '../../src/core/persistence/WorkspacePersistence';
import { LocalFsStorage } from '../../src/main/LocalFsStorage';

function runStorageContractTests(
  name: string,
  createStorage: () => Promise<{ storage: StorageBackend; cleanup?: () => Promise<void> }>,
) {
  describe(`StorageBackend directory contract (${name})`, () => {
    const cleanups: Array<() => Promise<void>> = [];

    afterEach(async () => {
      while (cleanups.length > 0) {
        const fn = cleanups.pop()!;
        await fn();
      }
    });

    async function setup(): Promise<StorageBackend> {
      const { storage, cleanup } = await createStorage();
      if (cleanup) {
        cleanups.push(cleanup);
      }
      return storage;
    }

    it('lists keys deterministically and respects prefix boundaries', async () => {
      const storage = await setup();
      await storage.writeTextAtomic('saves/s1/save.json', '{}');
      await storage.writeTextAtomic('saves/s1/files/src/main.c', 'int main() {}');
      await storage.writeTextAtomic('saves/s2/save.json', '{}');
      await storage.writeTextAtomic('saves_other/x.txt', 'other');
      await storage.writeTextAtomic('backups/b1/workspace.json', '{}');

      expect(await storage.listKeys()).toEqual([
        'backups/b1/workspace.json',
        'saves/s1/files/src/main.c',
        'saves/s1/save.json',
        'saves/s2/save.json',
        'saves_other/x.txt',
      ]);

      expect(await storage.listKeys('saves')).toEqual([
        'saves/s1/files/src/main.c',
        'saves/s1/save.json',
        'saves/s2/save.json',
      ]);

      expect(await storage.listKeys('saves/s1/files')).toEqual([
        'saves/s1/files/src/main.c',
      ]);

      expect(await storage.listKeys('nonexistent')).toEqual([]);
    });

    it('deletes a single key idempotently without affecting siblings', async () => {
      const storage = await setup();
      await storage.writeTextAtomic('saves/s1/files/a.c', 'a');
      await storage.writeTextAtomic('saves/s1/files/b.c', 'b');

      await storage.deleteKey('saves/s1/files/a.c');
      await storage.deleteKey('saves/s1/files/missing.c');

      expect(await storage.readText('saves/s1/files/a.c')).toBeNull();
      expect(await storage.readText('saves/s1/files/b.c')).toBe('b');
    });

    it('deletes an entire directory tree recursively without affecting sibling prefixes', async () => {
      const storage = await setup();
      await storage.writeTextAtomic('saves/s1/save.json', '{}');
      await storage.writeTextAtomic('saves/s1/files/src/main.c', 'main');
      await storage.writeTextAtomic('saves/s10/save.json', '{}');

      await storage.deleteTree('saves/s1');
      await storage.deleteTree('saves/does-not-exist');

      expect(await storage.listKeys('saves/s1')).toEqual([]);
      expect(await storage.readText('saves/s10/save.json')).toBe('{}');
    });

    it('copies a directory tree or single file recursively', async () => {
      const storage = await setup();
      await storage.writeTextAtomic('saves/s1/save.json', '{"id":"s1"}');
      await storage.writeTextAtomic('saves/s1/files/src/main.c', 'int main() {}');
      await storage.writeTextAtomic('workspace.json', '{"schemaVersion":1}');

      await storage.copyTree('saves/s1', 'saves/s2');
      await storage.copyTree('workspace.json', 'backups/b1/workspace.json');

      expect(await storage.readText('saves/s2/save.json')).toBe('{"id":"s1"}');
      expect(await storage.readText('saves/s2/files/src/main.c')).toBe('int main() {}');
      expect(await storage.readText('backups/b1/workspace.json')).toBe('{"schemaVersion":1}');
      // Original remains intact
      expect(await storage.readText('saves/s1/save.json')).toBe('{"id":"s1"}');
    });

    it('rejects path traversal and invalid paths across all operations', async () => {
      const storage = await setup();
      const badPaths = ['../secret.txt', 'saves/../../etc/passwd', '/abs/path', 'a\\b.txt', 'C:drive'];

      for (const bad of badPaths) {
        await expect(storage.readText(bad)).rejects.toThrow();
        await expect(storage.writeTextAtomic(bad, 'x')).rejects.toThrow();
        await expect(storage.listKeys(bad)).rejects.toThrow();
        await expect(storage.deleteKey(bad)).rejects.toThrow();
        await expect(storage.deleteTree(bad)).rejects.toThrow();
        await expect(storage.copyTree(bad, 'backups/b1')).rejects.toThrow();
        await expect(storage.copyTree('saves/s1', bad)).rejects.toThrow();
      }
      await expect(storage.deleteTree('')).rejects.toThrow();
    });
  });
}

runStorageContractTests('InMemoryStorage', async () => ({
  storage: new InMemoryStorage(),
}));

runStorageContractTests('LocalFsStorage', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'chargecraft-storage-'));
  return {
    storage: new LocalFsStorage(dir),
    cleanup: async () => {
      await rm(dir, { recursive: true, force: true });
    },
  };
});
