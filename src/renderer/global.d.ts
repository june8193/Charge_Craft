import type { WorkspaceBridgeApi } from '../main/ipcContract';

declare global {
  interface Window {
    chargeCraftApi?: WorkspaceBridgeApi;
  }
}

export {};
