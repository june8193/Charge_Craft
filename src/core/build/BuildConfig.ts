import { validateVfsPath } from '../vfs/WorkspaceVfs';

export type OptimizationLevel = '-O0' | '-O2';

export interface BuildConfiguration {
  compileSources: string[];
  linkObjects: string[];
  includeDirs: string[];
  defines: string[];
  wall: boolean;
  optLevel: OptimizationLevel;
  useHwFpu?: boolean;
  wDoublePromotion?: boolean;
}

export function sourceToObjectPath(sourcePath: string): string {
  return `build/${sourcePath.replace(/\.c$/i, '.o')}`;
}

export function sourceToPreprocessedPath(sourcePath: string): string {
  return `build/${sourcePath.replace(/\.c$/i, '.i')}`;
}

const SOFT_FLOAT_HELPER_RE =
  /^__(?:add|sub|mul|div|neg|eq|ne|le|lt|ge|gt|unord|cmp|powi)[sd]f[23]$|^__(?:fix|fixuns)[sd]f[sd]i$|^__(?:float|floatun)[sd]i[sd]f$|^__(?:extendsfdf2|truncdfsf2)$/;

/**
 * Returns true if the symbol name is a compiler-rt / libgcc Soft-Float runtime helper.
 */
export function isSoftFloatHelperSymbol(symbolName: string): boolean {
  return SOFT_FLOAT_HELPER_RE.test(symbolName);
}

/**
 * Returns true if the last -march= flag in the list enables single-precision HW FPU (-march=rv32imf).
 */
export function hasHwFpuMarchFlag(flags: readonly string[]): boolean {
  const marchFlags = flags.filter((f) => f.startsWith('-march='));
  return marchFlags.length > 0 && marchFlags[marchFlags.length - 1] === '-march=rv32imf';
}

/**
 * Maps extracted compiler extra flags into BuildConfiguration flag options.
 */
export function buildFlagOptionsFromExtraFlags(
  extraFlags: readonly string[],
): Pick<BuildConfiguration, 'wall' | 'optLevel' | 'useHwFpu' | 'wDoublePromotion'> {
  const flagSet = new Set(extraFlags);
  return {
    wall: flagSet.has('-Wall'),
    optLevel: flagSet.has('-O2') ? '-O2' : '-O0',
    useHwFpu: hasHwFpuMarchFlag(extraFlags),
    wDoublePromotion: flagSet.has('-Wdouble-promotion'),
  };
}

export function createDefaultBuildConfiguration(
  playerFiles: readonly { path: string }[] = [{ path: 'src/main.c' }],
): BuildConfiguration {
  const cSources = playerFiles
    .map((f) => f.path)
    .filter((p) => p.endsWith('.c'))
    .sort((a, b) => a.localeCompare(b));
  const compileSources = cSources.length > 0 ? cSources : ['src/main.c'];
  return {
    compileSources,
    linkObjects: compileSources.map(sourceToObjectPath),
    includeDirs: ['include'],
    defines: [],
    wall: false,
    optLevel: '-O0',
    useHwFpu: false,
    wDoublePromotion: false,
  };
}

export function normalizeBuildConfiguration(
  raw?: Partial<BuildConfiguration> | null,
  playerFiles?: readonly { path: string }[],
): BuildConfiguration {
  const defaults = createDefaultBuildConfiguration(playerFiles);
  if (!raw) {
    return defaults;
  }
  const compileSources = Array.isArray(raw.compileSources)
    ? [...raw.compileSources]
    : defaults.compileSources;
  const linkObjects = Array.isArray(raw.linkObjects)
    ? [...raw.linkObjects]
    : compileSources.map(sourceToObjectPath);
  const includeDirs = Array.isArray(raw.includeDirs)
    ? [...raw.includeDirs]
    : defaults.includeDirs;
  const defines = Array.isArray(raw.defines) ? [...raw.defines] : defaults.defines;

  return {
    compileSources,
    linkObjects,
    includeDirs,
    defines,
    wall: Boolean(raw.wall),
    optLevel: raw.optLevel === '-O2' ? '-O2' : '-O0',
    useHwFpu: Boolean(raw.useHwFpu),
    wDoublePromotion: Boolean(raw.wDoublePromotion),
  };
}

export function validateEditableSourcePath(
  rawPath: string,
  existingPaths: readonly string[],
  overlayFiles: Record<string, string>,
): { ok: true; path: string } | { ok: false; error: string } {
  const trimmed = rawPath.trim();
  let safePath: string;
  try {
    safePath = validateVfsPath(trimmed);
  } catch {
    return { ok: false, error: '유효하지 않은 파일 경로입니다.' };
  }
  if (Object.prototype.hasOwnProperty.call(overlayFiles, safePath)) {
    return { ok: false, error: '읽기 전용 시스템 파일은 수정할 수 없습니다.' };
  }
  if (!safePath.startsWith('src/') && !safePath.startsWith('include/')) {
    return { ok: false, error: '파일은 src/ 또는 include/ 하위에만 생성할 수 있습니다.' };
  }
  if (!safePath.endsWith('.c') && !safePath.endsWith('.h')) {
    return { ok: false, error: '.c 또는 .h 파일만 생성할 수 있습니다.' };
  }
  if (existingPaths.includes(safePath)) {
    return { ok: false, error: `이미 존재하는 파일입니다: ${safePath}` };
  }
  return { ok: true, path: safePath };
}

export function addSourceToBuildConfig(
  config: BuildConfiguration,
  sourcePath: string,
): BuildConfiguration {
  if (!sourcePath.endsWith('.c')) {
    return config;
  }
  const objPath = sourceToObjectPath(sourcePath);
  return {
    ...config,
    compileSources: config.compileSources.includes(sourcePath)
      ? config.compileSources
      : [...config.compileSources, sourcePath],
    linkObjects: config.linkObjects.includes(objPath)
      ? config.linkObjects
      : [...config.linkObjects, objPath],
  };
}

export function renameSourcesInBuildConfig(
  config: BuildConfiguration,
  renames: readonly { oldPath: string; newPath: string }[],
): BuildConfiguration {
  if (renames.length === 0) return config;
  const srcMap = new Map(renames.map((r) => [r.oldPath, r.newPath]));
  const objMap = new Map(
    renames.map((r) => [sourceToObjectPath(r.oldPath), sourceToObjectPath(r.newPath)]),
  );
  return {
    ...config,
    compileSources: config.compileSources.map((p) => srcMap.get(p) ?? p),
    linkObjects: config.linkObjects.map((o) => objMap.get(o) ?? o),
  };
}

export function renameSourceInBuildConfig(
  config: BuildConfiguration,
  oldPath: string,
  newPath: string,
): BuildConfiguration {
  return renameSourcesInBuildConfig(config, [{ oldPath, newPath }]);
}

export function removeSourcesFromBuildConfig(
  config: BuildConfiguration,
  targetPaths: readonly string[],
): BuildConfiguration {
  if (targetPaths.length === 0) return config;
  const srcSet = new Set(targetPaths);
  const objSet = new Set(targetPaths.map(sourceToObjectPath));
  return {
    ...config,
    compileSources: config.compileSources.filter((p) => !srcSet.has(p)),
    linkObjects: config.linkObjects.filter((o) => !objSet.has(o)),
  };
}

export function removeSourceFromBuildConfig(
  config: BuildConfiguration,
  targetPath: string,
): BuildConfiguration {
  return removeSourcesFromBuildConfig(config, [targetPath]);
}

/**
 * Returns the next monotonic mtimeSeq value for a player file collection.
 */
export function getNextMtimeSeq(files: readonly { mtimeSeq: number }[]): number {
  return files.reduce((max, f) => Math.max(max, f.mtimeSeq), 0) + 1;
}

/**
 * Returns true if the given src/main.c content is still Stage 0-1 tutorial code
 * (before Stage 1-1's 4-function GPIO skeleton has been introduced).
 */
export function isStage0TutorialMainC(content: string): boolean {
  return (
    content.includes('tutorial_turn_on_status_led') &&
    !content.includes('gpio_init_outputs')
  );
}

/**
 * Returns true if the given src/main.c content is still Stage 1-1's bit_utils.h demo
 * (before Stage 1-2's 4-function GPIO skeleton has been introduced).
 */
export function isStage11DemoMainC(content: string): boolean {
  return (
    content.includes('#include "bit_utils.h"') &&
    content.includes('reg_set_bit') &&
    !content.includes('gpio_init_outputs')
  );
}

/**
 * Non-destructively injects stage starter files that do not yet exist in playerFiles,
 * and registers any newly added .c files into buildConfig without overwriting existing files
 * (except replacing Stage 0-1 tutorial src/main.c when transitioning to Stage 1-1).
 */
export function applyStageStarterFiles<
  TFile extends { path: string; content: string; mtimeSeq: number },
>(
  playerFiles: readonly TFile[],
  buildConfig: BuildConfiguration,
  starterFiles: Record<string, string>,
  options?: { replaceStarterDemoMain?: boolean },
): { playerFiles: TFile[]; buildConfig: BuildConfiguration; addedPaths: string[] } {
  const indexByPath = new Map(playerFiles.map((f, idx) => [f.path, idx]));
  let nextSeq = getNextMtimeSeq(playerFiles);
  const nextFiles = [...playerFiles];
  let nextBuildConfig = buildConfig;
  const addedPaths: string[] = [];

  for (const [path, content] of Object.entries(starterFiles)) {
    const existingIdx = indexByPath.get(path);
    if (existingIdx !== undefined) {
      if (
        options?.replaceStarterDemoMain &&
        path === 'src/main.c' &&
        (isStage0TutorialMainC(nextFiles[existingIdx].content) ||
          isStage11DemoMainC(nextFiles[existingIdx].content))
      ) {
        nextFiles[existingIdx] = { path, content, mtimeSeq: nextSeq++ } as TFile;
        addedPaths.push(path);
      }
      continue;
    }
    indexByPath.set(path, nextFiles.length);
    nextFiles.push({ path, content, mtimeSeq: nextSeq++ } as TFile);
    nextBuildConfig = addSourceToBuildConfig(nextBuildConfig, path);
    addedPaths.push(path);
  }

  return {
    playerFiles: nextFiles,
    buildConfig: nextBuildConfig,
    addedPaths,
  };
}

function formatMakefileContent(config: BuildConfiguration, headerComment: string): string {
  const cflags = [
    '--target=riscv32-unknown-elf',
    config.useHwFpu ? '-march=rv32imf' : '-march=rv32im',
    '-mabi=ilp32',
    '-ffreestanding',
    '-nostdlib',
    '-g',
    config.optLevel,
    ...(config.wall ? ['-Wall'] : []),
    ...(config.wDoublePromotion ? ['-Wdouble-promotion'] : []),
    ...config.includeDirs.map((dir) => `-I${dir}`),
    ...config.defines.map((def) => `-D${def}`),
  ];

  const lines = [
    headerComment,
    'CC := clang',
    'LD := ld.lld',
    `CFLAGS := ${cflags.join(' ')}`,
    `SRCS := ${config.compileSources.join(' ')}`,
    `OBJS := ${config.linkObjects.join(' ')}`,
    'TARGET := build/firmware.elf',
    '',
    '.PHONY: all clean',
    'all: $(TARGET)',
    '',
    '$(TARGET): $(OBJS)',
    '\t$(LD) -T system/linker.ld build/crt0.o $(OBJS) -o $@',
    '',
    'build/%.o: %.c',
    '\t$(CC) $(CFLAGS) -c $< -o $@',
    '',
    'clean:',
    '\trm -rf build',
  ];

  return `${lines.join('\n')}\n`;
}

/**
 * Generates a deterministic, read-only GNU Makefile preview from the active BuildConfiguration.
 */
export function generateReadOnlyMakefile(config: BuildConfiguration): string {
  return formatMakefileContent(config, '# Auto-generated read-only Makefile preview (Build Stage 3)');
}

/**
 * Generates the initial editable Makefile template for Build Stage 4 (SSOT).
 */
export function createDefaultMakefile(config?: BuildConfiguration): string {
  return formatMakefileContent(
    config ?? createDefaultBuildConfiguration(),
    '# Charge Craft Makefile (Build Stage 4 SSOT)',
  );
}

const BUILD_STAGE_3_STAGES = new Set([
  '2-2',
  'b1',
  '2-3',
  '2-4',
  '2-5',
  'ch2-cert',
]);

function isStageEnteredOrCleared(status?: string): boolean {
  return status === 'active' || status === 'cleared' || status === 'needs_reverify';
}

/**
 * Returns true once the player enters stage 2-2 (or beyond) or has unlocked 2-2 in stageProgress.
 */
export function isBuildStage3Unlocked(
  stageId?: string,
  stageProgress?: Record<string, { status?: string }>,
): boolean {
  if (stageId) {
    if (BUILD_STAGE_3_STAGES.has(stageId)) {
      return true;
    }
    if (/^(?:[3-9]|ch[3-9])/.test(stageId)) {
      return true;
    }
  }
  if (stageProgress) {
    if (stageProgress['2-1']?.status === 'cleared') {
      return true;
    }
    if (isStageEnteredOrCleared(stageProgress['2-2']?.status)) {
      return true;
    }
  }
  return false;
}

/**
 * Returns true when bonus stage B1 (-O2 optimization trap) is unlocked.
 */
export function isO2OptimizationUnlocked(
  stageId?: string,
  stageProgress?: Record<string, { status?: string }>,
): boolean {
  if (stageId === 'b1') {
    return true;
  }
  if (stageProgress) {
    if (stageProgress['2-2']?.status === 'cleared') {
      return true;
    }
    if (isStageEnteredOrCleared(stageProgress.b1?.status)) {
      return true;
    }
  }
  return false;
}

/**
 * Returns true when Build Stage 4 (Makefile SSOT & read-only pipeline inspector) is active (stage 3-1+).
 */
export function isBuildStage4Active(stageId?: string): boolean {
  if (!stageId) {
    return false;
  }
  return /^(?:[3-9]|ch[3-9]|b[2-9])/.test(stageId);
}

/**
 * Non-destructively injects a default root Makefile when entering Build Stage 4 (3-1+)
 * if no Makefile exists yet in playerFiles.
 */
export function ensureStage4Makefile<
  TFile extends { path: string; content: string; mtimeSeq: number },
>(
  playerFiles: readonly TFile[],
  stageId?: string,
  buildConfig?: BuildConfiguration,
): { playerFiles: TFile[]; added: boolean } {
  if (!isBuildStage4Active(stageId) || playerFiles.some((f) => f.path === 'Makefile')) {
    return { playerFiles: [...playerFiles], added: false };
  }
  const nextSeq = getNextMtimeSeq(playerFiles);
  const effectiveConfig = buildConfig ?? createDefaultBuildConfiguration(playerFiles);
  return {
    playerFiles: [
      ...playerFiles,
      {
        path: 'Makefile',
        content: createDefaultMakefile(effectiveConfig),
        mtimeSeq: nextSeq,
      } as TFile,
    ],
    added: true,
  };
}
