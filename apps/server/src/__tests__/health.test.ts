import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { APP_INFO } from '@zinc/shared';
import { buildServer } from '../app.js';
import { initializeDatabase } from '../database.js';
import { ensureDataPaths, resolveDefaultUserDataDir, resolveServerPort } from '../paths.js';

describe('Servidor Fastify e SQLite WAL (@zinc/server)', () => {
  let tempDir: string;
  let prisma: PrismaClient;

  beforeAll(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zinc-buffet-test-'));
    const dataPaths = ensureDataPaths(tempDir);

    prisma = new PrismaClient({
      datasources: {
        db: { url: dataPaths.databaseUrl },
      },
    });

    const migrationsDir = path.resolve(process.cwd(), 'apps/server/prisma/migrations');
    const fallbackMigrations = path.resolve(process.cwd(), 'prisma/migrations');
    await initializeDatabase(
      prisma,
      fs.existsSync(migrationsDir) ? migrationsDir : fallbackMigrations,
    );
  });

  afterAll(async () => {
    await prisma.$disconnect();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('responde /health com versão, esquema e SQLite em modo WAL', async () => {
    const dataPaths = ensureDataPaths(tempDir);
    const app = await buildServer({ prisma, dataPaths, port: 4310 });

    const response = await app.inject({
      method: 'GET',
      url: '/health',
    });

    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.status).toBe('ok');
    expect(body.app).toBe(APP_INFO.name);
    expect(body.version).toBe(APP_INFO.version);
    expect(body.schemaVersion).toBe(APP_INFO.schemaVersion);
    expect(body.database.status).toBe('connected');
    expect(body.database.journalMode).toBe('wal');
    expect(body.hasCompanyConfigured).toBe(false);
    expect(body.isolation).toBe('single-company-only');

    await app.close();
  });

  it('resolve pasta de dados padrão para Windows, Linux e ZINC_DATA_DIR', () => {
    expect(
      resolveDefaultUserDataDir('win32', { APPDATA: 'C:\\Users\\ZiNC\\AppData\\Roaming' }),
    ).toContain('ZINC-Buffet');

    expect(
      resolveDefaultUserDataDir('linux', { XDG_DATA_HOME: '/home/zinc/.local/share' }),
    ).toBe('/home/zinc/.local/share/ZINC-Buffet');

    expect(resolveDefaultUserDataDir('linux', { ZINC_DATA_DIR: '/custom/zinc' })).toBe(
      path.resolve('/custom/zinc'),
    );
  });

  it('resolve porta padrão 4310 e aceita ZINC_PORT', () => {
    expect(resolveServerPort({})).toBe(4310);
    expect(resolveServerPort({ ZINC_PORT: '4500' })).toBe(4500);
  });
});
