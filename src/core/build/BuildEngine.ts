import { getStagePolicy } from '../curriculum/stagePolicyCatalog';
import { validateVfsPath, type WorkspaceVfs } from '../vfs/WorkspaceVfs';
import {
  buildFlagOptionsFromExtraFlags,
  createDefaultBuildConfiguration,
  generateReadOnlyMakefile,
  sourceToObjectPath,
  sourceToPreprocessedPath,
  type BuildConfiguration,
} from './BuildConfig';
import {
  parseBuildDiagnostics,
  type BuildDiagnostic,
  type BuildStage,
} from './DiagnosticsParser';
import {
  ElfParseError,
  parseElf32,
  parseObjectSymbols,
  summarizeElfMemoryMap,
  type ElfMemoryMapSummary,
  type ObjectSymbol,
  type ParsedElf,
} from './ElfParser';
import {
  createMakefileFailure,
  evaluateIncrementalPlan,
  extractCompileFlagsFromCommand,
  parseMakefile,
  resolveMakePlan,
  type IncrementalBuildCache,
  type MakeDependencyGraph,
  type MakePlanStep,
  type TargetBuildStatus,
} from './MakeSubsetRunner';

export {
  createDefaultBuildConfiguration,
  generateReadOnlyMakefile,
  normalizeBuildConfiguration,
  sourceToObjectPath,
  sourceToPreprocessedPath,
  type BuildConfiguration,
  type OptimizationLevel,
} from './BuildConfig';

export const RV32IM_BASE_FLAGS = [
  '--target=riscv32-unknown-elf',
  '-march=rv32im',
  '-mabi=ilp32',
  '-ffreestanding',
  '-nostdlib',
  '-g',
] as const;

export function getRv32TargetFlags(useHwFpu: boolean): readonly string[] {
  return useHwFpu
    ? RV32IM_BASE_FLAGS.map((flag) => (flag === '-march=rv32im' ? '-march=rv32imf' : flag))
    : RV32IM_BASE_FLAGS;
}

export const RV32IM_TARGET_FLAGS = [...RV32IM_BASE_FLAGS, '-O0'] as const;

export type VerifyBuildProgressPhase = 'makefile' | 'compile' | 'link';

export interface ToolchainRequestBase {
  files: Record<string, string>;
  entrySourcePath: string;
  sourcePaths?: readonly string[];
  linkObjectPaths?: readonly string[];
  includeDirs?: readonly string[];
  defines?: readonly string[];
  extraFlags?: readonly string[];
  linkerScriptPath: string;
  includeDir: string;
  targetFlags: readonly string[];
  onProgress?: (phase: VerifyBuildProgressPhase) => void;
}

export interface ToolchainCompileRequest extends ToolchainRequestBase {
  crt0Path: string;
  cachedObjectsByPath?: Record<string, Uint8Array>;
}

export interface ToolchainVerifyRequest extends ToolchainRequestBase {
  crt0VerifyPath: string;
  harnessSourcePath: string;
  contractHeaderPath: string;
  entrySymbol: string;
}

export interface ToolchainBuildOutput {
  ok: boolean;
  failedStage?: BuildStage;
  preprocessedByFile?: Record<string, string>;
  objectsByPath?: Record<string, Uint8Array>;
  elfBytes?: Uint8Array;
  rawLog: string;
}

export interface ToolchainSyntaxCheckStep {
  pathsToValidate: readonly string[];
  args: readonly string[];
}

export interface ToolchainCompileStep {
  sourcePath: string;
  objectPath: string;
  preprocessedPath?: string;
  compileArgs: readonly string[];
  collectObject?: boolean;
}

export interface ToolchainLinkStep {
  linkerScriptPath: string;
  objectPaths: readonly string[];
  entrySymbol?: string;
  outputElfPath: string;
  linkBuiltinsRuntime: boolean;
}

export interface ToolchainActionPlan {
  files: Record<string, string>;
  cachedObjectsByPath?: Record<string, Uint8Array>;
  syntaxCheckSteps?: readonly ToolchainSyntaxCheckStep[];
  compileSteps: readonly ToolchainCompileStep[];
  linkStep: ToolchainLinkStep;
  onProgress?: (phase: VerifyBuildProgressPhase) => void;
}

export interface ToolchainRunner {
  executePlan(plan: ToolchainActionPlan): Promise<ToolchainBuildOutput>;
}

export function buildCompileArgs(options: {
  targetFlags: readonly string[];
  extraFlags?: readonly string[];
  includeDir: string;
  includeDirs?: readonly string[];
  defines?: readonly string[];
}): string[] {
  const flags: string[] = [
    ...options.targetFlags,
    ...(options.extraFlags ?? []),
    '-nostdinc',
    '-isystem',
    validateVfsPath(options.includeDir),
  ];
  for (const dir of options.includeDirs ?? []) {
    flags.push('-I', validateVfsPath(dir));
  }
  for (const def of options.defines ?? []) {
    if (def.trim()) {
      flags.push(`-D${def.trim()}`);
    }
  }
  return flags;
}

export function createAsmCompileStep(
  sourcePath: string,
  objectPath: string,
  targetFlags: readonly string[],
): ToolchainCompileStep {
  return {
    sourcePath,
    objectPath,
    compileArgs: [...targetFlags, '-x', 'assembler-with-cpp'],
    collectObject: false,
  };
}

export function createVerifyHarnessCompileStep(options: {
  harnessSourcePath: string;
  targetFlags: readonly string[];
  includeDir: string;
  includeDirs?: readonly string[];
}): ToolchainCompileStep {
  return {
    sourcePath: options.harnessSourcePath,
    objectPath: 'build/verify_harness.o',
    compileArgs: [
      ...buildCompileArgs({
        targetFlags: options.targetFlags,
        includeDir: options.includeDir,
        includeDirs: options.includeDirs,
      }),
      '-isystem',
      'system',
    ],
    collectObject: false,
  };
}

function createContractSyntaxCheckStep(
  entrySourcePath: string,
  contractHeaderPath: string,
  compileArgs: readonly string[],
): ToolchainSyntaxCheckStep {
  return {
    pathsToValidate: [entrySourcePath, contractHeaderPath],
    args: [...compileArgs, '-include', contractHeaderPath, '-fsyntax-only', entrySourcePath],
  };
}

function createVerifyLinkStep(
  linkObjectPaths: readonly string[],
  entrySymbol = '__verify_main',
): ToolchainLinkStep {
  return {
    linkerScriptPath: 'system/linker.ld',
    objectPaths: ['build/crt0_verify.o', ...linkObjectPaths, 'build/verify_harness.o'],
    entrySymbol,
    outputElfPath: 'build/verify.elf',
    linkBuiltinsRuntime: true,
  };
}

function resolveRequestCompileContext(request: ToolchainRequestBase) {
  const sources =
    request.sourcePaths !== undefined ? request.sourcePaths : [request.entrySourcePath];
  const linkObjects = request.linkObjectPaths ?? sources.map(sourceToObjectPath);
  const compileArgs = buildCompileArgs(request);
  return { sources, linkObjects, compileArgs };
}

export function createBuildActionPlan(request: ToolchainCompileRequest): ToolchainActionPlan {
  const { sources, linkObjects, compileArgs } = resolveRequestCompileContext(request);

  return {
    files: request.files,
    ...(request.cachedObjectsByPath ? { cachedObjectsByPath: request.cachedObjectsByPath } : {}),
    ...(request.onProgress ? { onProgress: request.onProgress } : {}),
    compileSteps: [
      ...sources.map((sourcePath) => ({
        sourcePath,
        objectPath: sourceToObjectPath(sourcePath),
        preprocessedPath: sourceToPreprocessedPath(sourcePath),
        compileArgs,
        collectObject: true,
      })),
      createAsmCompileStep(request.crt0Path, 'build/crt0.o', request.targetFlags),
    ],
    linkStep: {
      linkerScriptPath: request.linkerScriptPath,
      objectPaths: ['build/crt0.o', ...linkObjects],
      entrySymbol: '_start',
      outputElfPath: 'build/firmware.elf',
      linkBuiltinsRuntime: true,
    },
  };
}

export function createVerifyActionPlan(request: ToolchainVerifyRequest): ToolchainActionPlan {
  const { sources, linkObjects, compileArgs } = resolveRequestCompileContext(request);

  const playerCompileSteps: ToolchainCompileStep[] = sources.map((sourcePath) => ({
    sourcePath,
    objectPath: sourceToObjectPath(sourcePath),
    compileArgs,
    collectObject: true,
  }));

  return {
    files: request.files,
    cachedObjectsByPath: {},
    ...(request.onProgress ? { onProgress: request.onProgress } : {}),
    syntaxCheckSteps: [
      createContractSyntaxCheckStep(
        request.entrySourcePath,
        request.contractHeaderPath,
        compileArgs,
      ),
    ],
    compileSteps: [
      ...playerCompileSteps,
      createAsmCompileStep(request.crt0VerifyPath, 'build/crt0_verify.o', request.targetFlags),
      createVerifyHarnessCompileStep({
        harnessSourcePath: request.harnessSourcePath,
        targetFlags: request.targetFlags,
        includeDir: request.includeDir,
        includeDirs: request.includeDirs,
      }),
    ],
    linkStep: createVerifyLinkStep(linkObjects, request.entrySymbol),
  };
}

export interface BuildSuccessResult {
  ok: true;
  preprocessedSource: string;
  preprocessedByFile: Record<string, string>;
  objectsByPath?: Record<string, Uint8Array>;
  objectSymbolsByPath: Record<string, ObjectSymbol[]>;
  elfBytes: Uint8Array;
  elf: ParsedElf;
  memoryMap: ElfMemoryMapSummary;
  makefilePreview: string;
  rawLog: string;
  diagnostics?: BuildDiagnostic[];
  targetStatuses?: Record<string, TargetBuildStatus>;
  makeGraph?: MakeDependencyGraph;
}

export interface MakefileBuildOptions {
  makefilePath?: string;
  target?: string;
  cache?: IncrementalBuildCache;
  onProgress?: (phase: VerifyBuildProgressPhase) => void;
}

export interface EngineBuildVerifyOptions {
  onProgress?: (phase: VerifyBuildProgressPhase) => void;
}

export interface BuildFailureResult {
  ok: false;
  failedStage: BuildStage;
  rawLog: string;
  diagnostics: BuildDiagnostic[];
}

export type BuildResult = BuildSuccessResult | BuildFailureResult;

const VERIFY_STAGE_HARNESS: Record<
  string,
  { harnessSourcePath: string; contractHeaderPath: string }
> = {
  '0-1': {
    harnessSourcePath: 'system/verify_harness_0_1.c',
    contractHeaderPath: 'system/verify_contract_0_1.h',
  },
  '1-1': {
    harnessSourcePath: 'system/verify_harness_1_1_bitmask.c',
    contractHeaderPath: 'system/verify_contract_1_1_bitmask.h',
  },
  '1-2': {
    harnessSourcePath: 'system/verify_harness_1_1.c',
    contractHeaderPath: 'system/verify_contract_1_1.h',
  },
  '1-3': {
    harnessSourcePath: 'system/verify_harness_1_2.c',
    contractHeaderPath: 'system/verify_contract_1_2.h',
  },
  '1-4': {
    harnessSourcePath: 'system/verify_harness_1_3.c',
    contractHeaderPath: 'system/verify_contract_1_3.h',
  },
  '1-5': {
    harnessSourcePath: 'system/verify_harness_1_4.c',
    contractHeaderPath: 'system/verify_contract_1_4.h',
  },
  'ch1-cert': {
    harnessSourcePath: 'system/verify_harness_1_5.c',
    contractHeaderPath: 'system/include/ch1_contract.h',
  },
  '2-1': {
    harnessSourcePath: 'system/verify_harness_2_1.c',
    contractHeaderPath: 'system/verify_contract_2_1.h',
  },
  '2-2': {
    harnessSourcePath: 'system/verify_harness_2_2.c',
    contractHeaderPath: 'system/verify_contract_2_2.h',
  },
  b1: {
    harnessSourcePath: 'system/verify_harness_b1.c',
    contractHeaderPath: 'system/verify_contract_b1.h',
  },
  '2-3': {
    harnessSourcePath: 'system/verify_harness_2_3.c',
    contractHeaderPath: 'system/verify_contract_2_3.h',
  },
  '2-4': {
    harnessSourcePath: 'system/verify_harness_2_4.c',
    contractHeaderPath: 'system/verify_contract_2_4.h',
  },
  'ch2-cert': {
    harnessSourcePath: 'system/verify_harness_2_5.c',
    contractHeaderPath: 'system/include/ch2_contract.h',
  },
};

/**
 * Pure TypeScript Build Stage 1 orchestrator.
 * Compiles src/main.c with read-only freestanding headers, crt0, and linker.ld
 * via an injected ToolchainRunner, then parses ELF & DWARF or diagnostics.
 */
export class BuildEngine {
  private readonly toolchain: ToolchainRunner;

  constructor(toolchain: ToolchainRunner) {
    this.toolchain = toolchain;
  }

  async build(vfs: WorkspaceVfs, buildConfig?: BuildConfiguration): Promise<BuildResult> {
    const files = this.collectVfsFiles(vfs);
    const { effectiveConfig, requestOptions } = this.resolveBuildRequestOptions(buildConfig);

    const output = await this.toolchain.executePlan(
      createBuildActionPlan({
        files,
        ...requestOptions,
        crt0Path: 'system/crt0.s',
        linkerScriptPath: 'system/linker.ld',
        includeDir: 'system/include',
      }),
    );

    return this.toBuildResult(output, effectiveConfig);
  }

  private prepareMakefileBuildContext(vfs: WorkspaceVfs, options: MakefileBuildOptions = {}) {
    const makefilePath = options.makefilePath ?? 'Makefile';
    const makefileEntry = vfs.read(makefilePath);
    if (!makefileEntry) {
      const failure = createMakefileFailure(
        makefilePath,
        1,
        'No such file',
        `${makefilePath} 파일을 찾을 수 없습니다.`,
      );
      return { ok: false as const, error: { ...failure, failedStage: 'makefile' as const } };
    }

    const parsed = parseMakefile(makefileEntry.content, makefilePath);
    if (!parsed.ok) {
      return {
        ok: false as const,
        error: {
          ok: false as const,
          failedStage: 'makefile' as const,
          rawLog: parsed.rawLog,
          diagnostics: parsed.diagnostics,
        },
      };
    }

    const { files, mtimeSeqs } = this.collectVfsFilesAndSeqs(vfs);
    const plan = resolveMakePlan(parsed.ast, {
      target: options.target,
      availableFiles: Object.keys(files),
    });
    if (!plan.ok) {
      return {
        ok: false as const,
        error: {
          ok: false as const,
          failedStage: 'makefile' as const,
          rawLog: plan.rawLog,
          diagnostics: plan.diagnostics,
        },
      };
    }

    const objectSteps = plan.steps.filter((s) => !s.phony && s.target.endsWith('.o'));
    const elfStep = plan.steps.find((s) => !s.phony && s.target.endsWith('.elf'));
    if (!elfStep) {
      const failure = createMakefileFailure(
        makefilePath,
        1,
        'No .elf link target found in build plan',
        'Makefile에 최종 .elf 링크 타겟 규칙이 필요합니다.',
      );
      return { ok: false as const, error: { ...failure, failedStage: 'makefile' as const } };
    }

    const compileFlags = this.mergeMakeCompileFlags(objectSteps);
    const linkObjectPaths = elfStep.prerequisites.filter(
      (p) => p.endsWith('.o') && p !== 'build/crt0.o',
    );
    const sourcePathsAll = objectSteps
      .map((s) => s.prerequisites.find((p) => p.endsWith('.c')))
      .filter((p): p is string => Boolean(p));
    const flagOptions = buildFlagOptionsFromExtraFlags(compileFlags.extraFlags);
    const effectiveConfig: BuildConfiguration = {
      compileSources: sourcePathsAll.length > 0 ? sourcePathsAll : ['src/main.c'],
      linkObjects: linkObjectPaths,
      includeDirs: compileFlags.includeDirs,
      defines: compileFlags.defines,
      ...flagOptions,
    };

    return {
      ok: true as const,
      makefilePath,
      makefileContent: makefileEntry.content,
      files,
      mtimeSeqs,
      plan,
      objectSteps,
      elfStep,
      compileFlags,
      linkObjectPaths,
      sourcePathsAll,
      flagOptions,
      effectiveConfig,
    };
  }

  async buildFromMakefile(
    vfs: WorkspaceVfs,
    options: MakefileBuildOptions = {},
  ): Promise<BuildResult> {
    options.onProgress?.('makefile');
    const prep = this.prepareMakefileBuildContext(vfs, options);
    if (!prep.ok) {
      return prep.error;
    }

    const {
      makefileContent,
      files,
      mtimeSeqs,
      plan,
      objectSteps,
      elfStep,
      linkObjectPaths,
      flagOptions,
      effectiveConfig,
    } = prep;

    const cache: IncrementalBuildCache = options.cache ?? { targets: {} };
    const { statuses } = evaluateIncrementalPlan(plan.steps, mtimeSeqs, cache);

    const { rebuiltSteps, cachedObjectsByPath, cachedPreprocessedByFile } =
      this.partitionCachedAndRebuiltObjects(objectSteps, statuses, cache);

    const cachedElf = cache.targets[elfStep.target];
    if (statuses[elfStep.target] === 'Cached' && cachedElf) {
      return this.toBuildResult(
        {
          ok: true,
          preprocessedByFile: cachedPreprocessedByFile,
          objectsByPath: cachedObjectsByPath,
          elfBytes: cachedElf.bytes,
          rawLog: '',
        },
        effectiveConfig,
        {
          makefilePreview: makefileContent,
          targetStatuses: statuses,
          makeGraph: plan.graph,
        },
      );
    }

    const compileSteps: ToolchainCompileStep[] = [
      ...rebuiltSteps.map((step) => this.createMakefileCompileStep(step, true)),
      createAsmCompileStep(
        'system/crt0.s',
        'build/crt0.o',
        getRv32TargetFlags(Boolean(flagOptions.useHwFpu)),
      ),
    ];

    const output = await this.toolchain.executePlan({
      files,
      cachedObjectsByPath,
      ...(options.onProgress ? { onProgress: options.onProgress } : {}),
      compileSteps,
      linkStep: {
        linkerScriptPath: 'system/linker.ld',
        objectPaths: ['build/crt0.o', ...linkObjectPaths],
        entrySymbol: '_start',
        outputElfPath: elfStep.target,
        linkBuiltinsRuntime: true,
      },
    });

    const mergedOutput: ToolchainBuildOutput = output.ok
      ? {
          ...output,
          preprocessedByFile: {
            ...cachedPreprocessedByFile,
            ...(output.preprocessedByFile ?? {}),
          },
        }
      : output;

    const result = this.toBuildResult(mergedOutput, effectiveConfig, {
      makefilePreview: makefileContent,
      targetStatuses: statuses,
      makeGraph: plan.graph,
    });

    if (result.ok) {
      this.updateMakefileBuildCache(cache, objectSteps, elfStep, statuses, mtimeSeqs, result);
    }

    return result;
  }

  /**
   * Verifies that the player's Makefile tracks header (.h) dependencies so editing a header
   * invalidates at least one .o target (preventing the Stage 3-1 stale .o bug).
   */
  verifyStage31IncrementalRules(vfs: WorkspaceVfs): BuildResult | null {
    const makefileEntry = vfs.read('Makefile');
    if (!makefileEntry) {
      const failure = createMakefileFailure(
        'Makefile',
        1,
        'No such file',
        'Build Stage 4에서는 루트 Makefile이 필요합니다.',
      );
      return { ...failure, failedStage: 'makefile' };
    }

    const parsed = parseMakefile(makefileEntry.content, 'Makefile');
    if (!parsed.ok) {
      return { ok: false, failedStage: 'makefile', rawLog: parsed.rawLog, diagnostics: parsed.diagnostics };
    }

    const { files, mtimeSeqs: baseMtimeSeqs } = this.collectVfsFilesAndSeqs(vfs);
    const plan = resolveMakePlan(parsed.ast, { availableFiles: Object.keys(files) });
    if (!plan.ok) {
      return { ok: false, failedStage: 'makefile', rawLog: plan.rawLog, diagnostics: plan.diagnostics };
    }

    const headerPaths = vfs
      .getPlayerFiles()
      .map((f) => f.path)
      .filter((p) => p.endsWith('.h'));
    if (headerPaths.length === 0) {
      return null;
    }

    const targetHeaders = headerPaths.includes('include/make_lab.h')
      ? ['include/make_lab.h']
      : headerPaths;
    const baselineCache: IncrementalBuildCache = { targets: {} };
    const { statuses: baselineStatuses } = evaluateIncrementalPlan(
      plan.steps,
      baseMtimeSeqs,
      baselineCache,
    );
    for (const step of plan.steps) {
      if (baselineStatuses[step.target] === 'Rebuilt') {
        const inputMtimeSeqs: Record<string, number> = {};
        for (const prereq of step.prerequisites) {
          if (baseMtimeSeqs[prereq] !== undefined) {
            inputMtimeSeqs[prereq] = baseMtimeSeqs[prereq];
          }
        }
        baselineCache.targets[step.target] = {
          bytes: new Uint8Array(0),
          inputMtimeSeqs,
          commands: step.commands,
        };
      }
    }

    const bumpedMtimeSeqs = { ...baseMtimeSeqs };
    for (const hPath of targetHeaders) {
      bumpedMtimeSeqs[hPath] = (bumpedMtimeSeqs[hPath] ?? 0) + 1;
    }
    const { statuses: afterHeaderEdit } = evaluateIncrementalPlan(
      plan.steps,
      bumpedMtimeSeqs,
      baselineCache,
    );
    const anyObjRebuilt = plan.steps.some(
      (step) =>
        !step.phony &&
        step.target.endsWith('.o') &&
        afterHeaderEdit[step.target] === 'Rebuilt',
    );

    if (!anyObjRebuilt) {
      const targetHint = targetHeaders[0];
      return {
        ok: false,
        failedStage: 'makefile',
        rawLog: `Makefile:1: stale .o detected when ${targetHint} changes`,
        diagnostics: [
          {
            stage: 'makefile',
            stageLabel: 'Makefile',
            severity: 'error',
            message: `stale .o 감지: ${targetHint} 수정 시 오브젝트(.o)가 Rebuilt되지 않습니다.`,
            explanation: `Makefile에 헤더(${targetHint}) 선행 조건이 누락되어 .h 수정 후에도 .o가 Cached로 남는 stale .o 버그가 발생합니다. 예: build/src/make_lab.o: ${targetHint}`,
            file: 'Makefile',
            line: 1,
            column: 1,
            manualSectionId: 'c-make-ssot',
          },
        ],
      };
    }

    return null;
  }

  private partitionCachedAndRebuiltObjects(
    objectSteps: readonly MakePlanStep[],
    statuses: Readonly<Record<string, TargetBuildStatus>>,
    cache: IncrementalBuildCache,
  ) {
    const rebuiltSteps: MakePlanStep[] = [];
    const cachedObjectsByPath: Record<string, Uint8Array> = {};
    const cachedPreprocessedByFile: Record<string, string> = {};

    for (const step of objectSteps) {
      const src = step.prerequisites.find((p) => p.endsWith('.c'));
      if (!src) continue;

      if (statuses[step.target] === 'Cached' && cache.targets[step.target]) {
        const cached = cache.targets[step.target];
        cachedObjectsByPath[step.target] = cached.bytes;
        if (cached.preprocessedSource !== undefined) {
          cachedPreprocessedByFile[src] = cached.preprocessedSource;
        }
      } else {
        rebuiltSteps.push(step);
      }
    }

    return { rebuiltSteps, cachedObjectsByPath, cachedPreprocessedByFile };
  }

  private createMakefileCompileStep(
    step: MakePlanStep,
    includePreprocess: boolean,
  ): ToolchainCompileStep {
    const sourcePath = step.prerequisites.find((p) => p.endsWith('.c')) ?? step.prerequisites[0] ?? '';
    const stepFlags = this.mergeMakeCompileFlags([step]);
    const stepFlagOptions = buildFlagOptionsFromExtraFlags(stepFlags.extraFlags);
    const compileArgs = buildCompileArgs({
      targetFlags: getRv32TargetFlags(Boolean(stepFlagOptions.useHwFpu)),
      extraFlags: stepFlags.extraFlags.filter((f) => !f.startsWith('-march=')),
      includeDir: 'system/include',
      includeDirs: stepFlags.includeDirs,
      defines: stepFlags.defines,
    });
    return {
      sourcePath,
      objectPath: step.target,
      ...(includePreprocess ? { preprocessedPath: sourceToPreprocessedPath(sourcePath) } : {}),
      compileArgs,
      collectObject: true,
    };
  }

  private updateMakefileBuildCache(
    cache: IncrementalBuildCache,
    objectSteps: readonly MakePlanStep[],
    elfStep: MakePlanStep,
    statuses: Readonly<Record<string, TargetBuildStatus>>,
    mtimeSeqs: Readonly<Record<string, number>>,
    result: BuildSuccessResult,
  ): void {
    for (const step of objectSteps) {
      const objBytes = result.objectsByPath?.[step.target];
      if (!objBytes || statuses[step.target] !== 'Rebuilt') continue;
      const src = step.prerequisites.find((p) => p.endsWith('.c'));
      const inputMtimeSeqs: Record<string, number> = {};
      for (const prereq of step.prerequisites) {
        if (mtimeSeqs[prereq] !== undefined) {
          inputMtimeSeqs[prereq] = mtimeSeqs[prereq];
        }
      }
      cache.targets[step.target] = {
        bytes: objBytes,
        preprocessedSource: src ? result.preprocessedByFile[src] : undefined,
        inputMtimeSeqs,
        commands: step.commands,
      };
    }
    cache.targets[elfStep.target] = {
      bytes: result.elfBytes,
      inputMtimeSeqs: {},
      commands: elfStep.commands,
    };
  }

  private verifyRequiredLinkSource(
    context: {
      makefilePath: string;
      objectSteps: readonly MakePlanStep[];
      linkObjectPaths: readonly string[];
    },
    requiredSource: string,
    stageLabel: string,
  ): { ok: true; objStep: MakePlanStep } | { ok: false; error: BuildResult } {
    const objStep = context.objectSteps.find((step) => step.prerequisites.includes(requiredSource));
    if (!objStep || !context.linkObjectPaths.includes(objStep.target)) {
      const expectedObj = requiredSource.replace(/^src\//, 'build/src/').replace(/\.c$/, '.o');
      const moduleName = requiredSource.replace(/^.*\//, '').replace(/\.c$/, '');
      const failure = createMakefileFailure(
        context.makefilePath,
        1,
        `Missing ${moduleName} object rule or link prerequisite (${expectedObj})`,
        `${stageLabel} Verify를 실행하려면 Makefile의 OBJS 및 빌드 규칙에 ${expectedObj} (${requiredSource})가 포함되어야 합니다.`,
      );
      return { ok: false, error: { ...failure, failedStage: 'makefile' } };
    }
    return { ok: true, objStep };
  }

  /**
   * Builds the B3 cycle-benchmark verification harness using CFLAGS and module rules
   * extracted from the player's Makefile (without requiring edits to main.c).
   */
  private async buildB3VerifyFromMakefile(
    vfs: WorkspaceVfs,
    options?: EngineBuildVerifyOptions,
  ): Promise<BuildResult> {
    options?.onProgress?.('makefile');
    const prep = this.prepareMakefileBuildContext(vfs);
    if (!prep.ok) {
      return prep.error;
    }

    const {
      makefileContent,
      files,
      mtimeSeqs,
      plan,
      objectSteps,
      compileFlags,
      linkObjectPaths,
      flagOptions,
      effectiveConfig,
    } = prep;

    const reqCheck = this.verifyRequiredLinkSource(
      prep,
      'src/b3_filter_lab.c',
      'B3',
    );
    if (!reqCheck.ok) {
      return reqCheck.error;
    }
    const b3ObjStep = reqCheck.objStep;

    const { statuses } = evaluateIncrementalPlan(plan.steps, mtimeSeqs, { targets: {} });
    const targetFlags = getRv32TargetFlags(Boolean(flagOptions.useHwFpu));
    const b3CompileStep = this.createMakefileCompileStep(b3ObjStep, false);
    const playerCompileSteps = objectSteps
      .filter((step) => step.prerequisites.some((p) => p.endsWith('.c')))
      .map((step) => this.createMakefileCompileStep(step, false));

    const output = await this.toolchain.executePlan({
      files,
      ...(options?.onProgress ? { onProgress: options.onProgress } : {}),
      syntaxCheckSteps: [
        createContractSyntaxCheckStep(
          'src/b3_filter_lab.c',
          'system/verify_contract_b3.h',
          b3CompileStep.compileArgs,
        ),
      ],
      compileSteps: [
        ...playerCompileSteps,
        createAsmCompileStep('system/crt0_verify.s', 'build/crt0_verify.o', targetFlags),
        createVerifyHarnessCompileStep({
          harnessSourcePath: 'system/verify_harness_b3.c',
          targetFlags,
          includeDir: 'system/include',
          includeDirs: compileFlags.includeDirs,
        }),
      ],
      linkStep: createVerifyLinkStep(linkObjectPaths),
    });

    return this.toBuildResult(output, effectiveConfig, {
      makefilePreview: makefileContent,
      targetStatuses: statuses,
      makeGraph: plan.graph,
    });
  }

  async buildVerify(
    vfs: WorkspaceVfs,
    stageId: string,
    buildConfig?: BuildConfiguration,
    makefileOptions?: MakefileBuildOptions & EngineBuildVerifyOptions,
  ): Promise<BuildResult> {
    const policy = getStagePolicy(stageId);
    if (policy.verifyKind === 'b3_fpu_makefile') {
      return this.buildB3VerifyFromMakefile(vfs, makefileOptions);
    }
    if (policy.buildMode === 'makefile_ssot') {
      if (policy.requiredLinkSource) {
        const prep = this.prepareMakefileBuildContext(vfs, makefileOptions);
        if (!prep.ok) {
          return prep.error;
        }
        const reqCheck = this.verifyRequiredLinkSource(
          prep,
          policy.requiredLinkSource,
          policy.id.toUpperCase(),
        );
        if (!reqCheck.ok) {
          return reqCheck.error;
        }
      }
      const res = await this.buildFromMakefile(vfs, makefileOptions);
      if (res.ok && policy.enforceIncrementalMakefile) {
        const ruleFailure = this.verifyStage31IncrementalRules(vfs);
        if (ruleFailure) {
          return ruleFailure;
        }
      }
      return res;
    }
    const harness = VERIFY_STAGE_HARNESS[policy.id];
    if (!harness) {
      return {
        ok: false,
        failedStage: 'compile',
        rawLog: `Unsupported verification stage: ${stageId}`,
        diagnostics: parseBuildDiagnostics('compile', `Unsupported verification stage: ${stageId}`),
      };
    }

    const files = this.collectVfsFiles(vfs);
    const verifyConfig =
      policy.forceVerifyO2 && buildConfig
        ? { ...buildConfig, optLevel: '-O2' as const }
        : policy.forceVerifyO2
          ? {
              ...createDefaultBuildConfiguration(vfs.getPlayerFiles()),
              optLevel: '-O2' as const,
            }
          : buildConfig;
    const { effectiveConfig, requestOptions } = this.resolveBuildRequestOptions(verifyConfig);

    const output = await this.toolchain.executePlan(
      createVerifyActionPlan({
        files,
        ...requestOptions,
        crt0VerifyPath: 'system/crt0_verify.s',
        harnessSourcePath: harness.harnessSourcePath,
        contractHeaderPath: harness.contractHeaderPath,
        linkerScriptPath: 'system/linker.ld',
        includeDir: 'system/include',
        entrySymbol: '__verify_main',
        ...(makefileOptions?.onProgress ? { onProgress: makefileOptions.onProgress } : {}),
      }),
    );

    return this.toBuildResult(output, effectiveConfig);
  }

  private resolveBuildRequestOptions(buildConfig?: BuildConfiguration) {
    const config = buildConfig ?? createDefaultBuildConfiguration([{ path: 'src/main.c' }]);
    const sourcePaths = config.compileSources.length > 0 ? config.compileSources : ['src/main.c'];
    const linkObjectPaths =
      buildConfig !== undefined ? config.linkObjects : sourcePaths.map(sourceToObjectPath);
    const effectiveConfig: BuildConfiguration = {
      ...config,
      compileSources: sourcePaths,
      linkObjects: linkObjectPaths,
    };
    const extraFlags = [
      config.optLevel,
      ...(config.wall ? ['-Wall'] : []),
      ...(config.wDoublePromotion ? ['-Wdouble-promotion'] : []),
    ];
    return {
      effectiveConfig,
      requestOptions: {
        entrySourcePath: sourcePaths[0],
        sourcePaths,
        linkObjectPaths,
        includeDirs: config.includeDirs,
        defines: config.defines,
        extraFlags,
        targetFlags: getRv32TargetFlags(Boolean(config.useHwFpu)),
      },
    };
  }

  private collectVfsFiles(vfs: WorkspaceVfs): Record<string, string> {
    return this.collectVfsFilesAndSeqs(vfs).files;
  }

  private collectVfsFilesAndSeqs(vfs: WorkspaceVfs): {
    files: Record<string, string>;
    mtimeSeqs: Record<string, number>;
  } {
    const files: Record<string, string> = {};
    const mtimeSeqs: Record<string, number> = {};
    for (const entry of vfs.list()) {
      files[entry.path] = entry.content;
      mtimeSeqs[entry.path] = entry.mtimeSeq;
    }
    return { files, mtimeSeqs };
  }

  private mergeMakeCompileFlags(objectSteps: readonly MakePlanStep[]) {
    const includeDirs = new Set<string>();
    const defines = new Set<string>();
    const extraFlags = new Set<string>();

    for (const step of objectSteps) {
      for (const cmd of step.commands) {
        const extracted = extractCompileFlagsFromCommand(cmd);
        extracted.includeDirs.forEach((d) => includeDirs.add(d));
        extracted.defines.forEach((def) => defines.add(def));
        extracted.extraFlags.forEach((flag) => extraFlags.add(flag));
      }
    }

    return {
      includeDirs: [...includeDirs],
      defines: [...defines],
      extraFlags: [...extraFlags],
    };
  }

  private toBuildResult(
    output: ToolchainBuildOutput,
    effectiveConfig: BuildConfiguration,
    extras: {
      makefilePreview?: string;
      targetStatuses?: Record<string, TargetBuildStatus>;
      makeGraph?: MakeDependencyGraph;
    } = {},
  ): BuildResult {
    if (!output.ok || !output.elfBytes) {
      const failedStage = output.failedStage ?? 'compile';
      return {
        ok: false,
        failedStage,
        rawLog: output.rawLog,
        diagnostics: parseBuildDiagnostics(failedStage, output.rawLog),
      };
    }

    try {
      const elf = parseElf32(output.elfBytes);
      const preprocessedByFile = output.preprocessedByFile ?? {};
      const entrySource = effectiveConfig.compileSources[0];
      const preprocessedSource =
        (entrySource ? preprocessedByFile[entrySource] : undefined) ??
        Object.values(preprocessedByFile)[0] ??
        '';
      const objectSymbolsByPath: Record<string, ObjectSymbol[]> = {};
      if (output.objectsByPath) {
        for (const [objPath, objBytes] of Object.entries(output.objectsByPath)) {
          objectSymbolsByPath[objPath] = parseObjectSymbols(objBytes);
        }
      }

      const warnings =
        output.rawLog.trim().length > 0
          ? parseBuildDiagnostics('compile', output.rawLog).filter((d) => d.severity === 'warning')
          : [];

      return {
        ok: true,
        preprocessedSource,
        preprocessedByFile,
        ...(output.objectsByPath ? { objectsByPath: output.objectsByPath } : {}),
        objectSymbolsByPath,
        elfBytes: output.elfBytes,
        elf,
        memoryMap: summarizeElfMemoryMap(elf),
        makefilePreview: extras.makefilePreview ?? generateReadOnlyMakefile(effectiveConfig),
        rawLog: output.rawLog,
        ...(warnings.length > 0 ? { diagnostics: warnings } : {}),
        ...(extras.targetStatuses ? { targetStatuses: extras.targetStatuses } : {}),
        ...(extras.makeGraph ? { makeGraph: extras.makeGraph } : {}),
      };
    } catch (err) {
      const message = err instanceof ElfParseError ? err.message : String(err);
      return {
        ok: false,
        failedStage: 'link',
        rawLog: `${output.rawLog}\n${message}`.trim(),
        diagnostics: parseBuildDiagnostics('link', message),
      };
    }
  }
}
