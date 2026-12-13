#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const REPO_ROOT = resolve(__dirname, '..');
const PLAYTEST_ROOT = join(REPO_ROOT, '.playtest');
const DEFAULT_SESSION_FILE = join(PLAYTEST_ROOT, 'active-session.json');
const DAEMON_ENTRY = join(REPO_ROOT, 'tests', 'playtest', 'playtestDaemonEntry.ts');
const DAEMON_BUNDLE = join(PLAYTEST_ROOT, '.daemon-bundle.cjs');

function printUsage() {
  console.error(
    [
      'Usage: npm run playtest -- <command> [options]',
      '',
      'Commands:',
      '  start [--seed-stage <id>] [--headed] [--session <name>] [--port <n>]',
      '  observe [--session <name>]',
      '  click <selector> [--timeout <ms>]',
      '  hover <selector> [--timeout <ms>]',
      '  press <key>',
      '  drag <sourceSelector> <targetSelector> [--timeout <ms>]',
      '  edit <content> [--file <path>] [--selector <sel>] [--no-clear] [--timeout <ms>]',
      '  stop [--session <name>]',
    ].join('\n'),
  );
}

function parseCliArgs(argv) {
  const positionals = [];
  const flags = new Map();
  const booleans = new Set();

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--headed' || token === '--no-clear') {
      booleans.add(token.slice(2));
    } else if (token.startsWith('--') && i + 1 < argv.length) {
      flags.set(token.slice(2), argv[i + 1]);
      i += 1;
    } else {
      positionals.push(token);
    }
  }

  return { positionals, flags, booleans };
}

function getSessionFile(flags) {
  const sessionName = flags.get('session');
  return sessionName ? join(PLAYTEST_ROOT, `${sessionName}.session.json`) : DEFAULT_SESSION_FILE;
}

function readActiveSession(sessionFile) {
  if (!existsSync(sessionFile)) {
    throw new Error(`No active playtest session found at ${sessionFile}. Run "start" first.`);
  }
  return JSON.parse(readFileSync(sessionFile, 'utf8'));
}

function sendHttpJson(port, method, path, body) {
  return new Promise((resolvePromise, reject) => {
    const payload = body !== undefined ? JSON.stringify(body) : null;
    const req = httpRequest(
      {
        hostname: '127.0.0.1',
        port,
        path,
        method,
        headers: payload
          ? {
              'content-type': 'application/json',
              'content-length': Buffer.byteLength(payload),
            }
          : undefined,
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          try {
            resolvePromise({
              status: res.statusCode ?? 500,
              data: text ? JSON.parse(text) : {},
            });
          } catch {
            resolvePromise({
              status: res.statusCode ?? 500,
              data: { ok: false, error: text },
            });
          }
        });
      },
    );
    req.on('error', reject);
    if (payload) {
      req.write(payload);
    }
    req.end();
  });
}

async function waitForDaemonReady(sessionFile, timeoutMs = 20_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (existsSync(sessionFile)) {
      try {
        const info = JSON.parse(readFileSync(sessionFile, 'utf8'));
        const res = await sendHttpJson(info.port, 'GET', '/health');
        if (res.status === 200 && res.data.ok) {
          return info;
        }
      } catch {
        // Daemon still starting
      }
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Playtest daemon did not become ready within ${timeoutMs}ms.`);
}

async function handleStart(flags, booleans) {
  mkdirSync(PLAYTEST_ROOT, { recursive: true });
  const sessionName = flags.get('session') ?? `session-${Date.now()}`;
  const sessionDir = join(PLAYTEST_ROOT, sessionName);
  const sessionFile = getSessionFile(flags);

  if (existsSync(sessionFile)) {
    try {
      const existing = readActiveSession(sessionFile);
      const health = await sendHttpJson(existing.port, 'GET', '/health');
      if (health.status === 200 && health.data.ok) {
        throw new Error(
          `A playtest session is already running on port ${existing.port} (pid ${existing.pid}). Run "stop" first.`,
        );
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('already running')) {
        throw err;
      }
    }
  }

  await build({
    entryPoints: [DAEMON_ENTRY],
    outfile: DAEMON_BUNDLE,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node20',
    external: ['electron', 'playwright', '@playwright/test'],
    logLevel: 'silent',
  });

  const daemonArgs = [
    DAEMON_BUNDLE,
    '--session-dir',
    sessionDir,
    '--session-file',
    sessionFile,
  ];
  if (flags.has('seed-stage')) {
    daemonArgs.push('--seed-stage', flags.get('seed-stage'));
  }
  if (flags.has('port')) {
    daemonArgs.push('--port', flags.get('port'));
  }
  if (booleans.has('headed')) {
    daemonArgs.push('--headed');
  }

  const child = spawn(process.execPath, daemonArgs, {
    cwd: REPO_ROOT,
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.unref();

  const info = await waitForDaemonReady(sessionFile);
  console.log(JSON.stringify({ ok: true, ...info }, null, 2));
}

async function main() {
  const { positionals, flags, booleans } = parseCliArgs(process.argv.slice(2));
  const [command, ...rest] = positionals;

  if (!command || command === '--help' || command === '-h') {
    printUsage();
    process.exit(command ? 0 : 1);
  }

  if (command === 'start') {
    await handleStart(flags, booleans);
    return;
  }

  const sessionFile = getSessionFile(flags);
  const session = readActiveSession(sessionFile);
  const timeoutMs = flags.has('timeout') ? Number(flags.get('timeout')) : undefined;

  let endpoint = `/${command}`;
  let payload = {};

  switch (command) {
    case 'observe':
    case 'stop':
      break;
    case 'click':
      payload = { selector: rest[0], timeoutMs };
      break;
    case 'hover':
      payload = { selector: rest[0], timeoutMs };
      break;
    case 'press':
      payload = { key: rest[0] };
      break;
    case 'drag':
      payload = { sourceSelector: rest[0], targetSelector: rest[1], timeoutMs };
      break;
    case 'edit': {
      const content = flags.has('file')
        ? readFileSync(resolve(flags.get('file')), 'utf8')
        : rest.join(' ');
      payload = {
        content,
        selector: flags.get('selector'),
        clearFirst: !booleans.has('no-clear'),
        timeoutMs,
      };
      break;
    }
    default:
      printUsage();
      process.exit(1);
  }

  const res = await sendHttpJson(session.port, 'POST', endpoint, payload);
  console.log(JSON.stringify(res.data, null, 2));
  if (res.status >= 400 || res.data.ok === false) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }));
  process.exit(1);
});
