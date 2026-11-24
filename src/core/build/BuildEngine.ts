import { normalizeStageId } from '../curriculum/curriculumData';
import type { WorkspaceVfs } from '../vfs/WorkspaceVfs';
import {
  createDefaultBuildConfiguration,
  generateReadOnlyMakefile,
  sourceToObjectPath,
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

export const RV32IM_TARGET_FLAGS = [...RV32IM_BASE_FLAGS, '-O0'] as const;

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
}

export interface ToolchainCompileRequest extends ToolchainRequestBase {
  crt0Path: string;
}

export interface ToolchainVerifyRequest extends ToolchainRequestBase {
  crt0VerifyPath: string;
  harnessSourcePath: string;
  contractHeaderPath: string;
  entrySymbol: string;
  cachedMainObjectBytes?: Uint8Array;
}

export interface ToolchainBuildOutput {
  ok: boolean;
  failedStage?: BuildStage;
  preprocessedSource?: string;
  preprocessedByFile?: Record<string, string>;
  objectBytes?: Uint8Array;
  objectsByPath?: Record<string, Uint8Array>;
  elfBytes?: Uint8Array;
  rawLog: string;
}

export interface ToolchainRunner {
  runBuildPipeline(request: ToolchainCompileRequest): Promise<ToolchainBuildOutput>;
  runVerifyPipeline(request: ToolchainVerifyRequest): Promise<ToolchainBuildOutput>;
}

export interface BuildSuccessResult {
  ok: true;
  preprocessedSource: string;
  preprocessedByFile: Record<string, string>;
  objectBytes: Uint8Array;
  objectsByPath?: Record<string, Uint8Array>;
  objectSymbolsByPath: Record<string, ObjectSymbol[]>;
  elfBytes: Uint8Array;
  elf: ParsedElf;
  memoryMap: ElfMemoryMapSummary;
  makefilePreview: string;
  rawLog: string;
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
  '1-1': {
    harnessSourcePath: 'system/verify_harness_1_1.c',
    contractHeaderPath: 'system/verify_contract_1_1.h',
  },
  '1-2': {
    harnessSourcePath: 'system/verify_harness_1_2.c',
    contractHeaderPath: 'system/verify_contract_1_2.h',
  },
  '1-3': {
    harnessSourcePath: 'system/verify_harness_1_3.c',
    contractHeaderPath: 'system/verify_contract_1_3.h',
  },
  '1-4': {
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

    const output = await this.toolchain.runBuildPipeline({
      files,
      ...requestOptions,
      crt0Path: 'system/crt0.s',
      linkerScriptPath: 'system/linker.ld',
      includeDir: 'system/include',
      targetFlags: RV32IM_BASE_FLAGS,
    });

    return this.toBuildResult(output, effectiveConfig);
  }

  async buildVerify(
    vfs: WorkspaceVfs,
    stageId: string,
    cachedMainObjectBytes?: Uint8Array,
    buildConfig?: BuildConfiguration,
  ): Promise<BuildResult> {
    const normalizedStage = normalizeStageId(stageId);
    const harness = VERIFY_STAGE_HARNESS[normalizedStage];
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
      normalizedStage === 'b1' && buildConfig
        ? { ...buildConfig, optLevel: '-O2' as const }
        : normalizedStage === 'b1'
          ? {
              ...createDefaultBuildConfiguration(vfs.getPlayerFiles()),
              optLevel: '-O2' as const,
            }
          : buildConfig;
    const { effectiveConfig, requestOptions } = this.resolveBuildRequestOptions(verifyConfig);

    const output = await this.toolchain.runVerifyPipeline({
      files,
      ...requestOptions,
      crt0VerifyPath: 'system/crt0_verify.s',
      harnessSourcePath: harness.harnessSourcePath,
      contractHeaderPath: harness.contractHeaderPath,
      linkerScriptPath: 'system/linker.ld',
      includeDir: 'system/include',
      entrySymbol: '__verify_main',
      targetFlags: RV32IM_BASE_FLAGS,
      cachedMainObjectBytes,
    });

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
    const extraFlags = [config.optLevel, ...(config.wall ? ['-Wall'] : [])];
    return {
      effectiveConfig,
      requestOptions: {
        entrySourcePath: sourcePaths[0],
        sourcePaths,
        linkObjectPaths,
        includeDirs: config.includeDirs,
        defines: config.defines,
        extraFlags,
      },
    };
  }

  private collectVfsFiles(vfs: WorkspaceVfs): Record<string, string> {
    const files: Record<string, string> = {};
    for (const entry of vfs.list()) {
      files[entry.path] = entry.content;
    }
    return files;
  }

  private toBuildResult(
    output: ToolchainBuildOutput,
    effectiveConfig: BuildConfiguration,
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
      const preprocessedByFile = output.preprocessedByFile ?? {
        [effectiveConfig.compileSources[0]]: output.preprocessedSource ?? '',
      };
      const objectSymbolsByPath: Record<string, ObjectSymbol[]> = {};
      if (output.objectsByPath) {
        for (const [objPath, objBytes] of Object.entries(output.objectsByPath)) {
          objectSymbolsByPath[objPath] = parseObjectSymbols(objBytes);
        }
      } else if (output.objectBytes && output.objectBytes.length >= 52) {
        objectSymbolsByPath[sourceToObjectPath(effectiveConfig.compileSources[0])] =
          parseObjectSymbols(output.objectBytes);
      }

      return {
        ok: true,
        preprocessedSource: output.preprocessedSource ?? '',
        preprocessedByFile,
        objectBytes: output.objectBytes ?? new Uint8Array(0),
        ...(output.objectsByPath ? { objectsByPath: output.objectsByPath } : {}),
        objectSymbolsByPath,
        elfBytes: output.elfBytes,
        elf,
        memoryMap: summarizeElfMemoryMap(elf),
        makefilePreview: generateReadOnlyMakefile(effectiveConfig),
        rawLog: output.rawLog,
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
