import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  postPlaytestJson as postJson,
  startPlaytestDaemon,
  type PlaytestServerHandle,
} from '../playtest/playtestDaemon';
import type { UiObservation } from '../playtest/uiObserver';

const REPO_ROOT = resolve(__dirname, '../..');
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function isPidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

test.describe('Playtest daemon & CLI E2E', () => {
  test('enforces real pointer-intercept errors when modal blocks editor and reads full CodeMirror buffer', async () => {
    const sessionDir = mkdtempSync(join(tmpdir(), 'charge-craft-playtest-e2e-'));
    let daemon: PlaytestServerHandle | null = null;

    try {
      daemon = await startPlaytestDaemon({
        sessionDir,
        seedStage: '1-1',
        headed: false,
      });

      const obsHome = await postJson(daemon.port, '/observe');
      expect(obsHome.data).toMatchObject({ ok: true });
      expect(obsHome.status).toBe(200);
      expect((obsHome.data.observation as UiObservation).screen).toBe('home');

      expect((await postJson(daemon.port, '/click', { selector: '[data-testid="home-continue-btn"]' })).status).toBe(200);
      expect((await postJson(daemon.port, '/click', { selector: '[data-testid="tech-node-1-1"]' })).status).toBe(200);
      expect((await postJson(daemon.port, '/click', { selector: '[data-testid="tech-inspector-go-btn"]' })).status).toBe(200);

      // StageGoalDialog is now open and should intercept pointer actions targeting the editor
      const obsBlocked = await postJson(daemon.port, '/observe');
      expect((obsBlocked.data.observation as UiObservation).modals.stageGoalDialog?.visible).toBe(true);

      const blockedClick = await postJson(daemon.port, '/click', {
        selector: '.cm-content',
        timeoutMs: 3000,
      });
      expect(blockedClick.status, JSON.stringify(blockedClick.data)).toBe(409);
      expect(blockedClick.data.ok).toBe(false);
      expect(blockedClick.data.intercepted).toBe(true);

      const blockedEdit = await postJson(daemon.port, '/edit', {
        content: 'int blocked = 1;',
        timeoutMs: 3000,
      });
      expect(blockedEdit.status, JSON.stringify(blockedEdit.data)).toBe(409);
      expect(blockedEdit.data.ok).toBe(false);
      expect(blockedEdit.data.intercepted).toBe(true);

      // Dismiss StageGoalDialog using real click
      expect(
        (await postJson(daemon.port, '/click', { selector: '[data-testid="stage-goal-dialog-cta-btn"]' })).status,
      ).toBe(200);

      // Now edit a 120-line buffer and verify full buffer observation
      const longSource = [
        '#include <stdint.h>',
        ...Array.from({ length: 118 }, (_, i) => `// line_${i + 1}`),
        'int main(void) { return 0; }',
      ].join('\n');

      const editRes = await postJson(daemon.port, '/edit', { content: longSource });
      expect(editRes.status).toBe(200);
      expect(editRes.data.ok).toBe(true);

      const obsAfterEdit = await postJson(daemon.port, '/observe');
      const obs = obsAfterEdit.data.observation as UiObservation;
      expect(obs.editor.code).toBe(longSource);
      expect(obs.editor.code?.split('\n')).toHaveLength(120);

      const pngs = readdirSync(sessionDir)
        .filter((f) => f.endsWith('.png'))
        .sort();
      expect(pngs.length).toBeGreaterThanOrEqual(7);
      const firstPng = readFileSync(join(sessionDir, pngs[0]));
      expect(firstPng.subarray(0, 8).equals(PNG_MAGIC)).toBe(true);

      const stopRes = await postJson(daemon.port, '/stop');
      expect(stopRes.status).toBe(200);
      expect(stopRes.data.ok).toBe(true);
      daemon = null;
    } finally {
      if (daemon) {
        await daemon.stop();
      }
      rmSync(sessionDir, { recursive: true, force: true });
    }
  });

  test('CLI start, observe, and stop leave no lingering daemon process', async () => {
    const sessionName = `e2e-cli-${Date.now()}`;
    const playtestDir = join(REPO_ROOT, '.playtest');
    const sessionDir = join(playtestDir, sessionName);
    const sessionFile = join(playtestDir, `${sessionName}.session.json`);
    const cliPath = join(REPO_ROOT, 'scripts', 'playtest.mjs');

    let daemonPid: number | null = null;
    let daemonPort: number | null = null;

    try {
      const startOut = execFileSync(
        process.execPath,
        [cliPath, 'start', '--seed-stage', '0-1', '--session', sessionName],
        { cwd: REPO_ROOT, encoding: 'utf8', windowsHide: true },
      );
      const startJson = JSON.parse(startOut) as { ok: boolean; pid: number; port: number };
      expect(startJson.ok).toBe(true);
      daemonPid = startJson.pid;
      daemonPort = startJson.port;
      expect(isPidAlive(daemonPid)).toBe(true);

      const obsOut = execFileSync(
        process.execPath,
        [cliPath, 'observe', '--session', sessionName],
        { cwd: REPO_ROOT, encoding: 'utf8', windowsHide: true },
      );
      const obsJson = JSON.parse(obsOut) as { ok: boolean; observation: UiObservation };
      expect(obsJson.ok).toBe(true);
      expect(obsJson.observation.screen).toBe('home');

      const stopOut = execFileSync(
        process.execPath,
        [cliPath, 'stop', '--session', sessionName],
        { cwd: REPO_ROOT, encoding: 'utf8', windowsHide: true },
      );
      const stopJson = JSON.parse(stopOut) as { ok: boolean; stopped: boolean };
      expect(stopJson.ok).toBe(true);
      expect(stopJson.stopped).toBe(true);

      // Wait briefly for detached daemon process to exit cleanly
      let exited = false;
      for (let i = 0; i < 30; i += 1) {
        if (!isPidAlive(daemonPid)) {
          exited = true;
          break;
        }
        await new Promise((r) => setTimeout(r, 100));
      }
      expect(exited).toBe(true);
      expect(existsSync(sessionFile)).toBe(false);

      await expect(fetch(`http://127.0.0.1:${daemonPort}/health`)).rejects.toThrow();
    } finally {
      if (daemonPid && isPidAlive(daemonPid)) {
        try {
          process.kill(daemonPid, 'SIGKILL');
        } catch {
          // Ignore
        }
      }
      rmSync(sessionDir, { recursive: true, force: true });
      rmSync(sessionFile, { force: true });
    }
  });
});
