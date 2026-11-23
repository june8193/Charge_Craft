import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { resolveToolchainPaths, ToolchainNotFoundError } from '../../src/main/CompilerToolchain';

describe('CompilerToolchain resolution', () => {
  const tempDirs: string[] = [];

  function makeFakeBinDir(name: string): string {
    const dir = mkdtempSync(join(tmpdir(), `cc-tc-${name}-`));
    tempDirs.push(dir);
    const binDir = join(dir, 'bin');
    mkdirSync(binDir, { recursive: true });
    const ext = process.platform === 'win32' ? '.exe' : '';
    writeFileSync(join(binDir, `clang${ext}`), '');
    writeFileSync(join(binDir, `ld.lld${ext}`), '');
    return binDir;
  }

  afterEach(() => {
    for (const d of tempDirs.splice(0)) {
      rmSync(d, { recursive: true, force: true });
    }
  });

  it('prefers CHARGECRAFT_LLVM_BIN over sidecar and PATH', () => {
    const envBin = makeFakeBinDir('env');
    const sidecarBin = makeFakeBinDir('sidecar');

    const resolved = resolveToolchainPaths({
      env: { CHARGECRAFT_LLVM_BIN: envBin },
      sidecarDirs: [sidecarBin],
      pathFallback: false,
    });

    expect(resolved.source).toBe('env');
    expect(resolved.clangPath.startsWith(envBin)).toBe(true);
    expect(resolved.lldPath.startsWith(envBin)).toBe(true);
  });

  it('falls back to local/bundled sidecar when CHARGECRAFT_LLVM_BIN is unset', () => {
    const sidecarBin = makeFakeBinDir('sidecar');

    const resolved = resolveToolchainPaths({
      env: {},
      sidecarDirs: [sidecarBin],
      pathFallback: false,
    });

    expect(resolved.source).toBe('sidecar');
    expect(resolved.clangPath.startsWith(sidecarBin)).toBe(true);
  });

  it('throws ToolchainNotFoundError when no toolchain is available', () => {
    expect(() =>
      resolveToolchainPaths({
        env: {},
        sidecarDirs: [join(tmpdir(), 'nonexistent-cc-sidecar')],
        pathFallback: false,
      }),
    ).toThrow(ToolchainNotFoundError);
  });
});
