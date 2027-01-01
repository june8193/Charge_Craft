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
export type StageOverlayTier = 'base' | 'ch1_contract' | 'ch2_contract' | 'ch7_v2g';
export type StageBuildMode = 'auto' | 'visual' | 'makefile_ssot';
export type StageVerifyKind = 'harness' | 'makefile' | 'b3_fpu_makefile';
export type RegressionGroupId = 'ch1' | 'ch2' | 'ch3' | 'ch4' | 'ch5' | 'ch6' | 'ch7' | 'ch8';

export interface TechTreeNodeSlot {
  row: number;
  lane: number;
}

export interface ChapterCatalogEntry {
  id: string;
  title: string;
  subtitle: string;
}

export interface TechTreeNodeCatalogEntry {
  id: string;
  title: string;
  chapterId: string;
  isCert?: boolean;
  unlockMilestone: string;
  requires: readonly string[];
}

export interface TechTreeChapterCatalogEntry extends ChapterCatalogEntry {
  nodes: readonly TechTreeNodeCatalogEntry[];
}

export interface StagePolicyDescriptor {
  id: string;
  isKnown: boolean;
  chapterId: string;
  rank: number;
  category: StageCategory;
  isTerminal: boolean;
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
  treeTitle: string;
  unlockMilestone: string;
  requires: readonly string[];
  slot: TechTreeNodeSlot | null;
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
  isTerminal?: boolean;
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
  treeTitle: string;
  unlockMilestone: string;
  requires: readonly string[];
  slot: TechTreeNodeSlot;
}

function definePolicy(seed: StagePolicySeed): StagePolicyDescriptor {
  return {
    id: seed.id,
    isKnown: true,
    chapterId: seed.chapterId,
    rank: seed.rank,
    category: seed.category ?? 'normal',
    isTerminal: seed.isTerminal ?? false,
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
    treeTitle: seed.treeTitle,
    unlockMilestone: seed.unlockMilestone,
    requires: seed.requires,
    slot: seed.slot,
  };
}

const CHAPTER_CATALOG: readonly ChapterCatalogEntry[] = [
  {
    id: 'ch0',
    title: 'Chapter 0. 튜토리얼',
    subtitle: '데이터시트 읽기, 첫 LED 점등 및 Testbed 검증 입문',
  },
  {
    id: 'ch1',
    title: 'Chapter 1. 레지스터 제어 & 비트 연산',
    subtitle: '원시 MMIO 포인터에서 사용자 정의 gpio.h HAL까지',
  },
  {
    id: 'ch2',
    title: 'Chapter 2. 빌드 파이프라인 · 타이머 & 인터럽트',
    subtitle: '전처리/분할 컴파일·링킹(Build 3단계)과 TIM0·IRQ_CTRL·TRGO 동기 HAL',
  },
  {
    id: 'ch3',
    title: 'Chapter 3. Makefile SSOT · 차량 인렛(CP/PP)',
    subtitle: 'Makefile SSOT(Build 4단계) 및 EVCC TIM0 입력 캡처 · S2 · 인렛 잠금 제어',
  },
  {
    id: 'ch4',
    title: 'Chapter 4. 차량 CAN-FD · AUTOSAR E2E Profile 5',
    subtitle: 'CAN0 개통, VCU·BMS·OBC DBC 매트릭스 및 AUTOSAR E2E Profile 5 무결성 검증',
  },
  {
    id: 'ch5',
    title: 'Chapter 5. EVCC 안전 보호 · AC 완속 통합 & 인증',
    subtitle: '기어 P · 과온도 100 ms 차단, WDT · 2단계 Fault Latch 및 AC 완속 통합',
  },
  {
    id: 'ch6',
    title: 'Chapter 6. CP 5% HLC · PLC0 & ISO 15118-3 SLAC',
    subtitle: 'CP 5% HLC 분기, PLC0 L2 Ethernet FIFO, 0x88E1 MME 코덱 및 SLAC Initiator',
  },
  {
    id: 'ch7',
    title: 'Chapter 7. IPv6/UDP SDP · ISO 15118-2 세션',
    subtitle: 'IPv6 Link-Local, UDP 15118 SDP 탐색 및 패킷 링버퍼 동시성 심화',
  },
  {
    id: 'ch8',
    title: 'Chapter 8. DC 급속충전 & Final EVCC Master',
    subtitle: '500V CableCheck, ±20V PreCharge, CurrentDemand, <60V 방전 언락 & 최종 인증',
  },
];

// Order within each chapter defines the canonical Tech Tree display sequence.
// `rank` defines linear progression order (e.g. b3 has rank 21 while displayed after 4-3).
const STAGE_POLICY_LIST: readonly StagePolicyDescriptor[] = [
  // Chapter 0
  definePolicy({
    id: '0-1',
    chapterId: 'ch0',
    rank: 0,
    treeTitle: '0-1. 첫 LED 켜기',
    unlockMilestone: '시작 스테이지',
    requires: [],
    slot: { row: 0, lane: 1 },
  }),
  // Chapter 1
  definePolicy({
    id: '1-1',
    chapterId: 'ch1',
    rank: 1,
    regressionGroup: 'ch1',
    replaceStarterDemoMain: true,
    treeTitle: '1-1. 🔒 비트마스킹 공용 함수',
    unlockMilestone: '0-1 클리어 시 해금',
    requires: ['0-1'],
    slot: { row: 1, lane: 1 },
  }),
  definePolicy({
    id: '1-2',
    chapterId: 'ch1',
    rank: 2,
    regressionGroup: 'ch1',
    replaceStarterDemoMain: true,
    treeTitle: '1-2. 🔒 비트와 LED',
    unlockMilestone: '1-1 클리어 시 해금',
    requires: ['1-1'],
    slot: { row: 2, lane: 1 },
  }),
  definePolicy({
    id: '1-3',
    chapterId: 'ch1',
    rank: 3,
    regressionGroup: 'ch1',
    treeTitle: '1-3. 🔒 접점 읽기',
    unlockMilestone: '1-2 클리어 시 해금',
    requires: ['1-2'],
    slot: { row: 3, lane: 1 },
  }),
  definePolicy({
    id: '1-4',
    chapterId: 'ch1',
    rank: 4,
    regressionGroup: 'ch1',
    overlayTier: 'ch1_contract',
    treeTitle: '1-4. 🔒 시리얼 모니터 개통',
    unlockMilestone: '1-3 클리어 시 해금',
    requires: ['1-3'],
    slot: { row: 4, lane: 1 },
  }),
  definePolicy({
    id: '1-5',
    chapterId: 'ch1',
    rank: 5,
    regressionGroup: 'ch1',
    overlayTier: 'ch1_contract',
    treeTitle: '1-5. 🔒 아날로그 세계',
    unlockMilestone: '1-4 클리어 시 해금',
    requires: ['1-4'],
    slot: { row: 5, lane: 1 },
  }),
  definePolicy({
    id: 'ch1-cert',
    chapterId: 'ch1',
    rank: 6,
    category: 'cert',
    certLabel: 'Ch 1 Certified',
    overlayTier: 'ch1_contract',
    treeTitle: 'Ch 1 Cert 🔒',
    unlockMilestone: '1-5 클리어 시 해금',
    requires: ['1-5'],
    slot: { row: 6, lane: 1 },
  }),
  // Chapter 2
  definePolicy({
    id: '2-1',
    chapterId: 'ch2',
    rank: 7,
    regressionGroup: 'ch2',
    overlayTier: 'ch2_contract',
    treeTitle: '2-1. 🔒 깨진 헤더 고치기',
    unlockMilestone: 'Ch 1 인증 시 해금',
    requires: ['ch1-cert'],
    slot: { row: 7, lane: 1 },
  }),
  definePolicy({
    id: '2-2',
    chapterId: 'ch2',
    rank: 8,
    regressionGroup: 'ch2',
    overlayTier: 'ch2_contract',
    buildMode: 'visual',
    treeTitle: '2-2. 🔒 모듈 쪼개기와 링킹',
    unlockMilestone: '2-1 클리어 시 해금',
    requires: ['2-1'],
    slot: { row: 8, lane: 1 },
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
    treeTitle: '⭐ B1. 🔒 -O2 최적화와 volatile의 배신',
    unlockMilestone: '2-2 클리어 시 해금 (선택 보너스)',
    requires: ['2-2'],
    slot: { row: 9, lane: 2 },
  }),
  definePolicy({
    id: '2-3',
    chapterId: 'ch2',
    rank: 10,
    regressionGroup: 'ch2',
    overlayTier: 'ch2_contract',
    buildMode: 'visual',
    treeTitle: '2-3. 🔒 1kHz 심장박동 (TIM0 PWM & ISR)',
    unlockMilestone: '2-2 클리어 시 해금',
    requires: ['2-2'],
    slot: { row: 9, lane: 1 },
  }),
  definePolicy({
    id: '2-4',
    chapterId: 'ch2',
    rank: 11,
    regressionGroup: 'ch2',
    overlayTier: 'ch2_contract',
    buildMode: 'visual',
    treeTitle: '2-4. 🔒 5µs의 함정 (TRGO ↔ ADC0 동기)',
    unlockMilestone: '2-3 클리어 시 해금',
    requires: ['2-3'],
    slot: { row: 10, lane: 1 },
  }),
  definePolicy({
    id: 'ch2-cert',
    chapterId: 'ch2',
    rank: 12,
    category: 'cert',
    certLabel: 'Ch 2 Certified',
    overlayTier: 'ch2_contract',
    buildMode: 'visual',
    treeTitle: 'Ch 2 Cert 🔒',
    unlockMilestone: '2-4 클리어 시 해금',
    requires: ['2-4'],
    slot: { row: 11, lane: 1 },
  }),
  // Chapter 3
  definePolicy({
    id: '3-1',
    chapterId: 'ch3',
    rank: 13,
    regressionGroup: 'ch3',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
    enforceIncrementalMakefile: true,
    treeTitle: '3-1. 🔒 Makefile 첫 출항 & Stale .o 버그',
    unlockMilestone: 'Ch 2 인증 시 해금',
    requires: ['ch2-cert'],
    slot: { row: 12, lane: 1 },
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
    treeTitle: '⭐ B2. 🔒 64KB SRAM의 한계 (Linker Overflow)',
    unlockMilestone: '3-1 클리어 시 해금 (선택 보너스)',
    requires: ['3-1'],
    slot: { row: 13, lane: 2 },
  }),
  definePolicy({
    id: '3-2',
    chapterId: 'ch3',
    rank: 15,
    regressionGroup: 'ch3',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
    treeTitle: '3-2. 🔒 EVCC CP 듀티 측정 & S2 제어',
    unlockMilestone: '3-1 클리어 시 해금',
    requires: ['3-1'],
    slot: { row: 13, lane: 0 },
  }),
  definePolicy({
    id: '3-3',
    chapterId: 'ch3',
    rank: 16,
    regressionGroup: 'ch3',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
    treeTitle: '3-3. 🔒 PP/PD 감지 & 인렛 잠금 제어',
    unlockMilestone: '3-1 클리어 시 해금',
    requires: ['3-1'],
    slot: { row: 13, lane: 1 },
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
    treeTitle: 'Ch 3 Cert 🔒',
    unlockMilestone: '3-2 및 3-3 클리어 시 해금',
    requires: ['3-2', '3-3'],
    slot: { row: 14, lane: 1 },
  }),
  // Chapter 4
  definePolicy({
    id: '4-1',
    chapterId: 'ch4',
    rank: 18,
    regressionGroup: 'ch4',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
    treeTitle: '4-1. 🔒 CAN0 개통 & ID 필터/FIFO',
    unlockMilestone: 'Ch 3 인증 시 해금',
    requires: ['ch3-cert'],
    slot: { row: 15, lane: 0 },
  }),
  definePolicy({
    id: '4-2',
    chapterId: 'ch4',
    rank: 19,
    regressionGroup: 'ch4',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
    treeTitle: '4-2. 🔒 VCU·BMS·OBC DBC 매트릭스',
    unlockMilestone: 'Ch 3 인증 시 해금',
    requires: ['ch3-cert'],
    slot: { row: 15, lane: 1 },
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
    treeTitle: '⭐ B4. 🔒 packed 구조체와 비정렬 접근의 함정',
    unlockMilestone: '4-2 클리어 시 해금 (선택 보너스)',
    requires: ['4-2'],
    slot: { row: 16, lane: 0 },
  }),
  definePolicy({
    id: '4-3',
    chapterId: 'ch4',
    rank: 22,
    regressionGroup: 'ch4',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
    treeTitle: '4-3. 🔒 AUTOSAR E2E Profile 5 (CRC-16 & AC)',
    unlockMilestone: 'Ch 3 인증 시 해금',
    requires: ['ch3-cert'],
    slot: { row: 15, lane: 2 },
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
    treeTitle: '⭐ B3. 🔒 단정밀도 FPU와 double 승격의 함정',
    unlockMilestone: '4-2 클리어 시 해금 (선택 보너스)',
    requires: ['4-2'],
    slot: { row: 16, lane: 2 },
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
    treeTitle: 'Ch 4 Cert 🔒',
    unlockMilestone: '4-1, 4-2, 4-3 모두 클리어 시 해금',
    requires: ['4-1', '4-2', '4-3'],
    slot: { row: 16, lane: 1 },
  }),
  // Chapter 5
  definePolicy({
    id: '5-1',
    chapterId: 'ch5',
    rank: 24,
    regressionGroup: 'ch5',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
    treeTitle: '5-1. 🔒 EVCC 안전 인터락 (과온도 · 기어 P)',
    unlockMilestone: 'Ch 4 인증 시 해금',
    requires: ['ch4-cert'],
    slot: { row: 17, lane: 1 },
  }),
  definePolicy({
    id: '5-2',
    chapterId: 'ch5',
    rank: 25,
    regressionGroup: 'ch5',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
    treeTitle: '5-2. 🔒 WDT 복구 & 2단계 Fault Latch',
    unlockMilestone: '5-1 클리어 시 해금',
    requires: ['5-1'],
    slot: { row: 18, lane: 1 },
  }),
  definePolicy({
    id: '5-3',
    chapterId: 'ch5',
    rank: 26,
    regressionGroup: 'ch5',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
    treeTitle: '5-3. 🔒 AC 완속 통합 (min → OBC)',
    unlockMilestone: '5-2 클리어 시 해금',
    requires: ['5-2'],
    slot: { row: 19, lane: 1 },
  }),
  definePolicy({
    id: 'ch5-cert',
    chapterId: 'ch5',
    rank: 27,
    category: 'cert',
    isTerminal: true,
    certLabel: 'Final EVCC AC Certified',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
    treeTitle: 'Ch 5 AC Cert 🔒',
    unlockMilestone: '5-3 클리어 시 해금',
    requires: ['5-3'],
    slot: { row: 20, lane: 1 },
  }),
  // Chapter 6
  definePolicy({
    id: '6-1',
    chapterId: 'ch6',
    rank: 28,
    regressionGroup: 'ch6',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
    treeTitle: '6-1. 🔒 CP 5% HLC 분기 & PLC0 L2 FIFO',
    unlockMilestone: 'Ch 5 AC 인증 시 해금',
    requires: ['ch5-cert'],
    slot: { row: 21, lane: 1 },
  }),
  definePolicy({
    id: '6-2',
    chapterId: 'ch6',
    rank: 29,
    regressionGroup: 'ch6',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
    treeTitle: '6-2. 🔒 Ethernet II & HomePlug MME(0x88E1)',
    unlockMilestone: '6-1 클리어 시 해금',
    requires: ['6-1'],
    slot: { row: 22, lane: 1 },
  }),
  definePolicy({
    id: '6-3',
    chapterId: 'ch6',
    rank: 30,
    regressionGroup: 'ch6',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
    treeTitle: '6-3. 🔒 ISO 15118-3 SLAC Initiator',
    unlockMilestone: '6-2 클리어 시 해금',
    requires: ['6-2'],
    slot: { row: 23, lane: 1 },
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
    treeTitle: 'Ch 6 SLAC Cert 🔒',
    unlockMilestone: '6-3 클리어 시 해금',
    requires: ['6-3'],
    slot: { row: 24, lane: 1 },
  }),
  // Chapter 7
  definePolicy({
    id: '7-1',
    chapterId: 'ch7',
    rank: 32,
    regressionGroup: 'ch7',
    overlayTier: 'ch2_contract',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
    treeTitle: '7-1. 🔒 IPv6/UDP SDP Client (15118)',
    unlockMilestone: 'Ch 6 SLAC 인증 시 해금',
    requires: ['ch6-cert'],
    slot: { row: 25, lane: 1 },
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
    treeTitle: '⭐ B5. 🔒 패킷 링버퍼와 인터럽트 경쟁 조건',
    unlockMilestone: 'Ch 6 SLAC 인증 시 해금 (선택 보너스)',
    requires: ['ch6-cert'],
    slot: { row: 25, lane: 2 },
  }),
  definePolicy({
    id: '7-2',
    chapterId: 'ch7',
    rank: 34,
    regressionGroup: 'ch7',
    overlayTier: 'ch7_v2g',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
    treeTitle: '7-2. 🔒 PLC0 TCP · <v2g_exi.h> ISO 15118-2 EIM',
    unlockMilestone: '7-1 클리어 시 해금',
    requires: ['7-1'],
    slot: { row: 26, lane: 1 },
  }),
  definePolicy({
    id: 'ch7-cert',
    chapterId: 'ch7',
    rank: 35,
    category: 'cert',
    certLabel: 'Ch 7 Cert',
    regressionGroup: 'ch7',
    overlayTier: 'ch7_v2g',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
    treeTitle: 'Ch 7 Cert 🔒',
    unlockMilestone: '7-2 클리어 시 해금',
    requires: ['7-2'],
    slot: { row: 27, lane: 1 },
  }),
  // Chapter 8
  definePolicy({
    id: '8-1',
    chapterId: 'ch8',
    rank: 36,
    regressionGroup: 'ch8',
    overlayTier: 'ch7_v2g',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
    treeTitle: '8-1. 🔒 인렛 잠금 & 500V CableCheck',
    unlockMilestone: 'Ch 7 인증 시 해금',
    requires: ['ch7-cert'],
    slot: { row: 28, lane: 1 },
  }),
  definePolicy({
    id: '8-2',
    chapterId: 'ch8',
    rank: 37,
    regressionGroup: 'ch8',
    overlayTier: 'ch7_v2g',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
    treeTitle: '8-2. ⚡ PreCharge(±20V) & CurrentDemand',
    unlockMilestone: '8-1 클리어 시 해금',
    requires: ['8-1'],
    slot: { row: 29, lane: 1 },
  }),
  definePolicy({
    id: '8-3',
    chapterId: 'ch8',
    rank: 38,
    regressionGroup: 'ch8',
    overlayTier: 'ch7_v2g',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
    treeTitle: '8-3. 🛡️ 무부하 종료(<5A) · WeldingDetection & 비상 차단',
    unlockMilestone: '8-2 클리어 시 해금',
    requires: ['8-2'],
    slot: { row: 30, lane: 1 },
  }),
  definePolicy({
    id: 'ch8-cert',
    chapterId: 'ch8',
    rank: 39,
    category: 'cert',
    isTerminal: true,
    certLabel: 'Final EVCC Master Certified',
    regressionGroup: 'ch8',
    overlayTier: 'ch7_v2g',
    buildMode: 'makefile_ssot',
    verifyKind: 'makefile',
    treeTitle: 'Final EVCC Master Cert 🔒',
    unlockMilestone: '8-3 클리어 시 해금',
    requires: ['8-3'],
    slot: { row: 31, lane: 1 },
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
  isTerminal: false,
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
  treeTitle: '',
  unlockMilestone: '',
  requires: [],
  slot: null,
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

const TECH_TREE_CHAPTER_ENTRIES: readonly TechTreeChapterCatalogEntry[] = CHAPTER_CATALOG.map(
  (chapter) => ({
    ...chapter,
    nodes: STAGE_POLICY_LIST.filter((stage) => stage.chapterId === chapter.id).map((stage) => ({
      id: stage.id,
      title: stage.treeTitle,
      chapterId: stage.chapterId,
      ...(stage.category === 'cert' ? { isCert: true } : {}),
      unlockMilestone: stage.unlockMilestone,
      requires: stage.requires,
    })),
  }),
);

export function getChapterCatalog(): readonly ChapterCatalogEntry[] {
  return CHAPTER_CATALOG;
}

export function getStageCatalog(): readonly StagePolicyDescriptor[] {
  return STAGE_POLICY_LIST;
}

export function getTechTreeChapters(): readonly TechTreeChapterCatalogEntry[] {
  return TECH_TREE_CHAPTER_ENTRIES;
}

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
