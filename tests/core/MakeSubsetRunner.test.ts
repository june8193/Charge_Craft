import { describe, expect, it } from 'vitest';
import {
  evaluateIncrementalPlan,
  parseMakefile,
  resolveMakePlan,
  type IncrementalBuildCache,
} from '../../src/core/build/MakeSubsetRunner';

describe('MakeSubsetRunner — Parsing & Dependency Graph', () => {
  it('parses variables (=, :=, +=, $(VAR)), comments (#), line continuations (\\), .PHONY, explicit & pattern rules, and automatic variables ($@, $<, $^)', () => {
    const makefile = [
      '# Build configuration',
      'CC := clang',
      'LD = $(LINKER)',
      'LINKER := ld.lld',
      'CFLAGS := -O0',
      'CFLAGS += -Wall \\',
      '  -Iinclude',
      'OBJS := build/src/main.o build/src/hal.o',
      'TARGET := build/firmware.elf',
      '',
      '.PHONY: all clean',
      'all: $(TARGET)',
      '',
      '$(TARGET): $(OBJS)',
      '\t$(LD) -T system/linker.ld build/crt0.o $^ -o $@',
      '',
      'build/src/main.o: include/hal.h',
      '',
      'build/%.o: %.c',
      '\t$(CC) $(CFLAGS) -c $< -o $@',
      '',
      'clean:',
      '\trm -rf build',
    ].join('\n');

    const parsed = parseMakefile(makefile);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.ast.phonyTargets).toEqual(['all', 'clean']);

    const plan = resolveMakePlan(parsed.ast, {
      target: 'all',
      availableFiles: ['src/main.c', 'src/hal.c', 'include/hal.h'],
    });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;

    expect(plan.defaultGoal).toBe('all');
    expect(plan.steps.map((s) => s.target)).toEqual([
      'build/src/main.o',
      'build/src/hal.o',
      'build/firmware.elf',
      'all',
    ]);

    const mainStep = plan.steps.find((s) => s.target === 'build/src/main.o');
    expect(mainStep?.prerequisites).toEqual(['src/main.c', 'include/hal.h']);
    expect(mainStep?.commands).toEqual([
      'clang -O0 -Wall -Iinclude -c src/main.c -o build/src/main.o',
    ]);

    const halStep = plan.steps.find((s) => s.target === 'build/src/hal.o');
    expect(halStep?.prerequisites).toEqual(['src/hal.c']);
    expect(halStep?.commands).toEqual([
      'clang -O0 -Wall -Iinclude -c src/hal.c -o build/src/hal.o',
    ]);

    const elfStep = plan.steps.find((s) => s.target === 'build/firmware.elf');
    expect(elfStep?.prerequisites).toEqual(['build/src/main.o', 'build/src/hal.o']);
    expect(elfStep?.commands).toEqual([
      'ld.lld -T system/linker.ld build/crt0.o build/src/main.o build/src/hal.o -o build/firmware.elf',
    ]);
  });

  it('reports Make standard missing separator diagnostic with file, line, and Quick Fix when recipe is indented with spaces', () => {
    const brokenMakefile = [
      'CC := clang',
      'build/%.o: %.c',
      '    $(CC) -c $< -o $@',
    ].join('\n');

    const result = parseMakefile(brokenMakefile);
    expect(result.ok).toBe(false);
    if (result.ok) return;

    expect(result.rawLog).toBe('Makefile:3: *** missing separator. Stop.');
    expect(result.diagnostics).toHaveLength(1);
    expect(result.diagnostics[0]).toMatchObject({
      stage: 'makefile',
      stageLabel: 'Makefile',
      severity: 'error',
      file: 'Makefile',
      line: 3,
      column: 1,
      message: '*** missing separator. Stop.',
    });
    expect(result.diagnostics[0].quickFix).toEqual({
      label: '공백을 Tab(\\t)으로 교체',
      file: 'Makefile',
      line: 3,
      replacementLine: '\t$(CC) -c $< -o $@',
    });

    const lines = brokenMakefile.split('\n');
    const fix = result.diagnostics[0].quickFix!;
    lines[fix.line - 1] = fix.replacementLine;
    const fixedResult = parseMakefile(lines.join('\n'));
    expect(fixedResult.ok).toBe(true);
  });

  it('evaluates Rebuilt vs Cached per target using VFS mtimeSeq and reproduces stale .o when .h dependency is omitted', () => {
    const makefileWithoutHeaderDep = [
      'CC := clang',
      'LD := ld.lld',
      'OBJS := build/src/main.o build/src/hal.o',
      'build/firmware.elf: $(OBJS)',
      '\t$(LD) -T system/linker.ld build/crt0.o $^ -o $@',
      'build/%.o: %.c',
      '\t$(CC) -Iinclude -c $< -o $@',
    ].join('\n');

    const mtimeSeqs: Record<string, number> = {
      'src/main.c': 1,
      'src/hal.c': 2,
      'include/hal.h': 3,
    };
    const cache: IncrementalBuildCache = { targets: {} };

    // 1. Cold build: all targets Rebuilt
    const ast1 = parseMakefile(makefileWithoutHeaderDep);
    if (!ast1.ok) throw new Error('Expected valid Makefile');
    const plan1 = resolveMakePlan(ast1.ast, { availableFiles: Object.keys(mtimeSeqs) });
    if (!plan1.ok) throw new Error('Expected valid plan');

    const eval1 = evaluateIncrementalPlan(plan1.steps, mtimeSeqs, cache);
    expect(eval1.statuses).toEqual({
      'build/src/main.o': 'Rebuilt',
      'build/src/hal.o': 'Rebuilt',
      'build/firmware.elf': 'Rebuilt',
    });

    // Simulate recording cache after build 1
    cache.targets['build/src/main.o'] = {
      bytes: new Uint8Array([1]),
      inputMtimeSeqs: { 'src/main.c': 1 },
      commands: plan1.steps.find((s) => s.target === 'build/src/main.o')!.commands,
    };
    cache.targets['build/src/hal.o'] = {
      bytes: new Uint8Array([2]),
      inputMtimeSeqs: { 'src/hal.c': 2 },
      commands: plan1.steps.find((s) => s.target === 'build/src/hal.o')!.commands,
    };
    cache.targets['build/firmware.elf'] = {
      bytes: new Uint8Array([3]),
      inputMtimeSeqs: {},
      commands: plan1.steps.find((s) => s.target === 'build/firmware.elf')!.commands,
    };

    // 2. No changes: all Cached
    const eval2 = evaluateIncrementalPlan(plan1.steps, mtimeSeqs, cache);
    expect(eval2.statuses).toEqual({
      'build/src/main.o': 'Cached',
      'build/src/hal.o': 'Cached',
      'build/firmware.elf': 'Cached',
    });

    // 3. Edit include/hal.h (mtimeSeq 4), but Makefile omits .h dep -> still Cached (stale .o!)
    mtimeSeqs['include/hal.h'] = 4;
    const eval3 = evaluateIncrementalPlan(plan1.steps, mtimeSeqs, cache);
    expect(eval3.statuses).toEqual({
      'build/src/main.o': 'Cached',
      'build/src/hal.o': 'Cached',
      'build/firmware.elf': 'Cached',
    });

    // 4. Edit src/hal.c (mtimeSeq 5) -> hal.o Rebuilt, main.o Cached, firmware.elf Rebuilt
    mtimeSeqs['src/hal.c'] = 5;
    const eval4 = evaluateIncrementalPlan(plan1.steps, mtimeSeqs, cache);
    expect(eval4.statuses).toEqual({
      'build/src/main.o': 'Cached',
      'build/src/hal.o': 'Rebuilt',
      'build/firmware.elf': 'Rebuilt',
    });

    // Update hal.o in cache after build 4
    cache.targets['build/src/hal.o'] = {
      bytes: new Uint8Array([2, 2]),
      inputMtimeSeqs: { 'src/hal.c': 5 },
      commands: plan1.steps.find((s) => s.target === 'build/src/hal.o')!.commands,
    };

    // 5. Add explicit .h dependency to Makefile -> main.o Rebuilt, hal.o Cached, firmware.elf Rebuilt
    const makefileWithHeaderDep = `${makefileWithoutHeaderDep}\nbuild/src/main.o: include/hal.h\n`;
    const ast2 = parseMakefile(makefileWithHeaderDep);
    if (!ast2.ok) throw new Error('Expected valid Makefile');
    const plan2 = resolveMakePlan(ast2.ast, { availableFiles: Object.keys(mtimeSeqs) });
    if (!plan2.ok) throw new Error('Expected valid plan');

    const eval5 = evaluateIncrementalPlan(plan2.steps, mtimeSeqs, cache);
    expect(eval5.statuses).toEqual({
      'build/src/main.o': 'Rebuilt',
      'build/src/hal.o': 'Cached',
      'build/firmware.elf': 'Rebuilt',
    });
  });
});
