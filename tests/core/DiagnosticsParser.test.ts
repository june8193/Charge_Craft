import { describe, expect, it } from 'vitest';
import { parseBuildDiagnostics } from '../../src/core/build/DiagnosticsParser';

describe('DiagnosticsParser', () => {
  it('parses preprocessing missing header error (including mcu.h lock hint)', () => {
    const rawLog = `C:/tmp/ws/src/main.c:2:10: fatal error: 'mcu.h' file not found\n    2 | #include "mcu.h"\n      |          ^~~~~~~\n1 error generated.\n`;
    const diags = parseBuildDiagnostics('preprocess', rawLog);

    expect(diags).toHaveLength(1);
    expect(diags[0]).toMatchObject({
      stage: 'preprocess',
      stageLabel: '전처리',
      severity: 'error',
      file: 'src/main.c',
      line: 2,
      column: 10,
      manualSectionId: 'mcu-gpio',
    });
    expect(diags[0].explanation).toContain('1-3');
  });

  it('parses compile syntax error with file:line and beginner explanation', () => {
    const rawLog = `src/main.c:12:5: error: expected ';' after expression\n   12 |     x = 1\n      |          ^\n1 error generated.\n`;
    const diags = parseBuildDiagnostics('compile', rawLog);

    expect(diags).toHaveLength(1);
    expect(diags[0]).toMatchObject({
      stage: 'compile',
      stageLabel: '컴파일',
      severity: 'error',
      file: 'src/main.c',
      line: 12,
      column: 5,
      manualSectionId: 'c-syntax',
    });
    expect(diags[0].explanation).toContain('세미콜론');
  });

  it('parses LLD undefined symbol and duplicate symbol with referenced location', () => {
    const undefLog = [
      'ld.lld: error: undefined symbol: missing_helper',
      '>>> referenced by main.c:15 (src/main.c:15)',
      '>>>               build/main.o:(main)',
    ].join('\n');

    const undefDiags = parseBuildDiagnostics('link', undefLog);
    expect(undefDiags).toHaveLength(1);
    expect(undefDiags[0]).toMatchObject({
      stage: 'link',
      stageLabel: '링크',
      severity: 'error',
      file: 'src/main.c',
      line: 15,
      manualSectionId: 'linker-symbols',
    });
    expect(undefDiags[0].explanation).toContain('missing_helper');

    const dupLog = [
      'ld.lld: error: duplicate symbol: gpio_init_outputs',
      '>>> defined at src/main.c:7',
      '>>>            build/main.o:(gpio_init_outputs)',
    ].join('\n');

    const dupDiags = parseBuildDiagnostics('link', dupLog);
    expect(dupDiags).toHaveLength(1);
    expect(dupDiags[0]).toMatchObject({
      stage: 'link',
      stageLabel: '링크',
      file: 'src/main.c',
      line: 7,
      manualSectionId: 'linker-symbols',
    });
  });

  it('parses LLD Flash/SRAM memory overflow errors', () => {
    const overflowLog = `ld.lld: error: section '.bss' will not fit in region 'RAM': overflowed by 4096 bytes\n`;
    const diags = parseBuildDiagnostics('link', overflowLog);

    expect(diags).toHaveLength(1);
    expect(diags[0]).toMatchObject({
      stage: 'link',
      stageLabel: '링크',
      severity: 'error',
      manualSectionId: 'memory-map',
    });
    expect(diags[0].explanation).toContain('SRAM');
  });

  it('maps header redefinition and macro collision diagnostics to c-header-guards', () => {
    const redefLog = [
      "src/prep_lab.c:4:9: error: redefinition of 'BoardPrepConfig'",
      "include/hal/board_helper.h:3:9: warning: 'PREP_CP_SCALE_MV' macro redefined",
    ].join('\n');

    const diags = parseBuildDiagnostics('compile', redefLog);
    expect(diags).toHaveLength(2);
    expect(diags[0].manualSectionId).toBe('c-header-guards');
    expect(diags[1].manualSectionId).toBe('c-header-guards');
  });

  it('explains -Wdouble-promotion warning in Korean with f suffix solution and manual link', () => {
    const rawLog = [
      "src/main.c:12:15: warning: implicit conversion increases floating-point precision: 'float' to 'double' [-Wdouble-promotion]",
      '   12 |   return x * 0.85;',
      '      |            ~ ^~~~',
      '1 warning generated.',
    ].join('\n');

    const diags = parseBuildDiagnostics('compile', rawLog);
    expect(diags).toHaveLength(1);
    expect(diags[0]).toMatchObject({
      stage: 'compile',
      stageLabel: '컴파일',
      severity: 'warning',
      file: 'src/main.c',
      line: 12,
      column: 15,
      manualSectionId: 'c-fpu-guide',
    });
    expect(diags[0].explanation).toContain('double');
    expect(diags[0].explanation).toContain('Soft-Float');
    expect(diags[0].explanation).toMatch(/f['"`\s)]|접미사/);
  });

  it('explains undefined Soft-Float runtime helper symbols in Korean and links to linker-symbols', () => {
    const rawLog = [
      'ld.lld: error: undefined symbol: __mulsf3',
      '>>> referenced by main.c:18 (src/main.c:18)',
      '>>>               build/src/main.o:(main)',
    ].join('\n');

    const diags = parseBuildDiagnostics('link', rawLog);
    expect(diags).toHaveLength(1);
    expect(diags[0]).toMatchObject({
      stage: 'link',
      stageLabel: '링크',
      severity: 'error',
      file: 'src/main.c',
      line: 18,
      manualSectionId: 'linker-symbols',
    });
    expect(diags[0].explanation).toContain('__mulsf3');
    expect(diags[0].explanation).toContain('Soft-Float');
  });
});
