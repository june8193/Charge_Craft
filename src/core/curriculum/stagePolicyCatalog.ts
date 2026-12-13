export function normalizeStageId(stageId: string): string {
  const normalized = stageId.trim().toLowerCase();
  if (normalized === '2-5') return 'ch2-cert';
  if (normalized === '3-4') return 'ch3-cert';
  if (normalized === '4-4') return 'ch4-cert';
  if (normalized === '5-4') return 'ch5-cert';
  if (normalized === '6-4') return 'ch6-cert';
  return normalized;
}

export type StageCategory = 'normal' | 'bonus' | 'cert';
export type StageOverlayTier = 'base' | 'ch1_contract' | 'ch2_contract';
export type StageBuildMode = 'auto' | 'visual' | 'makefile_ssot';
export type StageVerifyKind = 'harness' | 'makefile' | 'b3_fpu_makefile';
export type RegressionGroupId = 'ch1' | 'ch2' | 'ch3' | 'ch4' | 'ch5' | 'ch6' | 'ch7' | 'ch8';

export interface StagePolicyDescriptor {
  id: string;
  isKnown: boolean;
  chapterId: string;
  rank: number;
  category: StageCategory;
  certLabel: string | null;
  regressionGroup: RegressionGroupId | null;
  overlayTier: StageOverlayTier;
  buildMode: StageBuildMode;
  o2Available: boolean;
  forceVerifyO2: boolean;
  fpuAvailable: boolean;
  verifyKind: StageVerifyKind;
  enforceIncrementalMakefile: boolean;
  requiredLinkSource: string | null;
  replaceStarterDemoMain: boolean;
}

export interface CertStageMeta {
  id: string;
  chapterId: RegressionGroupId;
  label: string;
  hudTestId: string;
  regressionOkLabel: string;
  generalStageIds: readonly string[];
}

interface StagePolicySeed {
  id: string;
  chapterId: string;
  rank: number;
  category?: StageCategory;
  certLabel?: string;
  regressionGroup?: RegressionGroupId | null;
  overlayTier?: StageOverlayTier;
  buildMode?: StageBuildMode;
  o2Available?: boolean;
  forceVerifyO2?: boolean;
  fpuAvailable?: boolean;
  verifyKind?: StageVerifyKind;
  enforceIncrementalMakefile?: boolean;
  requiredLinkSource?: string | null;
  replaceStarterDemoMain?: boolean;
}

function definePolicy(seed: StagePolicySeed): StagePolicyDescriptor {
  return {
    id: seed.id,
    isKnown: true,
    chapterId: seed.chapterId,
    rank: seed.rank,
    category: seed.category ?? 'normal',
    certLabel: seed.certLabel ?? null,
    regressionGroup: seed.regressionGroup ?? null,
    overlayTier: seed.overlayTier ?? 'base',
    buildMode: seed.buildMode ?? 'auto',
    o2Available: seed.o2Available ?? false,
    forceVerifyO2: seed.forceVerifyO2 ?? false,
    fpuAvailable: seed.fpuAvailable ?? false,
    verifyKind: seed.verifyKind ?? 'harness',
    enforceIncrementalMakefile: seed.enforceIncrementalMakefile ?? false,
    requiredLinkSource: seed.requiredLinkSource ?? null,
    replaceStarterDemoMain: seed.replaceStarterDemoMain ?? false,
  };
}

const STAGE_POLICY_LIST: readonly StagePolicyDescriptor[] = [
  definePolicy({ id: '0-1', chapterId: 'ch0', rank: 0 }),
  definePolicy({
    id: '1-1',
    chapterId: 'ch1',
    rank: 1,
    regressionGroup: 'ch1',
    replaceStarterDemoMain: true,
  }),
  definePolicy({
    id: '1-2',
    chapterId: 'ch1',
    rank: 2,
    regressionGroup: 'ch1',
    replaceStarterDemoMain: true,
  }),
  definePolicy({ id: '1-3', chapterId: 'ch1', rank: 3, regressionGroup: 'ch1' }),
  definePolicy({
    id: '1-4',
    chapterId: 'ch1',
    rank: 4,
    regressionGroup: 'ch1',
    overlayTier: 'ch1_contract',
  }),
  definePolicy({
    id: '1-5',
    chapterId: 'ch1',
    rank: 5,
    regressionGroup: 'ch1',
    overlayTier: 'ch1_contract',
  }),
  definePolicy({
    id: 'ch1-cert',
    chapterId: 'ch1',
    rank: 6,
    category: 'cert',
    certLabel: 'Ch 1 Certified',
    overlayTier: 'ch1_contract',
  }),
  definePolicy({
    id: '2-1',
    chapterId: 'ch2',
    rank: 7,
    regressionGroup: 'ch2',
    overlayTier: 'ch2_contract',
  }),
  definePolicy({
    id: '2-2',
    chapterId: 'ch2',
    rank: 8,
    regressionGroup: 'ch2',
    overlayTier: 'ch2_contract',
    buildMode: 'visual',
  }),
  definePolicy({
    id: 'b1',
    chapterId: 'ch2',
    rank: 9,
    category: 'bonus',
    overlayTier: 'ch2_contract',
    buildMode: 'visual',
    o2Available: true,
    forceVerifyO2: true,
  }),
  definePolicy({
    id: '2-3',
    chapterId: 'ch2',
    rank: 10,
    regressionGroup: 'ch2',
    overlayTier: 'ch2_contract',
    buildMode: 'visual',
  }),
  definePolicy({
    id: '2-4',
    chapterId: 'ch2',
    rank: 11,
    regressionGroup: 'ch2',
    overlayTier: 'ch2_contract',
    buildMode: 'visual',
  }),
  definePolicy({
    id: 'ch2-cert',
    chapterId: 'ch2',
    rank: 12,
    category: 'cert',
    certLabel: 'Ch 2 Certified',
    overlayTier: 'ch2_contract',
    buildMode: 'visual',
  }),
  definePolicy({
    id: '3-1',
    chapterId: 'ch3',
    rank: 13,
    regressionGroup: 'ch3',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
    enforceIncrementalMakefile: true,
  }),
  definePolicy({
    id: 'b2',
    chapterId: 'ch3',
    rank: 14,
    category: 'bonus',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
    requiredLinkSource: 'src/b2_sram_lab.c',
  }),
  definePolicy({
    id: '3-2',
    chapterId: 'ch3',
    rank: 15,
    regressionGroup: 'ch3',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
  }),
  definePolicy({
    id: '3-3',
    chapterId: 'ch3',
    rank: 16,
    regressionGroup: 'ch3',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
  }),
  definePolicy({
    id: 'ch3-cert',
    chapterId: 'ch3',
    rank: 17,
    category: 'cert',
    certLabel: 'Ch 3 Certified',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
  }),
  definePolicy({
    id: '4-1',
    chapterId: 'ch4',
    rank: 18,
    regressionGroup: 'ch4',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
  }),
  definePolicy({
    id: '4-2',
    chapterId: 'ch4',
    rank: 19,
    regressionGroup: 'ch4',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
  }),
  definePolicy({
    id: 'b4',
    chapterId: 'ch4',
    rank: 20,
    category: 'bonus',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
    requiredLinkSource: 'src/b4_packed_lab.c',
  }),
  definePolicy({
    id: 'b3',
    chapterId: 'ch4',
    rank: 21,
    category: 'bonus',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    fpuAvailable: true,
    verifyKind: 'b3_fpu_makefile',
  }),
  definePolicy({
    id: '4-3',
    chapterId: 'ch4',
    rank: 22,
    regressionGroup: 'ch4',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
  }),
  definePolicy({
    id: 'ch4-cert',
    chapterId: 'ch4',
    rank: 23,
    category: 'cert',
    certLabel: 'Ch 4 Certified',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
  }),
  definePolicy({
    id: '5-1',
    chapterId: 'ch5',
    rank: 24,
    regressionGroup: 'ch5',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
  }),
  definePolicy({
    id: '5-2',
    chapterId: 'ch5',
    rank: 25,
    regressionGroup: 'ch5',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
  }),
  definePolicy({
    id: '5-3',
    chapterId: 'ch5',
    rank: 26,
    regressionGroup: 'ch5',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
  }),
  definePolicy({
    id: 'ch5-cert',
    chapterId: 'ch5',
    rank: 27,
    category: 'cert',
    certLabel: 'Final EVCC AC Certified',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
  }),
  definePolicy({
    id: '6-1',
    chapterId: 'ch6',
    rank: 28,
    regressionGroup: 'ch6',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
  }),
  definePolicy({
    id: '6-2',
    chapterId: 'ch6',
    rank: 29,
    regressionGroup: 'ch6',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
  }),
  definePolicy({
    id: '6-3',
    chapterId: 'ch6',
    rank: 30,
    regressionGroup: 'ch6',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
  }),
  definePolicy({
    id: 'ch6-cert',
    chapterId: 'ch6',
    rank: 31,
    category: 'cert',
    certLabel: 'Ch 6 Cert',
    regressionGroup: 'ch6',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
  }),
  definePolicy({
    id: '7-1',
    chapterId: 'ch7',
    rank: 32,
    regressionGroup: 'ch7',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
  }),
  definePolicy({
    id: 'b5',
    chapterId: 'ch7',
    rank: 33,
    category: 'bonus',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
    requiredLinkSource: 'src/b5_ringbuf_lab.c',
  }),
  definePolicy({
    id: '7-2',
    chapterId: 'ch7',
    rank: 34,
    regressionGroup: 'ch7',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
  }),
  definePolicy({
    id: 'ch7-cert',
    chapterId: 'ch7',
    rank: 35,
    category: 'cert',
    certLabel: 'Ch 7 Cert',
    regressionGroup: 'ch7',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
  }),
  definePolicy({
    id: '8-1',
    chapterId: 'ch8',
    rank: 36,
    regressionGroup: 'ch8',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
  }),
  definePolicy({
    id: '8-2',
    chapterId: 'ch8',
    rank: 37,
    regressionGroup: 'ch8',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
  }),
  definePolicy({
    id: '8-3',
    chapterId: 'ch8',
    rank: 38,
    regressionGroup: 'ch8',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
  }),
  definePolicy({
    id: 'ch8-cert',
    chapterId: 'ch8',
    rank: 39,
    category: 'cert',
    certLabel: 'Final EVCC Master Certified',
    regressionGroup: 'ch8',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
  }),
];

const STAGE_POLICY_MAP = new Map<string, StagePolicyDescriptor>(
  STAGE_POLICY_LIST.map((policy) => [policy.id, policy]),
);

const DEFAULT_UNKNOWN_POLICY: StagePolicyDescriptor = {
  id: 'unknown',
  isKnown: false,
  chapterId: 'ch0',
  rank: 0,
  category: 'normal',
  certLabel: null,
  regressionGroup: null,
  overlayTier: 'base',
  buildMode: 'auto',
  o2Available: false,
  forceVerifyO2: false,
  fpuAvailable: false,
  verifyKind: 'harness',
  enforceIncrementalMakefile: false,
  requiredLinkSource: null,
  replaceStarterDemoMain: false,
};

const REGRESSION_GROUPS: readonly RegressionGroupId[] = ['ch1', 'ch2', 'ch3', 'ch4', 'ch5', 'ch6', 'ch7', 'ch8'];

const REGRESSION_STAGE_IDS_BY_GROUP: Record<RegressionGroupId, readonly string[]> = {
  ch1: [],
  ch2: [],
  ch3: [],
  ch4: [],
  ch5: [],
  ch6: [],
  ch7: [],
  ch8: [],
};
for (const policy of STAGE_POLICY_LIST) {
  if (policy.regressionGroup) {
    REGRESSION_STAGE_IDS_BY_GROUP[policy.regressionGroup] = [
      ...REGRESSION_STAGE_IDS_BY_GROUP[policy.regressionGroup],
      policy.id,
    ];
  }
}

const CERT_STAGE_METAS: readonly CertStageMeta[] = STAGE_POLICY_LIST.filter(
  (p): p is StagePolicyDescriptor & { certLabel: string } =>
    p.category === 'cert' && p.certLabel !== null,
).map((p) => {
  const chapterId = p.chapterId as RegressionGroupId;
  const chapterNumber = chapterId.replace('ch', '');
  return {
    id: p.id,
    chapterId,
    label: p.certLabel,
    hudTestId: `hud-${p.id}-badge`,
    regressionOkLabel: `Ch ${chapterNumber} 회귀: 통과`,
    generalStageIds: REGRESSION_STAGE_IDS_BY_GROUP[chapterId] ?? [],
  };
});

/**
 * Returns the declarative policy descriptor for a stage ID.
 * Unknown or non-standard stage IDs fall back to a safe default policy without regex guessing.
 */
export function getStagePolicy(stageId?: string): StagePolicyDescriptor {
  if (!stageId) {
    return { ...DEFAULT_UNKNOWN_POLICY };
  }
  const normalized = normalizeStageId(stageId);
  const found = STAGE_POLICY_MAP.get(normalized);
  if (found) {
    return found;
  }
  return { ...DEFAULT_UNKNOWN_POLICY, id: normalized || 'unknown' };
}

export function getCertStageMetas(): readonly CertStageMeta[] {
  return CERT_STAGE_METAS;
}

export function getCertStageLabel(stageId?: string): string | undefined {
  if (!stageId) {
    return undefined;
  }
  const policy = getStagePolicy(stageId);
  return policy.certLabel ?? undefined;
}

export function getRegressionGroupStageIds(group: RegressionGroupId): readonly string[] {
  return REGRESSION_STAGE_IDS_BY_GROUP[group];
}

export function getAllRegressionStageIds(): readonly string[] {
  return REGRESSION_GROUPS.flatMap((group) => REGRESSION_STAGE_IDS_BY_GROUP[group]);
}

export interface StageCapabilitiesInput {
  activeStageId?: string;
  stageProgress?: Record<string, { status?: string }>;
}

export interface StageCapabilities {
  buildMode: StageBuildMode;
  visualBuildPipelineUnlocked: boolean;
  o2OptimizationUnlocked: boolean;
  makefileSsotActive: boolean;
  fpuOptionUnlocked: boolean;
  oscilloscopeUnlocked: boolean;
  uartTxScopeUnlocked: boolean;
  uartMonitorUnlocked: boolean;
  analogPresetsUnlocked: boolean;
  evseFaultControlsUnlocked: boolean;
  canMonitorUnlocked: boolean;
  plcV2gAnalyzerUnlocked: boolean;
  seccSlacControlsUnlocked: boolean;
  seccSdpEnabled: boolean;
  seccV2gControlsUnlocked: boolean;
  dcHvBusControlsUnlocked: boolean;
}

function isProgressUnlockedStatus(status?: string): boolean {
  return status === 'active' || status === 'cleared' || status === 'needs_reverify';
}

function isProgressClearedOrReverify(status?: string): boolean {
  return status === 'cleared' || status === 'needs_reverify';
}

function hasReachedStage(
  minStageId: string,
  activePolicy: StagePolicyDescriptor,
  stageProgress?: Record<string, { status?: string }>,
): boolean {
  const minPolicy = getStagePolicy(minStageId);
  if (minPolicy.category === 'bonus') {
    return (
      activePolicy.id === minPolicy.id ||
      isProgressUnlockedStatus(stageProgress?.[minPolicy.id]?.status)
    );
  }
  const minRank = minPolicy.rank;
  if (activePolicy.rank >= minRank) {
    return true;
  }
  if (!stageProgress) {
    return false;
  }
  return Object.entries(stageProgress).some(
    ([id, entry]) =>
      getStagePolicy(id).rank >= minRank && isProgressUnlockedStatus(entry?.status),
  );
}

/**
 * Evaluates whether a Reference Manual section or concept glossary milestone
 * (`unlockedFromStage`) is unlocked for `{ activeStageId, stageProgress }`.
 */
export function isManualMilestoneUnlocked(
  unlockedFromStage: string | undefined,
  input: StageCapabilitiesInput = {},
): boolean {
  if (!unlockedFromStage) {
    return false;
  }
  const activePolicy = getStagePolicy(input.activeStageId);
  return hasReachedStage(unlockedFromStage, activePolicy, input.stageProgress);
}

/**
 * Evaluates build UI, optimization, and Testbed instrument capabilities
 * consistently from { activeStageId, stageProgress }.
 */
export function getStageCapabilities(input: StageCapabilitiesInput = {}): StageCapabilities {
  const activePolicy = getStagePolicy(input.activeStageId);
  const progress = input.stageProgress;

  return {
    buildMode: activePolicy.buildMode,
    visualBuildPipelineUnlocked:
      hasReachedStage('2-2', activePolicy, progress) ||
      progress?.['2-1']?.status === 'cleared',
    o2OptimizationUnlocked:
      hasReachedStage('b1', activePolicy, progress) ||
      hasReachedStage('2-3', activePolicy, progress) ||
      progress?.['2-2']?.status === 'cleared',
    makefileSsotActive: activePolicy.buildMode === 'makefile_ssot',
    fpuOptionUnlocked:
      activePolicy.fpuAvailable || hasReachedStage('b3', activePolicy, progress),
    oscilloscopeUnlocked: hasReachedStage('1-3', activePolicy, progress),
    uartTxScopeUnlocked: hasReachedStage('1-4', activePolicy, progress),
    uartMonitorUnlocked:
      hasReachedStage('1-5', activePolicy, progress) ||
      isProgressClearedOrReverify(progress?.['1-4']?.status),
    analogPresetsUnlocked: hasReachedStage('1-5', activePolicy, progress),
    evseFaultControlsUnlocked: hasReachedStage('3-1', activePolicy, progress),
    canMonitorUnlocked: hasReachedStage('4-1', activePolicy, progress),
    plcV2gAnalyzerUnlocked: hasReachedStage('6-1', activePolicy, progress),
    seccSlacControlsUnlocked: hasReachedStage('6-3', activePolicy, progress),
    seccSdpEnabled: hasReachedStage('7-1', activePolicy, progress),
    seccV2gControlsUnlocked: hasReachedStage('7-2', activePolicy, progress),
    dcHvBusControlsUnlocked: hasReachedStage('8-1', activePolicy, progress),
  };
}
