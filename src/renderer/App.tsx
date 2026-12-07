import { useMemo } from 'react';
import { createInMemoryWorkspaceBridge } from '../main/workspaceService';
import type { AuxiliaryWindowTarget, WorkspaceBridgeApi } from '../main/ipcContract';
import { AuxiliaryWindowView } from './workbench/AuxiliaryWindowView';
import { WorkbenchShell } from './workbench/WorkbenchShell';

function resolveWorkspaceBridge(): WorkspaceBridgeApi {
  return window.chargeCraftApi ?? createInMemoryWorkspaceBridge();
}

function parseAuxiliaryParams(): { windowId: string; target: AuxiliaryWindowTarget } | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const params = new URLSearchParams(window.location.search);
  const windowId = params.get('auxWindowId');
  const rawTarget = params.get('auxTarget');
  if (!windowId || !rawTarget) {
    return null;
  }
  try {
    const target = JSON.parse(rawTarget) as AuxiliaryWindowTarget;
    if (target && (target.kind === 'file' || target.kind === 'doc' || target.kind === 'scope')) {
      return { windowId, target };
    }
  } catch {
    return null;
  }
  return null;
}

export function App() {
  const bridge = useMemo(() => resolveWorkspaceBridge(), []);
  const auxParams = useMemo(() => parseAuxiliaryParams(), []);

  if (auxParams) {
    return (
      <AuxiliaryWindowView
        bridge={bridge}
        windowId={auxParams.windowId}
        target={auxParams.target}
      />
    );
  }
  return <WorkbenchShell bridge={bridge} initialScreen="home" />;
}
