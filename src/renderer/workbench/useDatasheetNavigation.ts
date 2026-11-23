import { useCallback, useState } from 'react';
import type {
  CurriculumRegistry,
  ManualTabId,
} from '../../core/curriculum/CurriculumRegistry';
import type { WorkbenchLayout } from '../../core/persistence/WorkspacePersistence';

export type WorkbenchWindowId = keyof WorkbenchLayout['windows'];

export function withFocusedWindow(
  windows: WorkbenchLayout['windows'],
  target: WorkbenchWindowId,
): WorkbenchLayout['windows'] {
  return {
    mainEditor: { ...windows.mainEditor, zIndex: target === 'mainEditor' ? 25 : 15 },
    datasheet: { ...windows.datasheet, zIndex: target === 'datasheet' ? 25 : 15 },
  };
}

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
        const nextOpen = mode === 'open' ? true : !prev.windows.datasheet.isOpen;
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
