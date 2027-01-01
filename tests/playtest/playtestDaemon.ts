import type { Page } from '@playwright/test';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cleanupUserDataDir, launchIsolatedElectron } from '../electron/electronHarness';
import { seedStageEntrySave } from '../fixtures/stageSeedBuilder';
import { observeVisibleUi, type UiObservation } from './uiObserver';

export interface ClickOptions {
  selector: string;
  button?: 'left' | 'right' | 'middle';
  clickCount?: number;
  timeoutMs?: number;
}

export interface HoverOptions {
  selector: string;
  timeoutMs?: number;
}

export interface PressOptions {
  key: string;
}

export interface DragOptions {
  sourceSelector: string;
  targetSelector: string;
  timeoutMs?: number;
}

export interface EditOptions {
  content: string;
  selector?: string;
  clearFirst?: boolean;
  timeoutMs?: number;
}

export interface PlaytestDriver {
  observe(): Promise<UiObservation>;
  click(options: ClickOptions): Promise<void>;
  hover(options: HoverOptions): Promise<void>;
  press(options: PressOptions): Promise<void>;
  drag(options: DragOptions): Promise<void>;
  edit(options: EditOptions): Promise<void>;
  screenshot(filePath: string): Promise<void>;
  close(): Promise<void>;
}

export interface PlaytestHttpServerOptions {
  sessionDir: string;
  driver: PlaytestDriver;
  port?: number;
  onStop?: () => void;
}

export interface PlaytestServerHandle {
  port: number;
  sessionDir: string;
  initialScreenshotPath: string;
  stop: () => Promise<void>;
}

export interface LaunchPlaytestDaemonOptions {
  sessionDir: string;
  seedStage?: string;
  headed?: boolean;
  port?: number;
  onStop?: () => void;
}

const DEFAULT_ACTION_TIMEOUT_MS = 5000;

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw) as Record<string, unknown>);
      } catch (err) {
        reject(new Error(`Invalid JSON body: ${err instanceof Error ? err.message : String(err)}`));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
  });
  res.end(body);
}

export function isPointerInterceptError(message: string): boolean {
  return /intercepts pointer events|element is not visible|not receiving pointer events/i.test(
    message,
  );
}

export async function enrichActionErrorWithInterception(
  err: unknown,
  detectIntercept: () => Promise<string | null>,
): Promise<Error> {
  const baseError = err instanceof Error ? err : new Error(String(err));
  if (
    isPointerInterceptError(baseError.message) ||
    !/timeout\s+\d+ms\s+exceeded/i.test(baseError.message)
  ) {
    return baseError;
  }

  let reason: string | null = null;
  try {
    reason = await detectIntercept();
  } catch {
    return baseError;
  }

  if (reason) {
    return new Error(`${baseError.message}\nDetected pointer interception: ${reason}`);
  }
  return baseError;
}

async function detectPointerInterception(page: Page, selector: string): Promise<string | null> {
  try {
    return await page
      .locator(selector)
      .first()
      .evaluate(
        (el) => {
          const rect = el.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) {
            return null;
          }
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          const hit = document.elementFromPoint(cx, cy);
          if (!hit || hit === el || el.contains(hit)) {
            return null;
          }
          const tag = hit.tagName.toLowerCase();
          const testId = hit.getAttribute('data-testid');
          const label = testId ? `<${tag} data-testid="${testId}">` : `<${tag}>`;
          return `${label} intercepts pointer events`;
        },
        undefined,
        { timeout: 500 },
      );
  } catch {
    return null;
  }
}

export async function createElectronPlaytestDriver(options: {
  seedStage?: string;
  headed?: boolean;
}): Promise<PlaytestDriver> {
  const userDataDir = mkdtempSync(join(tmpdir(), 'charge-craft-playtest-'));
  try {
    if (options.seedStage) {
      await seedStageEntrySave({ userDataDir, stageId: options.seedStage });
    }
    const session = await launchIsolatedElectron({
      userDataDir,
      headlessWindow: !options.headed,
    });
    const { page } = session;
    await page
      .locator('[data-testid="home-screen"], [data-testid="docked-workbench-shell"]')
      .first()
      .waitFor({ state: 'visible', timeout: 15_000 });

    return {
      async observe() {
        return page.evaluate(observeVisibleUi as unknown as () => UiObservation);
      },
      async click(opts) {
        const timeout = opts.timeoutMs ?? DEFAULT_ACTION_TIMEOUT_MS;
        try {
          await page.locator(opts.selector).first().click({
            button: opts.button ?? 'left',
            clickCount: opts.clickCount ?? 1,
            timeout,
          });
        } catch (err) {
          throw await enrichActionErrorWithInterception(err, () =>
            detectPointerInterception(page, opts.selector),
          );
        }
      },
      async hover(opts) {
        const timeout = opts.timeoutMs ?? DEFAULT_ACTION_TIMEOUT_MS;
        try {
          await page.locator(opts.selector).first().hover({ timeout });
        } catch (err) {
          throw await enrichActionErrorWithInterception(err, () =>
            detectPointerInterception(page, opts.selector),
          );
        }
      },
      async press(opts) {
        await page.keyboard.press(opts.key);
      },
      async drag(opts) {
        const timeout = opts.timeoutMs ?? DEFAULT_ACTION_TIMEOUT_MS;
        try {
          await page
            .locator(opts.sourceSelector)
            .first()
            .dragTo(page.locator(opts.targetSelector).first(), { timeout });
        } catch (err) {
          throw await enrichActionErrorWithInterception(err, () =>
            detectPointerInterception(page, opts.sourceSelector),
          );
        }
      },
      async edit(opts) {
        const timeout = opts.timeoutMs ?? DEFAULT_ACTION_TIMEOUT_MS;
        const selector = opts.selector ?? '.cm-content';
        const target = page.locator(selector).first();
        try {
          await target.click({ timeout });
          if (opts.clearFirst !== false) {
            await page.keyboard.press('ControlOrMeta+a');
          }
          await page.keyboard.insertText(opts.content);
        } catch (err) {
          throw await enrichActionErrorWithInterception(err, () =>
            detectPointerInterception(page, selector),
          );
        }
      },
      async screenshot(filePath: string) {
        const base64 = await session.electronApp.evaluate(async ({ BrowserWindow }) => {
          const win = BrowserWindow.getAllWindows()[0];
          if (!win) {
            throw new Error('No Electron BrowserWindow available for screenshot');
          }
          const image = await win.webContents.capturePage();
          return image.toPNG().toString('base64');
        });
        writeFileSync(filePath, Buffer.from(base64, 'base64'));
      },
      async close() {
        try {
          await session.close();
        } finally {
          cleanupUserDataDir(userDataDir);
        }
      },
    };
  } catch (err) {
    cleanupUserDataDir(userDataDir);
    throw err;
  }
}

export async function startPlaytestHttpServer(
  options: PlaytestHttpServerOptions,
): Promise<PlaytestServerHandle> {
  const { sessionDir, driver, onStop } = options;
  mkdirSync(sessionDir, { recursive: true });

  let stepCounter = 0;
  let closed = false;
  let queue: Promise<void> = Promise.resolve();

  const nextScreenshotPath = (actionName: string): string => {
    stepCounter += 1;
    const seq = String(stepCounter).padStart(3, '0');
    const safeAction = actionName.replace(/[^a-z0-9_-]/gi, '-');
    return join(sessionDir, `${seq}-${safeAction}.png`);
  };

  const enqueue = <T>(fn: () => Promise<T>): Promise<T> => {
    const run = queue.then(fn, fn);
    queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };

  const respondWithScreenshot = async (
    res: ServerResponse,
    actionName: string,
    extra: Record<string, unknown> = {},
  ) => {
    const screenshotPath = nextScreenshotPath(actionName);
    await driver.screenshot(screenshotPath);
    sendJson(res, 200, { ok: true, screenshotPath, ...extra });
  };

  const initialScreenshotPath = nextScreenshotPath('start');
  await driver.screenshot(initialScreenshotPath);

  const server = createServer((req, res) => {
    const method = req.method ?? 'GET';
    const urlPath = (req.url ?? '/').split('?')[0];

    if (method === 'GET' && urlPath === '/health') {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      sendJson(res, 200, { ok: true, pid: process.pid, port, sessionDir });
      return;
    }

    if (method !== 'POST') {
      sendJson(res, 405, { ok: false, error: `Method ${method} not allowed` });
      return;
    }

    void enqueue(async () => {
      try {
        const body = await readJsonBody(req);

        if (urlPath === '/observe') {
          const observation = await driver.observe();
          await respondWithScreenshot(res, 'observe', { observation });
          return;
        }

        if (urlPath === '/click') {
          const selector = String(body.selector ?? '');
          if (!selector) {
            sendJson(res, 400, { ok: false, error: 'Missing required "selector"' });
            return;
          }
          await driver.click({
            selector,
            button: body.button as ClickOptions['button'],
            clickCount: typeof body.clickCount === 'number' ? body.clickCount : undefined,
            timeoutMs: typeof body.timeoutMs === 'number' ? body.timeoutMs : undefined,
          });
          await respondWithScreenshot(res, 'click');
          return;
        }

        if (urlPath === '/hover') {
          const selector = String(body.selector ?? '');
          if (!selector) {
            sendJson(res, 400, { ok: false, error: 'Missing required "selector"' });
            return;
          }
          await driver.hover({
            selector,
            timeoutMs: typeof body.timeoutMs === 'number' ? body.timeoutMs : undefined,
          });
          await respondWithScreenshot(res, 'hover');
          return;
        }

        if (urlPath === '/press') {
          const key = String(body.key ?? '');
          if (!key) {
            sendJson(res, 400, { ok: false, error: 'Missing required "key"' });
            return;
          }
          await driver.press({ key });
          await respondWithScreenshot(res, 'press');
          return;
        }

        if (urlPath === '/drag') {
          const sourceSelector = String(body.sourceSelector ?? '');
          const targetSelector = String(body.targetSelector ?? '');
          if (!sourceSelector || !targetSelector) {
            sendJson(res, 400, {
              ok: false,
              error: 'Missing required "sourceSelector" and "targetSelector"',
            });
            return;
          }
          await driver.drag({
            sourceSelector,
            targetSelector,
            timeoutMs: typeof body.timeoutMs === 'number' ? body.timeoutMs : undefined,
          });
          await respondWithScreenshot(res, 'drag');
          return;
        }

        if (urlPath === '/edit') {
          if (typeof body.content !== 'string') {
            sendJson(res, 400, { ok: false, error: 'Missing required string "content"' });
            return;
          }
          await driver.edit({
            content: body.content,
            selector: typeof body.selector === 'string' ? body.selector : undefined,
            clearFirst: typeof body.clearFirst === 'boolean' ? body.clearFirst : undefined,
            timeoutMs: typeof body.timeoutMs === 'number' ? body.timeoutMs : undefined,
          });
          await respondWithScreenshot(res, 'edit');
          return;
        }

        if (urlPath === '/stop') {
          sendJson(res, 200, { ok: true, stopped: true });
          await stop();
          onStop?.();
          return;
        }

        sendJson(res, 404, { ok: false, error: `Unknown endpoint: ${urlPath}` });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        const intercepted = isPointerInterceptError(message);
        sendJson(res, intercepted ? 409 : 500, {
          ok: false,
          intercepted,
          error: message,
        });
      }
    });
  });

  const stop = async () => {
    if (closed) return;
    closed = true;
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
    await driver.close();
  };

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.port ?? 0, '127.0.0.1', () => {
      server.off('error', reject);
      resolve();
    });
  });

  const addr = server.address();
  const boundPort = typeof addr === 'object' && addr ? addr.port : 0;

  return {
    port: boundPort,
    sessionDir,
    initialScreenshotPath,
    stop,
  };
}

export async function postPlaytestJson(
  port: number,
  path: string,
  body: unknown = {},
): Promise<{ status: number; data: Record<string, unknown> }> {
  const res = await fetch(`http://127.0.0.1:${port}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: res.status, data: (await res.json()) as Record<string, unknown> };
}

export async function startPlaytestDaemon(
  options: LaunchPlaytestDaemonOptions,
): Promise<PlaytestServerHandle> {
  const driver = await createElectronPlaytestDriver({
    seedStage: options.seedStage,
    headed: options.headed,
  });

  try {
    return await startPlaytestHttpServer({
      sessionDir: options.sessionDir,
      driver,
      port: options.port,
      onStop: options.onStop,
    });
  } catch (err) {
    await driver.close();
    throw err;
  }
}
