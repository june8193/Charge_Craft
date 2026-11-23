import { useMemo } from 'react';
import { createInMemoryWorkspaceBridge } from '../main/workspaceService';
import type { WorkspaceBridgeApi } from '../main/ipcContract';
import { WorkbenchShell } from './workbench/WorkbenchShell';

function resolveWorkspaceBridge(): WorkspaceBridgeApi {
  return window.chargeCraftApi ?? createInMemoryWorkspaceBridge();
}

export function App() {
  const bridge = useMemo(() => resolveWorkspaceBridge(), []);
  return <WorkbenchShell bridge={bridge} />;
}
