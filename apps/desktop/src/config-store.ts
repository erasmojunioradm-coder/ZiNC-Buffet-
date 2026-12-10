import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { APP_INFO } from '@zinc/shared';

export type ExecutionMode = 'server' | 'client';

export interface DesktopConfig {
  mode: ExecutionMode | null;
  port: number;
  serverAddress: string;
  firewallPrompted: boolean;
  updatedAt: string;
}

export function resolveDesktopDataDir(
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
): string {
  if (env.ZINC_DATA_DIR && env.ZINC_DATA_DIR.trim().length > 0) {
    return path.resolve(env.ZINC_DATA_DIR.trim());
  }
  if (platform === 'win32') {
    const appData = env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    return path.join(appData, APP_INFO.dataFolderName);
  }
  if (platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', APP_INFO.dataFolderName);
  }
  const xdg = env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share');
  return path.join(xdg, APP_INFO.dataFolderName);
}

export function getConfigFilePath(dataDir: string = resolveDesktopDataDir()): string {
  return path.join(dataDir, 'desktop-config.json');
}

export function loadDesktopConfig(dataDir: string = resolveDesktopDataDir()): DesktopConfig {
  const filePath = getConfigFilePath(dataDir);
  if (!fs.existsSync(filePath)) {
    return {
      mode: null,
      port: APP_INFO.defaultPort,
      serverAddress: `127.0.0.1:${APP_INFO.defaultPort}`,
      firewallPrompted: false,
      updatedAt: new Date().toISOString(),
    };
  }

  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DesktopConfig>;
    return {
      mode: parsed.mode === 'server' || parsed.mode === 'client' ? parsed.mode : null,
      port:
        typeof parsed.port === 'number' && parsed.port >= 1 && parsed.port <= 65535
          ? parsed.port
          : APP_INFO.defaultPort,
      serverAddress:
        typeof parsed.serverAddress === 'string' && parsed.serverAddress.trim().length > 0
          ? parsed.serverAddress.trim()
          : `127.0.0.1:${APP_INFO.defaultPort}`,
      firewallPrompted: Boolean(parsed.firewallPrompted),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return {
      mode: null,
      port: APP_INFO.defaultPort,
      serverAddress: `127.0.0.1:${APP_INFO.defaultPort}`,
      firewallPrompted: false,
      updatedAt: new Date().toISOString(),
    };
  }
}

export function saveDesktopConfig(
  config: DesktopConfig,
  dataDir: string = resolveDesktopDataDir(),
): void {
  fs.mkdirSync(dataDir, { recursive: true });
  const filePath = getConfigFilePath(dataDir);
  fs.writeFileSync(
    filePath,
    JSON.stringify(
      {
        ...config,
        updatedAt: new Date().toISOString(),
      },
      null,
      2,
    ),
    'utf8',
  );
}

export function normalizeServerUrl(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('Informe o endereço do servidor (ex.: 192.168.1.50:4310).');
  }

  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
  let url: URL;
  try {
    url = new URL(withProtocol);
  } catch {
    throw new Error('Endereço inválido. Use o formato IP:porta (ex.: 192.168.1.50:4310).');
  }

  if (!url.port) {
    url.port = String(APP_INFO.defaultPort);
  }

  return `${url.protocol}//${url.hostname}:${url.port}`;
}
