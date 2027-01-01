import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const LLVM_VERSION = '23.1.6-1';
const BASE_URL = `https://github.com/ch32-riscv-ug/ch32rv-toolchain/releases/download/v${LLVM_VERSION}`;
const BUILTINS_REL_PATH = join('lib', 'rv32im', 'ilp32', 'libclang_rt.builtins.a');

export function getPlatformConfig(platform = process.platform, arch = process.arch) {
  const rootFolder = `ch32rv-toolchain-${LLVM_VERSION}`;
  if (platform === 'win32' && arch === 'x64') {
    return {
      archiveName: `${rootFolder}-x86_64-pc-windows-msvc.zip`,
      url: `${BASE_URL}/${rootFolder}-x86_64-pc-windows-msvc.zip`,
      clangExe: 'clang.exe',
      lldExe: 'ld.lld.exe',
      arExe: 'llvm-ar.exe',
      extractPatterns: [
        '*/bin/clang*.exe',
        '*/bin/ld.lld.exe',
        '*/bin/llvm-ar.exe',
      ],
    };
  }
  if (platform === 'linux' && arch === 'x64') {
    return {
      archiveName: `${rootFolder}-x86_64-unknown-linux-gnu.tar.gz`,
      url: `${BASE_URL}/${rootFolder}-x86_64-unknown-linux-gnu.tar.gz`,
      clangExe: 'clang',
      lldExe: 'ld.lld',
      arExe: 'llvm-ar',
      extractPatterns: [
        '*/bin/clang*',
        '*/bin/ld.lld*',
        '*/bin/lld*',
        '*/bin/llvm-ar*',
        '*/lib/lib*.so*',
      ],
    };
  }
  if (platform === 'darwin' && (arch === 'arm64' || arch === 'x64')) {
    const darwinArch = arch === 'arm64' ? 'aarch64' : 'x86_64';
    return {
      archiveName: `${rootFolder}-${darwinArch}-apple-darwin.tar.gz`,
      url: `${BASE_URL}/${rootFolder}-${darwinArch}-apple-darwin.tar.gz`,
      clangExe: 'clang',
      lldExe: 'ld.lld',
      arExe: 'llvm-ar',
      extractPatterns: [
        '*/bin/llvm',
        '*/bin/clang*',
        '*/bin/ld.lld*',
        '*/bin/lld*',
        '*/bin/llvm-ar*',
      ],
    };
  }
  throw new Error(`Unsupported platform for LLVM sidecar setup: ${platform} ${arch}`);
}

export function isSidecarReady(sidecarDir, config = getPlatformConfig()) {
  const versionFile = join(sidecarDir, '.llvm-version');
  const binDir = join(sidecarDir, 'bin');
  const clangPath = join(binDir, config.clangExe);
  const lldPath = join(binDir, config.lldExe);
  const builtinsPath = join(sidecarDir, BUILTINS_REL_PATH);
  if (
    !existsSync(versionFile) ||
    !existsSync(clangPath) ||
    !existsSync(lldPath) ||
    !existsSync(builtinsPath)
  ) {
    return false;
  }
  const recorded = readFileSync(versionFile, 'utf8').trim();
  return recorded === LLVM_VERSION;
}

function buildSoftFloatBuiltinsArchive(sidecarDir, config) {
  const binDir = join(sidecarDir, 'bin');
  const clangPath = join(binDir, config.clangExe);
  const arPath = join(binDir, config.arExe);
  if (!existsSync(clangPath) || !existsSync(arPath)) {
    throw new Error(`Missing clang or llvm-ar in ${binDir} to build RV32IM soft-float builtins.`);
  }

  const sourcesDir = resolve(import.meta.dirname, 'softfloat-builtins');
  const cFiles = readdirSync(sourcesDir)
    .filter((f) => f.endsWith('.c'))
    .sort();
  if (cFiles.length === 0) {
    throw new Error(`No soft-float builtin C sources found in ${sourcesDir}`);
  }

  const outArchive = join(sidecarDir, BUILTINS_REL_PATH);
  mkdirSync(resolve(outArchive, '..'), { recursive: true });
  rmSync(outArchive, { force: true });

  const objTempDir = mkdtempSync(join(tmpdir(), 'cc-softfloat-build-'));
  try {
    const objPaths = [];
    for (const file of cFiles) {
      const srcPath = join(sourcesDir, file);
      const objPath = join(objTempDir, file.replace(/\.c$/, '.o'));
      execFileSync(
        clangPath,
        [
          '--target=riscv32-unknown-elf',
          '-march=rv32im',
          '-mabi=ilp32',
          '-mno-relax',
          '-O2',
          '-ffreestanding',
          '-nostdlib',
          '-fno-builtin',
          '-c',
          srcPath,
          '-o',
          objPath,
        ],
        { stdio: 'inherit' },
      );
      objPaths.push(objPath);
    }

    execFileSync(arPath, ['rcs', outArchive, ...objPaths], { stdio: 'inherit' });
  } finally {
    rmSync(objTempDir, { recursive: true, force: true });
  }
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

  const hasTools =
    existsSync(join(binDir, config.clangExe)) &&
    existsSync(join(binDir, config.lldExe)) &&
    existsSync(join(binDir, config.arExe));

  if (!hasTools) {
    if (!existsSync(archivePath)) {
      console.log(`[toolchain:setup] Downloading RISC-V LLVM ${LLVM_VERSION} from ${config.url}...`);
      execFileSync(
        'curl',
        ['-fL', '--retry', '3', '--output', archivePath, config.url],
        { stdio: 'inherit' },
      );
    }

    console.log(`[toolchain:setup] Extracting clang, ld.lld & llvm-ar to ${sidecarDir}...`);
    execFileSync(
      'tar',
      ['-xf', archivePath, '--strip-components=1', '-C', sidecarDir, ...config.extractPatterns],
      { stdio: 'inherit' },
    );

    rmSync(archivePath, { force: true });
  }

  console.log(`[toolchain:setup] Building pure RV32IM (ilp32) soft-float builtins archive...`);
  buildSoftFloatBuiltinsArchive(sidecarDir, config);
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
