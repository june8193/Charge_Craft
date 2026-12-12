import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import {
  sourceToObjectPath,
  sourceToPreprocessedPath,
} from '../core/build/BuildConfig';
import type {
  ToolchainBuildOutput,
  ToolchainCompileRequest,
  ToolchainRunner,
  ToolchainVerifyRequest,
} from '../core/build/BuildEngine';
import { validateVfsPath } from '../core/vfs/WorkspaceVfs';

export class ToolchainNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ToolchainNotFoundError';
  }
}

export interface ResolvedToolchainPaths {
  source: 'env' | 'sidecar' | 'path';
  clangPath: string;
  lldPath: string;
  builtinsRuntimePath?: string;
}

export interface ResolveToolchainOptions {
  env?: NodeJS.ProcessEnv;
  sidecarDirs?: string[];
  resourcesPath?: string;
  pathFallback?: boolean;
}

function exeName(base: string): string {
  return process.platform === 'win32' ? `${base}.exe` : base;
}

function resolveBuiltinsRuntimePath(lldPath: string): string | undefined {
  const candidate = resolve(dirname(lldPath), '..', 'lib', 'rv32im', 'ilp32', 'libclang_rt.builtins.a');
  return existsSync(candidate) ? candidate : undefined;
}

function makeResolvedToolchain(
  source: ResolvedToolchainPaths['source'],
  pair: { clangPath: string; lldPath: string },
): ResolvedToolchainPaths {
  return {
    source,
    ...pair,
    builtinsRuntimePath: resolveBuiltinsRuntimePath(pair.lldPath),
  };
}

function hasToolPair(dir: string): { clangPath: string; lldPath: string } | null {
  const clangPath = join(dir, exeName('clang'));
  const lldPath = join(dir, exeName('ld.lld'));
  if (existsSync(clangPath) && existsSync(lldPath)) {
    return { clangPath, lldPath };
  }
  return null;
}

function findInSystemPath(tool: string, pathEnv: string | undefined): string | null {
  if (!pathEnv) {
    return null;
  }
  const sep = process.platform === 'win32' ? ';' : ':';
  for (const dir of pathEnv.split(sep)) {
    if (!dir) continue;
    const candidate = join(dir, exeName(tool));
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function getDefaultSidecarDirs(resourcesPath?: string): string[] {
  const dirs: string[] = [];
  const effectiveResourcesPath =
    resourcesPath ?? (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  if (effectiveResourcesPath) {
    dirs.push(join(effectiveResourcesPath, 'toolchain', 'bin'));
  }
  dirs.push(join(process.cwd(), '.toolchain', 'llvm', 'bin'));
  dirs.push(resolve(__dirname, '../../.toolchain/llvm/bin'));
  return dirs;
}

/**
 * Resolves clang and ld.lld in strict priority order:
 * 1. CHARGECRAFT_LLVM_BIN environment variable
 * 2. Local / bundled sidecar directory
 * 3. System PATH fallback
 */
export function resolveToolchainPaths(
  options: ResolveToolchainOptions = {},
): ResolvedToolchainPaths {
  const env = options.env ?? process.env;
  const sidecarDirs = options.sidecarDirs ?? getDefaultSidecarDirs(options.resourcesPath);
  const pathFallback = options.pathFallback ?? true;

  const envBin = env.CHARGECRAFT_LLVM_BIN?.trim();
  if (envBin) {
    const pair = hasToolPair(envBin);
    if (pair) {
      return makeResolvedToolchain('env', pair);
    }
  }

  for (const dir of sidecarDirs) {
    const pair = hasToolPair(dir);
    if (pair) {
      return makeResolvedToolchain('sidecar', pair);
    }
  }

  if (pathFallback) {
    const clangPath = findInSystemPath('clang', env.PATH);
    const lldPath = findInSystemPath('ld.lld', env.PATH);
    if (clangPath && lldPath) {
      return makeResolvedToolchain('path', { clangPath, lldPath });
    }
  }

  throw new ToolchainNotFoundError(
    'RISC-V Clang/LLD toolchain not found. Run "npm run toolchain:setup" or set CHARGECRAFT_LLVM_BIN.',
  );
}

interface ExecResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export function buildToolchainExecEnv(
  executable: string,
  baseEnv: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
): NodeJS.ProcessEnv {
  if (platform !== 'linux') {
    return baseEnv;
  }
  const bundledLibDir = resolve(dirname(executable), '..', 'lib');
  if (!existsSync(bundledLibDir)) {
    return baseEnv;
  }
  const existing = baseEnv.LD_LIBRARY_PATH;
  return {
    ...baseEnv,
    LD_LIBRARY_PATH: existing ? `${bundledLibDir}:${existing}` : bundledLibDir,
  };
}

function execFileNoShell(
  executable: string,
  args: readonly string[],
  cwd: string,
): Promise<ExecResult> {
  return new Promise((resolvePromise) => {
    execFile(
      executable,
      [...args],
      {
        cwd,
        shell: false,
        encoding: 'utf8',
        maxBuffer: 16 * 1024 * 1024,
        env: buildToolchainExecEnv(executable),
      },
      (error, stdout, stderr) => {
        if (!error) {
          resolvePromise({ exitCode: 0, stdout, stderr });
          return;
        }
        const code =
          typeof (error as NodeJS.ErrnoException & { status?: number }).code === 'number'
            ? (error as unknown as { code: number }).code
            : 1;
        resolvePromise({
          exitCode: code || 1,
          stdout: stdout ?? '',
          stderr: stderr || error.message,
        });
      },
    );
  });
}

/**
 * Native OS process adapter executing clang and ld.lld via execFile (no shell).
 * Shared between Electron main process and Vitest integration tests.
 */
export class NativeCompilerToolchain implements ToolchainRunner {
  private readonly resolveOptions: ResolveToolchainOptions;

  constructor(resolveOptions: ResolveToolchainOptions = {}) {
    this.resolveOptions = resolveOptions;
  }

  async runBuildPipeline(request: ToolchainCompileRequest): Promise<ToolchainBuildOutput> {
    const { clangPath, lldPath, builtinsRuntimePath } = resolveToolchainPaths(this.resolveOptions);
    const workDir = mkdtempSync(join(tmpdir(), 'chargecraft-build-'));
    const logs: string[] = [];

    try {
      this.materializeFiles(workDir, request.files);

      const buildDir = join(workDir, 'build');
      mkdirSync(buildDir, { recursive: true });

      const { sources, linkObjects, compileFlags } = this.resolvePipelineInputs(request);

      const preprocessedByFile: Record<string, string> = {};
      const objectsByPath: Record<string, Uint8Array> = {};
      let firstPreprocessed = '';
      let firstObjectBytes: Uint8Array | undefined;

      if (request.cachedObjectsByPath) {
        for (const [rawObjPath, objBytes] of Object.entries(request.cachedObjectsByPath)) {
          const safeObjPath = validateVfsPath(rawObjPath);
          const fullObjPath = join(workDir, safeObjPath);
          mkdirSync(dirname(fullObjPath), { recursive: true });
          writeFileSync(fullObjPath, objBytes);
          const copy = new Uint8Array(objBytes);
          objectsByPath[safeObjPath] = copy;
          if (!firstObjectBytes) {
            firstObjectBytes = copy;
          }
        }
      }

      if (sources.length > 0) {
        request.onProgress?.('compile');
      }

      for (const srcPath of sources) {
        const safeSrc = validateVfsPath(srcPath);
        const ppRel = sourceToPreprocessedPath(safeSrc);
        mkdirSync(dirname(join(workDir, ppRel)), { recursive: true });

        // 1. Preprocess (.c -> .i)
        const ppFail = await this.runStepOrFail(
          clangPath,
          [...compileFlags, '-E', safeSrc, '-o', ppRel],
          workDir,
          logs,
          'preprocess',
          { preprocessedSource: firstPreprocessed || undefined },
        );
        if (ppFail) return ppFail;

        const ppText = readFileSync(join(workDir, ppRel), 'utf8');
        preprocessedByFile[safeSrc] = ppText;
        if (!firstPreprocessed) {
          firstPreprocessed = ppText;
        }

        // 2. Compile (.c -> .o)
        const compiled = await this.compileSourceToObject(
          clangPath,
          compileFlags,
          safeSrc,
          workDir,
          logs,
          { preprocessedSource: firstPreprocessed },
        );
        if (compiled.fail) return compiled.fail;

        objectsByPath[compiled.objRel] = compiled.objBytes;
        if (!firstObjectBytes) {
          firstObjectBytes = compiled.objBytes;
        }
      }

      const crt0ObjRel = 'build/crt0.o';
      const elfRel = 'build/firmware.elf';

      const compileCrtFail = await this.runStepOrFail(
        clangPath,
        [...request.targetFlags, '-x', 'assembler-with-cpp', '-c', request.crt0Path, '-o', crt0ObjRel],
        workDir,
        logs,
        'compile',
        { preprocessedSource: firstPreprocessed },
      );
      if (compileCrtFail) return compileCrtFail;

      const objectBytes = firstObjectBytes ?? new Uint8Array(0);

      // 3. Link (crt0.o + selected .o + soft-float builtins -> firmware.elf)
      const linkArgs = [
        '-T',
        request.linkerScriptPath,
        crt0ObjRel,
        ...linkObjects,
        ...(builtinsRuntimePath ? [builtinsRuntimePath] : []),
        '-o',
        elfRel,
      ];
      request.onProgress?.('link');
      const linkFail = await this.runStepOrFail(
        lldPath,
        linkArgs,
        workDir,
        logs,
        'link',
        { preprocessedSource: firstPreprocessed, objectBytes },
      );
      if (linkFail) return linkFail;

      const elfBytes = new Uint8Array(readFileSync(join(workDir, elfRel)));

      return {
        ok: true,
        preprocessedSource: firstPreprocessed,
        preprocessedByFile,
        objectBytes,
        objectsByPath,
        elfBytes,
        rawLog: logs.join('\n').trim(),
      };
    } finally {
      rmSync(workDir, { recursive: true, force: true });
    }
  }

  async runVerifyPipeline(request: ToolchainVerifyRequest): Promise<ToolchainBuildOutput> {
    const { clangPath, lldPath, builtinsRuntimePath } = resolveToolchainPaths(this.resolveOptions);
    const workDir = mkdtempSync(join(tmpdir(), 'chargecraft-verify-'));
    const logs: string[] = [];

    try {
      this.materializeFiles(workDir, request.files);

      const buildDir = join(workDir, 'build');
      mkdirSync(buildDir, { recursive: true });

      const { sources, linkObjects, compileFlags } = this.resolvePipelineInputs(request);

      const crt0VerifyObjRel = 'build/crt0_verify.o';
      const harnessObjRel = 'build/verify_harness.o';
      const elfRel = 'build/verify.elf';

      // 1. Type-check entry player source against stage contract header without modifying src/main.c
      request.onProgress?.('compile');
      const contractFail = await this.runStepOrFail(
        clangPath,
        [
          ...compileFlags,
          '-include',
          request.contractHeaderPath,
          '-fsyntax-only',
          request.entrySourcePath,
        ],
        workDir,
        logs,
        'compile',
      );
      if (contractFail) return contractFail;

      // 2. Reuse cached main.o if single-file and provided; otherwise compile all player sources
      const objectsByPath: Record<string, Uint8Array> = {};
      let firstObjectBytes: Uint8Array | undefined;

      if (
        sources.length === 1 &&
        sources[0] === request.entrySourcePath &&
        request.cachedMainObjectBytes &&
        request.cachedMainObjectBytes.length > 0
      ) {
        const objRel = sourceToObjectPath(sources[0]);
        mkdirSync(dirname(join(workDir, objRel)), { recursive: true });
        writeFileSync(join(workDir, objRel), request.cachedMainObjectBytes);
        firstObjectBytes = new Uint8Array(request.cachedMainObjectBytes);
        objectsByPath[objRel] = firstObjectBytes;
      } else {
        for (const srcPath of sources) {
          const safeSrc = validateVfsPath(srcPath);
          const compiled = await this.compileSourceToObject(
            clangPath,
            compileFlags,
            safeSrc,
            workDir,
            logs,
          );
          if (compiled.fail) return compiled.fail;
          objectsByPath[compiled.objRel] = compiled.objBytes;
          if (!firstObjectBytes) {
            firstObjectBytes = compiled.objBytes;
          }
        }
      }

      const objectBytes = firstObjectBytes ?? new Uint8Array(0);

      // 3. Compile crt0_verify.s and verify_harness
      const compileCrtFail = await this.runStepOrFail(
        clangPath,
        [...request.targetFlags, '-x', 'assembler-with-cpp', '-c', request.crt0VerifyPath, '-o', crt0VerifyObjRel],
        workDir,
        logs,
        'compile',
        { objectBytes },
      );
      if (compileCrtFail) return compileCrtFail;

      const harnessIncludeFlags = (request.includeDirs ?? []).flatMap((dir) => [
        '-I',
        validateVfsPath(dir),
      ]);
      const compileHarnessFail = await this.runStepOrFail(
        clangPath,
        [
          ...request.targetFlags,
          '-nostdinc',
          '-isystem',
          request.includeDir,
          '-isystem',
          'system',
          ...harnessIncludeFlags,
          '-c',
          request.harnessSourcePath,
          '-o',
          harnessObjRel,
        ],
        workDir,
        logs,
        'compile',
        { objectBytes },
      );
      if (compileHarnessFail) return compileHarnessFail;

      // 4. Link with ld.lld -e __verify_main
      request.onProgress?.('link');
      const verifyLinkArgs = [
        '-T',
        request.linkerScriptPath,
        '-e',
        request.entrySymbol,
        crt0VerifyObjRel,
        ...linkObjects,
        harnessObjRel,
        ...(builtinsRuntimePath ? [builtinsRuntimePath] : []),
        '-o',
        elfRel,
      ];
      const linkFail = await this.runStepOrFail(
        lldPath,
        verifyLinkArgs,
        workDir,
        logs,
        'link',
        { objectBytes },
      );
      if (linkFail) return linkFail;

      const elfBytes = new Uint8Array(readFileSync(join(workDir, elfRel)));

      return {
        ok: true,
        objectBytes,
        objectsByPath,
        elfBytes,
        rawLog: logs.join('\n').trim(),
      };
    } finally {
      rmSync(workDir, { recursive: true, force: true });
    }
  }

  private resolvePipelineInputs(
    request: Pick<
      ToolchainCompileRequest,
      | 'entrySourcePath'
      | 'sourcePaths'
      | 'linkObjectPaths'
      | 'targetFlags'
      | 'extraFlags'
      | 'includeDir'
      | 'includeDirs'
      | 'defines'
    >,
  ) {
    const sources =
      request.sourcePaths !== undefined ? request.sourcePaths : [request.entrySourcePath];
    const linkObjects =
      request.linkObjectPaths ?? sources.map((src) => sourceToObjectPath(src));
    const compileFlags = this.buildCompileFlags(request);
    return { sources, linkObjects, compileFlags };
  }

  private async compileSourceToObject(
    clangPath: string,
    compileFlags: readonly string[],
    safeSrc: string,
    workDir: string,
    logs: string[],
    extra: Partial<Pick<ToolchainBuildOutput, 'preprocessedSource' | 'objectBytes'>> = {},
  ): Promise<
    | { fail: ToolchainBuildOutput; objRel?: never; objBytes?: never }
    | { fail?: never; objRel: string; objBytes: Uint8Array }
  > {
    const objRel = sourceToObjectPath(safeSrc);
    mkdirSync(dirname(join(workDir, objRel)), { recursive: true });
    const compileFail = await this.runStepOrFail(
      clangPath,
      [...compileFlags, '-c', safeSrc, '-o', objRel],
      workDir,
      logs,
      'compile',
      extra,
    );
    if (compileFail) {
      return { fail: compileFail };
    }
    return {
      objRel,
      objBytes: new Uint8Array(readFileSync(join(workDir, objRel))),
    };
  }

  private buildCompileFlags(
    request: Pick<
      ToolchainCompileRequest,
      'targetFlags' | 'extraFlags' | 'includeDir' | 'includeDirs' | 'defines'
    >,
  ): string[] {
    const flags: string[] = [
      ...request.targetFlags,
      ...(request.extraFlags ?? []),
      '-nostdinc',
      '-isystem',
      request.includeDir,
    ];
    for (const dir of request.includeDirs ?? []) {
      const safeDir = validateVfsPath(dir);
      flags.push('-I', safeDir);
    }
    for (const def of request.defines ?? []) {
      if (def.trim()) {
        flags.push(`-D${def.trim()}`);
      }
    }
    return flags;
  }

  private async runStepOrFail(
    executable: string,
    args: readonly string[],
    workDir: string,
    logs: string[],
    failedStage: NonNullable<ToolchainBuildOutput['failedStage']>,
    extra: Partial<Pick<ToolchainBuildOutput, 'preprocessedSource' | 'objectBytes'>> = {},
  ): Promise<ToolchainBuildOutput | null> {
    const res = await execFileNoShell(executable, args, workDir);
    if (res.stderr) logs.push(res.stderr);
    if (res.exitCode !== 0) {
      return {
        ok: false,
        failedStage,
        ...extra,
        rawLog: logs.join('\n').trim(),
      };
    }
    return null;
  }

  private materializeFiles(workDir: string, files: Record<string, string>): void {
    for (const [rawPath, content] of Object.entries(files)) {
      const safePath = validateVfsPath(rawPath);
      const fullPath = join(workDir, safePath);
      mkdirSync(dirname(fullPath), { recursive: true });
      writeFileSync(fullPath, content, 'utf8');
    }
  }
}
