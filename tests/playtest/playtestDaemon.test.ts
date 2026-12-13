import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  enrichActionErrorWithInterception,
  isPointerInterceptError,
  postPlaytestJson as postJson,
  startPlaytestHttpServer,
  type PlaytestDriver,
  type PlaytestServerHandle,
} from './playtestDaemon';
import type { UiObservation } from './uiObserver';

function createStubObservation(): UiObservation {
  return {
    screen: 'workbench',
    home: null,
    hud: { activeMode: 'Lab & Code', badges: [] },
    statusBar: { stage: 'Stage 0-1', mcu: 'IDLE', diagnostics: '0 errors', memory: null },
    modals: {
      stageGoalDialog: null,
      spotlight: null,
      verifyClearModal: null,
      techTreeOverlay: null,
      buildPipelineOverlay: null,
      saveManagerModal: null,
      homeNewSaveModal: null,
    },
    leftSidebar: {
      activeView: 'briefing',
      explorerFiles: ['src/main.c'],
      briefingText: 'Turn on STATUS LED',
      docsText: null,
      searchText: null,
    },
    editor: {
      tabs: [{ paneId: 'primary', title: 'src/main.c', active: true, readOnly: false, dirty: false }],
      activeFile: 'src/main.c',
      code: 'int main(void) { return 0; }',
      docViewText: null,
      inlineDiagnostics: [],
    },
    testbed: {
      visible: true,
      status: 'IDLE',
      clock: '10 MHz',
      leds: { statusLed: 'OFF', faultLed: 'OFF', contactorCoil: 'OPEN', auxInput: 'OFF' },
      analogVoltagesText: null,
      evse: null,
      verifyFeedback: { visible: false, statusText: null, text: null },
    },
    bottomPanel: {
      visible: true,
      activeTab: 'Auto-Error / Diag (0)',
      diagnostics: [],
      rawLog: null,
      uartOutput: null,
      oscilloscopeVisible: false,
    },
    layoutAnomalies: [],
  };
}

function createFakeDriver(): PlaytestDriver {
  return {
    observe: vi.fn(async () => createStubObservation()),
    click: vi.fn(async () => {}),
    hover: vi.fn(async () => {}),
    press: vi.fn(async () => {}),
    drag: vi.fn(async () => {}),
    edit: vi.fn(async () => {}),
    screenshot: vi.fn(async (filePath: string) => {
      writeFileSync(filePath, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    }),
    close: vi.fn(async () => {}),
  };
}

describe('playtestDaemon HTTP server', () => {
  const tempDirs: string[] = [];
  let handle: PlaytestServerHandle | null = null;

  afterEach(async () => {
    if (handle) {
      await handle.stop();
      handle = null;
    }
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('records sequential PNG screenshots across start, observe, click, hover, press, drag, edit, and stop', async () => {
    const sessionDir = mkdtempSync(join(tmpdir(), 'playtest-daemon-unit-'));
    tempDirs.push(sessionDir);
    const driver = createFakeDriver();

    handle = await startPlaytestHttpServer({
      sessionDir,
      driver,
      port: 0,
    });

    const health = await fetch(`http://127.0.0.1:${handle.port}/health`);
    expect(health.status).toBe(200);

    const obsRes = await postJson(handle.port, '/observe');
    expect(obsRes.status).toBe(200);
    expect(obsRes.data.ok).toBe(true);
    expect((obsRes.data.observation as UiObservation).screen).toBe('workbench');

    expect((await postJson(handle.port, '/click', { selector: '[data-testid="verify-btn"]' })).status).toBe(200);
    expect((await postJson(handle.port, '/hover', { selector: '[data-testid="testbed-led-status"]' })).status).toBe(200);
    expect((await postJson(handle.port, '/press', { key: 'Escape' })).status).toBe(200);
    expect(
      (await postJson(handle.port, '/drag', { sourceSelector: '#a', targetSelector: '#b' })).status,
    ).toBe(200);
    expect((await postJson(handle.port, '/edit', { content: 'int x = 1;' })).status).toBe(200);

    const pngs = readdirSync(sessionDir)
      .filter((f) => f.endsWith('.png'))
      .sort();
    expect(pngs).toEqual([
      '001-start.png',
      '002-observe.png',
      '003-click.png',
      '004-hover.png',
      '005-press.png',
      '006-drag.png',
      '007-edit.png',
    ]);
    expect(existsSync(join(sessionDir, '001-start.png'))).toBe(true);

    const stopRes = await postJson(handle.port, '/stop');
    expect(stopRes.status).toBe(200);
    expect(stopRes.data.ok).toBe(true);
    expect(driver.close).toHaveBeenCalledTimes(1);
    handle = null;
  });

  it('propagates pointer-intercept errors from click/edit with intercepted=true', async () => {
    const sessionDir = mkdtempSync(join(tmpdir(), 'playtest-daemon-intercept-'));
    tempDirs.push(sessionDir);
    const driver = createFakeDriver();
    vi.mocked(driver.click).mockRejectedValueOnce(
      new Error('<div data-testid="stage-goal-dialog-backdrop"> intercepts pointer events'),
    );

    handle = await startPlaytestHttpServer({
      sessionDir,
      driver,
      port: 0,
    });

    const res = await postJson(handle.port, '/click', { selector: '.cm-content' });
    expect(res.status).toBe(409);
    expect(res.data.ok).toBe(false);
    expect(res.data.intercepted).toBe(true);
    expect(String(res.data.error)).toContain('intercepts pointer events');
  });

  it('enriches timeout errors with pointer interception details when detectIntercept finds a blocker', async () => {
    const timeoutErr = new Error('locator.click: Timeout 1200ms exceeded.');
    const detectIntercept = vi.fn(
      async () => '<div data-testid="stage-goal-dialog-backdrop"> intercepts pointer events',
    );

    const enriched = await enrichActionErrorWithInterception(timeoutErr, detectIntercept);

    expect(detectIntercept).toHaveBeenCalledTimes(1);
    expect(isPointerInterceptError(enriched.message)).toBe(true);
    expect(enriched.message).toContain('Timeout 1200ms exceeded.');
    expect(enriched.message).toContain('stage-goal-dialog-backdrop');
  });

  it('returns the original timeout error when detectIntercept returns null or rejects', async () => {
    const timeoutErr = new Error('locator.click: Timeout 1200ms exceeded.');

    const noBlocker = await enrichActionErrorWithInterception(timeoutErr, async () => null);
    expect(noBlocker).toBe(timeoutErr);
    expect(isPointerInterceptError(noBlocker.message)).toBe(false);

    const rejected = await enrichActionErrorWithInterception(timeoutErr, async () => {
      throw new Error('evaluate failed');
    });
    expect(rejected).toBe(timeoutErr);
    expect(isPointerInterceptError(rejected.message)).toBe(false);
  });

  it('skips detectIntercept when error already indicates interception or is not a timeout', async () => {
    const alreadyIntercepted = new Error('<div> intercepts pointer events');
    const detectIntercept = vi.fn(async () => 'should not be called');

    const res1 = await enrichActionErrorWithInterception(alreadyIntercepted, detectIntercept);
    expect(res1).toBe(alreadyIntercepted);
    expect(detectIntercept).not.toHaveBeenCalled();

    const nonTimeout = new Error('Target page, context or browser has been closed');
    const res2 = await enrichActionErrorWithInterception(nonTimeout, detectIntercept);
    expect(res2).toBe(nonTimeout);
    expect(detectIntercept).not.toHaveBeenCalled();
  });
});
