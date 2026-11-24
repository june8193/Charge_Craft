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
 * Encapsulates Reference Manual (Datasheet) tab/section navigation,
 * diagnostic deep-linking, and focused open/toggle layout updates.
 */
export function useDatasheetNavigation(
  registry: CurriculumRegistry,
  updateLayout: (updater: (prev: WorkbenchLayout) => WorkbenchLayout, immediate?: boolean) => void,
) {
  const [manualTab, setManualTab] = useState<ManualTabId>('mcu');
  const [manualSectionId, setManualSectionId] = useState<string>('mcu-memory-map');

  const updateDatasheetVisibility = useCallback(
    (mode: 'open' | 'toggle', switchToLab: boolean) => {
      updateLayout((prev) => {
        const focused = withFocusedWindow(prev.windows, 'datasheet');
        const datasheet = prev.windows.datasheet;
        const nextOpen =
          mode === 'open' ? true : datasheet.isMinimized ? true : !datasheet.isOpen;
        return {
          ...prev,
          activeMode: switchToLab ? 'lab' : prev.activeMode,
          windows: {
            ...focused,
            datasheet: {
              ...focused.datasheet,
              isOpen: nextOpen,
              isMinimized: false,
            },
          },
        };
      });
    },
    [updateLayout],
  );

  const openManualSection = useCallback(
    (sectionIdOrAlias: string) => {
      const resolved = registry.resolveManualSection(sectionIdOrAlias);
      if (resolved) {
        setManualTab(resolved.tabId);
        setManualSectionId(resolved.id);
      }
      updateDatasheetVisibility('open', true);
    },
    [registry, updateDatasheetVisibility],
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

  const toggleDatasheet = useCallback(() => {
    updateDatasheetVisibility('toggle', false);
  }, [updateDatasheetVisibility]);

  return {
    manualTab,
    manualSectionId,
    setManualSectionId,
    selectManualTab,
    openManualSection,
    toggleDatasheet,
  };
}
