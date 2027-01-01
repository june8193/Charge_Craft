import { describe, expect, it } from 'vitest';
import {
  CurriculumRegistry,
  getCertStageLabel,
  getCertStageMetas,
  getRegressionGroupStageIds,
  getStageCapabilities,
  getStagePolicy,
} from '../../src/core/curriculum/CurriculumRegistry';

describe('StagePolicyCatalog (Declarative Stage Policies)', () => {
  const registry = new CurriculumRegistry();

  it('covers every playable stage in CurriculumRegistry with valid declarative metadata', () => {
    const playableIds = registry.getPlayableStageIds();
    expect(playableIds.length).toBeGreaterThanOrEqual(24);

    for (const stageId of playableIds) {
      const policy = registry.getStagePolicy(stageId);
      expect(policy.id).toBe(stageId);
      expect(policy.isKnown).toBe(true);
      expect(['normal', 'bonus', 'cert']).toContain(policy.category);
      expect(['base', 'ch1_contract', 'ch2_contract', 'ch7_v2g']).toContain(policy.overlayTier);
      expect(['auto', 'visual', 'makefile_ssot']).toContain(policy.buildMode);
      expect(['harness', 'makefile', 'b3_fpu_makefile']).toContain(policy.verifyKind);
      expect(typeof policy.rank).toBe('number');
      expect(typeof policy.isTerminal).toBe('boolean');
      expect(policy.slot).not.toBeNull();
      expect(typeof policy.treeTitle).toBe('string');
      expect(policy.treeTitle.length).toBeGreaterThan(0);
      expect(typeof policy.unlockMilestone).toBe('string');
      expect(policy.unlockMilestone.length).toBeGreaterThan(0);
      expect(Array.isArray(policy.requires)).toBe(true);
      expect(typeof policy.replaceStarterDemoMain).toBe('boolean');
    }

    // Unified catalog covers 9 chapters and 40 stages with unique tech-tree slots and exact B1~B5 bonus set
    const chapters = registry.getChapterCatalog();
    expect(chapters.map((c) => c.id)).toEqual([
      'ch0', 'ch1', 'ch2', 'ch3', 'ch4', 'ch5', 'ch6', 'ch7', 'ch8',
    ]);
    const catalog = registry.getStageCatalog();
    expect(catalog).toHaveLength(40);
    expect(new Set(catalog.map((s) => s.id))).toEqual(new Set(playableIds));
    expect(catalog.filter((s) => s.category === 'bonus').map((s) => s.id).sort()).toEqual([
      'b1', 'b2', 'b3', 'b4', 'b5',
    ]);
    expect(catalog.filter((s) => s.isTerminal).map((s) => s.id)).toEqual([
      'ch5-cert',
      'ch8-cert',
    ]);
    const slotKeys = catalog.map((s) => `${s.slot!.row}:${s.slot!.lane}`);
    expect(new Set(slotKeys).size).toBe(40);

    // ch7_v2g overlay tier controls <v2g_exi.h> inclusion declaratively
    for (const id of ['7-1', 'b5']) {
      expect(getStagePolicy(id).overlayTier).toBe('ch2_contract');
    }
    for (const id of ['7-2', 'ch7-cert', '8-1', '8-2', '8-3', 'ch8-cert']) {
      expect(getStagePolicy(id).overlayTier).toBe('ch7_v2g');
    }

    // Spot-check key stage policies across the Abstraction Ladder
    expect(getStagePolicy('0-1')).toMatchObject({
      id: '0-1',
      category: 'normal',
      rank: 0,
      overlayTier: 'base',
      buildMode: 'auto',
      regressionGroup: null,
      replaceStarterDemoMain: false,
    });

    expect(getStagePolicy('1-1')).toMatchObject({
      category: 'normal',
      regressionGroup: 'ch1',
      replaceStarterDemoMain: true,
    });

    expect(getStagePolicy('1-4')).toMatchObject({
      overlayTier: 'ch1_contract',
      buildMode: 'auto',
    });

    expect(getStagePolicy('2-2')).toMatchObject({
      overlayTier: 'ch2_contract',
      buildMode: 'visual',
      regressionGroup: 'ch2',
    });

    expect(getStagePolicy('b1')).toMatchObject({
      category: 'bonus',
      buildMode: 'visual',
      o2Available: true,
      forceVerifyO2: true,
      regressionGroup: null,
    });

    expect(getStagePolicy('3-1')).toMatchObject({
      category: 'normal',
      buildMode: 'makefile_ssot',
      verifyKind: 'makefile',
      enforceIncrementalMakefile: true,
      regressionGroup: 'ch3',
    });

    expect(getStagePolicy('b3')).toMatchObject({
      category: 'bonus',
      buildMode: 'makefile_ssot',
      fpuAvailable: true,
      verifyKind: 'b3_fpu_makefile',
      regressionGroup: null,
    });

    expect(getStagePolicy('ch5-cert')).toMatchObject({
      category: 'cert',
      certLabel: 'Final EVCC AC Certified',
      buildMode: 'makefile_ssot',
      regressionGroup: null,
    });

    expect(getStagePolicy('8-2')).toMatchObject({
      chapterId: 'ch8',
      rank: 37,
      regressionGroup: 'ch8',
      buildMode: 'makefile_ssot',
      verifyKind: 'makefile',
    });

    expect(getStagePolicy('8-3')).toMatchObject({
      chapterId: 'ch8',
      rank: 38,
      regressionGroup: 'ch8',
      buildMode: 'makefile_ssot',
      verifyKind: 'makefile',
    });
  });

  it('normalizes legacy aliases, whitespace, and case when resolving policies', () => {
    expect(getStagePolicy(' 3-1 ').id).toBe('3-1');
    expect(getStagePolicy('CH2-CERT').id).toBe('ch2-cert');
    expect(getStagePolicy('2-5').id).toBe('ch2-cert');
    expect(getStagePolicy('3-4').id).toBe('ch3-cert');
    expect(getStagePolicy('4-4').id).toBe('ch4-cert');
    expect(getStagePolicy('5-4').id).toBe('ch5-cert');
    expect(getStagePolicy('5-2').id).toBe('5-2');
    expect(getStagePolicy('5-3').id).toBe('5-3');
  });

  it('returns safe default policy without regex guessing for unknown or future hardware stage IDs', () => {
    for (const unknownId of ['hw-1', '3-circuit', 'ch9-cert', 'b99', 'unknown-stage', '']) {
      const policy = getStagePolicy(unknownId);
      expect(policy.isKnown).toBe(false);
      expect(policy.isTerminal).toBe(false);
      expect(policy.slot).toBeNull();
      expect(policy.category).toBe('normal');
      expect(policy.rank).toBe(0);
      expect(policy.overlayTier).toBe('base');
      expect(policy.buildMode).toBe('auto');
      expect(policy.verifyKind).toBe('harness');
      expect(policy.enforceIncrementalMakefile).toBe(false);
      expect(policy.forceVerifyO2).toBe(false);
      expect(policy.replaceStarterDemoMain).toBe(false);
      expect(policy.regressionGroup).toBeNull();
    }
  });

  it('provides declarative cert metadata and regression groups', () => {
    const certs = getCertStageMetas();
    expect(certs.map((c) => c.id)).toEqual([
      'ch1-cert',
      'ch2-cert',
      'ch3-cert',
      'ch4-cert',
      'ch5-cert',
      'ch6-cert',
      'ch7-cert',
      'ch8-cert',
    ]);
    expect(getCertStageLabel('ch1-cert')).toBe('Ch 1 Certified');
    expect(getCertStageLabel('ch5-cert')).toBe('Final EVCC AC Certified');
    expect(getCertStageLabel('ch8-cert')).toBe('Final EVCC Master Certified');
    expect(getCertStageLabel('unknown')).toBeUndefined();

    for (const cert of certs) {
      expect(getStagePolicy(cert.id).regressionGroup).toBeNull();
    }

    expect(getRegressionGroupStageIds('ch1')).toEqual(['1-1', '1-2', '1-3', '1-4', '1-5']);
    expect(getRegressionGroupStageIds('ch2')).toEqual(['2-1', '2-2', '2-3', '2-4']);
    expect(getRegressionGroupStageIds('ch3')).toEqual(['3-1', '3-2', '3-3']);
    expect(getRegressionGroupStageIds('ch4')).toEqual(['4-1', '4-2', '4-3']);
    expect(getRegressionGroupStageIds('ch5')).toEqual(['5-1', '5-2', '5-3']);
    expect(getRegressionGroupStageIds('ch6')).toEqual(['6-1', '6-2', '6-3']);
    expect(getRegressionGroupStageIds('ch7')).toEqual(['7-1', '7-2']);
    expect(getRegressionGroupStageIds('ch8')).toEqual(['8-1', '8-2', '8-3']);
  });

  it('resolves progressive instrument and build capabilities across stages and stageProgress', () => {
    // Stage 0-1 with no progress: everything locked, auto build mode
    expect(registry.getStageCapabilities({ activeStageId: '0-1', stageProgress: {} })).toEqual({
      buildMode: 'auto',
      visualBuildPipelineUnlocked: false,
      o2OptimizationUnlocked: false,
      makefileSsotActive: false,
      fpuOptionUnlocked: false,
      oscilloscopeUnlocked: false,
      uartTxScopeUnlocked: false,
      uartMonitorUnlocked: false,
      analogPresetsUnlocked: false,
      evseFaultControlsUnlocked: false,
      canMonitorUnlocked: false,
      plcV2gAnalyzerUnlocked: false,
      seccSlacControlsUnlocked: false,
      seccSdpEnabled: false,
      seccV2gControlsUnlocked: false,
      dcHvBusControlsUnlocked: false,
    });

    // Stage 1-3: Oscilloscope unlocks
    expect(getStageCapabilities({ activeStageId: '1-3' }).oscilloscopeUnlocked).toBe(true);
    expect(getStageCapabilities({ activeStageId: '1-3' }).uartTxScopeUnlocked).toBe(false);

    // Stage 1-4: UART_TX scope channel unlocks; UART0 monitor unlocks when 1-4 is cleared
    expect(getStageCapabilities({ activeStageId: '1-4' }).uartTxScopeUnlocked).toBe(true);
    expect(getStageCapabilities({ activeStageId: '1-4' }).uartMonitorUnlocked).toBe(false);
    expect(
      getStageCapabilities({
        activeStageId: '1-4',
        stageProgress: { '1-4': { status: 'cleared' } },
      }).uartMonitorUnlocked,
    ).toBe(true);

    // Stage 1-5: Analog presets & UART0 monitor unlock
    expect(getStageCapabilities({ activeStageId: '1-5' })).toMatchObject({
      oscilloscopeUnlocked: true,
      uartTxScopeUnlocked: true,
      uartMonitorUnlocked: true,
      analogPresetsUnlocked: true,
    });

    // Stage 2-2: Visual Build Pipeline unlocks
    expect(getStageCapabilities({ activeStageId: '2-2' })).toMatchObject({
      buildMode: 'visual',
      visualBuildPipelineUnlocked: true,
      o2OptimizationUnlocked: false,
      makefileSsotActive: false,
    });

    // Stage b1: -O2 optimization unlocks
    expect(getStageCapabilities({ activeStageId: 'b1' })).toMatchObject({
      buildMode: 'visual',
      visualBuildPipelineUnlocked: true,
      o2OptimizationUnlocked: true,
    });

    // Stage 3-1: Makefile SSOT & EVSE fault controls unlock
    expect(getStageCapabilities({ activeStageId: '3-1' })).toMatchObject({
      buildMode: 'makefile_ssot',
      makefileSsotActive: true,
      evseFaultControlsUnlocked: true,
    });

    // Stage b3: FPU option unlocks
    expect(getStageCapabilities({ activeStageId: 'b3' }).fpuOptionUnlocked).toBe(true);

    // Revisiting 0-1 after clearing 3-1 preserves unlocked instruments/UI while keeping 0-1's buildMode
    expect(
      getStageCapabilities({
        activeStageId: '0-1',
        stageProgress: { '3-1': { status: 'cleared' } },
      }),
    ).toEqual({
      buildMode: 'auto',
      visualBuildPipelineUnlocked: true,
      o2OptimizationUnlocked: true,
      makefileSsotActive: false,
      fpuOptionUnlocked: false,
      oscilloscopeUnlocked: true,
      uartTxScopeUnlocked: true,
      uartMonitorUnlocked: true,
      analogPresetsUnlocked: true,
      evseFaultControlsUnlocked: true,
      canMonitorUnlocked: false,
      plcV2gAnalyzerUnlocked: false,
      seccSlacControlsUnlocked: false,
      seccSdpEnabled: false,
      seccV2gControlsUnlocked: false,
      dcHvBusControlsUnlocked: false,
    });
  });

  it('returns safe default capabilities for unknown stage IDs without regex guessing', () => {
    expect(getStageCapabilities({ activeStageId: 'hw-1', stageProgress: {} })).toEqual({
      buildMode: 'auto',
      visualBuildPipelineUnlocked: false,
      o2OptimizationUnlocked: false,
      makefileSsotActive: false,
      fpuOptionUnlocked: false,
      oscilloscopeUnlocked: false,
      uartTxScopeUnlocked: false,
      uartMonitorUnlocked: false,
      analogPresetsUnlocked: false,
      evseFaultControlsUnlocked: false,
      canMonitorUnlocked: false,
      plcV2gAnalyzerUnlocked: false,
      seccSlacControlsUnlocked: false,
      seccSdpEnabled: false,
      seccV2gControlsUnlocked: false,
      dcHvBusControlsUnlocked: false,
    });
  });

  it('evaluates Reference Manual section and concept unlocks from { activeStageId, stageProgress }', () => {
    expect(registry.getManualSection('mcu-adc0', '0-1')?.unlocked).toBe(false);
    expect(
      registry.getManualSection('mcu-adc0', '0-1', {
        '1-5': { status: 'cleared' },
      })?.unlocked,
    ).toBe(true);
    expect(
      registry.getConceptEntry('concept-adc0', '0-1', {
        '1-5': { status: 'cleared' },
      })?.unlocked,
    ).toBe(true);
  });

  it('isolates bonus (b1/b2/b3) manuals, concepts, and FPU unlock from linear rank progression', () => {
    // 2-3 reached without entering/clearing b1 -> c-volatile-o2 stays locked
    const prog23 = {
      '2-2': { status: 'cleared' },
      b1: { status: 'not_started' },
      '2-3': { status: 'not_started' },
    } as const;
    expect(registry.getManualSection('c-volatile-o2', '2-3', prog23)?.unlocked).toBe(false);
    expect(registry.getManualSection('c-volatile-o2', 'b1', prog23)?.unlocked).toBe(true);
    expect(
      registry.getManualSection('c-volatile-o2', '2-3', {
        ...prog23,
        b1: { status: 'cleared' },
      })?.unlocked,
    ).toBe(true);

    // 3-2 reached without entering/clearing b2 -> c-sram-overflow stays locked
    const prog32 = {
      '3-1': { status: 'cleared' },
      b2: { status: 'not_started' },
      '3-2': { status: 'not_started' },
    } as const;
    expect(registry.getManualSection('c-sram-overflow', '3-2', prog32)?.unlocked).toBe(false);
    expect(registry.getManualSection('c-sram-overflow', 'b2', prog32)?.unlocked).toBe(true);
    expect(
      registry.getManualSection('c-sram-overflow', '3-2', {
        ...prog32,
        b2: { status: 'cleared' },
      })?.unlocked,
    ).toBe(true);

    // 4-3 / ch4-cert / 5-1 reached without entering/clearing b3 -> b3 concepts and fpuOptionUnlocked stay locked
    const prog43 = {
      '4-2': { status: 'cleared' },
      b3: { status: 'not_started' },
      '4-3': { status: 'not_started' },
    } as const;
    expect(registry.getConceptEntry('concept-fpu-isr-stacking', '4-3', prog43)?.unlocked).toBe(false);
    expect(registry.getConceptEntry('concept-nan-safety', '4-3', prog43)?.unlocked).toBe(false);
    expect(getStageCapabilities({ activeStageId: '4-3', stageProgress: prog43 }).fpuOptionUnlocked).toBe(false);
    expect(getStageCapabilities({ activeStageId: '5-1', stageProgress: prog43 }).fpuOptionUnlocked).toBe(false);

    // Entering or clearing b3 unlocks them
    expect(registry.getConceptEntry('concept-fpu-isr-stacking', 'b3', prog43)?.unlocked).toBe(true);
    expect(getStageCapabilities({ activeStageId: 'b3', stageProgress: prog43 }).fpuOptionUnlocked).toBe(true);
    expect(
      registry.getConceptEntry('concept-fpu-isr-stacking', '4-3', {
        ...prog43,
        b3: { status: 'cleared' },
      })?.unlocked,
    ).toBe(true);
    expect(
      getStageCapabilities({
        activeStageId: '4-3',
        stageProgress: { ...prog43, b3: { status: 'cleared' } },
      }).fpuOptionUnlocked,
    ).toBe(true);
  });
});
