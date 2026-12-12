import {
  formatAuxiliaryResourceKey,
  type AuxiliaryClosedEvent,
  type AuxiliaryOpenResult,
  type AuxiliaryWindowTarget,
} from './ipcContract';

export interface AuxiliaryBrowserWindowLike {
  isDestroyed(): boolean;
  show(): void;
  focus(): void;
  close(): void;
  on(event: 'closed', listener: () => void): unknown;
  webContents: {
    send(channel: string, payload: unknown): void;
  };
}

export interface AuxiliaryWindowEntry {
  windowId: string;
  resourceKey: string;
  target: AuxiliaryWindowTarget;
  window: AuxiliaryBrowserWindowLike;
}

export interface AuxiliaryWindowManagerOptions {
  createWindow: (target: AuxiliaryWindowTarget, windowId: string) => AuxiliaryBrowserWindowLike;
  onAuxiliaryClosed?: (event: AuxiliaryClosedEvent) => void;
  headless?: boolean;
}

/**
 * Manages Electron auxiliary (Pop-out) windows for editor tabs and Oscilloscope:
 * prevents duplicate pop-outs by focusing existing windows, notifies main on close
 * for automatic dock return, and closes all auxiliary windows when main exits.
 */
export class AuxiliaryWindowManager {
  private readonly createWindow: AuxiliaryWindowManagerOptions['createWindow'];
  private readonly onAuxiliaryClosed?: AuxiliaryWindowManagerOptions['onAuxiliaryClosed'];
  private readonly headless: boolean;
  private readonly windowsById = new Map<string, AuxiliaryWindowEntry>();
  private readonly windowIdByResourceKey = new Map<string, string>();
  private mainWindow: AuxiliaryBrowserWindowLike | null = null;
  private isClosingAll = false;
  private nextSeq = 1;

  constructor(options: AuxiliaryWindowManagerOptions) {
    this.createWindow = options.createWindow;
    this.onAuxiliaryClosed = options.onAuxiliaryClosed;
    this.headless = options.headless ?? false;
  }

  attachMainWindow(mainWindow: AuxiliaryBrowserWindowLike): void {
    this.mainWindow = mainWindow;
    mainWindow.on('closed', () => {
      this.closeAll();
    });
  }

  openAuxiliaryWindow(target: AuxiliaryWindowTarget): AuxiliaryOpenResult {
    const resourceKey = formatAuxiliaryResourceKey(target);
    const existingId = this.windowIdByResourceKey.get(resourceKey);
    if (existingId) {
      const existing = this.windowsById.get(existingId);
      if (existing && !existing.window.isDestroyed()) {
        if (!this.headless) {
          existing.window.show();
          existing.window.focus();
        }
        return { windowId: existingId, resourceKey, reused: true };
      }
      this.windowIdByResourceKey.delete(resourceKey);
      this.windowsById.delete(existingId);
    }

    const windowId = `aux-${this.nextSeq++}`;
    const win = this.createWindow(target, windowId);
    const entry: AuxiliaryWindowEntry = {
      windowId,
      resourceKey,
      target,
      window: win,
    };
    this.windowsById.set(windowId, entry);
    this.windowIdByResourceKey.set(resourceKey, windowId);

    win.on('closed', () => {
      const removed = this.removeEntry(windowId, resourceKey);
      if (!removed) {
        return;
      }
      if (!this.isClosingAll && (!this.mainWindow || !this.mainWindow.isDestroyed())) {
        this.onAuxiliaryClosed?.({
          windowId,
          resourceKey,
          target: removed.target,
        });
      }
    });

    return { windowId, resourceKey, reused: false };
  }

  private removeEntry(windowId: string, resourceKey: string): AuxiliaryWindowEntry | null {
    const removed = this.windowsById.get(windowId) ?? null;
    if (!removed) {
      return null;
    }
    this.windowsById.delete(windowId);
    if (this.windowIdByResourceKey.get(resourceKey) === windowId) {
      this.windowIdByResourceKey.delete(resourceKey);
    }
    return removed;
  }

  closeAuxiliaryWindow(windowId: string): boolean {
    const entry = this.windowsById.get(windowId);
    if (!entry) {
      return false;
    }
    if (!entry.window.isDestroyed()) {
      entry.window.close();
    } else {
      this.removeEntry(windowId, entry.resourceKey);
    }
    return true;
  }

  closeAll(options?: { notifyClosed?: boolean }): number {
    const entries = [...this.windowsById.values()];
    if (options?.notifyClosed) {
      for (const entry of entries) {
        this.closeAuxiliaryWindow(entry.windowId);
      }
      return entries.length;
    }

    this.isClosingAll = true;
    try {
      for (const entry of entries) {
        if (!entry.window.isDestroyed()) {
          entry.window.close();
        }
      }
      this.windowsById.clear();
      this.windowIdByResourceKey.clear();
    } finally {
      this.isClosingAll = false;
    }
    return entries.length;
  }

  getOpenWindows(): Array<{ windowId: string; resourceKey: string; target: AuxiliaryWindowTarget }> {
    return [...this.windowsById.values()].map(({ windowId, resourceKey, target }) => ({
      windowId,
      resourceKey,
      target,
    }));
  }

  broadcastToAuxiliaries(channel: string, payload: unknown): void {
    for (const entry of this.windowsById.values()) {
      if (!entry.window.isDestroyed()) {
        entry.window.webContents.send(channel, payload);
      }
    }
  }
}
