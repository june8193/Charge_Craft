import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';

const LLVM_VERSION = '23.1.6-1';
const BASE_URL = `https://github.com/ch32-riscv-ug/ch32rv-toolchain/releases/download/v${LLVM_VERSION}`;

function getPlatformConfig() {
  const rootFolder = `ch32rv-toolchain-${LLVM_VERSION}`;
  if (process.platform === 'win32' && process.arch === 'x64') {
    return {
      archiveName: `${rootFolder}-x86_64-pc-windows-msvc.zip`,
      url: `${BASE_URL}/${rootFolder}-x86_64-pc-windows-msvc.zip`,
      clangExe: 'clang.exe',
      lldExe: 'ld.lld.exe',
      extractPatterns: [
        '*/bin/clang*.exe',
        '*/bin/ld.lld.exe',
      ],
    };
  }
  if (process.platform === 'linux' && process.arch === 'x64') {
    return {
      archiveName: `${rootFolder}-x86_64-unknown-linux-gnu.tar.gz`,
      url: `${BASE_URL}/${rootFolder}-x86_64-unknown-linux-gnu.tar.gz`,
      clangExe: 'clang',
      lldExe: 'ld.lld',
      extractPatterns: [
        '*/bin/clang*',
        '*/bin/ld.lld*',
        '*/bin/lld*',
        '*/lib/lib*.so*',
      ],
    };
  }
  throw new Error(`Unsupported platform for LLVM sidecar setup: ${process.platform} ${process.arch}`);
}

export function isSidecarReady(sidecarDir, config = getPlatformConfig()) {
  const versionFile = join(sidecarDir, '.llvm-version');
  const binDir = join(sidecarDir, 'bin');
  const clangPath = join(binDir, config.clangExe);
  const lldPath = join(binDir, config.lldExe);
  if (!existsSync(versionFile) || !existsSync(clangPath) || !existsSync(lldPath)) {
    return false;
  }
  const recorded = readFileSync(versionFile, 'utf8').trim();
  return recorded === LLVM_VERSION;
}

export function setupLlvmSidecar(repoRoot = resolve(import.meta.dirname, '..')) {
  const config = getPlatformConfig();
  const sidecarDir = join(repoRoot, '.toolchain', 'llvm');
  const binDir = join(sidecarDir, 'bin');
  const versionFile = join(sidecarDir, '.llvm-version');

  if (isSidecarReady(sidecarDir, config)) {
    console.log(`[toolchain:setup] LLVM ${LLVM_VERSION} sidecar already ready at ${binDir}`);
    return { sidecarDir, binDir, skipped: true };
  }

  mkdirSync(sidecarDir, { recursive: true });
  const archivePath = join(sidecarDir, config.archiveName);

  if (!existsSync(archivePath)) {
    console.log(`[toolchain:setup] Downloading RISC-V LLVM ${LLVM_VERSION} from ${config.url}...`);
    execFileSync(
      'curl',
      ['-fL', '--retry', '3', '--output', archivePath, config.url],
      { stdio: 'inherit' },
    );
  }

  console.log(`[toolchain:setup] Extracting clang & ld.lld to ${sidecarDir}...`);
  execFileSync(
    'tar',
    ['-xf', archivePath, '--strip-components=1', '-C', sidecarDir, ...config.extractPatterns],
    { stdio: 'inherit' },
  );

  rmSync(archivePath, { force: true });
  writeFileSync(versionFile, `${LLVM_VERSION}\n`, 'utf8');

  if (!isSidecarReady(sidecarDir, config)) {
    throw new Error(`LLVM sidecar extraction incomplete in ${binDir}`);
  }

  console.log(`[toolchain:setup] LLVM ${LLVM_VERSION} sidecar ready at ${binDir}`);
  return { sidecarDir, binDir, skipped: false };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename);
if (isMain) {
  setupLlvmSidecar();
}
