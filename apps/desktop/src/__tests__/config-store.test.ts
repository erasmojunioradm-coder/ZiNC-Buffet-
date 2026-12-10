import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  loadDesktopConfig,
  normalizeServerUrl,
  resolveDesktopDataDir,
  saveDesktopConfig,
} from '../config-store.js';

describe('Configuração de modo Servidor/Cliente (@zinc/desktop)', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('salva e carrega o modo escolhido permitindo troca posterior', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zinc-desktop-cfg-'));
    tempDirs.push(dir);

    const initial = loadDesktopConfig(dir);
    expect(initial.mode).toBeNull();
    expect(initial.port).toBe(4310);

    saveDesktopConfig(
      {
        mode: 'server',
        port: 4310,
        serverAddress: '127.0.0.1:4310',
        firewallPrompted: true,
        updatedAt: new Date().toISOString(),
      },
      dir,
    );

    expect(loadDesktopConfig(dir).mode).toBe('server');

    saveDesktopConfig(
      {
        mode: 'client',
        port: 4310,
        serverAddress: '192.168.1.50:4310',
        firewallPrompted: true,
        updatedAt: new Date().toISOString(),
      },
      dir,
    );

    const switched = loadDesktopConfig(dir);
    expect(switched.mode).toBe('client');
    expect(switched.serverAddress).toBe('192.168.1.50:4310');
  });

  it('normaliza endereço IP:porta do servidor para clientes', () => {
    expect(normalizeServerUrl('192.168.1.50')).toBe('http://192.168.1.50:4310');
    expect(normalizeServerUrl('192.168.1.50:4500')).toBe('http://192.168.1.50:4500');
    expect(() => normalizeServerUrl('')).toThrow();
  });

  it('usa pasta isolada ZINC-Buffet por sistema operacional', () => {
    expect(
      resolveDesktopDataDir('win32', { APPDATA: 'C:\\Users\\Operador\\AppData\\Roaming' }),
    ).toContain('ZINC-Buffet');
    expect(
      resolveDesktopDataDir('linux', { XDG_DATA_HOME: '/home/operador/.local/share' }),
    ).toBe('/home/operador/.local/share/ZINC-Buffet');
  });
});
