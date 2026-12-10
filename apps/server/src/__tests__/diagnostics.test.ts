import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildServer } from '../app.js';
import { initializeDatabase } from '../database.js';
import { ensureDataPaths } from '../paths.js';
import { RotatingJsonlLogger } from '../services/diagnostics-logger.js';

function extractSessionCookie(
  headers: Record<string, string | string[] | undefined>,
): string {
  const raw = headers['set-cookie'];
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const found = list.find((item) => item.startsWith('zinc_session='));
  if (!found) {
    throw new Error('Cookie zinc_session não foi enviado.');
  }
  return found.split(';')[0]!;
}

describe('Diagnóstico no Servidor (@zinc/server)', () => {
  let tempDir: string;
  let prisma: PrismaClient;
  let app: FastifyInstance;
  let ownerCookie = '';
  let nonDiagUserCookie = '';

  beforeAll(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zinc-diag-test-'));
    const dataPaths = ensureDataPaths(tempDir);
    process.env.DATABASE_URL = dataPaths.databaseUrl;
    prisma = new PrismaClient({ datasources: { db: { url: dataPaths.databaseUrl } } });
    await initializeDatabase(
      prisma,
      path.resolve(process.cwd(), 'apps/server/prisma/migrations'),
    );
    app = await buildServer({ prisma, dataPaths, port: 4318 });

    // Setup inicial (cria Dono)
    const setupRes = await app.inject({
      method: 'POST',
      url: '/api/v1/setup/initial',
      payload: {
        owner: {
          name: 'Dono Teste',
          cpf: '52998224725',
          email: 'dono-diag@zincbuffet.local',
          phone: '11988887777',
          password: 'Password123!',
        },
        company: {
          tradeName: 'ZiNC Buffet',
          legalName: 'ZiNC Buffet Eventos Ltda',
          cnpj: '11222333000181',
          legalResponsibleName: 'Dono Teste',
          legalResponsibleCpf: '52998224725',
        },
      },
    });
    expect(setupRes.statusCode).toBe(201);
    ownerCookie = extractSessionCookie(setupRes.headers);

    // Cria usuário comum (Chef / Cozinha — sem diagnostics:view)
    const rolesRes = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/roles',
      headers: { cookie: ownerCookie },
    });
    expect(rolesRes.statusCode).toBe(200);
    const roles = JSON.parse(rolesRes.body) as Array<{
      id: string;
      slug: string;
      isAdmin: boolean;
      permissions: string[];
    }>;
    const chefRole = roles.find(
      (r) => !r.isAdmin && !r.permissions.includes('diagnostics:view'),
    )!;
    expect(chefRole).toBeTruthy();

    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/users',
      headers: { cookie: ownerCookie },
      payload: {
        name: 'Chef Sem Diag',
        cpf: '',
        email: 'chef-diag@zincbuffet.local',
        phone: '',
        roleId: chefRole.id,
        password: 'ChefPassword123!',
        mustChangePassword: false,
        active: true,
        permissionOverrides: [],
      },
    });
    expect(createRes.statusCode).toBe(201);

    const chefLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: {
        email: 'chef-diag@zincbuffet.local',
        password: 'ChefPassword123!',
      },
    });
    expect(chefLogin.statusCode).toBe(200);
    nonDiagUserCookie = extractSessionCookie(chefLogin.headers);
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('inclui requestId em toda resposta e restringe /api/v1/diagnostics/errors/:id a diagnostics:view', async () => {
    const errRes = await app.inject({
      method: 'POST',
      url: '/api/v1/diagnostics/test-error',
      headers: { cookie: ownerCookie },
      payload: { action: 'teste-unitario' },
    });

    expect(errRes.statusCode).toBe(500);
    const headerReqId = errRes.headers['x-request-id'];
    expect(typeof headerReqId).toBe('string');

    const body = JSON.parse(errRes.body) as {
      error: { code: string; message: string; requestId: string };
    };
    expect(body.error.requestId).toBe(headerReqId);
    expect(body.error.code).toBe('INTERNAL_ERROR');

    // Usuário sem diagnostics:view recebe 403 e não obtém a pilha do servidor
    const forbiddenRes = await app.inject({
      method: 'GET',
      url: `/api/v1/diagnostics/errors/${body.error.requestId}`,
      headers: { cookie: nonDiagUserCookie },
    });
    expect(forbiddenRes.statusCode).toBe(403);

    // Dono (com diagnostics:view) obtém pilha e linhas do arquivo JSONL
    const allowedRes = await app.inject({
      method: 'GET',
      url: `/api/v1/diagnostics/errors/${body.error.requestId}`,
      headers: { cookie: ownerCookie },
    });
    expect(allowedRes.statusCode).toBe(200);
    const detail = JSON.parse(allowedRes.body) as {
      stackIncluded: boolean;
      errorRecord: { id: string; requestId: string } | null;
      recentLogLines: string[];
    };
    expect(detail.stackIncluded).toBe(true);
    expect(detail.errorRecord?.requestId).toBe(body.error.requestId);
    expect(detail.recentLogLines.length).toBeGreaterThan(0);

    // Marca erro como resolvido
    const resolveRes = await app.inject({
      method: 'POST',
      url: `/api/v1/diagnostics/errors/${detail.errorRecord!.id}/resolve`,
      headers: { cookie: ownerCookie },
      payload: { resolved: true },
    });
    expect(resolveRes.statusCode).toBe(200);
    expect(JSON.parse(resolveRes.body).resolved).toBe(true);
  });

  it('grava logs JSONL com rotação automática e sanitização', () => {
    const logsDir = path.join(tempDir, 'rotation-logs');
    const logger = new RotatingJsonlLogger(logsDir, {
      baseFilename: 'test-rot',
      maxFileBytes: 180,
      maxFiles: 3,
    });

    for (let i = 0; i < 6; i += 1) {
      logger.write({
        level: 'error',
        event: 'test_rotation',
        requestId: `req-rot-${i}`,
        message: `Falha com CPF 529.982.247-25 e email teste@zincbuffet.com.br numero ${i}`,
      });
    }

    expect(fs.existsSync(path.join(logsDir, 'test-rot.jsonl'))).toBe(true);
    expect(fs.existsSync(path.join(logsDir, 'test-rot.1.jsonl'))).toBe(true);

    const exported = logger.exportLogsText(50);
    expect(exported).not.toContain('529.982.247-25');
    expect(exported).not.toContain('teste@zincbuffet.com.br');
    expect(exported).toContain('***.***.***-**');
  });
});
