import { useCallback, useMemo, useState } from 'react';
import {
  getCertStageLabel,
  getCertStageMetas,
} from '../../core/curriculum/stagePolicyCatalog';
import type {
  SaveSummary,
  WorkspaceBridgeApi,
} from '../../main/ipcContract';
import { getViewportSize } from './viewport';
import { downloadZipBlob } from './zipDownload';

export const CERT_LABEL_BY_ID: Record<string, string> = Object.fromEntries(
  getCertStageMetas().map((meta) => [meta.id, meta.label]),
);

export function formatCertLabel(certId?: string): string | undefined {
  if (!certId) {
    return undefined;
  }
  return getCertStageLabel(certId) ?? certId;
}

interface UseSaveManagerOptions {
  bridge: WorkspaceBridgeApi;
  activeSaveId: string | null;
  onRenameActiveSave: (name: string) => void;
  onDeleteActiveSave: (hasOkSave: boolean) => void;
  onImportSave?: () => void;
}

export function useSaveManager({
  bridge,
  activeSaveId,
  onRenameActiveSave,
  onDeleteActiveSave,
  onImportSave,
}: UseSaveManagerOptions) {
  const [saveList, setSaveList] = useState<SaveSummary[]>([]);
  const [lastActiveSaveId, setLastActiveSaveId] = useState<string | null>(null);
  const [isSaveManagerOpen, setIsSaveManagerOpen] = useState(false);

  const refreshSaveList = useCallback(async () => {
    const listed = await bridge.listSaves();
    setSaveList(listed.saves);
    setLastActiveSaveId(listed.lastActiveSaveId);
    return listed;
  }, [bridge]);

  const recentOkSave = useMemo(() => {
    const activeOk = lastActiveSaveId
      ? saveList.find((s) => s.id === lastActiveSaveId && s.status === 'ok')
      : undefined;
    return activeOk ?? saveList.find((s) => s.status === 'ok') ?? null;
  }, [lastActiveSaveId, saveList]);

  const openSaveManager = useCallback(() => {
    void refreshSaveList();
    setIsSaveManagerOpen(true);
  }, [refreshSaveList]);

  const renameSaveFromManager = useCallback(
    async (saveId: string, newName: string) => {
      const updated = await bridge.renameSave(saveId, newName);
      if (activeSaveId === saveId) {
        onRenameActiveSave(updated.name);
      }
      await refreshSaveList();
    },
    [activeSaveId, bridge, onRenameActiveSave, refreshSaveList],
  );

  const duplicateSaveFromManager = useCallback(
    async (saveId: string) => {
      await bridge.duplicateSave(saveId);
      await refreshSaveList();
    },
    [bridge, refreshSaveList],
  );

  const deleteSaveFromManager = useCallback(
    async (saveId: string) => {
      const listed = await bridge.deleteSave(saveId);
      setSaveList(listed.saves);
      setLastActiveSaveId(listed.lastActiveSaveId);
      if (activeSaveId === saveId) {
        onDeleteActiveSave(listed.saves.some((s) => s.status === 'ok'));
      }
    },
    [activeSaveId, bridge, onDeleteActiveSave, refreshSaveList],
  );

  const exportSaveZipFromManager = useCallback(
    async (saveId: string) => {
      const result = await bridge.exportSaveZip(saveId);
      downloadZipBlob(result.zipBytes, result.fileName);
    },
    [bridge],
  );

  const importSaveZipFromManager = useCallback(
    async (zipBytes: Uint8Array) => {
      await bridge.importSaveZip({
        zipBytes,
        mode: 'new',
        viewport: getViewportSize(),
      });
      await refreshSaveList();
      onImportSave?.();
    },
    [bridge, onImportSave, refreshSaveList],
  );

  return {
    saveList,
    lastActiveSaveId,
    isSaveManagerOpen,
    setIsSaveManagerOpen,
    recentOkSave,
    refreshSaveList,
    openSaveManager,
    renameSaveFromManager,
    duplicateSaveFromManager,
    deleteSaveFromManager,
    exportSaveZipFromManager,
    importSaveZipFromManager,
  };
}
