import { useCallback, useMemo, useState } from 'react';
import {
  getCertStageLabel,
  getCertStageMetas,
} from '../../core/curriculum/stagePolicyCatalog';
import type {
  SaveSummary,
  WorkspaceBridgeApi,
  WorkspaceSnapshotDto,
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
  resetTransientSessionState: () => void;
  clearPendingSaveTimer: () => void;
  onUpdateHasSavedWorkspace: (hasSaved: boolean) => void;
}

export function useSaveManager({
  bridge,
  resetTransientSessionState,
  clearPendingSaveTimer,
  onUpdateHasSavedWorkspace,
}: UseSaveManagerOptions) {
  const [activeSaveId, setActiveSaveId] = useState<string | null>(null);
  const [activeSaveName, setActiveSaveName] = useState<string | undefined>(undefined);
  const [saveList, setSaveList] = useState<SaveSummary[]>([]);
  const [lastActiveSaveId, setLastActiveSaveId] = useState<string | null>(null);
  const [isSaveManagerOpen, setIsSaveManagerOpen] = useState(false);

  const syncActiveSaveMeta = useCallback((snapshot: WorkspaceSnapshotDto) => {
    setActiveSaveId(snapshot.activeSaveId ?? null);
    setActiveSaveName(snapshot.activeSaveName);
  }, []);

  const refreshSaveList = useCallback(async () => {
    if (!bridge.listSaves) {
      return null;
    }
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

  const loadSaveFromManager = useCallback(
    async (saveId: string): Promise<WorkspaceSnapshotDto | null> => {
      if (!bridge.loadSave) {
        return null;
      }
      clearPendingSaveTimer();
      await bridge.closeAllAuxiliaryWindows?.();
      resetTransientSessionState();
      const loaded = await bridge.loadSave(saveId, getViewportSize());
      return loaded;
    },
    [bridge, clearPendingSaveTimer, resetTransientSessionState],
  );

  const renameSaveFromManager = useCallback(
    async (saveId: string, newName: string) => {
      if (!bridge.renameSave) {
        return;
      }
      const updated = await bridge.renameSave(saveId, newName);
      if (activeSaveId === saveId) {
        setActiveSaveName(updated.name);
      }
      await refreshSaveList();
    },
    [activeSaveId, bridge, refreshSaveList],
  );

  const duplicateSaveFromManager = useCallback(
    async (saveId: string) => {
      if (!bridge.duplicateSave) {
        return;
      }
      await bridge.duplicateSave(saveId);
      await refreshSaveList();
    },
    [bridge, refreshSaveList],
  );

  const deleteSaveFromManager = useCallback(
    async (saveId: string) => {
      if (!bridge.deleteSave) {
        return;
      }
      const listed = await bridge.deleteSave(saveId);
      setSaveList(listed.saves);
      setLastActiveSaveId(listed.lastActiveSaveId);
      if (activeSaveId === saveId) {
        setActiveSaveId(null);
        setActiveSaveName(undefined);
        onUpdateHasSavedWorkspace(listed.saves.some((s) => s.status === 'ok'));
      }
    },
    [activeSaveId, bridge, onUpdateHasSavedWorkspace],
  );

  const exportSaveZipFromManager = useCallback(
    async (saveId: string) => {
      if (!bridge.exportSaveZip) {
        return;
      }
      const result = await bridge.exportSaveZip(saveId);
      downloadZipBlob(result.zipBytes, result.fileName);
    },
    [bridge],
  );

  const importSaveZipFromManager = useCallback(
    async (zipBytes: Uint8Array) => {
      if (!bridge.importSaveZip) {
        return;
      }
      await bridge.importSaveZip({
        zipBytes,
        mode: 'new',
        viewport: getViewportSize(),
      });
      await refreshSaveList();
      onUpdateHasSavedWorkspace(true);
    },
    [bridge, onUpdateHasSavedWorkspace, refreshSaveList],
  );

  return {
    activeSaveId,
    activeSaveName,
    saveList,
    lastActiveSaveId,
    isSaveManagerOpen,
    setIsSaveManagerOpen,
    recentOkSave,
    syncActiveSaveMeta,
    refreshSaveList,
    openSaveManager,
    loadSaveFromManager,
    renameSaveFromManager,
    duplicateSaveFromManager,
    deleteSaveFromManager,
    exportSaveZipFromManager,
    importSaveZipFromManager,
  };
}
