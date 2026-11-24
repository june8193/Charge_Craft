import { validateVfsPath } from '../vfs/WorkspaceVfs';

export type OptimizationLevel = '-O0' | '-O2';

export interface BuildConfiguration {
  compileSources: string[];
  linkObjects: string[];
  includeDirs: string[];
  defines: string[];
  wall: boolean;
  optLevel: OptimizationLevel;
}

export function sourceToObjectPath(sourcePath: string): string {
  return `build/${sourcePath.replace(/\.c$/i, '.o')}`;
}

export function sourceToPreprocessedPath(sourcePath: string): string {
  return `build/${sourcePath.replace(/\.c$/i, '.i')}`;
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
  return {
    ...config,
    compileSources: [...config.compileSources, sourcePath],
    linkObjects: [...config.linkObjects, sourceToObjectPath(sourcePath)],
  };
}

export function renameSourceInBuildConfig(
  config: BuildConfiguration,
  oldPath: string,
  newPath: string,
): BuildConfiguration {
  const oldObj = sourceToObjectPath(oldPath);
  const newObj = sourceToObjectPath(newPath);
  return {
    ...config,
    compileSources: config.compileSources.map((p) => (p === oldPath ? newPath : p)),
    linkObjects: config.linkObjects.map((o) => (o === oldObj ? newObj : o)),
  };
}

export function removeSourceFromBuildConfig(
  config: BuildConfiguration,
  targetPath: string,
): BuildConfiguration {
  const targetObj = sourceToObjectPath(targetPath);
  return {
    ...config,
    compileSources: config.compileSources.filter((p) => p !== targetPath),
    linkObjects: config.linkObjects.filter((o) => o !== targetObj),
  };
}
