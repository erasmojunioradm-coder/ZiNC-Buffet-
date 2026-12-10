export interface DesktopRuntimeInfo {
  isDesktop: boolean;
  mode: 'server' | 'client' | 'browser';
  serverUrl: string;
  dataDir: string | null;
  platform: string;
}

export interface DesktopDiagnosticsInfo {
  os: string;
  mode: 'server' | 'client';
  desktopLogsTail: string[];
}

export interface ZincDesktopBridge {
  getRuntimeInfo: () => Promise<DesktopRuntimeInfo>;
  switchMode: () => Promise<void>;
  getDiagnosticsInfo?: () => Promise<DesktopDiagnosticsInfo>;
}

declare global {
  interface Window {
    zincDesktop?: ZincDesktopBridge;
  }
}

export function resolveApiBaseUrl(runtimeServerUrl?: string): string {
  if (runtimeServerUrl && runtimeServerUrl.trim().length > 0) {
    return runtimeServerUrl.replace(/\/+$/, '');
  }
  return '';
}
