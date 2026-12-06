import type { AppUpdateSource, AppUpdateStatus } from './ipcContract';

export interface AppUpdaterLike {
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  on(event: string, listener: (...args: any[]) => void): unknown;
  checkForUpdates(): Promise<unknown>;
  quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean): void;
}

export interface AutoUpdateServiceOptions {
  updater: AppUpdaterLike;
  isPackaged: boolean;
  currentVersion: string;
  onStatusChange?: (status: AppUpdateStatus) => void;
  prepareQuitAndInstall?: () => Promise<boolean> | boolean;
  onBeforeQuitAndInstall?: () => void;
}

function clampPercent(rawPercent: unknown): number {
  if (typeof rawPercent !== 'number' || !Number.isFinite(rawPercent)) {
    return 0;
  }
  return Math.min(100, Math.max(0, rawPercent));
}

function formatErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return typeof error === 'string' && error.length > 0 ? error : 'Unknown update error';
}

/**
 * Main-process auto-update state machine backed by an injectable AppUpdaterLike adapter.
 */
export class AutoUpdateService {
  private readonly updater: AppUpdaterLike;
  private readonly isPackaged: boolean;
  private readonly currentVersion: string;
  private readonly onStatusChange?: (status: AppUpdateStatus) => void;
  private readonly prepareQuitAndInstall?: () => Promise<boolean> | boolean;
  private readonly onBeforeQuitAndInstall?: () => void;
  private status: AppUpdateStatus = { state: 'idle' };
  private activeSource: AppUpdateSource = 'auto';
  private activeVersion = '';
  private startupChecked = false;

  constructor(options: AutoUpdateServiceOptions) {
    this.updater = options.updater;
    this.isPackaged = options.isPackaged;
    this.currentVersion = options.currentVersion;
    this.onStatusChange = options.onStatusChange;
    this.prepareQuitAndInstall = options.prepareQuitAndInstall;
    this.onBeforeQuitAndInstall = options.onBeforeQuitAndInstall;

    this.updater.autoDownload = true;
    this.updater.autoInstallOnAppQuit = true;
    this.bindUpdaterEvents();
  }

  getStatus(): AppUpdateStatus {
    return this.status;
  }

  getCurrentVersion(): string {
    return this.currentVersion;
  }

  async checkOnStartup(): Promise<AppUpdateStatus> {
    if (this.startupChecked) {
      return this.status;
    }
    this.startupChecked = true;
    return this.checkForUpdates('auto');
  }

  async checkForUpdates(source: AppUpdateSource = 'manual'): Promise<AppUpdateStatus> {
    if (!this.isPackaged) {
      if (source === 'manual') {
        this.setStatus({ state: 'unsupported', reason: 'not-packaged', source: 'manual' });
      }
      return this.status;
    }

    if (
      this.status.state === 'checking' ||
      this.status.state === 'available' ||
      this.status.state === 'downloading'
    ) {
      if (source === 'manual' && this.status.source !== 'manual') {
        this.activeSource = 'manual';
        this.setStatus({ ...this.status, source: 'manual' });
      }
      return this.status;
    }

    this.activeSource = source;
    this.setStatus({ state: 'checking', source });

    try {
      await this.updater.checkForUpdates();
    } catch (error) {
      if (this.status.state !== 'error') {
        this.setStatus({
          state: 'error',
          message: formatErrorMessage(error),
          source: this.activeSource,
        });
      }
    }

    return this.status;
  }

  async quitAndInstall(): Promise<boolean> {
    if (this.status.state !== 'downloaded') {
      return false;
    }

    if (this.prepareQuitAndInstall) {
      const approved = await this.prepareQuitAndInstall();
      if (!approved) {
        return false;
      }
    }

    this.onBeforeQuitAndInstall?.();
    this.updater.quitAndInstall(false, true);
    return true;
  }

  private bindUpdaterEvents(): void {
    this.updater.on('checking-for-update', () => {
      if (this.status.state !== 'checking') {
        this.setStatus({ state: 'checking', source: this.activeSource });
      }
    });

    this.updater.on('update-available', (info?: { version?: string }) => {
      this.activeVersion = info?.version ?? '';
      this.setStatus({
        state: 'available',
        version: this.activeVersion,
        source: this.activeSource,
      });
    });

    this.updater.on('download-progress', (progress?: { percent?: number }) => {
      this.setStatus({
        state: 'downloading',
        version: this.activeVersion,
        percent: clampPercent(progress?.percent),
        source: this.activeSource,
      });
    });

    this.updater.on('update-downloaded', (info?: { version?: string }) => {
      const version = info?.version ?? this.activeVersion;
      this.activeVersion = version;
      this.setStatus({
        state: 'downloaded',
        version,
        source: this.activeSource,
      });
    });

    this.updater.on('update-not-available', () => {
      this.setStatus({
        state: 'up-to-date',
        currentVersion: this.currentVersion,
        source: this.activeSource,
      });
    });

    this.updater.on('error', (error: unknown) => {
      this.setStatus({
        state: 'error',
        message: formatErrorMessage(error),
        source: this.activeSource,
      });
    });
  }

  private setStatus(next: AppUpdateStatus): void {
    this.status = next;
    this.onStatusChange?.(next);
  }
}
