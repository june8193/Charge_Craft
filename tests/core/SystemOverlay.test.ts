import { describe, expect, it } from 'vitest';
import {
  getSystemOverlayFilesForStage,
  SYSTEM_OVERLAY_FILES,
} from '../../src/core/starter/starterFiles';
import { WorkspaceVfs, VfsError } from '../../src/core/vfs/WorkspaceVfs';

describe('System Overlay (Stage 1-1)', () => {
  it('mounts freestanding headers, crt0.s, and linker.ld without exposing mcu.h', () => {
    const paths = Object.keys(SYSTEM_OVERLAY_FILES);

    expect(paths).toContain('system/include/stdint.h');
    expect(paths).toContain('system/include/stdbool.h');
    expect(paths).toContain('system/include/stddef.h');
    expect(paths).toContain('system/include/limits.h');
    expect(paths).toContain('system/crt0.s');
    expect(paths).toContain('system/linker.ld');

    expect(paths.some((p) => p.endsWith('mcu.h'))).toBe(false);
  });

  it('configures Flash 256KB at 0x08000000 and SRAM 64KB at 0x20000000 in linker.ld', () => {
    const ld = SYSTEM_OVERLAY_FILES['system/linker.ld'];
    expect(ld).toContain('0x08000000');
    expect(ld).toContain('256K');
    expect(ld).toContain('0x20000000');
    expect(ld).toContain('64K');
    expect(ld).toContain('_stack_top');
    expect(ld).toContain('ENTRY(_start)');
  });

  it('provides RV32IM crt0 startup initializing sp, .data, .bss, and calling main', () => {
    const crt0 = SYSTEM_OVERLAY_FILES['system/crt0.s'];
    expect(crt0).toContain('.globl _start');
    expect(crt0).toContain('_stack_top');
    expect(crt0).toContain('__bss_start');
    expect(crt0).toContain('__bss_end');
    expect(crt0).toContain('call main');
  });

  it('enforces read-only protection for all system overlay files in WorkspaceVfs', () => {
    const vfs = new WorkspaceVfs({ overlayFiles: SYSTEM_OVERLAY_FILES });
    for (const path of Object.keys(SYSTEM_OVERLAY_FILES)) {
      const entry = vfs.read(path);
      expect(entry?.readonly).toBe(true);
      expect(() => vfs.write(path, 'modified')).toThrow(VfsError);
    }
  });

  it('mounts read-only include/mcu.h (struct pointers only, no bit masks) and include/ch1_contract.h on Build Stage 2 (1-3+)', () => {
    const stage12Overlay = getSystemOverlayFilesForStage('1-2');
    expect(stage12Overlay['system/include/mcu.h']).toBeUndefined();
    expect(stage12Overlay['system/include/ch1_contract.h']).toBeUndefined();

    const stage13Overlay = getSystemOverlayFilesForStage('1-3');
    const mcuH = stage13Overlay['system/include/mcu.h'];
    const contractH = stage13Overlay['system/include/ch1_contract.h'];

    expect(mcuH).toBeDefined();
    expect(contractH).toBeDefined();
    expect(mcuH).toContain('SYS');
    expect(mcuH).toContain('GPIO');
    expect(mcuH).toContain('UART0');
    expect(mcuH).toContain('ADC0');
    expect(mcuH).toContain('TIM0');
    expect(mcuH).not.toMatch(/TIM0_PSC_1KHZ|TIM0_ARR_1KHZ/);
    expect(mcuH).not.toContain('TX_READY');
    expect(contractH).toContain('uart0_putc');
    expect(contractH).toContain('uart0_puts');
    expect(contractH).toContain('uart0_put_dec');

    const vfs = new WorkspaceVfs({ overlayFiles: stage13Overlay });
    expect(vfs.read('system/include/mcu.h')?.readonly).toBe(true);
    expect(vfs.read('system/include/ch1_contract.h')?.readonly).toBe(true);
    expect(() => vfs.write('system/include/mcu.h', 'hacked')).toThrow(VfsError);
    expect(() => vfs.write('system/include/ch1_contract.h', 'hacked')).toThrow(VfsError);
  });
});
