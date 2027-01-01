import { describe, expect, it } from 'vitest';
import {
  applyStageStarterFiles,
  createDefaultBuildConfiguration,
  ensureStage4Makefile,
} from '../../src/core/build/BuildConfig';
import {
  CurriculumRegistry,
  getRegressionGroupStageIds,
} from '../../src/core/curriculum/CurriculumRegistry';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import { VerificationRunner } from '../../src/core/simulation/VerificationRunner';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';

describe('Ch 3 Diamond Tech Tree, 3-1 & B2 Curriculum, and Reference Manual', () => {
  const registry = new CurriculumRegistry();

  it('models Ch 3 diamond topology: ch2-cert -> 3-1 -> (b2 / 3-2 || 3-3) -> ch3-cert excluding b2 from cert and regression', () => {
    const ch2Cleared = {
      '1-1': { status: 'cleared' as const },
      '1-2': { status: 'cleared' as const },
      '1-3': { status: 'cleared' as const },
      '1-4': { status: 'cleared' as const },
      'ch1-cert': { status: 'cleared' as const },
      '2-1': { status: 'cleared' as const },
      '2-2': { status: 'cleared' as const },
      '2-3': { status: 'cleared' as const },
      '2-4': { status: 'cleared' as const },
      'ch2-cert': { status: 'cleared' as const },
    };

    const treeAt31 = registry.getTechTree(ch2Cleared);
    const ch3 = treeAt31.chapters.find((c) => c.id === 'ch3');
    expect(ch3).toBeDefined();
    expect(ch3!.nodes.map((n) => n.id)).toEqual(['3-1', 'b2', '3-2', '3-3', 'ch3-cert']);
    expect(ch3!.nodes.find((n) => n.id === '3-1')?.status).toBe('active');
    expect(ch3!.nodes.find((n) => n.id === 'b2')?.status).toBe('locked');
    expect(ch3!.nodes.find((n) => n.id === '3-2')?.status).toBe('locked');
    expect(ch3!.nodes.find((n) => n.id === '3-3')?.status).toBe('locked');
    expect(ch3!.nodes.find((n) => n.id === 'ch3-cert')?.status).toBe('locked');

    // Clearing 3-1 unlocks b2, 3-2, and 3-3 in parallel
    const after31 = registry.getTechTree({
      ...ch2Cleared,
      '3-1': { status: 'cleared' },
    });
    const ch3After31 = after31.chapters.find((c) => c.id === 'ch3')!;
    expect(ch3After31.nodes.find((n) => n.id === 'b2')?.status).toBe('active');
    expect(ch3After31.nodes.find((n) => n.id === '3-2')?.status).toBe('active');
    expect(ch3After31.nodes.find((n) => n.id === '3-3')?.status).toBe('active');
    expect(ch3After31.nodes.find((n) => n.id === 'ch3-cert')?.status).toBe('locked');

    // ch3-cert requires 3-2 and 3-3, NOT b2
    const ch3CertNode = ch3After31.nodes.find((n) => n.id === 'ch3-cert')!;
    expect(ch3CertNode.requires).toEqual(['3-2', '3-3']);
    expect(ch3CertNode.requires).not.toContain('b2');

    // Clearing 3-2 and 3-3 unlocks ch3-cert without b2
    const after32And33 = registry.getTechTree({
      ...ch2Cleared,
      '3-1': { status: 'cleared' },
      '3-2': { status: 'cleared' },
      '3-3': { status: 'cleared' },
    });
    const ch3BeforeCert = after32And33.chapters.find((c) => c.id === 'ch3')!;
    expect(ch3BeforeCert.nodes.find((n) => n.id === 'ch3-cert')?.status).toBe('active');
    expect(ch3BeforeCert.nodes.find((n) => n.id === 'b2')?.status).toBe('active');

    // b2 is excluded from Ch 3 cumulative regression
    const ch3GeneralIds = getRegressionGroupStageIds('ch3');
    expect(ch3GeneralIds).toEqual(['3-1', '3-2', '3-3']);
    expect(ch3GeneralIds).not.toContain('b2');
  });

  it('unlocks Reference Manual Makefile SSOT/stale .o section in 3-1 and 64KB SRAM section in b2', () => {
    expect(registry.getManualSection('c-make-ssot', 'ch2-cert')?.unlocked).toBe(false);
    expect(registry.getManualSection('c-sram-overflow', 'ch2-cert')?.unlocked).toBe(false);

    const makeSec = registry.getManualSection('c-make-ssot', '3-1');
    expect(makeSec?.unlocked).toBe(true);
    expect(makeSec?.paragraphs.join(' ')).toMatch(/Tab|stale \.o|mtimeSeq/i);
    expect(registry.getManualSection('c-sram-overflow', '3-1')?.unlocked).toBe(false);

    const sramSec = registry.getManualSection('c-sram-overflow', 'b2');
    expect(sramSec?.unlocked).toBe(true);
    expect(sramSec?.paragraphs.join(' ')).toMatch(/64\s*KB|SRAM|\.bss|\.rodata/i);
  });

  it('3-1 injects starter Makefile/sources non-destructively, catches stale .o when .h dep is missing, and passes Verify once fixed', async () => {
    const stage31 = registry.getStage('3-1');
    expect(stage31).toBeDefined();
    expect(stage31!.starterFiles['include/make_lab.h']).toContain('MAKE_LAB_PWM_DUTY_PERMILLE');
    expect(stage31!.starterFiles['src/make_lab.c']).toContain('make_lab_get_duty_permille');

    const existingMain = {
      path: 'src/main.c',
      content: [
        '#include <mcu.h>',
        '#include "make_lab.h"',
        'int main(void) {',
        '  GPIO->DIR = (1u << 0) | (1u << 1) | (1u << 2);',
        '  GPIO->BSRR = (1u << 1);',
        '  TIM0->PSC = 9u;',
        '  TIM0->ARR = 1000u;',
        '  TIM0->CCR = make_lab_get_duty_permille();',
        '  TIM0->CR = (1u << 0) | (1u << 1);',
        '  while (1) {',
        '    ADC0->CR = 0u | (1u << 4);',
        '    while ((ADC0->SR & 1u) == 0u) {}',
        '    int32_t cp_mv = ((int32_t)(ADC0->DR & 0x0FFFu) - 2048) * 8;',
        '    if (cp_mv >= 5200 && cp_mv <= 6800) {',
        '      GPIO->BSRR = (1u << 0);',
        '    } else if (cp_mv >= -500) {',
        '      GPIO->BSRR = (1u << (16 + 0));',
        '    }',
        '  }',
        '  return 0;',
        '}',
      ].join('\n'),
      mtimeSeq: 1,
    };

    const existingHeader = {
      path: 'include/make_lab.h',
      content: '#ifndef MAKE_LAB_H\n#define MAKE_LAB_H\n#include <stdint.h>\n#define MAKE_LAB_PWM_DUTY_PERMILLE 500u\nuint16_t make_lab_get_duty_permille(void);\n#endif\n',
      mtimeSeq: 2,
    };

    // Non-destructive injection: must preserve existing src/main.c and include/make_lab.h
    const baseConfig = createDefaultBuildConfiguration([existingMain]);
    const injected = applyStageStarterFiles([existingMain, existingHeader], baseConfig, stage31!.starterFiles);
    expect(injected.playerFiles.find((f) => f.path === 'include/make_lab.h')?.content).toBe(existingHeader.content);
    expect(injected.playerFiles.find((f) => f.path === 'src/main.c')?.content).toBe(existingMain.content);
    expect(injected.playerFiles.some((f) => f.path === 'src/make_lab.c')).toBe(true);

    const ensured = ensureStage4Makefile(injected.playerFiles, '3-1', injected.buildConfig);
    expect(ensured.added).toBe(true);

    const bridge = createInMemoryWorkspaceBridge(new NativeCompilerToolchain());
    // Without .h dependency in Makefile -> buildVerify('3-1') fails with stale .o diagnostic
    const staleBuild = await bridge.buildVerify(ensured.playerFiles, '3-1', injected.buildConfig);
    expect(staleBuild.ok).toBe(false);
    if (!staleBuild.ok) {
      expect(staleBuild.failedStage).toBe('makefile');
      expect(staleBuild.diagnostics[0].manualSectionId).toBe('c-make-ssot');
      expect(staleBuild.diagnostics[0].explanation).toContain('stale .o');
    }

    // Add build/src/make_lab.o: include/make_lab.h -> buildVerify('3-1') + VerificationRunner pass!
    const fixedFiles = ensured.playerFiles.map((f) =>
      f.path === 'Makefile'
        ? { ...f, content: `${f.content}\nbuild/src/make_lab.o: include/make_lab.h\n`, mtimeSeq: f.mtimeSeq + 1 }
        : f,
    );
    const fixedBuild = await bridge.buildVerify(fixedFiles, '3-1', injected.buildConfig);
    expect(fixedBuild.ok).toBe(true);
    if (!fixedBuild.ok) return;

    const verifyRes = new VerificationRunner().runStage(new SimulationSession(), fixedBuild.elf, '3-1');
    expect(verifyRes.passed).toBe(true);
  });

  function createStage31Setup() {
    const stage31 = registry.getStage('3-1')!;
    const minimalMain = {
      path: 'src/main.c',
      content: [
        '#include <mcu.h>',
        '#include "make_lab.h"',
        'int main(void) {',
        '  GPIO->DIR = (1u << 0) | (1u << 1) | (1u << 2);',
        '  GPIO->BSRR = (1u << 1);',
        '  TIM0->PSC = 9u;',
        '  TIM0->ARR = 1000u;',
        '  TIM0->CCR = make_lab_get_duty_permille();',
        '  TIM0->CR = (1u << 0) | (1u << 1);',
        '  while (1) {}',
        '  return 0;',
        '}',
      ].join('\n'),
      mtimeSeq: 1,
    };
    const baseConfig = createDefaultBuildConfiguration([minimalMain]);
    const injected = applyStageStarterFiles([minimalMain], baseConfig, stage31.starterFiles);
    const ensured = ensureStage4Makefile(injected.playerFiles, '3-1', injected.buildConfig);
    const withDep = ensured.playerFiles.map((f) =>
      f.path === 'Makefile'
        ? { ...f, content: `${f.content}\nbuild/src/make_lab.o: include/make_lab.h\n`, mtimeSeq: f.mtimeSeq + 1 }
        : f,
    );
    return { stage31, buildConfig: injected.buildConfig, withDep };
  }

  it('3-1 focuses strictly on Makefile SSOT + 1kHz PWM/STATUS_LED without State C coil, increments scenarioRev, and rejects 25% starter duty', async () => {
    expect(registry.getScenarioRev('3-1')).toBeGreaterThanOrEqual(2);

    const { stage31, buildConfig, withDep } = createStage31Setup();
    const stage31Text = [
      ...(stage31.intro?.bullets ?? []),
      stage31.functionStub,
      stage31.briefing.summary,
      ...stage31.briefing.constraints,
      ...stage31.checklist.map((c) => c.label),
    ].join('\n');
    expect(stage31Text).not.toMatch(/State C|CONTACTOR_COIL/i);

    const bridge = createInMemoryWorkspaceBridge(new NativeCompilerToolchain());

    // Unedited starter make_lab.h (250u = 25% duty) must fail 3-1 verification
    const starterBuild = await bridge.buildVerify(withDep, '3-1', buildConfig);
    expect(starterBuild.ok).toBe(true);
    if (starterBuild.ok) {
      const starterVerify = new VerificationRunner().runStage(new SimulationSession(), starterBuild.elf, '3-1');
      expect(starterVerify.passed).toBe(false);
    }

    // Updated make_lab.h (500u = 50% duty) must pass 3-1 verification without State C coil logic
    const updatedFiles = withDep.map((f) =>
      f.path === 'include/make_lab.h'
        ? { ...f, content: f.content.replace('250u', '500u'), mtimeSeq: f.mtimeSeq + 1 }
        : f,
    );
    const fixedBuild = await bridge.buildVerify(updatedFiles, '3-1', buildConfig);
    expect(fixedBuild.ok).toBe(true);
    if (!fixedBuild.ok) return;

    const verifyRes = new VerificationRunner().runStage(new SimulationSession(), fixedBuild.elf, '3-1');
    expect(verifyRes.passed).toBe(true);
    expect(verifyRes.scenarios).toHaveLength(1);
  });

  it('B2 reproduces ld.lld 64KB SRAM overflow diagnostic, exposes .elf memory map after optimization, and passes Verify', async () => {
    const stageB2 = registry.getStage('b2');
    expect(stageB2).toBeDefined();
    expect(stageB2!.starterFiles['include/b2_sram_lab.h']).toContain('B2_TRACE_CAP');
    expect(stageB2!.starterFiles['src/b2_sram_lab.c']).toContain('g_b2_trace_buf');

    const mainC = {
      path: 'src/main.c',
      content: [
        '#include <mcu.h>',
        '#include "b2_sram_lab.h"',
        'int main(void) {',
        '  GPIO->DIR = (1u << 0) | (1u << 1) | (1u << 2);',
        '  GPIO->BSRR = (1u << 1);',
        '  TIM0->PSC = 9u;',
        '  TIM0->ARR = 1000u;',
        '  TIM0->CCR = 500u;',
        '  TIM0->CR = (1u << 0) | (1u << 1);',
        '  b2_record_sample(0u, 6000u);',
        '  while (1) {',
        '    (void)b2_get_sample(0u);',
        '  }',
        '  return 0;',
        '}',
      ].join('\n'),
      mtimeSeq: 1,
    };

    const baseConfig = createDefaultBuildConfiguration([mainC]);
    const injected = applyStageStarterFiles([mainC], baseConfig, stageB2!.starterFiles);
    const ensured = ensureStage4Makefile(injected.playerFiles, 'b2', injected.buildConfig);

    const bridge = createInMemoryWorkspaceBridge(new NativeCompilerToolchain());
    // Starter B2 (> 64KB .bss) triggers ld.lld RAM overflow diagnostic
    const overflowBuild = await bridge.buildVerify(ensured.playerFiles, 'b2', injected.buildConfig);
    expect(overflowBuild.ok).toBe(false);
    if (!overflowBuild.ok) {
      expect(overflowBuild.failedStage).toBe('link');
      expect(overflowBuild.diagnostics[0].manualSectionId).toBe('memory-map');
      expect(overflowBuild.diagnostics[0].explanation).toContain('SRAM');
    }

    // Optimize B2_TRACE_CAP from 20480u -> 256u (<= 64KB SRAM)
    const optimizedFiles = ensured.playerFiles.map((f) =>
      f.path === 'include/b2_sram_lab.h'
        ? {
            ...f,
            content: f.content.replace('20480u', '256u'),
            mtimeSeq: f.mtimeSeq + 1,
          }
        : f,
    );

    const okBuild = await bridge.buildVerify(optimizedFiles, 'b2', injected.buildConfig);
    expect(okBuild.ok).toBe(true);
    if (!okBuild.ok) return;

    expect(okBuild.memoryMap.sramUsedBytes).toBeLessThanOrEqual(64 * 1024);
    expect(okBuild.memoryMap.sections.map((s) => s.name)).toEqual(
      expect.arrayContaining(['.text', '.rodata', '.data', '.bss']),
    );

    const verifyRes = new VerificationRunner().runStage(new SimulationSession(), okBuild.elf, 'b2');
    expect(verifyRes.passed).toBe(true);
  });

  it('B2 rejects unedited Verify when entered naturally after 3-1 (existing Makefile lacks b2_sram_lab.o), then reproduces SRAM overflow once linked, and passes after optimization', async () => {
    const stageB2 = registry.getStage('b2')!;

    // 1. Player clears 3-1: Makefile is created with main.o and make_lab.o
    const { buildConfig: cfg31, withDep } = createStage31Setup();
    const cleared31Files = withDep.map((f) =>
      f.path === 'include/make_lab.h'
        ? { ...f, content: f.content.replace('250u', '500u'), mtimeSeq: f.mtimeSeq + 1 }
        : f,
    );

    // 2. Player enters b2 naturally from Tech Tree: Makefile already exists, so b2_sram_lab.o is NOT in OBJS
    const injB2 = applyStageStarterFiles(cleared31Files, cfg31, stageB2.starterFiles);
    const ensB2 = ensureStage4Makefile(injB2.playerFiles, 'b2', injB2.buildConfig);
    expect(ensB2.added).toBe(false);

    const bridge = createInMemoryWorkspaceBridge(new NativeCompilerToolchain());

    // Without editing Makefile or b2_sram_lab.h, Verify MUST NOT pass!
    const uneditedBuild = await bridge.buildVerify(ensB2.playerFiles, 'b2', injB2.buildConfig);
    expect(uneditedBuild.ok).toBe(false);
    if (!uneditedBuild.ok) {
      expect(uneditedBuild.failedStage).toBe('makefile');
      expect(uneditedBuild.diagnostics[0].explanation).toContain('b2_sram_lab.o');
    }

    // 3. Player adds build/src/b2_sram_lab.o to Makefile OBJS -> observes 64KB SRAM Overflow
    const linkedB2Files = ensB2.playerFiles.map((f) =>
      f.path === 'Makefile'
        ? {
            ...f,
            content: f.content.replace(
              /^(OBJS\s*:?=\s*.*)$/m,
              '$1 build/src/b2_sram_lab.o',
            ),
            mtimeSeq: f.mtimeSeq + 1,
          }
        : f,
    );
    const overflowBuild = await bridge.buildVerify(linkedB2Files, 'b2', injB2.buildConfig);
    expect(overflowBuild.ok).toBe(false);
    if (!overflowBuild.ok) {
      expect(overflowBuild.failedStage).toBe('link');
      expect(overflowBuild.diagnostics[0].explanation).toContain('SRAM');
    }

    // 4. Player optimizes B2_TRACE_CAP -> 256u -> Verify passes!
    const optimizedFiles = linkedB2Files.map((f) =>
      f.path === 'include/b2_sram_lab.h'
        ? { ...f, content: f.content.replace('20480u', '256u'), mtimeSeq: f.mtimeSeq + 1 }
        : f,
    );
    const okBuild = await bridge.buildVerify(optimizedFiles, 'b2', injB2.buildConfig);
    expect(okBuild.ok).toBe(true);
    if (!okBuild.ok) return;

    const verifyRes = new VerificationRunner().runStage(new SimulationSession(), okBuild.elf, 'b2');
    expect(verifyRes.passed).toBe(true);
  });
});
