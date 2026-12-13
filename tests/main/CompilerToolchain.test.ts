import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  buildToolchainExecEnv,
  buildToolchainExecOptions,
  getDefaultSidecarDirs,
  NativeCompilerToolchain,
  resolveToolchainPaths,
  ToolchainNotFoundError,
} from '../../src/main/CompilerToolchain';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import { getSystemOverlayFilesForStage } from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';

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

  it('prioritizes packaged resourcesPath/toolchain/bin over dev .toolchain/llvm/bin', () => {
    const fakeResources = mkdtempSync(join(tmpdir(), 'cc-res-'));
    tempDirs.push(fakeResources);
    const packagedBin = join(fakeResources, 'toolchain', 'bin');
    mkdirSync(packagedBin, { recursive: true });
    const ext = process.platform === 'win32' ? '.exe' : '';
    writeFileSync(join(packagedBin, `clang${ext}`), '');
    writeFileSync(join(packagedBin, `ld.lld${ext}`), '');

    const dirs = getDefaultSidecarDirs(fakeResources);
    expect(dirs[0]).toBe(packagedBin);

    const resolved = resolveToolchainPaths({
      env: {},
      resourcesPath: fakeResources,
      pathFallback: false,
    });
    expect(resolved.source).toBe('sidecar');
    expect(resolved.clangPath).toBe(join(packagedBin, `clang${ext}`));
    expect(resolved.lldPath).toBe(join(packagedBin, `ld.lld${ext}`));
  });

  it('prepends bundled sidecar lib/ to LD_LIBRARY_PATH on linux when lib/ exists', () => {
    const root = mkdtempSync(join(tmpdir(), 'cc-linux-tc-'));
    tempDirs.push(root);
    const binDir = join(root, 'bin');
    const libDir = join(root, 'lib');
    mkdirSync(binDir, { recursive: true });
    mkdirSync(libDir, { recursive: true });
    const clangPath = join(binDir, 'clang');
    writeFileSync(clangPath, '');

    const env = buildToolchainExecEnv(
      clangPath,
      { LD_LIBRARY_PATH: '/usr/local/lib' },
      'linux',
    );
    expect(env.LD_LIBRARY_PATH).toBe(`${libDir}:/usr/local/lib`);
  });

  it('configures package.json extraResources for minimal clang/ld.lld on win and linux', () => {
    const pkg = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8')) as {
      build: {
        extraResources: Array<{ from: string; to: string; filter?: string[] }>;
        win?: { target: unknown };
        linux?: { target: unknown };
      };
    };
    const tcResource = pkg.build.extraResources.find((r) => r.to === 'toolchain');
    expect(tcResource).toBeDefined();
    expect(tcResource?.from).toBe('.toolchain/llvm');
    expect(tcResource?.filter).toEqual(
      expect.arrayContaining([
        'bin/clang',
        'bin/clang.exe',
        'bin/ld.lld',
        'bin/ld.lld.exe',
        'lib/lib*.so*',
        'lib/rv32im/ilp32/libclang_rt.builtins.a',
      ]),
    );
    expect(tcResource?.filter).not.toContain('bin/clang++');
    expect(tcResource?.filter).not.toContain('bin/clang++.exe');
    expect(pkg.build.win).toBeDefined();
    expect(pkg.build.linux).toBeDefined();
  });

  it('resolves pure RV32IM ilp32 soft-float builtins archive alongside the toolchain when present', () => {
    const root = mkdtempSync(join(tmpdir(), 'cc-builtins-'));
    tempDirs.push(root);
    const binDir = join(root, 'bin');
    const builtinsDir = join(root, 'lib', 'rv32im', 'ilp32');
    mkdirSync(binDir, { recursive: true });
    mkdirSync(builtinsDir, { recursive: true });
    const ext = process.platform === 'win32' ? '.exe' : '';
    writeFileSync(join(binDir, `clang${ext}`), '');
    writeFileSync(join(binDir, `ld.lld${ext}`), '');
    const builtinsPath = join(builtinsDir, 'libclang_rt.builtins.a');
    writeFileSync(builtinsPath, '!<arch>\n');

    const resolved = resolveToolchainPaths({
      env: {},
      sidecarDirs: [binDir],
      pathFallback: false,
    });

    expect(resolved.builtinsRuntimePath).toBe(builtinsPath);
  });

  it('sets windowsHide: true and shell: false in buildToolchainExecOptions', () => {
    const root = mkdtempSync(join(tmpdir(), 'cc-exec-opts-'));
    tempDirs.push(root);
    const binDir = join(root, 'bin');
    mkdirSync(binDir, { recursive: true });
    const clangPath = join(binDir, process.platform === 'win32' ? 'clang.exe' : 'clang');
    writeFileSync(clangPath, '');

    const opts = buildToolchainExecOptions(clangPath, root);
    expect(opts.cwd).toBe(root);
    expect(opts.shell).toBe(false);
    expect(opts.windowsHide).toBe(true);
    expect(opts.encoding).toBe('utf8');
    expect(opts.maxBuffer).toBe(16 * 1024 * 1024);
    expect(opts.env).toBeDefined();
  });

  it('ships a pure 32-bit RV32IM (no RV32C) soft-float builtins archive in the sidecar', () => {
    const resolved = resolveToolchainPaths({
      env: {},
      pathFallback: false,
    });
    expect(resolved.builtinsRuntimePath).toBeDefined();
    expect(existsSync(resolved.builtinsRuntimePath!)).toBe(true);

    const archive = readFileSync(resolved.builtinsRuntimePath!);
    expect(archive.subarray(0, 8).toString('ascii')).toBe('!<arch>\n');

    // Verify every ELF object member's .text section contains only 32-bit instructions (no RV32C).
    let offset = 8;
    let elfMemberCount = 0;
    while (offset + 60 <= archive.length) {
      const header = archive.subarray(offset, offset + 60);
      const name = header.subarray(0, 16).toString('ascii').trim();
      const size = Number.parseInt(header.subarray(48, 58).toString('ascii').trim(), 10);
      const dataStart = offset + 60;
      const dataEnd = dataStart + size;
      if (name !== '/' && name !== '//' && size >= 52 && archive.readUInt32BE(dataStart) === 0x7f454c46) {
        elfMemberCount++;
        const obj = archive.subarray(dataStart, dataEnd);
        const eShoff = obj.readUInt32LE(32);
        const eShentsize = obj.readUInt16LE(46);
        const eShnum = obj.readUInt16LE(48);
        const eShstrndx = obj.readUInt16LE(50);
        const shstrHdr = eShoff + eShstrndx * eShentsize;
        const shstrOff = obj.readUInt32LE(shstrHdr + 16);
        for (let i = 0; i < eShnum; i++) {
          const sh = eShoff + i * eShentsize;
          const shNameOff = obj.readUInt32LE(sh);
          const shType = obj.readUInt32LE(sh + 4);
          const shFlags = obj.readUInt32LE(sh + 8);
          const shOffset = obj.readUInt32LE(sh + 16);
          const shSize = obj.readUInt32LE(sh + 20);
          let end = shstrOff + shNameOff;
          while (end < obj.length && obj[end] !== 0) end++;
          const secName = obj.subarray(shstrOff + shNameOff, end).toString('ascii');
          // SHT_PROGBITS (1) + SHF_EXECINSTR (4)
          if (shType === 1 && (shFlags & 4) !== 0 && secName.startsWith('.text')) {
            expect(shSize % 4).toBe(0);
            for (let p = 0; p < shSize; p += 4) {
              const insn = obj.readUInt32LE(shOffset + p);
              expect(insn & 0x3).toBe(0x3);
            }
          }
        }
      }
      offset = dataEnd + (size % 2);
    }
    expect(elfMemberCount).toBeGreaterThanOrEqual(10);
  });

  it('compiles a minimal RV32IM ELF from the sidecar (and packaged output when present)', async () => {
    const packagedBin = resolve(process.cwd(), 'release', 'win-unpacked', 'resources', 'toolchain', 'bin');
    const sidecarDirs = existsSync(packagedBin) ? [packagedBin] : undefined;
    const toolchain = new NativeCompilerToolchain({
      env: {},
      sidecarDirs,
      pathFallback: false,
    });
    const engine = new BuildEngine(toolchain);
    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('1-1'),
      playerFiles: [
        { path: 'src/main.c', content: 'int main(void) { return 0; }\n', mtimeSeq: 1 },
      ],
    });
    const result = await engine.build(vfs);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.elf.segments.length).toBeGreaterThan(0);
    }
  });
});
