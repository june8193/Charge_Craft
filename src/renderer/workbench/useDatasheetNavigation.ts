import { useCallback, useState } from 'react';
import type {
  CurriculumRegistry,
  ManualTabId,
} from '../../core/curriculum/CurriculumRegistry';
import {
  withFocusedWindow,
  type WorkbenchLayout,
} from '../../core/persistence/WorkspacePersistence';

/**
 * Encapsulates Reference Manual (Datasheet) tab/section navigation
 * and diagnostic deep-linking.
 */
export function useDatasheetNavigation(
  registry: CurriculumRegistry,
  updateLayout: (updater: (prev: WorkbenchLayout) => WorkbenchLayout, immediate?: boolean) => void,
) {
  const [manualTab, setManualTab] = useState<ManualTabId>('mcu');
  const [manualSectionId, setManualSectionId] = useState<string>('mcu-memory-map');

  const openManualSection = useCallback(
    (sectionIdOrAlias: string) => {
      const resolved = registry.resolveManualSection(sectionIdOrAlias);
      if (resolved) {
        setManualTab(resolved.tabId);
        setManualSectionId(resolved.id);
      }
      updateLayout((prev) => {
        const focused = withFocusedWindow(prev.windows, 'datasheet');
        return {
          ...prev,
          activeMode: 'lab',
          windows: {
            ...focused,
            datasheet: {
              ...focused.datasheet,
              isOpen: true,
              isMinimized: false,
            },
          },
        };
      });
    },
    [registry, updateLayout],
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

  return {
    manualTab,
    manualSectionId,
    setManualSectionId,
    selectManualTab,
    openManualSection,
  };
}
