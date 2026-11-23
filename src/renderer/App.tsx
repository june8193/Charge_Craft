import { useMemo } from 'react';
import { InMemoryStorage } from '../core/persistence/WorkspacePersistence';
import { createWorkspaceService } from '../main/workspaceService';
import type { WorkspaceBridgeApi } from '../main/ipcContract';
import { WorkbenchShell } from './workbench/WorkbenchShell';

function resolveWorkspaceBridge(): WorkspaceBridgeApi {
  if (window.chargeCraftApi) {
    return window.chargeCraftApi;
  }
  const fallbackService = createWorkspaceService(new InMemoryStorage());
  return {
    loadWorkspace: (viewport) => fallbackService.load(viewport),
    saveWorkspace: (payload) => fallbackService.save(payload),
  };
}

export function App() {
  const bridge = useMemo(() => resolveWorkspaceBridge(), []);
  return <WorkbenchShell bridge={bridge} />;
}
