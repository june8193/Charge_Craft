import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

/**
 * Normalizes a version string by trimming whitespace and stripping a leading `v`/`V`.
 * @param {string} version
 * @returns {string}
 */
function normalizeVersion(version) {
  return String(version ?? '').trim().replace(/^v/i, '');
}

/**
 * Extracts the release notes body for a given version from a Keep a Changelog string.
 * @param {string} changelogText
 * @param {string} version
 * @returns {string}
 */
export function extractReleaseNotes(changelogText, version) {
  const normalizedVersion = normalizeVersion(version);
  if (!normalizedVersion || !changelogText) {
    return '';
  }

  const lines = String(changelogText).replace(/\r\n/g, '\n').split('\n');
  const headerPrefix = `## [${normalizedVersion}]`;
  const startIdx = lines.findIndex((line) => line.startsWith(headerPrefix));
  if (startIdx === -1) {
    return '';
  }

  let endIdx = lines.length;
  for (let i = startIdx + 1; i < lines.length; i += 1) {
    if (lines[i].startsWith('## ')) {
      endIdx = i;
      break;
    }
  }

  return lines.slice(startIdx + 1, endIdx).join('\n').trim();
}

/**
 * Parses CLI arguments for extract-release-notes.
 * @param {string[]} argv
 */
function parseCliArgs(argv) {
  let version = '';
  let changelogPath = resolve(process.cwd(), 'CHANGELOG.md');
  let outputPath = '';

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--changelog' && i + 1 < argv.length) {
      changelogPath = resolve(argv[++i]);
    } else if (arg === '--output' && i + 1 < argv.length) {
      outputPath = resolve(argv[++i]);
    } else if (!arg.startsWith('--') && !version) {
      version = arg;
    }
  }

  return { version, changelogPath, outputPath };
}

function runCli(argv) {
  const { version, changelogPath, outputPath } = parseCliArgs(argv);
  if (!version) {
    console.error('Usage: node scripts/extract-release-notes.mjs <version> [--changelog <path>] [--output <path>]');
    process.exit(1);
  }

  const changelogText = existsSync(changelogPath) ? readFileSync(changelogPath, 'utf8') : '';
  const notes = extractReleaseNotes(changelogText, version);

  if (outputPath) {
    mkdirSync(dirname(outputPath), { recursive: true });
    writeFileSync(outputPath, notes, 'utf8');
    return;
  }

  process.stdout.write(notes ? `${notes}\n` : '');
}

const isMain = process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename);
if (isMain) {
  runCli(process.argv.slice(2));
}
