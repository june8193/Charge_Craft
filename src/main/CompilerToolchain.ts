import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import {
  createBuildActionPlan,
  createVerifyActionPlan,
  type ToolchainActionPlan,
  type ToolchainBuildOutput,
  type ToolchainCompileRequest,
  type ToolchainRunner,
  type ToolchainVerifyRequest,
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

export interface ToolchainExecResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export type ToolchainExecRunner = (
  executable: string,
  args: readonly string[],
  cwd: string,
) => Promise<ToolchainExecResult>;

export interface NativeCompilerToolchainOptions extends ResolveToolchainOptions {
  maxConcurrency?: number;
  execRunner?: ToolchainExecRunner;
}

interface ValidatedCompileStep {
  sourcePath: string;
  objectPath: string;
  preprocessedPath: string | undefined;
  compileArgs: readonly string[];
  collectObject: boolean;
}

const DEFAULT_COMPILE_CONCURRENCY = 4;

function normalizeMaxConcurrency(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) {
    return DEFAULT_COMPILE_CONCURRENCY;
  }
  return Math.max(1, Math.floor(value));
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

export function buildToolchainExecOptions(executable: string, cwd: string) {
  return {
    cwd,
    shell: false as const,
    windowsHide: true as const,
    encoding: 'utf8' as const,
    maxBuffer: 16 * 1024 * 1024,
    env: buildToolchainExecEnv(executable),
  };
}

function execFileNoShell(
  executable: string,
  args: readonly string[],
  cwd: string,
): Promise<ToolchainExecResult> {
  return new Promise((resolvePromise) => {
    execFile(
      executable,
      [...args],
      buildToolchainExecOptions(executable, cwd),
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
  private readonly maxConcurrency: number;
  private readonly execRunner: ToolchainExecRunner;

  constructor(options: NativeCompilerToolchainOptions = {}) {
    this.resolveOptions = options;
    this.maxConcurrency = normalizeMaxConcurrency(options.maxConcurrency);
    this.execRunner = options.execRunner ?? execFileNoShell;
  }

  /**
   * Executes an explicit compile/link action plan inside an isolated temporary directory
   * using execFile (no shell) and VFS path validation.
   */
  async executePlan(plan: ToolchainActionPlan): Promise<ToolchainBuildOutput> {
    const { clangPath, lldPath, builtinsRuntimePath } = resolveToolchainPaths(this.resolveOptions);
    const workDir = mkdtempSync(join(tmpdir(), 'chargecraft-build-'));
    const logs: string[] = [];

    try {
      this.materializeFiles(workDir, plan.files);
      mkdirSync(join(workDir, 'build'), { recursive: true });

      const preprocessedByFile: Record<string, string> = {};
      const objectsByPath: Record<string, Uint8Array> = {};

      if (plan.cachedObjectsByPath) {
        for (const [rawObjPath, objBytes] of Object.entries(plan.cachedObjectsByPath)) {
          const safeObjPath = validateVfsPath(rawObjPath);
          const fullObjPath = join(workDir, safeObjPath);
          mkdirSync(dirname(fullObjPath), { recursive: true });
          writeFileSync(fullObjPath, objBytes);
          objectsByPath[safeObjPath] = new Uint8Array(objBytes);
        }
      }

      const validatedCompileSteps: ValidatedCompileStep[] = plan.compileSteps.map((step) => ({
        sourcePath: validateVfsPath(step.sourcePath),
        objectPath: validateVfsPath(step.objectPath),
        preprocessedPath:
          step.preprocessedPath !== undefined ? validateVfsPath(step.preprocessedPath) : undefined,
        compileArgs: step.compileArgs,
        collectObject: step.collectObject !== false,
      }));
      const safeLinkerScript = validateVfsPath(plan.linkStep.linkerScriptPath);
      const safeLinkObjects = plan.linkStep.objectPaths.map((objPath) => validateVfsPath(objPath));
      const safeElfPath = validateVfsPath(plan.linkStep.outputElfPath);

      if ((plan.syntaxCheckSteps?.length ?? 0) > 0 || validatedCompileSteps.length > 0) {
        plan.onProgress?.('compile');
      }

      for (const syntaxStep of plan.syntaxCheckSteps ?? []) {
        for (const rawPath of syntaxStep.pathsToValidate) {
          validateVfsPath(rawPath);
        }
        const syntaxFail = await this.runStepOrFail(
          clangPath,
          syntaxStep.args,
          workDir,
          logs,
          'compile',
        );
        if (syntaxFail) return syntaxFail;
      }

      const compileFail = await this.runCompileStepsParallel(
        clangPath,
        workDir,
        validatedCompileSteps,
        logs,
        preprocessedByFile,
        objectsByPath,
      );
      if (compileFail) return compileFail;

      mkdirSync(dirname(join(workDir, safeElfPath)), { recursive: true });

      const linkArgs = [
        '-T',
        safeLinkerScript,
        ...(plan.linkStep.entrySymbol ? ['-e', plan.linkStep.entrySymbol] : []),
        ...safeLinkObjects,
        ...(plan.linkStep.linkBuiltinsRuntime && builtinsRuntimePath ? [builtinsRuntimePath] : []),
        '-o',
        safeElfPath,
      ];
      plan.onProgress?.('link');
      const linkFail = await this.runStepOrFail(
        lldPath,
        linkArgs,
        workDir,
        logs,
        'link',
      );
      if (linkFail) return linkFail;

      const elfBytes = new Uint8Array(readFileSync(join(workDir, safeElfPath)));

      return {
        ok: true,
        preprocessedByFile,
        objectsByPath,
        elfBytes,
        rawLog: logs.join('\n').trim(),
      };
    } finally {
      rmSync(workDir, { recursive: true, force: true });
    }
  }

  async runBuildPipeline(request: ToolchainCompileRequest): Promise<ToolchainBuildOutput> {
    return this.executePlan(createBuildActionPlan(request));
  }

  async runVerifyPipeline(request: ToolchainVerifyRequest): Promise<ToolchainBuildOutput> {
    return this.executePlan(createVerifyActionPlan(request));
  }

  private async runCompileStepsParallel(
    clangPath: string,
    workDir: string,
    steps: readonly ValidatedCompileStep[],
    logs: string[],
    preprocessedByFile: Record<string, string>,
    objectsByPath: Record<string, Uint8Array>,
  ): Promise<ToolchainBuildOutput | null> {
    if (steps.length === 0) return null;

    for (const step of steps) {
      if (step.preprocessedPath !== undefined) {
        mkdirSync(dirname(join(workDir, step.preprocessedPath)), { recursive: true });
      }
      mkdirSync(dirname(join(workDir, step.objectPath)), { recursive: true });
    }

    interface CompileStepOutcome {
      logs: string[];
      failedStage?: 'preprocess' | 'compile';
      preprocessed?: { path: string; content: string };
      object?: { path: string; bytes: Uint8Array };
    }

    const outcomes: Array<CompileStepOutcome | undefined> = new Array(steps.length);
    let nextIndex = 0;
    let hasFailure = false;
    const workerCount = Math.min(this.maxConcurrency, steps.length);

    const runSingleStep = async (step: ValidatedCompileStep): Promise<CompileStepOutcome> => {
      const stepLogs: string[] = [];
      let preprocessed: { path: string; content: string } | undefined;

      if (step.preprocessedPath !== undefined) {
        const ppOk = await this.runLoggedCommand(
          clangPath,
          [...step.compileArgs, '-E', step.sourcePath, '-o', step.preprocessedPath],
          workDir,
          stepLogs,
        );
        if (!ppOk) {
          return { logs: stepLogs, failedStage: 'preprocess' };
        }
        preprocessed = {
          path: step.sourcePath,
          content: readFileSync(join(workDir, step.preprocessedPath), 'utf8'),
        };
      }

      const compileOk = await this.runLoggedCommand(
        clangPath,
        [...step.compileArgs, '-c', step.sourcePath, '-o', step.objectPath],
        workDir,
        stepLogs,
      );
      if (!compileOk) {
        return { logs: stepLogs, failedStage: 'compile' };
      }

      const object = step.collectObject
        ? {
            path: step.objectPath,
            bytes: new Uint8Array(readFileSync(join(workDir, step.objectPath))),
          }
        : undefined;

      return { logs: stepLogs, preprocessed, object };
    };

    const runWorker = async (): Promise<void> => {
      while (!hasFailure && nextIndex < steps.length) {
        const index = nextIndex++;
        const outcome = await runSingleStep(steps[index]);
        outcomes[index] = outcome;
        if (outcome.failedStage) {
          hasFailure = true;
        }
      }
    };

    await Promise.all(Array.from({ length: workerCount }, () => runWorker()));

    for (const outcome of outcomes) {
      if (!outcome) break;
      logs.push(...outcome.logs);
      if (outcome.failedStage) {
        return {
          ok: false,
          failedStage: outcome.failedStage,
          rawLog: logs.join('\n').trim(),
        };
      }
      if (outcome.preprocessed) {
        preprocessedByFile[outcome.preprocessed.path] = outcome.preprocessed.content;
      }
      if (outcome.object) {
        objectsByPath[outcome.object.path] = outcome.object.bytes;
      }
    }

    return null;
  }

  private async runLoggedCommand(
    executable: string,
    args: readonly string[],
    workDir: string,
    logs: string[],
  ): Promise<boolean> {
    const res = await this.execRunner(executable, args, workDir);
    if (res.stderr) logs.push(res.stderr);
    return res.exitCode === 0;
  }

  private async runStepOrFail(
    executable: string,
    args: readonly string[],
    workDir: string,
    logs: string[],
    failedStage: NonNullable<ToolchainBuildOutput['failedStage']>,
  ): Promise<ToolchainBuildOutput | null> {
    const ok = await this.runLoggedCommand(executable, args, workDir, logs);
    if (!ok) {
      return {
        ok: false,
        failedStage,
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
