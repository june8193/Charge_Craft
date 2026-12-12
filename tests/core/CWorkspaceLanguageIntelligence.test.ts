import { describe, expect, it } from 'vitest';
import { WorkspaceSymbolIndexer } from '../../src/core/editor/CSymbolIndexer';
import { CWorkspaceLanguageIntelligence } from '../../src/core/editor/CWorkspaceLanguageIntelligence';
import { resolveDefinitionAt, resolveIncludePath } from '../../src/core/editor/GoToDefinition';
import { resolveSymbolHoverInfo } from '../../src/core/editor/SymbolHover';
import { resolveWorkspaceCompletions } from '../../src/core/editor/WorkspaceAutocomplete';

describe('CWorkspaceLanguageIntelligence — unified symbol & include policies', () => {
  it('applies identical primary symbol priority across go-to-definition, hover, and autocomplete (ignoring other-file static definitions)', () => {
    const playerFiles = [
      {
        path: 'src/other.c',
        content: `/// Static helper in other.c
static void shared_name(void) {}
`,
        mtimeSeq: 1,
      },
      {
        path: 'include/shared.h',
        content: `/// Global declaration in shared.h
void shared_name(void);
`,
        mtimeSeq: 1,
      },
      {
        path: 'src/main.c',
        content: `#include "shared.h"
int main(void) {
  shared_name();
  return 0;
}
`,
        mtimeSeq: 1,
      },
    ];

    const indexer = new WorkspaceSymbolIndexer();
    const index = indexer.indexWorkspace(playerFiles, {});
    const mainContent = playerFiles[2].content;
    const offset = mainContent.indexOf('shared_name();') + 2;

    const defResult = resolveDefinitionAt('src/main.c', mainContent, offset, index, {
      includeDirs: ['include'],
      playerFilePaths: playerFiles.map((f) => f.path),
      publicSystemHeaders: {},
    });
    const hoverResult = resolveSymbolHoverInfo('src/main.c', mainContent, offset, index);
    const completionResult = resolveWorkspaceCompletions(
      'src/main.c',
      {
        content: mainContent,
        offset: mainContent.indexOf('shared_name();') + 'shared_name'.length,
        explicit: true,
        lineText: '  shared_name();',
        lineFrom: mainContent.indexOf('  shared_name();'),
      },
      {
        index,
        includeDirs: ['include'],
        playerFilePaths: playerFiles.map((f) => f.path),
        publicSystemHeaders: {},
      },
    );

    expect(defResult).toEqual({
      kind: 'jumped',
      target: { file: 'include/shared.h', line: 2, column: 6 },
    });
    expect(hoverResult?.file).toBe('include/shared.h');
    expect(hoverResult?.docComment).toBe('Global declaration in shared.h');
    expect(completionResult?.options.find((o) => o.label === 'shared_name')?.detail).toContain(
      'include/shared.h',
    );
  });

  it('resolves #include paths and autocomplete labels consistently even with leading/trailing slashes in includeDirs', () => {
    const playerFilePaths = ['include/drivers/adc.h', 'src/main.c'];
    const publicSystemHeaders = {
      'system/include/mcu.h': 'void mcu_nop(void);',
    };
    const includeDirs = ['/include/'];

    const resolvedPlayer = resolveIncludePath('drivers/adc.h', 'src/main.c', {
      includeDirs,
      playerFilePaths,
      publicSystemHeaders,
    });
    expect(resolvedPlayer).toBe('include/drivers/adc.h');

    const line = '#include "drivers/';
    const completion = resolveWorkspaceCompletions(
      'src/main.c',
      {
        content: line,
        offset: line.length,
        explicit: false,
        lineText: line,
        lineFrom: 0,
      },
      {
        index: new WorkspaceSymbolIndexer().indexWorkspace([], {}),
        includeDirs,
        playerFilePaths,
        publicSystemHeaders,
      },
    );
    expect(completion?.options.map((o) => o.label)).toContain('drivers/adc.h');
  });
});

describe('CWorkspaceLanguageIntelligence — Deep Module interface', () => {
  it('filters out private system files (verify_*, crt0*, linker.ld) and resolves public system headers by stage or map', () => {
    const intel = new CWorkspaceLanguageIntelligence({
      playerFiles: [
        { path: 'src/main.c', content: 'int main(void) { return 0; }\n', mtimeSeq: 1 },
        { path: 'system/verify_stage1.c', content: 'void verify_secret(void) {}\n', mtimeSeq: 1 },
        { path: 'system/crt0.S', content: '.globl _start\n', mtimeSeq: 1 },
        { path: 'system/linker.ld', content: 'SECTIONS {}\n', mtimeSeq: 1 },
      ],
      publicSystemHeaders: {
        'system/include/mcu.h': 'void mcu_init(void);\n',
        'system/include/verify_harness.h': 'void verify_secret_h(void);\n',
        'system/crt0.S': '.globl _start\n',
        'system/linker.ld': 'SECTIONS {}\n',
      },
      includeDirs: ['include'],
    });

    expect(intel.resolveFile('src/main.c')).toEqual({
      content: 'int main(void) { return 0; }\n',
      isPublicSystemHeader: false,
    });
    expect(intel.resolveFile('system/include/mcu.h')).toEqual({
      content: 'void mcu_init(void);\n',
      isPublicSystemHeader: true,
    });
    expect(intel.resolveFile('system/include/verify_harness.h').content).toBeNull();
    expect(intel.resolveFile('system/verify_stage1.c').content).toBeNull();
    expect(intel.resolveFile('system/crt0.S').content).toBeNull();
    expect(intel.resolveFile('system/linker.ld').content).toBeNull();

    // Stage-based public system header resolution
    const stageIntel = new CWorkspaceLanguageIntelligence({
      playerFiles: [{ path: 'src/main.c', content: '#include <stdint.h>\n', mtimeSeq: 1 }],
      stageId: 'stage-1',
    });
    expect(stageIntel.resolveFile('system/include/stdint.h').isPublicSystemHeader).toBe(true);
    expect(stageIntel.resolveFile('system/include/stdint.h').content).toContain('uint32_t');
  });

  it('incrementally updates workspace state when playerFiles change', () => {
    const initialFiles = [
      { path: 'src/main.c', content: 'void alpha(void) {}\n', mtimeSeq: 1 },
    ];
    const intel = new CWorkspaceLanguageIntelligence({ playerFiles: initialFiles });
    expect(intel.resolveFile('src/main.c').content).toBe('void alpha(void) {}\n');

    const updatedFiles = [
      { path: 'src/main.c', content: 'void beta(void) {}\n', mtimeSeq: 2 },
    ];
    intel.updateWorkspace({ playerFiles: updatedFiles });
    expect(intel.resolveFile('src/main.c').content).toBe('void beta(void) {}\n');
  });

  it('computes origin/target {file, line, column}, toggles .c <-> .h, and falls back to references-peek on single definition', () => {
    const playerFiles = [
      {
        path: 'include/pwm.h',
        content: `#ifndef PWM_H
#define PWM_H
void pwm_set_duty(int pct);
#endif
`,
        mtimeSeq: 1,
      },
      {
        path: 'src/pwm.c',
        content: `#include "pwm.h"
void pwm_set_duty(int pct) {
  (void)pct;
}
`,
        mtimeSeq: 1,
      },
      {
        path: 'src/main.c',
        content: `#include "pwm.h"
static void local_only(void) {}
int main(void) {
  pwm_set_duty(50);
  local_only();
  return 0;
}
`,
        mtimeSeq: 1,
      },
    ];

    const intel = new CWorkspaceLanguageIntelligence({
      playerFiles,
      includeDirs: ['include'],
    });

    // 1. Call site in src/main.c -> jumps to src/pwm.c definition with origin {file, line, column}
    const mainCode = playerFiles[2].content;
    const callOffset = mainCode.indexOf('pwm_set_duty(50)') + 2;
    expect(intel.goToDefinition('src/main.c', callOffset)).toEqual({
      kind: 'jumped',
      origin: { file: 'src/main.c', line: 4, column: 5 },
      target: { file: 'src/pwm.c', line: 2, column: 6 },
    });

    // 2. Definition in src/pwm.c -> toggles to include/pwm.h declaration
    const pwmCode = playerFiles[1].content;
    const defOffset = pwmCode.indexOf('pwm_set_duty(int pct)') + 2;
    expect(intel.goToDefinition('src/pwm.c', defOffset)).toEqual({
      kind: 'jumped',
      origin: { file: 'src/pwm.c', line: 2, column: 8 },
      target: { file: 'include/pwm.h', line: 3, column: 6 },
    });

    // 3. Single definition with no separate declaration -> falls back to references-peek
    const localDefOffset = mainCode.indexOf('local_only(void)') + 2;
    const peekResult = intel.goToDefinition('src/main.c', localDefOffset);
    expect(peekResult.kind).toBe('references-peek');
    if (peekResult.kind === 'references-peek') {
      expect(peekResult.symbolName).toBe('local_only');
      expect(peekResult.origin).toEqual({ file: 'src/main.c', line: 2, column: 15 });
      expect(peekResult.references.totalCount).toBe(2);
    }

    // 4. Direct findReferences query
    const directRefs = intel.findReferences('src/main.c', callOffset);
    expect(directRefs?.symbolName).toBe('pwm_set_duty');
    expect(directRefs?.totalCount).toBe(3);
  });

  it('provides symbol hover, Ctrl link ranges, workspace/#include completions, and inline diagnostic spans', () => {
    const mainCode = `#include "pwm.h"
int main(void) {
  pwm_set_duty(50);
  unknown_var = 1;
  return 0;
}
`;
    const intel = new CWorkspaceLanguageIntelligence({
      playerFiles: [
        {
          path: 'include/pwm.h',
          content: `/// Sets PWM duty cycle.\nvoid pwm_set_duty(int pct);\n`,
          mtimeSeq: 1,
        },
        {
          path: 'src/pwm.c',
          content: `#include "pwm.h"\nvoid pwm_set_duty(int pct) { (void)pct; }\n`,
          mtimeSeq: 1,
        },
        {
          path: 'src/main.c',
          content: mainCode,
          mtimeSeq: 1,
        },
      ],
      publicSystemHeaders: {
        'system/include/mcu.h': 'void mcu_nop(void);\n',
      },
      includeDirs: ['include'],
      diagnostics: [
        {
          file: 'src/main.c',
          line: 4,
          column: 3,
          severity: 'error',
          message: "use of undeclared identifier 'unknown_var'",
          stage: 'compile',
          stageLabel: 'Compile',
          explanation: 'Undeclared identifier.',
          manualSectionId: 'c-basics',
        },
      ],
    });

    const callOffset = mainCode.indexOf('pwm_set_duty(50)') + 2;
    expect(intel.getSymbolHover('src/main.c', callOffset)).toEqual({
      name: 'pwm_set_duty',
      kind: 'function',
      kindLabel: 'function',
      signature: 'void pwm_set_duty(int pct)',
      file: 'src/pwm.c',
      line: 2,
      docComment: 'Sets PWM duty cycle.',
    });

    const linkRange = intel.getHoverLinkRange('src/main.c', callOffset);
    expect(linkRange).not.toBeNull();
    expect(mainCode.slice(linkRange!.from, linkRange!.to)).toBe('pwm_set_duty');

    const incRange = intel.getHoverLinkRange('src/main.c', mainCode.indexOf('pwm.h') + 1);
    expect(incRange).not.toBeNull();
    expect(mainCode.slice(incRange!.from, incRange!.to)).toBe('pwm.h');

    const line3Start = mainCode.indexOf('  pwm_set_duty');
    const completions = intel.getCompletions('src/main.c', {
      content: mainCode,
      offset: mainCode.indexOf('pwm_set_duty') + 4,
      explicit: false,
      lineText: '  pwm_set_duty(50);',
      lineFrom: line3Start,
    });
    expect(completions?.options.map((o) => o.label)).toEqual(
      expect.arrayContaining(['pwm_set_duty', 'mcu_nop']),
    );

    const spans = intel.getDiagnosticSpans('src/main.c');
    expect(spans).toHaveLength(1);
    expect(mainCode.slice(spans[0].from, spans[0].to)).toBe('unknown_var');
  });

  it('integrates navigation history with goToDefinition and navigateTo (back/forward, 100-entry cap, dedup, forward branch pruning)', () => {
    const mainCode = `#include "a.h"
#include "b.h"
int main(void) {
  fn_a();
  fn_b();
  return 0;
}
`;
    const intel = new CWorkspaceLanguageIntelligence({
      playerFiles: [
        { path: 'include/a.h', content: 'void fn_a(void);\n', mtimeSeq: 1 },
        { path: 'include/b.h', content: 'void fn_b(void);\n', mtimeSeq: 1 },
        { path: 'src/a.c', content: '#include "a.h"\nvoid fn_a(void) {}\n', mtimeSeq: 1 },
        { path: 'src/b.c', content: '#include "b.h"\nvoid fn_b(void) {}\n', mtimeSeq: 1 },
        { path: 'src/main.c', content: mainCode, mtimeSeq: 1 },
      ],
      includeDirs: ['include'],
    });

    expect(intel.canGoBack()).toBe(false);
    expect(intel.canGoForward()).toBe(false);

    // Jump 1: main.c:4 -> src/a.c:2
    const j1 = intel.goToDefinition('src/main.c', mainCode.indexOf('fn_a()') + 2);
    expect(j1.kind).toBe('jumped');
    expect(intel.canGoBack()).toBe(true);
    expect(intel.canGoForward()).toBe(false);

    // Toggle from src/a.c:2 -> include/a.h:1
    const aCode = intel.resolveFile('src/a.c').content!;
    const j2 = intel.goToDefinition('src/a.c', aCode.indexOf('fn_a(void)') + 2);
    expect(j2.kind).toBe('jumped');

    // Back twice -> src/a.c:2 -> src/main.c:4
    expect(intel.goBack()).toEqual({ file: 'src/a.c', line: 2, column: 8 });
    expect(intel.canGoForward()).toBe(true);
    expect(intel.goBack()).toEqual({ file: 'src/main.c', line: 4, column: 5 });
    expect(intel.canGoBack()).toBe(false);

    // Forward -> src/a.c:2
    expect(intel.goForward()).toEqual({ file: 'src/a.c', line: 2, column: 8 });
    expect(intel.canGoForward()).toBe(true);

    // New jump from src/a.c prunes the forward branch (include/a.h)
    const j3 = intel.goToDefinition('src/main.c', mainCode.indexOf('fn_b()') + 2);
    expect(j3.kind).toBe('jumped');
    expect(intel.canGoForward()).toBe(false);

    // navigateTo blocks private/non-existent files
    expect(intel.navigateTo({ file: 'system/verify_x.c', line: 1, column: 1 })).toBeNull();

    // Consecutive same-(file, line) dedup & 100-entry cap
    intel.clearNavigationHistory();
    intel.navigateTo({ file: 'src/main.c', line: 1, column: 1 });
    intel.navigateTo({ file: 'src/main.c', line: 1, column: 8 });
    expect(intel.canGoBack()).toBe(false);

    for (let line = 2; line <= 110; line += 1) {
      intel.navigateTo({ file: 'src/main.c', line, column: 1 });
    }
    let backCount = 0;
    while (intel.goBack() !== null) {
      backCount += 1;
    }
    expect(backCount).toBe(99);
  });
});
