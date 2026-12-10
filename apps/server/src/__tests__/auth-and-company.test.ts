import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildServer } from '../app.js';
import { initializeDatabase } from '../database.js';
import { ensureDataPaths } from '../paths.js';

function extractSessionCookie(headers: Record<string, string | string[] | undefined>): string {
  const raw = headers['set-cookie'];
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const found = list.find((item) => item.startsWith('zinc_session='));
  if (!found) {
    throw new Error('Cookie zinc_session não foi enviado na resposta.');
  }
  return found.split(';')[0]!;
}

describe('Etapa 3 — Empresa única, Login Argon2, Recuperação de Senha, Perfis e Auditoria', () => {
  let tempDir: string;
  let prisma: PrismaClient;
  let app: FastifyInstance;
  let ownerCookie = '';
  let comercialUserId = '';
  let comercialCookie = '';

  beforeAll(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zinc-etapa3-test-'));
    const dataPaths = ensureDataPaths(tempDir);

    prisma = new PrismaClient({
      datasources: { db: { url: dataPaths.databaseUrl } },
    });

    const migrationsDir = path.resolve(process.cwd(), 'apps/server/prisma/migrations');
    const fallbackMigrations = path.resolve(process.cwd(), 'prisma/migrations');
    await initializeDatabase(
      prisma,
      fs.existsSync(migrationsDir) ? migrationsDir : fallbackMigrations,
    );

    app = await buildServer({ prisma, dataPaths, port: 4310 });
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('recusa CPF e CNPJ inválidos no assistente inicial', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/setup/initial',
      payload: {
        owner: {
          name: 'Dono Teste',
          cpf: '11111111111',
          email: 'dono@zincbuffet.local',
          password: 'SenhaForte123',
        },
        company: {
          tradeName: 'ZiNC Buffet',
          legalName: 'ZiNC Buffet Eventos Ltda',
          cnpj: '11111111111111',
          legalResponsibleName: 'Dono Teste',
          legalResponsibleCpf: '11111111111',
        },
      },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('VALIDATION_ERROR');
  });

  it('conclui cadastro único de empresa + Dono e bloqueia segundo cadastro (409)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/setup/initial',
      payload: {
        owner: {
          name: 'Carla Proprietária',
          cpf: '52998224725',
          email: 'carla@zincbuffet.local',
          phone: '11999990000',
          password: 'SenhaDono123!',
        },
        company: {
          tradeName: 'ZiNC Buffet',
          legalName: 'ZiNC Buffet Festas Ltda',
          cnpj: '11222333000181',
          taxRegime: 'Simples Nacional',
          legalResponsibleName: 'Carla Proprietária',
          legalResponsibleCpf: '52998224725',
          pixKeyType: 'cnpj',
          pixKey: '11222333000181',
        },
      },
    });

    expect(res.statusCode).toBe(201);
    ownerCookie = extractSessionCookie(res.headers);
    expect(ownerCookie).toContain('zinc_session=');

    const secondAttempt = await app.inject({
      method: 'POST',
      url: '/api/v1/setup/initial',
      payload: {
        owner: {
          name: 'Outro Dono',
          cpf: '52998224725',
          email: 'outro@zincbuffet.local',
          password: 'SenhaDono123!',
        },
        company: {
          tradeName: 'Outra Empresa',
          legalName: 'Outra Ltda',
          cnpj: '11222333000181',
          legalResponsibleName: 'Outro Dono',
          legalResponsibleCpf: '52998224725',
        },
      },
    });

    expect(secondAttempt.statusCode).toBe(409);
  });

  it('nega acesso sem sessão (401) e cadastra funcionário sem criar login automático', async () => {
    const unauth = await app.inject({ method: 'GET', url: '/api/v1/company' });
    expect(unauth.statusCode).toBe(401);

    const empRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/employees',
      headers: { cookie: ownerCookie },
      payload: {
        fullName: 'Marcos Consultor',
        cpf: '52998224725',
        email: 'marcos@zincbuffet.local',
        jobTitle: 'Consultor de Eventos',
      },
    });
    expect(empRes.statusCode).toBe(201);

    // Funcionário cadastrado não ganha conta automática
    const loginAttempt = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'marcos@zincbuffet.local', password: 'qualquer-senha' },
    });
    expect(loginAttempt.statusCode).toBe(401);
  });

  it('cria usuário Comercial e bloqueia no servidor acesso à área administrativa (403)', async () => {
    const rolesRes = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/roles',
      headers: { cookie: ownerCookie },
    });
    const roles = rolesRes.json() as Array<{ id: string; slug: string }>;
    const comercialRole = roles.find((r) => r.slug === 'comercial')!;

    const createUserRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/users',
      headers: { cookie: ownerCookie },
      payload: {
        name: 'Júlia Comercial',
        email: 'julia@zincbuffet.local',
        password: 'JuliaPassword123',
        roleId: comercialRole.id,
        mustChangePassword: false,
      },
    });
    expect(createUserRes.statusCode).toBe(201);
    comercialUserId = createUserRes.json().id;

    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'julia@zincbuffet.local', password: 'JuliaPassword123' },
    });
    expect(loginRes.statusCode).toBe(200);
    comercialCookie = extractSessionCookie(loginRes.headers);

    const forbiddenUsers = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/users',
      headers: { cookie: comercialCookie },
    });
    expect(forbiddenUsers.statusCode).toBe(403);
    expect(forbiddenUsers.json().error.code).toBe('FORBIDDEN');

    const forbiddenAudit = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/audit',
      headers: { cookie: comercialCookie },
    });
    expect(forbiddenAudit.statusCode).toBe(403);

    const forbiddenCompanyEdit = await app.inject({
      method: 'PUT',
      url: '/api/v1/company',
      headers: { cookie: comercialCookie },
      payload: {
        tradeName: 'Alterado sem permissão',
        legalName: 'ZiNC Buffet Festas Ltda',
        cnpj: '11222333000181',
        legalResponsibleName: 'Carla',
        legalResponsibleCpf: '52998224725',
      },
    });
    expect(forbiddenCompanyEdit.statusCode).toBe(403);
  });

  it('executa recuperação de senha com código de uso único e bloqueia reutilização do token', async () => {
    const resetIssue = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/users/${comercialUserId}/reset-password`,
      headers: { cookie: ownerCookie },
      payload: { mode: 'token' },
    });
    expect(resetIssue.statusCode).toBe(200);
    const { token } = resetIssue.json() as { token: string };
    expect(token).toBeTruthy();

    // Usa o token uma vez
    const completeReset = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/reset-password',
      payload: {
        email: 'julia@zincbuffet.local',
        token,
        newPassword: 'NovaSenhaSegura99',
      },
    });
    expect(completeReset.statusCode).toBe(200);

    // Tenta reutilizar o mesmo token (deve falhar)
    const reuseAttempt = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/reset-password',
      payload: {
        email: 'julia@zincbuffet.local',
        token,
        newPassword: 'OutraSenhaQualquer99',
      },
    });
    expect(reuseAttempt.statusCode).toBe(401);

    // Faz login com a nova senha
    const loginNewPass = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'julia@zincbuffet.local', password: 'NovaSenhaSegura99' },
    });
    expect(loginNewPass.statusCode).toBe(200);
  });

  it('registra trilha completa de auditoria das operações sensíveis', async () => {
    const auditRes = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/audit?limit=50',
      headers: { cookie: ownerCookie },
    });
    expect(auditRes.statusCode).toBe(200);
    const actions = (auditRes.json() as Array<{ action: string }>).map((a) => a.action);
    expect(actions).toContain('SETUP_COMPLETED');
    expect(actions).toContain('EMPLOYEE_CREATED');
    expect(actions).toContain('USER_CREATED');
    expect(actions).toContain('AUTH_ADMIN_RESET_ISSUED');
    expect(actions).toContain('AUTH_PASSWORD_RESET_COMPLETED');
    expect(actions).toContain('AUTH_LOGIN_SUCCESS');
  });
});
