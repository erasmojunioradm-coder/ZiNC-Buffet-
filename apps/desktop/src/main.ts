import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  type MenuItemConstructorOptions,
} from 'electron';
import { APP_INFO, sanitizeDiagnosticObject, sanitizeDiagnosticText } from '@zinc/shared';
import {
  loadDesktopConfig,
  normalizeServerUrl,
  resolveDesktopDataDir,
  saveDesktopConfig,
  type DesktopConfig,
} from './config-store.js';
import { allowWindowsFirewallPort } from './firewall.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let mainWindow: BrowserWindow | null = null;
let serverProcess: ChildProcess | null = null;
let activeServerUrl = `http://127.0.0.1:${APP_INFO.defaultPort}`;

function getDesktopLogPath(dataDir: string): string {
  const logsDir = path.join(dataDir, 'logs');
  fs.mkdirSync(logsDir, { recursive: true });
  return path.join(logsDir, 'zinc-desktop.log.jsonl');
}

function writeDesktopLog(
  level: 'info' | 'warn' | 'error',
  event: string,
  message: string,
  extra?: Record<string, unknown>,
): void {
  try {
    const dataDir = resolveDesktopDataDir();
    const logPath = getDesktopLogPath(dataDir);
    if (fs.existsSync(logPath) && fs.statSync(logPath).size > 2 * 1024 * 1024) {
      const backupPath = logPath.replace('.jsonl', '.1.jsonl');
      if (fs.existsSync(backupPath)) fs.unlinkSync(backupPath);
      fs.renameSync(logPath, backupPath);
    }
    const line = JSON.stringify(
      sanitizeDiagnosticObject({
        timestamp: new Date().toISOString(),
        level,
        event,
        message: sanitizeDiagnosticText(message),
        ...(extra ?? {}),
      }),
    );
    fs.appendFileSync(logPath, `${line}\n`, 'utf8');
  } catch {
    // Não interrompe execução do app desktop se log em disco falhar
  }
}

function readDesktopLogsTail(limit = 15): string[] {
  try {
    const dataDir = resolveDesktopDataDir();
    const logPath = getDesktopLogPath(dataDir);
    if (!fs.existsSync(logPath)) return [];
    const lines = fs
      .readFileSync(logPath, 'utf8')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    return lines.slice(-limit).map((l) => sanitizeDiagnosticText(l));
  } catch {
    return [];
  }
}

function resolveFirstRunHtmlPath(): string {
  const candidates = [
    path.resolve(__dirname, 'first-run.html'),
    path.resolve(__dirname, '../../../src/first-run.html'),
    path.resolve(app.getAppPath(), 'src/first-run.html'),
  ];
  return candidates.find((p) => fs.existsSync(p)) ?? candidates[0]!;
}

function resolvePreloadPath(): string {
  return path.resolve(__dirname, 'preload.js');
}

function resolveServerEntryPath(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'server/dist/apps/server/src/index.js');
  }
  return path.resolve(__dirname, '../../../../server/dist/apps/server/src/index.js');
}

function resolveWebDistPath(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'web/dist');
  }
  return path.resolve(__dirname, '../../../../web/dist');
}

async function fetchHealth(baseUrl: string): Promise<{
  ok: boolean;
  hasCompanyConfigured?: boolean;
  version?: string;
  message?: string;
}> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(`${baseUrl}/health`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      return { ok: false, message: `Servidor respondeu com HTTP ${res.status}.` };
    }
    const json = (await res.json()) as {
      status?: string;
      hasCompanyConfigured?: boolean;
      version?: string;
    };
    if (json.status !== 'ok') {
      return { ok: false, message: 'Resposta inesperada do servidor.' };
    }
    return {
      ok: true,
      hasCompanyConfigured: Boolean(json.hasCompanyConfigured),
      version: json.version,
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? `Não foi possível alcançar ${baseUrl}: ${err.message}`
          : `Não foi possível alcançar ${baseUrl}.`,
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function waitForLocalServer(port: number, retries = 30): Promise<boolean> {
  const url = `http://127.0.0.1:${port}`;
  for (let i = 0; i < retries; i += 1) {
    const health = await fetchHealth(url);
    if (health.ok) {
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, 350));
  }
  return false;
}

function stopEmbeddedServer(): void {
  if (serverProcess) {
    serverProcess.kill('SIGTERM');
    serverProcess = null;
  }
}

async function startEmbeddedServer(port: number, dataDir: string): Promise<string> {
  stopEmbeddedServer();

  const serverEntry = resolveServerEntryPath();
  if (!fs.existsSync(serverEntry)) {
    throw new Error(`Arquivo do servidor não encontrado em ${serverEntry}.`);
  }

  serverProcess = spawn(process.execPath, [serverEntry], {
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      ZINC_PORT: String(port),
      ZINC_DATA_DIR: dataDir,
      ZINC_WEB_DIST_DIR: resolveWebDistPath(),
      ZINC_SERVE_STATIC: 'true',
    },
    stdio: 'pipe',
  });

  serverProcess.stderr?.on('data', (chunk: Buffer) => {
    const msg = chunk.toString('utf8');
    console.error('[ZiNC Server]', msg);
    writeDesktopLog('error', 'embedded_server_stderr', msg);
  });

  const ready = await waitForLocalServer(port);
  if (!ready) {
    stopEmbeddedServer();
    writeDesktopLog('error', 'embedded_server_timeout', `Servidor não respondeu na porta ${port}.`);
    throw new Error(`O servidor embutido não respondeu na porta ${port}.`);
  }

  writeDesktopLog('info', 'embedded_server_ready', `Servidor embutido ativo na porta ${port}.`);
  return `http://127.0.0.1:${port}`;
}

async function promptWindowsFirewallIfNeeded(config: DesktopConfig, dataDir: string): Promise<void> {
  if (process.platform !== 'win32' || config.firewallPrompted || !mainWindow) {
    return;
  }

  const choice = await dialog.showMessageBox(mainWindow, {
    type: 'question',
    buttons: ['Permitir na rede local', 'Manter apenas neste computador'],
    defaultId: 0,
    cancelId: 1,
    title: 'Firewall do Windows — ZiNC Buffet',
    message: `Deseja liberar a porta ${config.port} no Firewall do Windows?`,
    detail:
      'Isso permite que outros computadores da ZiNC Buffet em modo CLIENTE acessem este Servidor pela rede local.',
  });

  saveDesktopConfig({ ...config, firewallPrompted: true }, dataDir);

  if (choice.response === 0) {
    const result = await allowWindowsFirewallPort(config.port);
    if (!result.success) {
      await dialog.showMessageBox(mainWindow, {
        type: 'warning',
        title: 'Aviso do Firewall',
        message: result.message,
      });
    }
  }
}

async function openMainInterface(serverUrl: string): Promise<void> {
  activeServerUrl = serverUrl;
  if (!mainWindow) {
    return;
  }

  const health = await fetchHealth(serverUrl);
  // Na ETAPA 3, quando hasCompanyConfigured === false, direciona ao Assistente de primeira configuração
  const targetUrl =
    health.ok && health.hasCompanyConfigured === false
      ? `${serverUrl}/#/?setup=pending`
      : `${serverUrl}/`;

  await mainWindow.loadURL(targetUrl);
}

async function openFirstRunScreen(): Promise<void> {
  stopEmbeddedServer();
  if (!mainWindow) {
    return;
  }
  await mainWindow.loadFile(resolveFirstRunHtmlPath());
}

function buildAppMenu(): void {
  const template: MenuItemConstructorOptions[] = [
    {
      label: 'ZiNC Buffet',
      submenu: [
        {
          label: 'Trocar modo (Servidor / Cliente)',
          click: () => {
            void openFirstRunScreen();
          },
        },
        { type: 'separator' },
        { role: 'quit', label: 'Sair' },
      ],
    },
    {
      label: 'Exibir',
      submenu: [
        { role: 'reload', label: 'Recarregar' },
        { role: 'toggleDevTools', label: 'Ferramentas de desenvolvedor' },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

async function bootDesktop(): Promise<void> {
  const dataDir = resolveDesktopDataDir();
  const config = loadDesktopConfig(dataDir);

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    title: APP_INFO.productName,
    webPreferences: {
      preload: resolvePreloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  buildAppMenu();

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    writeDesktopLog('error', 'render_process_gone', `Processo da janela encerrou: ${details.reason}`, {
      exitCode: details.exitCode,
    });
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    writeDesktopLog('error', 'did_fail_load', `${errorDescription} (${errorCode})`, {
      url: validatedURL,
    });
  });

  if (config.mode === 'server') {
    try {
      const serverUrl = await startEmbeddedServer(config.port, dataDir);
      await promptWindowsFirewallIfNeeded(config, dataDir);
      await openMainInterface(serverUrl);
    } catch (err) {
      writeDesktopLog(
        'error',
        'boot_server_failed',
        err instanceof Error ? err.message : 'Erro ao iniciar modo SERVIDOR.',
      );
      console.error('Erro ao iniciar modo SERVIDOR:', err);
      await openFirstRunScreen();
    }
    return;
  }

  if (config.mode === 'client') {
    try {
      const serverUrl = normalizeServerUrl(config.serverAddress);
      const health = await fetchHealth(serverUrl);
      if (health.ok) {
        await openMainInterface(serverUrl);
        return;
      }
    } catch {
      // abre seleção de modo
    }
    await openFirstRunScreen();
    return;
  }

  await openFirstRunScreen();
}

ipcMain.handle('desktop:get-config', () => {
  const dataDir = resolveDesktopDataDir();
  const config = loadDesktopConfig(dataDir);
  return {
    ...config,
    dataDir,
    platform: process.platform,
  };
});

ipcMain.handle('desktop:test-connection', async (_event, address: string) => {
  try {
    const url = normalizeServerUrl(address);
    const health = await fetchHealth(url);
    if (!health.ok) {
      return { ok: false, message: health.message ?? 'Servidor não respondeu.' };
    }
    return {
      ok: true,
      url,
      message: `Conexão confirmada com ZiNC Buffet v${health.version ?? APP_INFO.version}.`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Endereço inválido.',
    };
  }
});

ipcMain.handle('desktop:select-server', async (_event, portInput: number) => {
  const dataDir = resolveDesktopDataDir();
  const port =
    Number.isInteger(portInput) && portInput >= 1 && portInput <= 65535
      ? portInput
      : APP_INFO.defaultPort;
  const previous = loadDesktopConfig(dataDir);
  const nextConfig: DesktopConfig = {
    ...previous,
    mode: 'server',
    port,
    serverAddress: `127.0.0.1:${port}`,
  };
  saveDesktopConfig(nextConfig, dataDir);

  try {
    const serverUrl = await startEmbeddedServer(port, dataDir);
    await promptWindowsFirewallIfNeeded(nextConfig, dataDir);
    await openMainInterface(serverUrl);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Falha ao iniciar servidor local.',
    };
  }
});

ipcMain.handle('desktop:select-client', async (_event, address: string) => {
  try {
    const serverUrl = normalizeServerUrl(address);
    const health = await fetchHealth(serverUrl);
    if (!health.ok) {
      return { ok: false, message: health.message ?? 'Servidor inacessível.' };
    }
    const dataDir = resolveDesktopDataDir();
    const previous = loadDesktopConfig(dataDir);
    saveDesktopConfig(
      {
        ...previous,
        mode: 'client',
        serverAddress: serverUrl.replace(/^https?:\/\//, ''),
      },
      dataDir,
    );
    stopEmbeddedServer();
    await openMainInterface(serverUrl);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Falha ao conectar como cliente.',
    };
  }
});

ipcMain.handle('desktop:get-runtime-info', () => {
  const dataDir = resolveDesktopDataDir();
  const config = loadDesktopConfig(dataDir);
  return {
    isDesktop: true,
    mode: config.mode ?? 'server',
    serverUrl: activeServerUrl,
    dataDir: config.mode === 'server' ? dataDir : null,
    platform: process.platform,
  };
});

ipcMain.handle('desktop:switch-mode', async () => {
  await openFirstRunScreen();
});

ipcMain.handle('desktop:get-diagnostics-info', () => {
  const dataDir = resolveDesktopDataDir();
  const config = loadDesktopConfig(dataDir);
  return {
    os: `${os.platform()} ${os.release()} (${os.arch()})`,
    mode: config.mode === 'client' ? 'client' : 'server',
    desktopLogsTail: readDesktopLogsTail(15),
  };
});

process.on('uncaughtException', (err) => {
  writeDesktopLog('error', 'desktop_uncaught_exception', err.message, { stack: err.stack });
});

process.on('unhandledRejection', (reason) => {
  const msg = reason instanceof Error ? reason.message : String(reason);
  const stack = reason instanceof Error ? reason.stack : undefined;
  writeDesktopLog('error', 'desktop_unhandled_rejection', msg, { stack });
});

app.whenReady().then(() => {
  writeDesktopLog('info', 'desktop_ready', 'Aplicativo Desktop ZiNC Buffet iniciado.');
  void bootDesktop();
});

app.on('before-quit', () => {
  stopEmbeddedServer();
});

app.on('window-all-closed', () => {
  stopEmbeddedServer();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
