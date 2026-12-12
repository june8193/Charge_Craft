import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { startPlaytestDaemon } from './playtestDaemon';

interface CliArgs {
  sessionDir: string;
  sessionInfoFile: string;
  seedStage?: string;
  headed: boolean;
  port: number;
}

function parseArgs(argv: string[]): CliArgs {
  const map = new Map<string, string>();
  let headed = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--headed') {
      headed = true;
    } else if (arg.startsWith('--') && i + 1 < argv.length) {
      map.set(arg.slice(2), argv[i + 1]);
      i += 1;
    }
  }

  const sessionDir = resolve(map.get('session-dir') ?? '.playtest/default');
  const sessionInfoFile = resolve(map.get('session-file') ?? '.playtest/active-session.json');
  const seedStage = map.get('seed-stage');
  const port = Number(map.get('port') ?? '0') || 0;

  return { sessionDir, sessionInfoFile, seedStage, headed, port };
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  mkdirSync(dirname(args.sessionInfoFile), { recursive: true });

  const removeSessionFile = () => {
    if (existsSync(args.sessionInfoFile)) {
      try {
        rmSync(args.sessionInfoFile, { force: true });
      } catch {
        // Ignore cleanup errors on exit
      }
    }
  };

  const handle = await startPlaytestDaemon({
    sessionDir: args.sessionDir,
    seedStage: args.seedStage,
    headed: args.headed,
    port: args.port,
    onStop: () => {
      removeSessionFile();
      setTimeout(() => process.exit(0), 25);
    },
  });

  writeFileSync(
    args.sessionInfoFile,
    JSON.stringify(
      {
        pid: process.pid,
        port: handle.port,
        sessionDir: handle.sessionDir,
        initialScreenshotPath: handle.initialScreenshotPath,
        seedStage: args.seedStage ?? null,
        headed: args.headed,
        startedAt: new Date().toISOString(),
      },
      null,
      2,
    ),
    'utf8',
  );

  const shutdown = async () => {
    removeSessionFile();
    await handle.stop();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

main().catch((err) => {
  console.error(err instanceof Error ? err.stack ?? err.message : String(err));
  process.exit(1);
});
