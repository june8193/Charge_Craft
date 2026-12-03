import { useCallback, useState } from 'react';
import type {
  ConceptFilterMode,
  CurriculumRegistry,
  ManualTabId,
} from '../../core/curriculum/CurriculumRegistry';
import type {
  DockedWorkbenchLayout,
} from '../../core/persistence/WorkspacePersistence';

/**
 * Encapsulates Reference Manual (Docs & Help) tab/section navigation,
 * concept help navigation, and diagnostic deep-linking.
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

  const openDatasheetInLab = useCallback(() => {
    updateLayout((prev) => ({
      ...prev,
      activeMode: 'lab',
      leftSidebar: {
        ...prev.leftSidebar,
        view: 'docs',
        isOpen: true,
      },
    }));
  }, [updateLayout]);

  const openManualSection = useCallback(
    (sectionIdOrAlias: string) => {
      const resolved = registry.resolveManualSection(sectionIdOrAlias);
      if (resolved) {
        setManualTab(resolved.tabId);
        setManualSectionId(resolved.id);
      }
      openDatasheetInLab();
    },
    [openDatasheetInLab, registry],
  );

  const selectManualTab = useCallback(
    (tabId: ManualTabId) => {
      setManualTab(tabId);
      const firstUnlocked = registry.getManualSectionsByTab(tabId).find((s) => s.unlocked);
      if (firstUnlocked) {
        setManualSectionId(firstUnlocked.id);
      }
    },
    [registry],
  );

  const openConceptHelp = useCallback(
    (conceptId?: string, filter?: ConceptFilterMode) => {
      setManualTab('concepts');
      if (filter) {
        setConceptFilter(filter);
      } else if (conceptId) {
        const stageConcepts = registry.getConceptEntries(activeStageId, 'stage');
        if (!stageConcepts.some((c) => c.id === conceptId)) {
          setConceptFilter('all');
        }
      }
      if (conceptId) {
        setActiveConceptId(conceptId);
      }
      openDatasheetInLab();
    },
    [activeStageId, openDatasheetInLab, registry],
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
