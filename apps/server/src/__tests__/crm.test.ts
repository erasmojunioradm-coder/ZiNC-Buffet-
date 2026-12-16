import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildServer } from '../app.js';
import { initializeDatabase } from '../database.js';
import { ensureDataPaths, type DataPaths } from '../paths.js';

function extractSessionCookie(headers: Record<string, string | string[] | undefined>): string {
  const raw = headers['set-cookie'];
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const found = list.find((item) => item.startsWith('zinc_session='));
  if (!found) {
    throw new Error('Cookie zinc_session não foi enviado na resposta.');
  }
  return found.split(';')[0]!;
}

describe('Etapa 15 — CRM e Atendimentos (Funil, Degustação, Disponibilidade e Conversão)', () => {
  let tempDir: string;
  let dataPaths: DataPaths;
  let prisma: PrismaClient;
  let app: FastifyInstance;

  let ownerCookie = '';
  let commercialCookie = '';
  let stockCookie = '';
  let leadId = '';
  let lostLeadId = '';

  beforeAll(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zinc-etapa15-test-'));
    dataPaths = ensureDataPaths(tempDir);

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

    const setupRes = await app.inject({
      method: 'POST',
      url: '/api/v1/setup/initial',
      payload: {
        owner: {
          name: 'Dono ZiNC 15',
          cpf: '52998224725',
          email: 'dono15@zincbuffet.local',
          password: 'SenhaForte123',
        },
        company: {
          tradeName: 'ZiNC Buffet',
          legalName: 'ZiNC Buffet Eventos Ltda',
          cnpj: '11222333000181',
          legalResponsibleName: 'Dono ZiNC 15',
          legalResponsibleCpf: '52998224725',
        },
      },
    });
    expect(setupRes.statusCode).toBe(201);
    ownerCookie = extractSessionCookie(setupRes.headers);

    const rolesRes = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/roles',
      headers: { cookie: ownerCookie },
    });
    const roles = rolesRes.json() as Array<{ id: string; slug: string }>;
    const commercialRole = roles.find((r) => r.slug === 'comercial');
    const stockRole = roles.find((r) => r.slug === 'estoquista');
    expect(commercialRole).toBeTruthy();
    expect(stockRole).toBeTruthy();

    await app.inject({
      method: 'POST',
      url: '/api/v1/admin/users',
      headers: { cookie: ownerCookie },
      payload: {
        name: 'Consultora Comercial 15',
        email: 'comercial15@zincbuffet.local',
        password: 'SenhaForte123',
        roleId: commercialRole!.id,
        active: true,
        mustChangePassword: false,
      },
    });

    await app.inject({
      method: 'POST',
      url: '/api/v1/admin/users',
      headers: { cookie: ownerCookie },
      payload: {
        name: 'Estoquista 15',
        email: 'estoque15@zincbuffet.local',
        password: 'SenhaForte123',
        roleId: stockRole!.id,
        active: true,
        mustChangePassword: false,
      },
    });

    const commLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'comercial15@zincbuffet.local', password: 'SenhaForte123' },
    });
    expect(commLogin.statusCode).toBe(200);
    commercialCookie = extractSessionCookie(commLogin.headers);

    const stockLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'estoque15@zincbuffet.local', password: 'SenhaForte123' },
    });
    expect(stockLogin.statusCode).toBe(200);
    stockCookie = extractSessionCookie(stockLogin.headers);
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('executa o fluxo comercial completo: lead CRM, interação, degustação e conversão atômica em Cliente + Proposta + Agenda', async () => {
    // 1. Bloqueia acesso de perfil sem permissão CRM
    const deniedOverview = await app.inject({
      method: 'GET',
      url: '/api/v1/crm/overview',
      headers: { cookie: stockCookie },
    });
    expect(deniedOverview.statusCode).toBe(403);

    // 2. Cria novo atendimento CRM com perfil Comercial
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/crm/leads',
      headers: { cookie: commercialCookie },
      payload: {
        title: 'Casamento Helena e Rafael',
        contactName: 'Helena Costa',
        whatsapp: '(11) 99123-4567',
        email: 'helena@exemplo.local',
        origin: 'Instagram',
        eventType: 'Casamento',
        preferredDate: '2027-08-21',
        preferredStartTime: '19:00',
        preferredEndTime: '23:30',
        adultsCount: 120,
        childrenCount: 10,
        estimatedBudgetCents: 2_600_000,
        temperature: 'quente',
        venueMode: 'salao_proprio',
        venueName: 'Salão Principal ZiNC Buffet',
      },
    });
    expect(createRes.statusCode).toBe(201);
    const createdLead = createRes.json() as { id: string; code: string; stage: string };
    expect(createdLead.code).toBe('CRM-0001');
    leadId = createdLead.id;

    // 3. Registra interação e valida qualificação automática
    const intRes = await app.inject({
      method: 'POST',
      url: `/api/v1/crm/leads/${leadId}/interactions`,
      headers: { cookie: commercialCookie },
      payload: {
        interactionType: 'whatsapp',
        subject: 'Primeiro envio de cardápio',
        summary: 'Cliente gostou do jantar completo e pediu agenda de degustação.',
        nextFollowUpDate: '2027-07-01',
        nextFollowUpNote: 'Confirmar presença na degustação.',
      },
    });
    expect(intRes.statusCode).toBe(201);

    // 4. Agenda degustação
    const tastingRes = await app.inject({
      method: 'POST',
      url: `/api/v1/crm/leads/${leadId}/tasting`,
      headers: { cookie: commercialCookie },
      payload: {
        tastingDate: '2027-07-05',
        tastingTime: '18:30',
        tastingLocation: 'Salão Principal ZiNC Buffet',
        tastingGuestsCount: 4,
        tastingMenuNotes: 'Medalhão ao molho madeira, risoto de parmesão e mesa de frios.',
        tastingStatus: 'agendada',
      },
    });
    expect(tastingRes.statusCode).toBe(200);
    expect((tastingRes.json() as { stage: string }).stage).toBe('degustacao_agendada');

    // 5. Detalhe mostra disponibilidade livre para 2027-08-21
    const detailRes = await app.inject({
      method: 'GET',
      url: `/api/v1/crm/leads/${leadId}`,
      headers: { cookie: commercialCookie },
    });
    expect(detailRes.statusCode).toBe(200);
    const detailJson = detailRes.json() as {
      dateAvailability: { checked: boolean; hasBlockingConflict: boolean };
      item: { interactions: Array<{ subject: string }> };
    };
    expect(detailJson.dateAvailability.checked).toBe(true);
    expect(detailJson.dateAvailability.hasBlockingConflict).toBe(false);
    expect(detailJson.item.interactions.length).toBeGreaterThanOrEqual(3);

    // 6. Converte em Cliente + Proposta + Pré-reserva na Agenda
    const convRes = await app.inject({
      method: 'POST',
      url: `/api/v1/crm/leads/${leadId}/convert`,
      headers: { cookie: commercialCookie },
      payload: {
        mode: 'client_and_proposal',
        createAgendaEvent: true,
        eventDate: '2027-08-21',
        startTime: '19:00',
        endTime: '23:30',
        eventStatus: 'pre_reserva',
        proposalTitle: 'Orçamento Casamento Helena e Rafael',
      },
    });
    expect(convRes.statusCode).toBe(201);
    const convJson = convRes.json() as {
      clientCreated: boolean;
      convertedEventCode: string;
      convertedProposalCode: string;
      lead: { stage: string };
    };
    expect(convJson.clientCreated).toBe(true);
    expect(convJson.convertedEventCode).toBe('EVT-0001');
    expect(convJson.convertedProposalCode).toBe('PROP-0001');
    expect(convJson.lead.stage).toBe('proposta_enviada');
  });

  it('exige motivo ao encerrar como perdido, bloqueia exclusão sem crm:delete e exporta CSV', async () => {
    const createLost = await app.inject({
      method: 'POST',
      url: '/api/v1/crm/leads',
      headers: { cookie: commercialCookie },
      payload: {
        title: 'Confraternização Empresa Alpha',
        contactName: 'Marcos Silva',
        phone: '(11) 97777-6666',
        origin: 'Google',
        eventType: 'Evento Corporativo',
        adultsCount: 60,
        childrenCount: 0,
        estimatedBudgetCents: 900_000,
        temperature: 'frio',
      },
    });
    expect(createLost.statusCode).toBe(201);
    lostLeadId = (createLost.json() as { id: string }).id;

    // Sem lossReason deve retornar 400
    const badLoss = await app.inject({
      method: 'PATCH',
      url: `/api/v1/crm/leads/${lostLeadId}/stage`,
      headers: { cookie: commercialCookie },
      payload: { stage: 'perdido' },
    });
    expect(badLoss.statusCode).toBe(400);

    // Com lossReason deve mover para perdido
    const goodLoss = await app.inject({
      method: 'PATCH',
      url: `/api/v1/crm/leads/${lostLeadId}/stage`,
      headers: { cookie: commercialCookie },
      payload: { stage: 'perdido', lossReason: 'Data indisponível' },
    });
    expect(goodLoss.statusCode).toBe(200);

    // Comercial padrão não possui crm:export -> 403; Dono exporta CSV -> 200
    const deniedCsv = await app.inject({
      method: 'GET',
      url: '/api/v1/crm/export/csv',
      headers: { cookie: commercialCookie },
    });
    expect(deniedCsv.statusCode).toBe(403);

    const csvRes = await app.inject({
      method: 'GET',
      url: '/api/v1/crm/export/csv',
      headers: { cookie: ownerCookie },
    });
    expect(csvRes.statusCode).toBe(200);
    expect(csvRes.body).toContain('CRM-0001');
    expect(csvRes.body).toContain('Casamento Helena e Rafael');

    // Comercial padrão não possui crm:delete -> 403
    const deniedDelete = await app.inject({
      method: 'DELETE',
      url: `/api/v1/crm/leads/${lostLeadId}`,
      headers: { cookie: commercialCookie },
    });
    expect(deniedDelete.statusCode).toBe(403);

    // Dono possui crm:delete -> 200
    const ownerDelete = await app.inject({
      method: 'DELETE',
      url: `/api/v1/crm/leads/${lostLeadId}`,
      headers: { cookie: ownerCookie },
    });
    expect(ownerDelete.statusCode).toBe(200);
  });
});
