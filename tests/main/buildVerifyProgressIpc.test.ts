import { describe, expect, it, vi } from 'vitest';
import { InMemoryStorage } from '../../src/core/persistence/WorkspacePersistence';
import { STAGE_1_1_STARTER_MAIN_C } from '../../src/core/starter/starterFiles';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { IPC_CHANNELS } from '../../src/main/ipcContract';
import { registerWorkspaceIpcHandlers, type IpcMainLike } from '../../src/main/ipcHandlers';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';

function createFakeIpcMain() {
  const handlers = new Map<string, (event: unknown, ...args: any[]) => unknown>();
  const ipcMain: IpcMainLike = {
    handle: vi.fn((channel: string, listener: (event: unknown, ...args: any[]) => unknown) => {
      handlers.set(channel, listener);
    }),
    on: vi.fn(),
  };
  return {
    ipcMain,
    invoke: (channel: string, ...args: unknown[]) => {
      const handler = handlers.get(channel);
      if (!handler) {
        throw new Error(`No handler registered for ${channel}`);
      }
      return handler({}, ...args);
    },
  };
}

describe('buildVerify Progress IPC & InMemoryWorkspaceBridge', () => {
  it('emits scoped verifyRunId progress events in createInMemoryWorkspaceBridge only when verifyRunId is provided', async () => {
    const bridge = createInMemoryWorkspaceBridge(new NativeCompilerToolchain());
    const events: Array<{ verifyRunId: string; stageId: string; phase: string }> = [];
    const unsubscribe = bridge.onBuildVerifyProgress?.((ev) => events.push(ev));

    const playerFiles = [{ path: 'src/main.c', content: STAGE_1_1_STARTER_MAIN_C, mtimeSeq: 1 }];

    // 1. With verifyRunId -> emits compile, link
    const scopedRes = await bridge.buildVerify(playerFiles, '1-2', undefined, undefined, {
      verifyRunId: 'run-1',
    });
    expect(scopedRes.ok).toBe(true);
    expect(events).toEqual([
      { verifyRunId: 'run-1', stageId: '1-2', phase: 'compile' },
      { verifyRunId: 'run-1', stageId: '1-2', phase: 'link' },
    ]);

    // 2. Without verifyRunId (e.g. background regression recheck) -> emits nothing
    events.length = 0;
    const unscopedRes = await bridge.buildVerify(playerFiles, '1-2');
    expect(unscopedRes.ok).toBe(true);
    expect(events).toEqual([]);

    unsubscribe?.();
  });

  it('forwards verifyRunId build progress over Electron IPC only when verifyRunId is provided', async () => {
    const { ipcMain, invoke } = createFakeIpcMain();
    const sent: Array<{ channel: string; payload: unknown }> = [];
    const fakeMainWindow = {
      isDestroyed: () => false,
      webContents: {
        send: (channel: string, payload: unknown) => {
          sent.push({ channel, payload });
        },
      },
    };

    registerWorkspaceIpcHandlers(new InMemoryStorage(), {
      ipcMain,
      getMainWindow: () => fakeMainWindow as any,
    });

    const playerFiles = [{ path: 'src/main.c', content: STAGE_1_1_STARTER_MAIN_C, mtimeSeq: 1 }];

    const scopedRes = (await invoke(
      IPC_CHANNELS.BUILD_VERIFY,
      playerFiles,
      '1-2',
      undefined,
      undefined,
      { verifyRunId: 'ipc-run-1' },
    )) as { ok: boolean };
    expect(scopedRes.ok).toBe(true);
    expect(sent).toEqual([
      {
        channel: (IPC_CHANNELS as Record<string, string>).BUILD_VERIFY_PROGRESS_EVENT,
        payload: { verifyRunId: 'ipc-run-1', stageId: '1-2', phase: 'compile' },
      },
      {
        channel: (IPC_CHANNELS as Record<string, string>).BUILD_VERIFY_PROGRESS_EVENT,
        payload: { verifyRunId: 'ipc-run-1', stageId: '1-2', phase: 'link' },
      },
    ]);

    sent.length = 0;
    const unscopedRes = (await invoke(
      IPC_CHANNELS.BUILD_VERIFY,
      playerFiles,
      '1-2',
    )) as { ok: boolean };
    expect(unscopedRes.ok).toBe(true);
    expect(sent).toEqual([]);
  });

  it('exposes buildVerify options and onBuildVerifyProgress on preload bridge', async () => {
    vi.resetModules();
    const exposedApis = new Map<string, Record<string, (...args: any[]) => any>>();
    const invokeMock = vi.fn(async () => ({ ok: true }));
    const onMock = vi.fn();
    const removeListenerMock = vi.fn();

    vi.doMock('electron', () => ({
      contextBridge: {
        exposeInMainWorld: vi.fn((key: string, api: Record<string, (...args: any[]) => any>) => {
          exposedApis.set(key, api);
        }),
      },
      ipcRenderer: {
        invoke: invokeMock,
        send: vi.fn(),
        on: onMock,
        removeListener: removeListenerMock,
      },
    }));

    await import('../../src/main/preload');
    const api = exposedApis.get('chargeCraftApi');
    expect(api).toBeDefined();

    await api!.buildVerify([], '1-2', undefined, undefined, { verifyRunId: 'pre-1' });
    expect(invokeMock).toHaveBeenCalledWith(
      IPC_CHANNELS.BUILD_VERIFY,
      [],
      '1-2',
      undefined,
      undefined,
      { verifyRunId: 'pre-1' },
    );

    const listener = vi.fn();
    const unsubscribe = api!.onBuildVerifyProgress(listener);
    expect(onMock).toHaveBeenCalledWith(
      (IPC_CHANNELS as Record<string, string>).BUILD_VERIFY_PROGRESS_EVENT,
      expect.any(Function),
    );
    unsubscribe();
    expect(removeListenerMock).toHaveBeenCalledTimes(1);

    vi.doUnmock('electron');
  });
});
