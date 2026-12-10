import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { APP_INFO } from '@zinc/shared';

export interface DataPaths {
  rootDir: string;
  dbDir: string;
  dbFilePath: string;
  databaseUrl: string;
  attachmentsDir: string;
  logsDir: string;
  backupsDir: string;
}

export function resolveDefaultUserDataDir(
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

  const xdgDataHome = env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share');
  return path.join(xdgDataHome, APP_INFO.dataFolderName);
}

export function ensureDataPaths(customRootDir?: string): DataPaths {
  const rootDir = customRootDir ? path.resolve(customRootDir) : resolveDefaultUserDataDir();
  const dbDir = path.join(rootDir, 'db');
  const attachmentsDir = path.join(rootDir, 'attachments');
  const logsDir = path.join(rootDir, 'logs');
  const backupsDir = path.join(rootDir, 'backups');

  for (const dir of [rootDir, dbDir, attachmentsDir, logsDir, backupsDir]) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const dbFilePath = path.join(dbDir, 'zinc-buffet.sqlite');
  const databaseUrl = `file:${dbFilePath}`;

  return {
    rootDir,
    dbDir,
    dbFilePath,
    databaseUrl,
    attachmentsDir,
    logsDir,
    backupsDir,
  };
}

export function resolveServerPort(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.ZINC_PORT || env.PORT;
  if (!raw) {
    return APP_INFO.defaultPort;
  }
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    return APP_INFO.defaultPort;
  }
  return parsed;
}
