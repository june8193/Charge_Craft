import { _electron, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  ENV_DISABLE_AUTO_UPDATE,
  ENV_HEADLESS_WINDOW,
  ENV_USER_DATA_DIR,
} from '../../src/main/runtimeOptions';

const REPO_ROOT = existsSync(resolve(__dirname, '../../package.json'))
  ? resolve(__dirname, '../..')
  : process.cwd();

export interface IsolatedElectronSession {
  electronApp: ElectronApplication;
  page: Page;
  userDataDir: string;
  storageRoot: string;
  close: () => Promise<void>;
}

export interface LaunchIsolatedElectronOptions {
  userDataDir?: string;
  headlessWindow?: boolean;
  extraEnv?: Record<string, string>;
}

function shouldRunHeadless(explicit?: boolean): boolean {
  if (typeof explicit === 'boolean') {
    return explicit;
  }
  if (
    process.env[ENV_HEADLESS_WINDOW] === '0' ||
    process.env.CHARGE_CRAFT_E2E_HEADED === '1' ||
    process.argv.includes('--headed')
  ) {
    return false;
  }
  return true;
}

export function cleanupUserDataDir(userDataDir: string): void {
  try {
    rmSync(userDataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  } catch {
    // Windows Chromium child processes may briefly retain profile locks after close().
  }
}

/**
 * Launches the built Electron application against a unique temporary `userData`
 * directory with auto-update disabled and background window mode enabled by default.
 */
export async function launchIsolatedElectron(
  options: LaunchIsolatedElectronOptions = {},
): Promise<IsolatedElectronSession> {
  const mainEntry = join(REPO_ROOT, 'dist-electron', 'main', 'main.js');
  if (!existsSync(mainEntry)) {
    throw new Error(
      `Missing Electron build output at ${mainEntry}. Run "npm run electron:build" before "npm run test:electron".`,
    );
  }

  const ownsUserDataDir = !options.userDataDir;
  const userDataDir =
    options.userDataDir ?? mkdtempSync(join(tmpdir(), 'charge-craft-electron-e2e-'));
  const headlessWindow = shouldRunHeadless(options.headlessWindow);

  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (typeof value === 'string') {
      env[key] = value;
    }
  }
  env[ENV_USER_DATA_DIR] = userDataDir;
  env[ENV_DISABLE_AUTO_UPDATE] = '1';
  env[ENV_HEADLESS_WINDOW] = headlessWindow ? '1' : '0';
  if (options.extraEnv) {
    Object.assign(env, options.extraEnv);
  }

  const electronApp = await _electron.launch({
    args: [REPO_ROOT],
    env,
  });

  const page = await electronApp.firstWindow();
  await page.waitForLoadState('load');

  const close = async () => {
    try {
      await electronApp.close();
    } finally {
      if (ownsUserDataDir) {
        cleanupUserDataDir(userDataDir);
      }
    }
  };

  return {
    electronApp,
    page,
    userDataDir,
    storageRoot: join(userDataDir, 'workspace'),
    close,
  };
}
