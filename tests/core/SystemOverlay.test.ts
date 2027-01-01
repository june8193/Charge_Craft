import { describe, expect, it } from 'vitest';
import {
  getPublicSystemHeadersForStage,
  getStageRank,
  getSystemOverlayFilesForStage,
  hasAdc0AnalogStage,
  hasCh2ContractStage,
  isBuildStage2,
  isPublicSystemHeaderPath,
  SYSTEM_OVERLAY_FILES,
} from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs, VfsError } from '../../src/core/vfs/WorkspaceVfs';

describe('System Overlay (Stage 1-1)', () => {
  it('mounts freestanding headers, crt0.s, and linker.ld without exposing mcu.h', () => {
    const paths = Object.keys(SYSTEM_OVERLAY_FILES);

    expect(paths).toContain('system/include/stdint.h');
    expect(paths).toContain('system/include/stdbool.h');
    expect(paths).toContain('system/include/stddef.h');
    expect(paths).toContain('system/include/limits.h');
    expect(paths).toContain('system/include/float.h');
    expect(paths).toContain('system/include/math.h');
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

  it('mounts read-only include/mcu.h (struct pointers only, no bit masks) and include/ch1_contract.h on Build Stage 2 (1-4+)', () => {
    const stage13Overlay = getSystemOverlayFilesForStage('1-3');
    expect(stage13Overlay['system/include/mcu.h']).toBeUndefined();
    expect(stage13Overlay['system/include/ch1_contract.h']).toBeUndefined();

    const stage14Overlay = getSystemOverlayFilesForStage('1-4');
    const mcuH = stage14Overlay['system/include/mcu.h'];
    const contractH = stage14Overlay['system/include/ch1_contract.h'];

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

    const vfs = new WorkspaceVfs({ overlayFiles: stage14Overlay });
    expect(vfs.read('system/include/mcu.h')?.readonly).toBe(true);
    expect(vfs.read('system/include/ch1_contract.h')?.readonly).toBe(true);
    expect(() => vfs.write('system/include/mcu.h', 'hacked')).toThrow(VfsError);
    expect(() => vfs.write('system/include/ch1_contract.h', 'hacked')).toThrow(VfsError);
  });

  it('mounts read-only include/ch2_contract.h on Ch 2+ stages without exposing it in Ch 1', () => {
    const stage15Overlay = getSystemOverlayFilesForStage('ch1-cert');
    expect(stage15Overlay['system/include/ch2_contract.h']).toBeUndefined();

    const ch2CertOverlay = getSystemOverlayFilesForStage('ch2-cert');
    const ch2ContractH = ch2CertOverlay['system/include/ch2_contract.h'];

    expect(ch2ContractH).toBeDefined();
    expect(ch2ContractH).toContain('tim0_init_pwm_1khz');
    expect(ch2ContractH).toContain('tim0_set_duty_permille');
    expect(ch2ContractH).toContain('tim0_set_dc_mode');
    expect(ch2ContractH).toContain('tim0_get_tick_count');
    expect(ch2ContractH).toContain('ISR_TIM0');
    expect(ch2ContractH).toContain('cp_adc_sync_init');
    expect(ch2ContractH).toContain('cp_adc_get_pos_peak_mv');
    expect(ch2ContractH).toContain('cp_adc_get_neg_peak_mv');
    expect(ch2ContractH).toContain('cp_adc_get_sample_count');
    expect(ch2ContractH).toContain('ISR_ADC0');
    expect(ch2ContractH).not.toContain('b1_wait_sys_cycle_delta');

    const vfs = new WorkspaceVfs({ overlayFiles: ch2CertOverlay });
    expect(vfs.read('system/include/ch2_contract.h')?.readonly).toBe(true);
    expect(() => vfs.write('system/include/ch2_contract.h', 'hacked')).toThrow(VfsError);
  });

  it('filters public system headers to system/include/*.h and excludes verify_*, startup, and linker files', () => {
    expect(isPublicSystemHeaderPath('system/include/stdint.h')).toBe(true);
    expect(isPublicSystemHeaderPath('system/include/mcu.h')).toBe(true);
    expect(isPublicSystemHeaderPath('system/crt0.s')).toBe(false);
    expect(isPublicSystemHeaderPath('system/crt0_verify.s')).toBe(false);
    expect(isPublicSystemHeaderPath('system/linker.ld')).toBe(false);
    expect(isPublicSystemHeaderPath('system/verify_harness_1_1.c')).toBe(false);
    expect(isPublicSystemHeaderPath('system/verify_contract_1_1.h')).toBe(false);
    expect(isPublicSystemHeaderPath('system/include/verify_internal.h')).toBe(false);
    expect(isPublicSystemHeaderPath('system/include/sub/nested.h')).toBe(false);
    expect(isPublicSystemHeaderPath('include/hal.h')).toBe(false);

    const stage11Headers = getPublicSystemHeadersForStage('1-1');
    const stage11Paths = Object.keys(stage11Headers);
    expect(stage11Paths).toContain('system/include/stdint.h');
    expect(stage11Paths).not.toContain('system/include/mcu.h');
    expect(stage11Paths.every((p) => isPublicSystemHeaderPath(p))).toBe(true);
    expect(stage11Paths.some((p) => p.includes('verify_') || p.includes('crt0') || p.endsWith('.ld'))).toBe(false);

    const stage14Headers = getPublicSystemHeadersForStage('1-4');
    expect(stage14Headers['system/include/mcu.h']).toBeDefined();
    expect(stage14Headers['system/include/ch1_contract.h']).toBeDefined();
    expect(stage14Headers['system/include/ch2_contract.h']).toBeUndefined();

    const stage21Headers = getPublicSystemHeadersForStage('2-1');
    expect(stage21Headers['system/include/ch2_contract.h']).toBeDefined();
    expect(Object.keys(stage21Headers).every((p) => isPublicSystemHeaderPath(p))).toBe(true);
  });

  it('exposes consistent public system headers across all 40 stages and falls back safely for unknown IDs', () => {
    const tierExpectations = [
      {
        ids: ['0-1', '1-1', '1-2', '1-3'],
        expectCh1: false,
        expectCh2: false,
        expectV2g: false,
      },
      {
        ids: ['1-4', '1-5', 'ch1-cert'],
        expectCh1: true,
        expectCh2: false,
        expectV2g: false,
      },
      {
        ids: [
          '2-1', '2-2', 'b1', '2-3', '2-4', 'ch2-cert',
          '3-1', 'b2', '3-2', '3-3', 'ch3-cert',
          '4-1', '4-2', 'b4', '4-3', 'b3', 'ch4-cert',
          '5-1', '5-2', '5-3', 'ch5-cert',
          '6-1', '6-2', '6-3', 'ch6-cert',
          '7-1', 'b5',
        ],
        expectCh1: true,
        expectCh2: true,
        expectV2g: false,
      },
      {
        ids: ['7-2', 'ch7-cert', '8-1', '8-2', '8-3', 'ch8-cert'],
        expectCh1: true,
        expectCh2: true,
        expectV2g: true,
      },
    ];

    for (const { ids, expectCh1, expectCh2, expectV2g } of tierExpectations) {
      for (const id of ids) {
        const headers = getPublicSystemHeadersForStage(id);
        expect(Boolean(headers['system/include/mcu.h'])).toBe(expectCh1);
        expect(Boolean(headers['system/include/ch1_contract.h'])).toBe(expectCh1);
        expect(Boolean(headers['system/include/ch2_contract.h'])).toBe(expectCh2);
        expect(Boolean(headers['system/include/v2g_exi.h'])).toBe(expectV2g);
        expect(isBuildStage2(id)).toBe(expectCh1);
        expect(hasCh2ContractStage(id)).toBe(expectCh2);
      }
    }

    expect(hasAdc0AnalogStage('1-4')).toBe(false);
    expect(hasAdc0AnalogStage('1-5')).toBe(true);
    expect(hasAdc0AnalogStage('ch1-cert')).toBe(true);
    expect(hasAdc0AnalogStage('3-1')).toBe(true);

    // Non-standard / future hardware stage IDs must not match chapter 3+ regexes
    for (const unknownId of ['3-circuit', 'ch9-cert', 'hw-1']) {
      const headers = getPublicSystemHeadersForStage(unknownId);
      expect(headers['system/include/mcu.h']).toBeUndefined();
      expect(headers['system/include/ch2_contract.h']).toBeUndefined();
      expect(headers['system/include/v2g_exi.h']).toBeUndefined();
      expect(getStageRank(unknownId)).toBe(0);
      expect(isBuildStage2(unknownId)).toBe(false);
      expect(hasAdc0AnalogStage(unknownId)).toBe(false);
      expect(hasCh2ContractStage(unknownId)).toBe(false);
    }
  });
});
