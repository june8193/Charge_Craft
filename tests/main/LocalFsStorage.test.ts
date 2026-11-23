import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtemp, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalFsStorage } from '../../src/main/LocalFsStorage';

describe('LocalFsStorage', () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'charge-craft-storage-'));
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it('writes and reads files atomically inside isolated root directory', async () => {
    const storage = new LocalFsStorage(tempDir);

    expect(await storage.readText('workspace.json')).toBeNull();

    await storage.writeTextAtomic('workspace.json', '{"schemaVersion":1}');
    expect(await storage.readText('workspace.json')).toBe('{"schemaVersion":1}');

    await storage.writeTextAtomic('workspace.json', '{"schemaVersion":1,"v":2}');
    expect(await storage.readText('workspace.json')).toBe('{"schemaVersion":1,"v":2}');

    const files = await readdir(tempDir);
    expect(files).toEqual(['workspace.json']);
  });

  it('rejects path traversal outside storage root', async () => {
    const storage = new LocalFsStorage(tempDir);

    await expect(storage.readText('../escape.json')).rejects.toThrow();
    await expect(storage.writeTextAtomic('../escape.json', 'bad')).rejects.toThrow();
    await expect(storage.writeTextAtomic('/abs.json', 'bad')).rejects.toThrow();
  });
});
