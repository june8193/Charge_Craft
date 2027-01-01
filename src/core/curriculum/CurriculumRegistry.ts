import type { StageProgressEntry } from '../persistence/SaveSchema';
import {
  CONCEPT_GLOSSARY,
  type ConceptGlossaryEntry,
} from './conceptGlossaryData';
import {
  tokenizeInlineConcepts as tokenizeInlineConceptSegments,
  type InlineTextSegment,
} from './inlineConceptMatcher';
import {
  DEFAULT_STAGE_ID,
  STAGE_DEFINITIONS,
  normalizeStageId,
  type StageDefinition,
  type StageHint,
} from './curriculumData';
import {
  MANUAL_SECTIONS,
  MANUAL_SECTION_ALIASES,
  MANUAL_TABS,
  type ManualSection,
  type ManualTabId,
  type ManualTabMeta,
} from './referenceManualData';

import {
  getChapterCatalog,
  getStageCapabilities,
  getStageCatalog,
  getStagePolicy,
  getTechTreeChapters,
  isManualMilestoneUnlocked,
  type ChapterCatalogEntry,
  type StageCapabilities,
  type StageCapabilitiesInput,
  type StagePolicyDescriptor,
} from './stagePolicyCatalog';

export { DEFAULT_STAGE_ID, type StageId } from './curriculumData';
export type { ConceptCategory, ConceptGlossaryEntry } from './conceptGlossaryData';
export type { InlineTextSegment } from './inlineConceptMatcher';
export {
  getAllRegressionStageIds,
  getCertStageLabel,
  getCertStageMetas,
  getChapterCatalog,
  getRegressionGroupStageIds,
  getStageCapabilities,
  getStageCatalog,
  getStagePolicy,
  getTechTreeChapters,
  type CertStageMeta,
  type ChapterCatalogEntry,
  type RegressionGroupId,
  type StageBuildMode,
  type StageCapabilities,
  type StageCapabilitiesInput,
  type StageCategory,
  type StageOverlayTier,
  type StagePolicyDescriptor,
  type StageVerifyKind,
  type TechTreeChapterCatalogEntry,
  type TechTreeNodeCatalogEntry,
  type TechTreeNodeSlot,
} from './stagePolicyCatalog';

export type ConceptFilterMode = 'stage' | 'all';

export interface ResolvedConceptEntry extends ConceptGlossaryEntry {
  unlocked: boolean;
  displayTitle: string;
  unlockMilestone: string;
}

export interface UnifiedManualSearchResults {
  sections: readonly ManualSection[];
  concepts: readonly ResolvedConceptEntry[];
}

export type {
  BitfieldSpec,
  ManualSection,
  ManualTabId,
  ManualTabMeta,
  MemoryMapRegion,
  RegisterAccess,
  RegisterSpec,
} from './referenceManualData';
export type {
  StageChecklistItem,
  StageDefinition,
  StageHint,
  StageIntroMeta,
} from './curriculumData';
export type {
  TechTreeChapterCatalogEntry as TechTreeChapterDefinition,
  TechTreeNodeCatalogEntry as TechTreeNodeDefinition,
} from './stagePolicyCatalog';

export type TechTreeNodeStatus = 'active' | 'cleared' | 'needs_reverify' | 'locked';

export interface TechTreeNodeState {
  id: string;
  title: string;
  chapterId: string;
  isCert: boolean;
  status: TechTreeNodeStatus;
  unlockMilestone: string;
  requires: readonly string[];
}

export interface TechTreeChapterState {
  id: string;
  title: string;
  subtitle: string;
  nodes: readonly TechTreeNodeState[];
}

export interface TechTreeSnapshot {
  chapters: readonly TechTreeChapterState[];
}

function hasStageOrHigherProgress(
  minStageId: string,
  stageProgress: Record<string, StageProgressEntry>,
  activeStageId?: string,
): boolean {
  const minRank = getStagePolicy(minStageId).rank;
  if (activeStageId && getStagePolicy(activeStageId).rank >= minRank) {
    return true;
  }
  return Object.entries(stageProgress).some(
    ([id, entry]) =>
      getStagePolicy(id).rank >= minRank &&
      (entry.status === 'cleared' || entry.status === 'needs_reverify'),
  );
}

function isRequirementSatisfied(
  requires: readonly string[],
  stageProgress: Record<string, StageProgressEntry>,
  legacyCh1Unlocked: boolean,
  legacyStage12Unlocked: boolean,
): boolean {
  return requires.every((reqId) => {
    if (reqId === '0-1' && legacyCh1Unlocked) {
      return true;
    }
    if (reqId === '1-1' && legacyStage12Unlocked) {
      return true;
    }
    const status = stageProgress[reqId]?.status;
    return status === 'cleared' || status === 'needs_reverify';
  });
}

function buildSectionSearchText(section: ManualSection): string {
  const regParts = (section.registers ?? []).flatMap((reg) => [
    reg.name,
    reg.address,
    reg.offset,
    reg.summary,
    ...reg.bitfields.flatMap((bf) => [bf.name, bf.bits, bf.description]),
  ]);
  const mapParts = (section.memoryMap ?? []).flatMap((region) => [
    region.name,
    region.baseAddress,
    region.endAddress,
    region.permissions,
    region.description,
  ]);
  const diagramParts = (section.mermaidDiagrams ?? []).map((d) => d.label);
  return [
    section.title,
    section.summary,
    ...section.keywords,
    ...section.paragraphs,
    ...diagramParts,
    ...regParts,
    ...mapParts,
  ]
    .join(' ')
    .toLowerCase();
}

function resolveSectionForStage(
  section: ManualSection,
  activeStageId?: string,
  stageProgress?: Record<string, StageProgressEntry>,
): ManualSection {
  if (section.unlocked) {
    return section;
  }
  const unlocked = isManualMilestoneUnlocked(section.unlockedFromStage, {
    activeStageId,
    stageProgress,
  });
  if (!unlocked) {
    return {
      ...section,
      title: section.title.includes('🔒')
        ? section.title
        : section.title.replace(/^(\d+(?:-\d+)?\.\s*)/, '$1🔒 '),
    };
  }
  return {
    ...section,
    unlocked: true,
  };
}

function resolveConceptForStage(
  entry: ConceptGlossaryEntry,
  activeStageId?: string,
  stageProgress?: Record<string, StageProgressEntry>,
): ResolvedConceptEntry {
  const unlocked = isManualMilestoneUnlocked(entry.unlockedFromStage, {
    activeStageId,
    stageProgress,
  });
  return {
    ...entry,
    unlocked,
    displayTitle: unlocked ? entry.title : `🔒 ${entry.title}`,
    unlockMilestone: `Stage ${entry.unlockedFromStage} 해금`,
  };
}

/**
 * Declarative curriculum, Reference Manual (Datasheet), 3-tier hints,
 * and 5-chapter diamond Tech Tree registry without DOM or Electron dependencies.
 */
export class CurriculumRegistry {
  private readonly sectionById = new Map<string, ManualSection>();
  private readonly searchIndex = new Map<string, string>();

  constructor() {
    for (const section of MANUAL_SECTIONS) {
      this.sectionById.set(section.id, section);
      if (section.unlocked || section.unlockedFromStage) {
        this.searchIndex.set(section.id, buildSectionSearchText(section));
      }
    }
  }

  getStage(stageId: string): StageDefinition | undefined {
    return STAGE_DEFINITIONS[normalizeStageId(stageId)];
  }

  getStagePolicy(stageId?: string): StagePolicyDescriptor {
    return getStagePolicy(stageId);
  }

  getStageCapabilities(input: StageCapabilitiesInput = {}): StageCapabilities {
    return getStageCapabilities(input);
  }

  getScenarioRev(stageId: string): number {
    return STAGE_DEFINITIONS[normalizeStageId(stageId)]?.scenarioRev ?? 1;
  }

  getAllScenarioRevs(): Record<string, number> {
    const revs: Record<string, number> = {};
    for (const [id, def] of Object.entries(STAGE_DEFINITIONS)) {
      revs[id] = def.scenarioRev ?? 1;
    }
    return revs;
  }

  getChapterCatalog(): readonly ChapterCatalogEntry[] {
    return getChapterCatalog();
  }

  getStageCatalog(): readonly StagePolicyDescriptor[] {
    return getStageCatalog();
  }

  getPlayableStageIds(): string[] {
    return getStageCatalog().map((entry) => entry.id);
  }

  getHints(stageId: string): readonly StageHint[] {
    return STAGE_DEFINITIONS[normalizeStageId(stageId)]?.hints ?? [];
  }

  getTechTree(
    stageProgress: Record<string, StageProgressEntry>,
    activeStageId?: string,
  ): TechTreeSnapshot {
    const legacyCh1Unlocked = hasStageOrHigherProgress('1-1', stageProgress, activeStageId);
    const legacyStage12Unlocked = hasStageOrHigherProgress('1-2', stageProgress, activeStageId);
    return {
      chapters: getTechTreeChapters().map((chapter) => ({
        id: chapter.id,
        title: chapter.title,
        subtitle: chapter.subtitle,
        nodes: chapter.nodes.map((node) => {
          let status: TechTreeNodeStatus = 'locked';
          if (
            getStagePolicy(node.id).isKnown &&
            isRequirementSatisfied(
              node.requires,
              stageProgress,
              legacyCh1Unlocked,
              legacyStage12Unlocked,
            )
          ) {
            const entryStatus = stageProgress[node.id]?.status;
            if (entryStatus === 'cleared') {
              status = 'cleared';
            } else if (entryStatus === 'needs_reverify') {
              status = 'needs_reverify';
            } else {
              status = 'active';
            }
          }
          const title = status === 'locked' ? node.title : node.title.replace('🔒 ', '');
          return {
            id: node.id,
            title,
            chapterId: node.chapterId,
            isCert: node.isCert ?? false,
            status,
            unlockMilestone: node.unlockMilestone,
            requires: node.requires,
          };
        }),
      })),
    };
  }

  /**
   * Returns a shallow copy of stageProgress with newly unlocked Tech Tree nodes
   * initialized to 'not_started' when not yet present.
   */
  withUnlockedDefaults(
    stageProgress: Record<string, StageProgressEntry>,
    activeStageId?: string,
  ): Record<string, StageProgressEntry> {
    const next: Record<string, StageProgressEntry> = { ...stageProgress };
    const tree = this.getTechTree(next, activeStageId);
    for (const chapter of tree.chapters) {
      for (const node of chapter.nodes) {
        if (node.status === 'active' && !next[node.id]) {
          next[node.id] = { status: 'not_started' };
        }
      }
    }
    return next;
  }

  getManualTabs(): readonly ManualTabMeta[] {
    return MANUAL_TABS;
  }

  getManualSectionsByTab(
    tabId: ManualTabId,
    activeStageId?: string,
    stageProgress?: Record<string, StageProgressEntry>,
  ): readonly ManualSection[] {
    return MANUAL_SECTIONS.filter((section) => section.tabId === tabId).map((section) =>
      resolveSectionForStage(section, activeStageId, stageProgress),
    );
  }

  getManualSection(
    sectionId: string,
    activeStageId?: string,
    stageProgress?: Record<string, StageProgressEntry>,
  ): ManualSection | undefined {
    const section = this.sectionById.get(sectionId);
    return section ? resolveSectionForStage(section, activeStageId, stageProgress) : undefined;
  }

  /**
   * Resolves a manual section ID or diagnostic deep-link alias to a ManualSection.
   */
  resolveManualSection(
    sectionIdOrAlias: string,
    activeStageId?: string,
    stageProgress?: Record<string, StageProgressEntry>,
  ): ManualSection | undefined {
    const resolvedId = MANUAL_SECTION_ALIASES[sectionIdOrAlias] ?? sectionIdOrAlias;
    return this.getManualSection(resolvedId, activeStageId, stageProgress);
  }

  /**
   * Searches only unlocked Reference Manual sections by keyword, register name, or bitfield.
   */
  searchManualSections(
    query: string,
    activeStageId?: string,
    stageProgress?: Record<string, StageProgressEntry>,
  ): readonly ManualSection[] {
    const normalized = query.trim().toLowerCase();
    const resolved = MANUAL_SECTIONS.map((s) =>
      resolveSectionForStage(s, activeStageId, stageProgress),
    );
    if (!normalized) {
      return resolved.filter((section) => section.unlocked);
    }

    const terms = normalized.split(/\s+/).filter(Boolean);
    return resolved.filter((section) => {
      if (!section.unlocked) {
        return false;
      }
      const haystack = this.searchIndex.get(section.id) ?? '';
      return terms.every((term) => haystack.includes(term));
    });
  }

  getConceptEntries(
    activeStageId?: string,
    filter: ConceptFilterMode = 'all',
    stageProgress?: Record<string, StageProgressEntry>,
  ): readonly ResolvedConceptEntry[] {
    const normalizedStage = normalizeStageId(activeStageId ?? DEFAULT_STAGE_ID);
    const resolved = CONCEPT_GLOSSARY.map((entry) =>
      resolveConceptForStage(entry, activeStageId, stageProgress),
    );
    if (filter === 'stage') {
      return resolved.filter((entry) => entry.unlocked && entry.stageIds.includes(normalizedStage));
    }
    return resolved;
  }

  getConceptEntry(
    conceptId: string,
    activeStageId?: string,
    stageProgress?: Record<string, StageProgressEntry>,
  ): ResolvedConceptEntry | undefined {
    const entry = CONCEPT_GLOSSARY.find((item) => item.id === conceptId);
    return entry ? resolveConceptForStage(entry, activeStageId, stageProgress) : undefined;
  }

  searchManualAndConcepts(
    query: string,
    activeStageId?: string,
    stageProgress?: Record<string, StageProgressEntry>,
  ): UnifiedManualSearchResults {
    const sections = this.searchManualSections(query, activeStageId, stageProgress);
    const normalized = query.trim().toLowerCase();
    const unlockedConcepts = this.getConceptEntries(activeStageId, 'all', stageProgress).filter(
      (entry) => entry.unlocked,
    );
    if (!normalized) {
      return { sections, concepts: unlockedConcepts };
    }
    const terms = normalized.split(/\s+/).filter(Boolean);
    const concepts = unlockedConcepts.filter((entry) => {
      const haystack = [
        entry.title,
        ...entry.matchPatterns,
        entry.category,
        entry.shortSummary,
        entry.analogy,
        entry.inGameContext,
        entry.example,
      ]
        .join(' ')
        .toLowerCase();
      return terms.every((term) => haystack.includes(term));
    });
    return { sections, concepts };
  }

  tokenizeInlineConcepts(
    text: string,
    activeStageId?: string,
    stageProgress?: Record<string, StageProgressEntry>,
  ): readonly InlineTextSegment[] {
    const unlockedConcepts = this.getConceptEntries(activeStageId, 'all', stageProgress).filter(
      (entry) => entry.unlocked,
    );
    return tokenizeInlineConceptSegments(text, unlockedConcepts);
  }
}

let sharedRegistryInstance: CurriculumRegistry | null = null;

/**
 * Returns the shared stateless CurriculumRegistry singleton so main,
 * session runtime, and auxiliary views avoid rebuilding search indices.
 */
export function getSharedCurriculumRegistry(): CurriculumRegistry {
  if (sharedRegistryInstance === null) {
    sharedRegistryInstance = new CurriculumRegistry();
  }
  return sharedRegistryInstance;
}

/**
 * Resolves the initial editor file path when entering a stage, falling back
 * to `'src/main.c'` or the first VFS file if the target was deleted or renamed.
 */
export function resolveStageInitialFilePath(
  stage: Pick<StageDefinition, 'initialEditorFile'>,
  playerFiles: readonly { path: string }[],
): string {
  const hasPath = (target: string): boolean => playerFiles.some((file) => file.path === target);
  if (stage.initialEditorFile && hasPath(stage.initialEditorFile)) {
    return stage.initialEditorFile;
  }
  if (hasPath('src/main.c')) {
    return 'src/main.c';
  }
  return playerFiles[0]?.path ?? 'src/main.c';
}
