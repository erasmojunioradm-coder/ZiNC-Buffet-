import { contextBridge, ipcRenderer } from 'electron';

export interface FirstRunBridge {
  getConfig: () => Promise<{
    mode: 'server' | 'client' | null;
    port: number;
    serverAddress: string;
    dataDir: string;
    platform: string;
  }>;
  testConnection: (address: string) => Promise<{ ok: boolean; message: string; url?: string }>;
  selectServer: (port: number) => Promise<{ ok: boolean; message?: string }>;
  selectClient: (address: string) => Promise<{ ok: boolean; message?: string }>;
}

contextBridge.exposeInMainWorld('zincDesktop', {
  getRuntimeInfo: () => ipcRenderer.invoke('desktop:get-runtime-info'),
  switchMode: () => ipcRenderer.invoke('desktop:switch-mode'),
  getDiagnosticsInfo: () => ipcRenderer.invoke('desktop:get-diagnostics-info'),
});

contextBridge.exposeInMainWorld('zincFirstRun', {
  getConfig: () => ipcRenderer.invoke('desktop:get-config'),
  testConnection: (address: string) => ipcRenderer.invoke('desktop:test-connection', address),
  selectServer: (port: number) => ipcRenderer.invoke('desktop:select-server', port),
  selectClient: (address: string) => ipcRenderer.invoke('desktop:select-client', address),
} satisfies FirstRunBridge);
