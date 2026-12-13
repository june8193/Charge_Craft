import type { RegressionGroupId } from '../curriculum/stagePolicyCatalog';
import { getCertStageMetas, getStagePolicy } from '../curriculum/stagePolicyCatalog';
import { getEditableWorkspaceDomain, type PlayerFileRecord } from '../vfs/WorkspaceVfs';
import {
  cloneSourceFiles,
  isBinaryArtifact,
  type MilestoneSnapshotRecord,
} from './SaveSchema';

function isSnapshotExcludedPath(filePath: string): boolean {
  return isBinaryArtifact(filePath) || getEditableWorkspaceDomain(filePath) === 'docs';
}

export type CertStageId = `${RegressionGroupId}-cert`;

export const CERT_STAGE_IDS: readonly CertStageId[] = getCertStageMetas().map(
  (meta) => meta.id as CertStageId,
);

export function isCertStageId(stageId: string): stageId is CertStageId {
  return getStagePolicy(stageId).category === 'cert';
}

export interface DiffLine {
  type: 'unchanged' | 'added' | 'removed';
  text: string;
  currentLine?: number;
  snapshotLine?: number;
}

export type SnapshotFileDiffStatus =
  | 'unchanged'
  | 'modified'
  | 'snapshot_only'
  | 'current_only';

export interface SnapshotFileDiff {
  path: string;
  status: SnapshotFileDiffStatus;
  lines: DiffLine[];
}

/**
 * Captures an immutable read-only milestone snapshot of player source files
 * (excluding build artifacts) upon passing a Chapter Certification.
 */
export function createMilestoneSnapshot(
  certId: string,
  files: readonly PlayerFileRecord[],
  capturedAt = new Date().toISOString(),
): MilestoneSnapshotRecord {
  return {
    certId,
    capturedAt,
    files: cloneSourceFiles(files.filter((f) => !isSnapshotExcludedPath(f.path))),
  };
}

function splitLines(content: string): string[] {
  if (content === '') {
    return [];
  }
  const normalized = content.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  if (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  return lines;
}

/**
 * Computes an LCS-based line diff from currentContent (old) to snapshotContent (new).
 */
export function computeLineDiff(currentContent: string, snapshotContent: string): DiffLine[] {
  const a = splitLines(currentContent);
  const b = splitLines(snapshotContent);
  const m = a.length;
  const n = b.length;

  const dp: Uint32Array[] = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
  for (let i = m - 1; i >= 0; i -= 1) {
    const row = dp[i]!;
    const nextRow = dp[i + 1]!;
    for (let j = n - 1; j >= 0; j -= 1) {
      row[j] =
        a[i] === b[j]
          ? nextRow[j + 1]! + 1
          : Math.max(nextRow[j]!, row[j + 1]!);
    }
  }

  const diff: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      diff.push({
        type: 'unchanged',
        text: a[i]!,
        currentLine: i + 1,
        snapshotLine: j + 1,
      });
      i += 1;
      j += 1;
    } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) {
      diff.push({ type: 'removed', text: a[i]!, currentLine: i + 1 });
      i += 1;
    } else {
      diff.push({ type: 'added', text: b[j]!, snapshotLine: j + 1 });
      j += 1;
    }
  }
  while (i < m) {
    diff.push({ type: 'removed', text: a[i]!, currentLine: i + 1 });
    i += 1;
  }
  while (j < n) {
    diff.push({ type: 'added', text: b[j]!, snapshotLine: j + 1 });
    j += 1;
  }
  return diff;
}

/**
 * Compares all current player files against a stored milestone snapshot.
 */
export function diffSnapshotFiles(
  currentFiles: readonly PlayerFileRecord[],
  snapshot: MilestoneSnapshotRecord,
): SnapshotFileDiff[] {
  const currentMap = new Map(
    currentFiles.filter((f) => !isSnapshotExcludedPath(f.path)).map((f) => [f.path, f.content]),
  );
  const snapshotMap = new Map(
    snapshot.files.filter((f) => !isSnapshotExcludedPath(f.path)).map((f) => [f.path, f.content]),
  );
  const allPaths = Array.from(new Set([...currentMap.keys(), ...snapshotMap.keys()])).sort();

  return allPaths.map((path) => {
    const curr = currentMap.get(path);
    const snap = snapshotMap.get(path);
    if (curr === undefined && snap !== undefined) {
      return {
        path,
        status: 'snapshot_only',
        lines: computeLineDiff('', snap),
      };
    }
    if (curr !== undefined && snap === undefined) {
      return {
        path,
        status: 'current_only',
        lines: computeLineDiff(curr, ''),
      };
    }
    const status = curr === snap ? 'unchanged' : 'modified';
    return {
      path,
      status,
      lines: computeLineDiff(curr!, snap!),
    };
  });
}

/**
 * Selectively restores files from a read-only milestone snapshot into currentFiles,
 * bumping mtimeSeq so incremental builds recompile restored sources.
 */
export function restoreSnapshotFiles(
  currentFiles: readonly PlayerFileRecord[],
  snapshot: MilestoneSnapshotRecord,
  selectedPaths?: readonly string[],
): PlayerFileRecord[] {
  const targetSet = selectedPaths ? new Set(selectedPaths) : null;
  let nextSeq = currentFiles.reduce((max, f) => Math.max(max, f.mtimeSeq), 0) + 1;
  const fileMap = new Map<string, PlayerFileRecord>(
    currentFiles.map((f) => [f.path, { ...f }]),
  );

  for (const snapFile of snapshot.files) {
    if (isSnapshotExcludedPath(snapFile.path)) {
      continue;
    }
    if (targetSet && !targetSet.has(snapFile.path)) {
      continue;
    }
    fileMap.set(snapFile.path, {
      path: snapFile.path,
      content: snapFile.content,
      mtimeSeq: nextSeq,
    });
    nextSeq += 1;
  }

  return Array.from(fileMap.values()).sort((a, b) => a.path.localeCompare(b.path));
}
