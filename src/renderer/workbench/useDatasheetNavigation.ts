import { useCallback, useState } from 'react';
import type {
  ConceptFilterMode,
  CurriculumRegistry,
  ManualTabId,
} from '../../core/curriculum/CurriculumRegistry';
import {
  openEditorTab,
  type DockedWorkbenchLayout,
  type EditorDocTab,
} from '../../core/persistence/DockedWorkbenchLayout';
import { getViewportSize } from './useWindowResize';

const MANUAL_TO_EDITOR_DOC_TAB: Record<ManualTabId, EditorDocTab> = {
  mcu: 'datasheet',
  iec: 'iec61851',
  'c-guide': 'c_build',
  concepts: 'concepts',
};

export function toEditorDocTab(tabId: ManualTabId): EditorDocTab {
  return MANUAL_TO_EDITOR_DOC_TAB[tabId];
}

/**
 * Encapsulates Reference Manual (Docs & Help) tab/section navigation,
 * concept help navigation, and diagnostic deep-linking into editor doc tabs.
 */
export function useDatasheetNavigation(
  registry: CurriculumRegistry,
  updateLayout: (updater: (prev: DockedWorkbenchLayout) => DockedWorkbenchLayout, immediate?: boolean) => void,
  activeStageId?: string,
) {
  const [manualTab, setManualTab] = useState<ManualTabId>('mcu');
  const [manualSectionId, setManualSectionId] = useState<string>('mcu-memory-map');
  const [conceptFilter, setConceptFilter] = useState<ConceptFilterMode>('stage');
  const [activeConceptId, setActiveConceptId] = useState<string>('concept-mmio');

  const openDocInLab = useCallback(
    (tab: EditorDocTab, sectionId: string | null) => {
      updateLayout((prev) => {
        const withSidebar: DockedWorkbenchLayout = {
          ...prev,
          activeMode: 'lab',
          leftSidebar: {
            ...prev.leftSidebar,
            view: 'docs',
            isOpen: true,
          },
        };
        if (!sectionId) {
          return withSidebar;
        }
        return openEditorTab(
          withSidebar,
          { kind: 'doc', tab, sectionId },
          getViewportSize(),
        );
      });
    },
    [updateLayout],
  );

  const openManualSection = useCallback(
    (sectionIdOrAlias: string) => {
      const resolved = registry.resolveManualSection(sectionIdOrAlias, activeStageId);
      const targetTab = resolved ? resolved.tabId : manualTab;
      const targetSectionId = resolved ? resolved.id : sectionIdOrAlias;
      if (resolved) {
        setManualTab(resolved.tabId);
        setManualSectionId(resolved.id);
      }
      openDocInLab(toEditorDocTab(targetTab), targetSectionId);
    },
    [activeStageId, manualTab, openDocInLab, registry],
  );

  const selectManualTab = useCallback(
    (tabId: ManualTabId) => {
      setManualTab(tabId);
      const firstUnlocked = registry.getManualSectionsByTab(tabId, activeStageId).find((s) => s.unlocked);
      if (firstUnlocked) {
        setManualSectionId(firstUnlocked.id);
      }
    },
    [activeStageId, registry],
  );

  const openConceptHelp = useCallback(
    (conceptId?: string, filter?: ConceptFilterMode) => {
      setManualTab('concepts');
      let effectiveFilter: ConceptFilterMode = filter ?? conceptFilter;
      if (filter) {
        setConceptFilter(filter);
      } else if (conceptId) {
        const stageConcepts = registry.getConceptEntries(activeStageId, 'stage');
        if (!stageConcepts.some((c) => c.id === conceptId)) {
          effectiveFilter = 'all';
          setConceptFilter('all');
        }
      }
      const targetConceptId =
        conceptId ??
        registry.getConceptEntries(activeStageId, effectiveFilter).find((c) => c.unlocked)?.id ??
        null;
      if (targetConceptId) {
        setActiveConceptId(targetConceptId);
      }
      openDocInLab('concepts', targetConceptId);
    },
    [activeStageId, conceptFilter, openDocInLab, registry],
  );

  return {
    manualTab,
    manualSectionId,
    conceptFilter,
    activeConceptId,
    setManualSectionId,
    setConceptFilter,
    setActiveConceptId,
    selectManualTab,
    openManualSection,
    openConceptHelp,
  };
}
