import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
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

describe('NativeCompilerToolchain parallel compileSteps', () => {
  const tempDirs: string[] = [];

  function makeFakeBinDir(name: string): string {
    const dir = mkdtempSync(join(tmpdir(), `cc-par-${name}-`));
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

  function createConcurrencyTrackingToolchain(
    binName: string,
    maxConcurrency?: number,
  ) {
    const sidecarBin = makeFakeBinDir(binName);
    let inFlight = 0;
    let maxInFlight = 0;
    const executedArgs: string[][] = [];

    const toolchain = new NativeCompilerToolchain({
      env: {},
      sidecarDirs: [sidecarBin],
      pathFallback: false,
      ...(maxConcurrency !== undefined ? { maxConcurrency } : {}),
      execRunner: async (_executable, args, cwd) => {
        executedArgs.push([...args]);
        if (args.includes('-c') || args.includes('-E')) {
          inFlight++;
          maxInFlight = Math.max(maxInFlight, inFlight);
          await new Promise((r) => setTimeout(r, 25));
          inFlight--;
        }
        const outIdx = args.indexOf('-o');
        if (outIdx !== -1 && args[outIdx + 1]) {
          const outPath = join(cwd, args[outIdx + 1]);
          mkdirSync(dirname(outPath), { recursive: true });
          const label = args.includes('-E')
            ? `pp:${args[args.indexOf('-E') + 1]}`
            : `bin:${args[outIdx + 1]}`;
          writeFileSync(outPath, label, 'utf8');
        }
        return { exitCode: 0, stdout: '', stderr: '' };
      },
    });

    return {
      toolchain,
      getMaxInFlight: () => maxInFlight,
      getExecutedArgs: () => executedArgs,
    };
  }

  function makeSyntheticPlan(count: number, withPreprocess: boolean) {
    const files: Record<string, string> = { 'system/linker.ld': 'SECTIONS {}' };
    const compileSteps = Array.from({ length: count }, (_, i) => {
      const sourcePath = `src/mod${i}.c`;
      files[sourcePath] = `int fn${i}(void) { return ${i}; }\n`;
      return {
        sourcePath,
        objectPath: `build/src/mod${i}.o`,
        ...(withPreprocess ? { preprocessedPath: `build/src/mod${i}.i` } : {}),
        compileArgs: ['-Wall'],
        collectObject: true,
      };
    });
    return {
      files,
      compileSteps,
      linkStep: {
        linkerScriptPath: 'system/linker.ld',
        objectPaths: compileSteps.map((s) => s.objectPath),
        outputElfPath: 'build/firmware.elf',
        linkBuiltinsRuntime: false,
      },
    };
  }

  it('executes independent compileSteps in parallel bounded by maxConcurrency and collects all artifacts', async () => {
    const { toolchain, getMaxInFlight, getExecutedArgs } =
      createConcurrencyTrackingToolchain('bounded', 2);
    const plan = makeSyntheticPlan(5, true);

    const output = await toolchain.executePlan(plan);

    expect(output.ok).toBe(true);
    expect(getMaxInFlight()).toBe(2);
    expect(Object.keys(output.preprocessedByFile ?? {})).toEqual(
      plan.compileSteps.map((s) => s.sourcePath),
    );
    expect(Object.keys(output.objectsByPath ?? {})).toEqual(
      plan.compileSteps.map((s) => s.objectPath),
    );
    expect(output.elfBytes?.byteLength).toBeGreaterThan(0);
    expect(getExecutedArgs().some((a) => a.includes('-T'))).toBe(true);
  });

  it('uses a bounded default concurrency (2..4) when maxConcurrency is omitted', async () => {
    const { toolchain, getMaxInFlight } = createConcurrencyTrackingToolchain('default-conc');
    const plan = makeSyntheticPlan(6, false);

    const output = await toolchain.executePlan(plan);

    expect(output.ok).toBe(true);
    expect(getMaxInFlight()).toBeGreaterThanOrEqual(2);
    expect(getMaxInFlight()).toBeLessThanOrEqual(4);
  });

  it('returns deterministic failedStage and rawLog in plan order, stops queued steps, and cleans workDir after in-flight steps finish', async () => {
    const sidecarBin = makeFakeBinDir('det-fail');
    const startedSources: string[] = [];
    let observedWorkDir = '';
    let workDirExistedAtEndOfStep0 = false;

    const toolchain = new NativeCompilerToolchain({
      env: {},
      sidecarDirs: [sidecarBin],
      pathFallback: false,
      maxConcurrency: 2,
      execRunner: async (_executable, args, cwd) => {
        observedWorkDir = cwd;
        const isPreprocess = args.includes('-E');
        const srcArg = isPreprocess
          ? args[args.indexOf('-E') + 1]
          : args[args.indexOf('-c') + 1];
        if (srcArg) startedSources.push(`${isPreprocess ? 'E' : 'c'}:${srcArg}`);

        if (srcArg === 'src/s0.c' && isPreprocess) {
          // Step 0 takes longer and fails in preprocess AFTER step 1 has already failed in compile
          await new Promise((r) => setTimeout(r, 50));
          workDirExistedAtEndOfStep0 = existsSync(cwd);
          return { exitCode: 1, stdout: '', stderr: 's0 preprocess error' };
        }
        if (srcArg === 'src/s1.c' && isPreprocess) {
          const outPath = join(cwd, args[args.indexOf('-o') + 1]);
          mkdirSync(dirname(outPath), { recursive: true });
          writeFileSync(outPath, 'pp1', 'utf8');
          return { exitCode: 0, stdout: '', stderr: 's1 preprocess warning' };
        }
        if (srcArg === 'src/s1.c' && !isPreprocess) {
          return { exitCode: 1, stdout: '', stderr: 's1 compile error' };
        }
        return { exitCode: 0, stdout: '', stderr: '' };
      },
    });

    const files: Record<string, string> = { 'system/linker.ld': 'SECTIONS {}' };
    const compileSteps = Array.from({ length: 5 }, (_, i) => {
      const sourcePath = `src/s${i}.c`;
      files[sourcePath] = `int s${i}(void) { return ${i}; }\n`;
      return {
        sourcePath,
        objectPath: `build/src/s${i}.o`,
        preprocessedPath: `build/src/s${i}.i`,
        compileArgs: ['-Wall'],
      };
    });

    const output = await toolchain.executePlan({
      files,
      compileSteps,
      linkStep: {
        linkerScriptPath: 'system/linker.ld',
        objectPaths: compileSteps.map((s) => s.objectPath),
        outputElfPath: 'build/firmware.elf',
        linkBuiltinsRuntime: false,
      },
    });

    expect(output.ok).toBe(false);
    expect(output.failedStage).toBe('preprocess');
    expect(output.rawLog).toBe('s0 preprocess error');
    expect(workDirExistedAtEndOfStep0).toBe(true);
    expect(existsSync(observedWorkDir)).toBe(false);
    expect(startedSources.some((s) => s.includes('src/s2.c'))).toBe(false);
    expect(startedSources.some((s) => s.includes('src/s3.c'))).toBe(false);
    expect(startedSources.some((s) => s.includes('src/s4.c'))).toBe(false);
  });

  it('validates all compileSteps and linkStep VFS paths before executing any parallel compile command', async () => {
    const sidecarBin = makeFakeBinDir('vfs-upfront');
    let execCount = 0;

    const toolchain = new NativeCompilerToolchain({
      env: {},
      sidecarDirs: [sidecarBin],
      pathFallback: false,
      execRunner: async () => {
        execCount++;
        return { exitCode: 0, stdout: '', stderr: '' };
      },
    });

    await expect(
      toolchain.executePlan({
        files: {
          'system/linker.ld': 'SECTIONS {}',
          'src/a.c': 'int a(void) { return 1; }\n',
          'src/b.c': 'int b(void) { return 2; }\n',
        },
        compileSteps: [
          { sourcePath: 'src/a.c', objectPath: 'build/src/a.o', compileArgs: [] },
          { sourcePath: 'src/b.c', objectPath: '../escape.o', compileArgs: [] },
        ],
        linkStep: {
          linkerScriptPath: 'system/linker.ld',
          objectPaths: ['build/src/a.o'],
          outputElfPath: 'build/firmware.elf',
          linkBuiltinsRuntime: false,
        },
      }),
    ).rejects.toThrow(/Invalid VFS path/);

    expect(execCount).toBe(0);
  });

  it('compiles a multi-file C project with real sidecar clang/ld.lld and reports compile/link failures cleanly', async () => {
    const toolchain = new NativeCompilerToolchain({
      env: {},
      pathFallback: false,
      maxConcurrency: 3,
    });
    const overlay = getSystemOverlayFilesForStage('3-1');
    const baseFiles: Record<string, string> = {
      ...overlay,
      'include/mods.h': 'int mod1(void);\nint mod2(void);\nint mod3(void);\nint mod4(void);\n',
      'src/mod1.c': 'int mod1(void) { return 1; }\n',
      'src/mod2.c': 'int mod2(void) { return 2; }\n',
      'src/mod3.c': 'int mod3(void) { return 3; }\n',
      'src/mod4.c': 'int mod4(void) { return 4; }\n',
      'src/main.c':
        '#include "mods.h"\nint main(void) { return mod1() + mod2() + mod3() + mod4(); }\n',
    };
    const baseRequest = {
      files: baseFiles,
      entrySourcePath: 'src/main.c',
      sourcePaths: ['src/main.c', 'src/mod1.c', 'src/mod2.c', 'src/mod3.c', 'src/mod4.c'],
      crt0Path: 'system/crt0.s',
      linkerScriptPath: 'system/linker.ld',
      includeDir: 'system/include',
      includeDirs: ['include'],
      targetFlags: [
        '--target=riscv32-unknown-elf',
        '-march=rv32im',
        '-mabi=ilp32',
        '-ffreestanding',
        '-nostdlib',
      ],
      extraFlags: ['-O0'],
    };

    const okResult = await toolchain.runBuildPipeline(baseRequest);
    expect(okResult.ok).toBe(true);
    expect(Object.keys(okResult.preprocessedByFile ?? {}).sort()).toEqual([
      'src/main.c',
      'src/mod1.c',
      'src/mod2.c',
      'src/mod3.c',
      'src/mod4.c',
    ]);
    expect(Object.keys(okResult.objectsByPath ?? {}).sort()).toEqual([
      'build/src/main.o',
      'build/src/mod1.o',
      'build/src/mod2.o',
      'build/src/mod3.o',
      'build/src/mod4.o',
    ]);
    expect(okResult.elfBytes?.byteLength).toBeGreaterThan(0);

    // Verify real compile failure in one of multiple parallel files reports deterministic failedStage and rawLog
    const compileFailResult = await toolchain.runBuildPipeline({
      ...baseRequest,
      files: {
        ...baseFiles,
        'src/mod3.c': 'int mod3(void) { return undefined_sym; }\n',
      },
    });
    expect(compileFailResult.ok).toBe(false);
    expect(compileFailResult.failedStage).toBe('compile');
    expect(compileFailResult.rawLog).toContain('undefined_sym');

    // Verify real link failure reports deterministic failedStage and rawLog
    const linkFailResult = await toolchain.runBuildPipeline({
      ...baseRequest,
      files: {
        ...baseFiles,
        'src/mod4.c': 'int other_fn(void) { return 4; }\n',
      },
    });
    expect(linkFailResult.ok).toBe(false);
    expect(linkFailResult.failedStage).toBe('link');
    expect(linkFailResult.rawLog).toContain('mod4');
  });
});
