export interface LlvmSidecarPlatformConfig {
  archiveName: string;
  url: string;
  clangExe: string;
  lldExe: string;
  arExe: string;
  extractPatterns: string[];
}

export function getPlatformConfig(
  platform?: NodeJS.Platform,
  arch?: string,
): LlvmSidecarPlatformConfig;

export function isSidecarReady(
  sidecarDir: string,
  config?: LlvmSidecarPlatformConfig,
): boolean;

export function setupLlvmSidecar(repoRoot?: string): {
  sidecarDir: string;
  binDir: string;
  skipped: boolean;
};
