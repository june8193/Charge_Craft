import { describe, expect, it } from 'vitest';
import { getPlatformConfig } from '../../scripts/setup-llvm-sidecar.mjs';

describe('setup-llvm-sidecar getPlatformConfig', () => {
  it('returns arm64 macOS archive config and multicall binary extraction patterns', () => {
    const config = getPlatformConfig('darwin', 'arm64');
    expect(config.archiveName).toBe('ch32rv-toolchain-23.1.6-1-aarch64-apple-darwin.tar.gz');
    expect(config.url).toContain('ch32rv-toolchain-23.1.6-1-aarch64-apple-darwin.tar.gz');
    expect(config.clangExe).toBe('clang');
    expect(config.lldExe).toBe('ld.lld');
    expect(config.arExe).toBe('llvm-ar');
    expect(config.extractPatterns).toContain('*/bin/llvm');
    expect(config.extractPatterns).toContain('*/bin/clang*');
    expect(config.extractPatterns).toContain('*/bin/ld.lld*');
    expect(config.extractPatterns).toContain('*/bin/llvm-ar*');
  });

  it('returns x64 macOS archive config and multicall binary extraction patterns', () => {
    const config = getPlatformConfig('darwin', 'x64');
    expect(config.archiveName).toBe('ch32rv-toolchain-23.1.6-1-x86_64-apple-darwin.tar.gz');
    expect(config.url).toContain('ch32rv-toolchain-23.1.6-1-x86_64-apple-darwin.tar.gz');
    expect(config.clangExe).toBe('clang');
    expect(config.lldExe).toBe('ld.lld');
    expect(config.arExe).toBe('llvm-ar');
    expect(config.extractPatterns).toContain('*/bin/llvm');
    expect(config.extractPatterns).toContain('*/bin/clang*');
    expect(config.extractPatterns).toContain('*/bin/ld.lld*');
    expect(config.extractPatterns).toContain('*/bin/llvm-ar*');
  });

  it('preserves win32 x64 and linux x64 configs', () => {
    const win = getPlatformConfig('win32', 'x64');
    expect(win.archiveName).toBe('ch32rv-toolchain-23.1.6-1-x86_64-pc-windows-msvc.zip');
    expect(win.clangExe).toBe('clang.exe');

    const linux = getPlatformConfig('linux', 'x64');
    expect(linux.archiveName).toBe('ch32rv-toolchain-23.1.6-1-x86_64-unknown-linux-gnu.tar.gz');
    expect(linux.extractPatterns).toContain('*/lib/lib*.so*');
  });

  it('throws on unsupported platform/arch combinations', () => {
    expect(() => getPlatformConfig('freebsd', 'x64')).toThrow(
      /Unsupported platform for LLVM sidecar setup: freebsd x64/,
    );
  });
});
