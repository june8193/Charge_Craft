import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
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
}

export interface ResolveToolchainOptions {
  env?: NodeJS.ProcessEnv;
  sidecarDirs?: string[];
  pathFallback?: boolean;
}

function exeName(base: string): string {
  return process.platform === 'win32' ? `${base}.exe` : base;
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

export function getDefaultSidecarDirs(): string[] {
  const dirs: string[] = [];
  const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  if (resourcesPath) {
    dirs.push(join(resourcesPath, 'toolchain', 'bin'));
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
  const sidecarDirs = options.sidecarDirs ?? getDefaultSidecarDirs();
  const pathFallback = options.pathFallback ?? true;

  const envBin = env.CHARGECRAFT_LLVM_BIN?.trim();
  if (envBin) {
    const pair = hasToolPair(envBin);
    if (pair) {
      return { source: 'env', ...pair };
    }
  }

  for (const dir of sidecarDirs) {
    const pair = hasToolPair(dir);
    if (pair) {
      return { source: 'sidecar', ...pair };
    }
  }

  if (pathFallback) {
    const clangPath = findInSystemPath('clang', env.PATH);
    const lldPath = findInSystemPath('ld.lld', env.PATH);
    if (clangPath && lldPath) {
      return { source: 'path', clangPath, lldPath };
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

function execFileNoShell(
  executable: string,
  args: readonly string[],
  cwd: string,
): Promise<ExecResult> {
  return new Promise((resolvePromise) => {
    execFile(
      executable,
      [...args],
      { cwd, shell: false, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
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
    const { clangPath, lldPath } = resolveToolchainPaths(this.resolveOptions);
    const workDir = mkdtempSync(join(tmpdir(), 'chargecraft-build-'));
    const logs: string[] = [];

    try {
      this.materializeFiles(workDir, request.files);

      const buildDir = join(workDir, 'build');
      mkdirSync(buildDir, { recursive: true });

      const preprocessedRel = 'build/main.i';
      const mainObjRel = 'build/main.o';
      const crt0ObjRel = 'build/crt0.o';
      const elfRel = 'build/firmware.elf';

      // 1. Preprocess (.c -> .i)
      const ppFail = await this.runStepOrFail(
        clangPath,
        [
          ...request.targetFlags,
          '-nostdinc',
          '-isystem',
          request.includeDir,
          '-E',
          request.entrySourcePath,
          '-o',
          preprocessedRel,
        ],
        workDir,
        logs,
        'preprocess',
      );
      if (ppFail) return ppFail;
      const preprocessedSource = readFileSync(join(workDir, preprocessedRel), 'utf8');

      // 2. Compile (.c -> .o, crt0.s -> .o)
      const compileMainFail = await this.runStepOrFail(
        clangPath,
        [
          ...request.targetFlags,
          '-nostdinc',
          '-isystem',
          request.includeDir,
          '-c',
          request.entrySourcePath,
          '-o',
          mainObjRel,
        ],
        workDir,
        logs,
        'compile',
        { preprocessedSource },
      );
      if (compileMainFail) return compileMainFail;

      const compileCrtFail = await this.runStepOrFail(
        clangPath,
        [...request.targetFlags, '-c', request.crt0Path, '-o', crt0ObjRel],
        workDir,
        logs,
        'compile',
        { preprocessedSource },
      );
      if (compileCrtFail) return compileCrtFail;

      const objectBytes = new Uint8Array(readFileSync(join(workDir, mainObjRel)));

      // 3. Link (crt0.o + main.o -> firmware.elf)
      const linkFail = await this.runStepOrFail(
        lldPath,
        ['-T', request.linkerScriptPath, crt0ObjRel, mainObjRel, '-o', elfRel],
        workDir,
        logs,
        'link',
        { preprocessedSource, objectBytes },
      );
      if (linkFail) return linkFail;

      const elfBytes = new Uint8Array(readFileSync(join(workDir, elfRel)));

      return {
        ok: true,
        preprocessedSource,
        objectBytes,
        elfBytes,
        rawLog: logs.join('\n').trim(),
      };
    } finally {
      rmSync(workDir, { recursive: true, force: true });
    }
  }

  async runVerifyPipeline(request: ToolchainVerifyRequest): Promise<ToolchainBuildOutput> {
    const { clangPath, lldPath } = resolveToolchainPaths(this.resolveOptions);
    const workDir = mkdtempSync(join(tmpdir(), 'chargecraft-verify-'));
    const logs: string[] = [];

    try {
      this.materializeFiles(workDir, request.files);

      const buildDir = join(workDir, 'build');
      mkdirSync(buildDir, { recursive: true });

      const mainObjRel = 'build/main.o';
      const crt0VerifyObjRel = 'build/crt0_verify.o';
      const harnessObjRel = 'build/verify_harness.o';
      const elfRel = 'build/verify.elf';

      // 1. Type-check player source against stage contract header without modifying src/main.c
      const contractFail = await this.runStepOrFail(
        clangPath,
        [
          ...request.targetFlags,
          '-nostdinc',
          '-isystem',
          request.includeDir,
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

      // 2. Reuse cached main.o if provided; otherwise compile src/main.c
      if (request.cachedMainObjectBytes && request.cachedMainObjectBytes.length > 0) {
        writeFileSync(join(workDir, mainObjRel), request.cachedMainObjectBytes);
      } else {
        const compileMainFail = await this.runStepOrFail(
          clangPath,
          [
            ...request.targetFlags,
            '-nostdinc',
            '-isystem',
            request.includeDir,
            '-c',
            request.entrySourcePath,
            '-o',
            mainObjRel,
          ],
          workDir,
          logs,
          'compile',
        );
        if (compileMainFail) return compileMainFail;
      }

      const objectBytes = new Uint8Array(readFileSync(join(workDir, mainObjRel)));

      // 3. Compile crt0_verify.s and verify_harness_1_1.c
      const compileCrtFail = await this.runStepOrFail(
        clangPath,
        [...request.targetFlags, '-c', request.crt0VerifyPath, '-o', crt0VerifyObjRel],
        workDir,
        logs,
        'compile',
        { objectBytes },
      );
      if (compileCrtFail) return compileCrtFail;

      const compileHarnessFail = await this.runStepOrFail(
        clangPath,
        [
          ...request.targetFlags,
          '-nostdinc',
          '-isystem',
          request.includeDir,
          '-isystem',
          'system',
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
      const linkFail = await this.runStepOrFail(
        lldPath,
        [
          '-T',
          request.linkerScriptPath,
          '-e',
          request.entrySymbol,
          crt0VerifyObjRel,
          mainObjRel,
          harnessObjRel,
          '-o',
          elfRel,
        ],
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
        elfBytes,
        rawLog: logs.join('\n').trim(),
      };
    } finally {
      rmSync(workDir, { recursive: true, force: true });
    }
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
