import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildBrowserWindowRuntimeOptions,
  resolveElectronRuntimeOptions,
} from '../../src/main/runtimeOptions';

describe('resolveElectronRuntimeOptions', () => {
  const defaultUserData = join('C:', 'Users', 'tester', 'AppData', 'Roaming', 'Charge Craft');

  it('returns default non-isolated, headed, auto-update-enabled options when env vars are unset', () => {
    const opts = resolveElectronRuntimeOptions({}, defaultUserData);
    expect(opts).toEqual({
      customUserDataDir: null,
      storageRoot: join(defaultUserData, 'workspace'),
      disableAutoUpdate: false,
      headlessWindow: false,
    });
  });

  it('isolates customUserDataDir and storageRoot when CHARGE_CRAFT_USER_DATA_DIR is provided', () => {
    const customDir = join('C:', 'temp', 'cc-isolated-1');
    const opts = resolveElectronRuntimeOptions(
      { CHARGE_CRAFT_USER_DATA_DIR: `  ${customDir}  ` },
      defaultUserData,
    );
    expect(opts.customUserDataDir).toBe(resolve(customDir));
    expect(opts.storageRoot).toBe(join(resolve(customDir), 'workspace'));
  });

  it('treats blank CHARGE_CRAFT_USER_DATA_DIR as null', () => {
    const opts = resolveElectronRuntimeOptions(
      { CHARGE_CRAFT_USER_DATA_DIR: '   ' },
      defaultUserData,
    );
    expect(opts.customUserDataDir).toBeNull();
    expect(opts.storageRoot).toBe(join(defaultUserData, 'workspace'));
  });

  it('parses CHARGE_CRAFT_DISABLE_AUTO_UPDATE and CHARGE_CRAFT_HEADLESS_WINDOW boolean flags', () => {
    const enabled = resolveElectronRuntimeOptions(
      {
        CHARGE_CRAFT_DISABLE_AUTO_UPDATE: '1',
        CHARGE_CRAFT_HEADLESS_WINDOW: 'true',
      },
      defaultUserData,
    );
    expect(enabled.disableAutoUpdate).toBe(true);
    expect(enabled.headlessWindow).toBe(true);

    const disabled = resolveElectronRuntimeOptions(
      {
        CHARGE_CRAFT_DISABLE_AUTO_UPDATE: '0',
        CHARGE_CRAFT_HEADLESS_WINDOW: 'false',
      },
      defaultUserData,
    );
    expect(disabled.disableAutoUpdate).toBe(false);
    expect(disabled.headlessWindow).toBe(false);
  });
});

describe('buildBrowserWindowRuntimeOptions', () => {
  it('returns hidden, non-taskbar, unthrottled paint options when headlessWindow is true', () => {
    expect(buildBrowserWindowRuntimeOptions(true)).toEqual({
      show: false,
      skipTaskbar: true,
      paintWhenInitiallyHidden: true,
      webPreferences: {
        backgroundThrottling: false,
      },
    });
  });

  it('returns empty overrides when headlessWindow is false', () => {
    expect(buildBrowserWindowRuntimeOptions(false)).toEqual({
      webPreferences: {},
    });
  });
});
