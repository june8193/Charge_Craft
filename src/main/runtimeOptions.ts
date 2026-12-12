import { join, resolve } from 'node:path';

export const ENV_USER_DATA_DIR = 'CHARGE_CRAFT_USER_DATA_DIR';
export const ENV_DISABLE_AUTO_UPDATE = 'CHARGE_CRAFT_DISABLE_AUTO_UPDATE';
export const ENV_HEADLESS_WINDOW = 'CHARGE_CRAFT_HEADLESS_WINDOW';

export interface ElectronRuntimeOptions {
  customUserDataDir: string | null;
  storageRoot: string;
  disableAutoUpdate: boolean;
  headlessWindow: boolean;
}

export interface BrowserWindowRuntimeOptions {
  show?: false;
  skipTaskbar?: true;
  paintWhenInitiallyHidden?: true;
  webPreferences: {
    backgroundThrottling?: false;
  };
}

/**
 * Returns BrowserWindow options for non-intrusive background rendering when
 * `headlessWindow` is enabled, keeping rAF and CDP screenshot capture active.
 */
export function buildBrowserWindowRuntimeOptions(
  headlessWindow: boolean,
): BrowserWindowRuntimeOptions {
  if (!headlessWindow) {
    return { webPreferences: {} };
  }
  return {
    show: false,
    skipTaskbar: true,
    paintWhenInitiallyHidden: true,
    webPreferences: {
      backgroundThrottling: false,
    },
  };
}

function parseEnvFlag(value: string | undefined): boolean {
  if (!value) {
    return false;
  }
  const normalized = value.trim().toLowerCase();
  return normalized === '1' || normalized === 'true' || normalized === 'yes';
}

/**
 * Resolves Electron main-process runtime isolation and background window options
 * from environment variables and the platform default `userData` directory.
 */
export function resolveElectronRuntimeOptions(
  env: NodeJS.ProcessEnv,
  defaultUserDataDir: string,
): ElectronRuntimeOptions {
  const rawUserDataDir = env[ENV_USER_DATA_DIR]?.trim() ?? '';
  const customUserDataDir = rawUserDataDir.length > 0 ? resolve(rawUserDataDir) : null;
  const effectiveUserDataDir = customUserDataDir ?? defaultUserDataDir;

  return {
    customUserDataDir,
    storageRoot: join(effectiveUserDataDir, 'workspace'),
    disableAutoUpdate: parseEnvFlag(env[ENV_DISABLE_AUTO_UPDATE]),
    headlessWindow: parseEnvFlag(env[ENV_HEADLESS_WINDOW]),
  };
}
