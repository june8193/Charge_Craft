import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { extractReleaseNotes } from '../../scripts/extract-release-notes.mjs';

const SAMPLE_CHANGELOG = `# Changelog

---

## [2.0.0] - 2026-12-05

### Added
- Feature A
- Feature B

### Changed
- Change C

## [1.2.0] - 2026-11-25

### Added
- Older feature
`;

describe('extractReleaseNotes', () => {
  it('extracts the release notes body for a matching version and stops before the next version heading', () => {
    const notes = extractReleaseNotes(SAMPLE_CHANGELOG, '2.0.0');

    expect(notes).toBe(`### Added
- Feature A
- Feature B

### Changed
- Change C`);
  });

  it('normalizes leading v/V prefix and handles CRLF line endings', () => {
    const crlfChangelog = SAMPLE_CHANGELOG.replace(/\n/g, '\r\n');
    const notes = extractReleaseNotes(crlfChangelog, 'v2.0.0');

    expect(notes).toBe(`### Added
- Feature A
- Feature B

### Changed
- Change C`);
  });

  it('extracts the final version section up to EOF and returns empty string when version is missing', () => {
    expect(extractReleaseNotes(SAMPLE_CHANGELOG, 'V1.2.0')).toBe(`### Added
- Older feature`);
    expect(extractReleaseNotes(SAMPLE_CHANGELOG, '9.9.9')).toBe('');
    expect(extractReleaseNotes(SAMPLE_CHANGELOG, '')).toBe('');
  });
});

describe('extract-release-notes CLI', () => {
  const scriptPath = resolve(import.meta.dirname, '../../scripts/extract-release-notes.mjs');
  const tempDirs: string[] = [];

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  function createTempChangelog(content = SAMPLE_CHANGELOG): string {
    const dir = mkdtempSync(join(tmpdir(), 'cc-release-notes-'));
    tempDirs.push(dir);
    const changelogPath = join(dir, 'CHANGELOG.md');
    writeFileSync(changelogPath, content, 'utf8');
    return dir;
  }

  it('writes extracted notes to --output file and falls back to empty string when version is missing', () => {
    const dir = createTempChangelog();
    const changelogPath = join(dir, 'CHANGELOG.md');
    const outputPath = join(dir, 'release-notes.md');

    execFileSync(
      process.execPath,
      [scriptPath, 'v2.0.0', '--changelog', changelogPath, '--output', outputPath],
      { encoding: 'utf8', windowsHide: true },
    );
    expect(readFileSync(outputPath, 'utf8')).toBe(`### Added
- Feature A
- Feature B

### Changed
- Change C`);

    execFileSync(
      process.execPath,
      [scriptPath, '9.9.9', '--changelog', changelogPath, '--output', outputPath],
      { encoding: 'utf8', windowsHide: true },
    );
    expect(readFileSync(outputPath, 'utf8')).toBe('');
  });

  it('prints extracted notes to stdout when --output is omitted and exits non-zero if version is missing', () => {
    const dir = createTempChangelog();
    const changelogPath = join(dir, 'CHANGELOG.md');

    const stdout = execFileSync(
      process.execPath,
      [scriptPath, '2.0.0', '--changelog', changelogPath],
      { encoding: 'utf8', windowsHide: true },
    );
    expect(stdout.trim()).toBe(`### Added
- Feature A
- Feature B

### Changed
- Change C`);

    expect(() =>
      execFileSync(process.execPath, [scriptPath], { encoding: 'utf8', stdio: 'pipe', windowsHide: true }),
    ).toThrow();
  });
});
