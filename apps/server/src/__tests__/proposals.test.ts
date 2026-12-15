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

describe('Etapa 11 — Propostas e Orçamentos com PDF, Versões e Conversão em Contrato', () => {
  let tempDir: string;
  let dataPaths: DataPaths;
  let prisma: PrismaClient;
  let app: FastifyInstance;
  let ownerCookie = '';
  let commercialCookie = '';

  let clientId = '';
  let venueId = '';
  let packageId = '';
  let proposalId = '';
  let duplicatedProposalId = '';

  beforeAll(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zinc-etapa11-test-'));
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
          name: 'Dono ZiNC 11',
          cpf: '52998224725',
          email: 'dono11@zincbuffet.local',
          password: 'SenhaForte123',
        },
        company: {
          tradeName: 'ZiNC Buffet',
          legalName: 'ZiNC Buffet Eventos Ltda',
          cnpj: '11222333000181',
          legalResponsibleName: 'Dono ZiNC 11',
          legalResponsibleCpf: '52998224725',
        },
      },
    });
    expect(setupRes.statusCode).toBe(201);
    ownerCookie = extractSessionCookie(setupRes.headers);

    // Cria consultor comercial usando perfil padrão 'comercial' (sem proposals:approve)
    const rolesRes = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/roles',
      headers: { cookie: ownerCookie },
    });
    const commercialRole = (rolesRes.json() as Array<{ id: string; slug: string }>).find(
      (r) => r.slug === 'comercial',
    );
    expect(commercialRole).toBeTruthy();

    const userRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/users',
      headers: { cookie: ownerCookie },
      payload: {
        name: 'Vendedora ZiNC',
        email: 'comercial11@zincbuffet.local',
        password: 'SenhaForte123',
        roleId: commercialRole!.id,
        active: true,
        mustChangePassword: false,
      },
    });
    expect(userRes.statusCode).toBe(201);

    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: {
        email: 'comercial11@zincbuffet.local',
        password: 'SenhaForte123',
      },
    });
    expect(loginRes.statusCode).toBe(200);
    commercialCookie = extractSessionCookie(loginRes.headers);

    // Cliente, Salão e Pacote
    const clientRes = await app.inject({
      method: 'POST',
      url: '/api/v1/clients',
      headers: { cookie: ownerCookie },
      payload: {
        personType: 'PF',
        fullName: 'Beatriz Nogueira Tavares',
        document: '52998224725',
        email: 'beatriz@example.local',
        origin: 'Instagram',
        phones: [{ label: 'WhatsApp', number: '(11) 96666-3333', isWhatsapp: true, isPrimary: true }],
        addresses: [],
      },
    });
    expect(clientRes.statusCode).toBe(201);
    clientId = clientRes.json().id;

    const venuesRes = await app.inject({
      method: 'GET',
      url: '/api/v1/events/venues',
      headers: { cookie: ownerCookie },
    });
    venueId = venuesRes.json().items[0].id;

    const pkg = await prisma.buffetPackage.create({
      data: {
        companyId: 'singleton',
        code: 'PAC-0001',
        name: 'Buffet Ouro Completo',
        eventProfile: 'Casamento Clássico',
        serviceFormat: 'Almoço ou Jantar',
        basePricePerGuestCents: 19_000,
        childPriceCents: 9_500,
        estimatedCostPerGuestCents: 8_500,
        minGuests: 50,
      },
    });
    packageId = pkg.id;
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('cria orçamento com cálculo automático, bloqueia desconto >5% sem alçada e registra revisões v1 -> v2', async () => {
    // Comercial sem proposals:approve tenta dar 10% de desconto -> 403
    const forbiddenDiscountRes = await app.inject({
      method: 'POST',
      url: '/api/v1/proposals',
      headers: { cookie: commercialCookie },
      payload: {
        title: 'Casamento Beatriz & Lucas',
        clientId,
        packageId,
        venueId,
        eventType: 'Casamento',
        eventDate: '2027-04-17',
        adultsCount: 100,
        childrenCount: 20,
        issueDate: '2026-12-15',
        validUntilDate: '2026-12-25',
        discountPercentBps: 1000,
        items: [
          {
            itemType: 'pacote_buffet',
            billingBasis: 'adulto',
            referenceId: packageId,
            code: 'PAC-0001',
            name: 'Buffet Ouro — Adultos',
            quantity: 100,
            unitPriceCents: 19_000,
            unitCostCents: 8_500,
          },
        ],
      },
    });
    expect(forbiddenDiscountRes.statusCode).toBe(403);

    // Emite dentro da alçada (5% de desconto)
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/proposals',
      headers: { cookie: commercialCookie },
      payload: {
        title: 'Casamento Beatriz & Lucas',
        status: 'enviada',
        clientId,
        packageId,
        venueId,
        venueMode: 'salao_proprio',
        venueName: 'Salão Principal ZiNC Buffet',
        eventType: 'Casamento',
        eventDate: '2027-04-17',
        startTime: '19:30',
        endTime: '23:59',
        durationHours: 4.5,
        adultsCount: 100,
        childrenCount: 20,
        issueDate: '2026-12-15',
        validUntilDate: '2026-12-25',
        discountPercentBps: 500,
        items: [
          {
            itemType: 'pacote_buffet',
            billingBasis: 'adulto',
            referenceId: packageId,
            code: 'PAC-0001',
            name: 'Buffet Ouro — Adultos',
            quantity: 100,
            unitPriceCents: 19_000,
            unitCostCents: 8_500,
          },
          {
            itemType: 'pacote_buffet',
            billingBasis: 'crianca',
            referenceId: packageId,
            code: 'PAC-0001',
            name: 'Buffet Ouro — Crianças',
            quantity: 20,
            unitPriceCents: 9_500,
            unitCostCents: 4_250,
          },
          {
            itemType: 'servico_extra',
            billingBasis: 'fixo',
            name: 'Cabine de Fotos 4h',
            quantity: 1,
            unitPriceCents: 160_000,
            unitCostCents: 70_000,
          },
        ],
      },
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json().item;
    proposalId = created.id;
    expect(created.code).toBe('PROP-0001');
    expect(created.version).toBe(1);
    expect(created.guestCount).toBe(120);
    // Subtotal: 1.900.000 + 190.000 + 160.000 = 2.250.000; 5% = 112.500 -> Final = 2.137.500
    expect(created.subtotalCents).toBe(2_250_000);
    expect(created.totalDiscountCents).toBe(112_500);
    expect(created.finalAmountCents).toBe(2_137_500);

    // Dono aprova revisão para 120 adultos e desconto especial de 10% -> v2
    const updateRes = await app.inject({
      method: 'PUT',
      url: `/api/v1/proposals/${proposalId}`,
      headers: { cookie: ownerCookie },
      payload: {
        title: 'Casamento Beatriz & Lucas',
        status: 'aprovada',
        clientId,
        packageId,
        venueId,
        venueMode: 'salao_proprio',
        venueName: 'Salão Principal ZiNC Buffet',
        eventType: 'Casamento',
        eventDate: '2027-04-17',
        startTime: '19:30',
        endTime: '23:59',
        durationHours: 4.5,
        adultsCount: 120,
        childrenCount: 20,
        issueDate: '2026-12-15',
        validUntilDate: '2026-12-30',
        discountPercentBps: 1000,
        changeSummary: 'Ajuste para 120 adultos com desconto especial aprovado pelo Dono.',
        items: [
          {
            itemType: 'pacote_buffet',
            billingBasis: 'adulto',
            referenceId: packageId,
            code: 'PAC-0001',
            name: 'Buffet Ouro — Adultos',
            quantity: 120,
            unitPriceCents: 19_000,
            unitCostCents: 8_500,
          },
          {
            itemType: 'pacote_buffet',
            billingBasis: 'crianca',
            referenceId: packageId,
            code: 'PAC-0001',
            name: 'Buffet Ouro — Crianças',
            quantity: 20,
            unitPriceCents: 9_500,
            unitCostCents: 4_250,
          },
        ],
      },
    });
    expect(updateRes.statusCode).toBe(200);
    expect(updateRes.json().item.version).toBe(2);
    expect(updateRes.json().item.guestCount).toBe(140);
    // Subtotal: 2.280.000 + 190.000 = 2.470.000; 10% = 247.000 -> Final = 2.223.000
    expect(updateRes.json().item.finalAmountCents).toBe(2_223_000);
  });

  it('gera PDF offline válido, arquiva em Attachment e duplica cenário', async () => {
    const pdfRes = await app.inject({
      method: 'GET',
      url: `/api/v1/proposals/${proposalId}/pdf?download=1`,
      headers: { cookie: commercialCookie },
    });
    expect(pdfRes.statusCode).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(pdfRes.headers['content-disposition']).toContain('PROP-0001-v2.pdf');
    const pdfText = pdfRes.rawPayload.toString('latin1');
    expect(pdfText.startsWith('%PDF-1.4')).toBe(true);
    expect(pdfText.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(pdfText).toContain('PROP-0001');

    const archiveRes = await app.inject({
      method: 'POST',
      url: `/api/v1/proposals/${proposalId}/archive-pdf`,
      headers: { cookie: commercialCookie },
    });
    expect(archiveRes.statusCode).toBe(201);
    expect(archiveRes.json().entityType).toBe('Proposal');
    expect(archiveRes.json().mimeType).toBe('application/pdf');

    const dupRes = await app.inject({
      method: 'POST',
      url: `/api/v1/proposals/${proposalId}/duplicate`,
      headers: { cookie: commercialCookie },
      payload: {},
    });
    expect(dupRes.statusCode).toBe(201);
    duplicatedProposalId = dupRes.json().item.id;
    expect(dupRes.json().item.code).toBe('PROP-0002');
    expect(dupRes.json().item.status).toBe('rascunho');
  });

  it('converte proposta em Evento na Agenda + Contrato Jurídico, impede duplicidade e detecta conflito de salão', async () => {
    const convertRes = await app.inject({
      method: 'POST',
      url: `/api/v1/proposals/${proposalId}/convert`,
      headers: { cookie: commercialCookie },
      payload: {
        contractTitle: 'Contrato Oficial Casamento Beatriz & Lucas',
        contractStatus: 'aguardando_assinatura',
        createAgendaEvent: true,
        eventDate: '2027-04-17',
        startTime: '19:30',
        endTime: '23:59',
        venueId,
        venueMode: 'salao_proprio',
        venueName: 'Salão Principal ZiNC Buffet',
      },
    });
    expect(convertRes.statusCode).toBe(201);
    const converted = convertRes.json();
    expect(converted.proposal.status).toBe('convertida');
    expect(converted.contract.code).toBe('CONT-0001');
    expect(converted.contract.finalAmountCents).toBe(2_223_000);
    expect(converted.buffetEventId).toBeTruthy();

    // Tentar converter novamente a mesma proposta -> 409 CONFLICT
    const repeatConvertRes = await app.inject({
      method: 'POST',
      url: `/api/v1/proposals/${proposalId}/convert`,
      headers: { cookie: commercialCookie },
      payload: {
        contractTitle: 'Contrato Repetido',
        eventDate: '2027-04-17',
      },
    });
    expect(repeatConvertRes.statusCode).toBe(409);

    // Tentar converter a proposta duplicada para a MESMA data e salão -> 409 CONFLICT na Agenda!
    const conflictConvertRes = await app.inject({
      method: 'POST',
      url: `/api/v1/proposals/${duplicatedProposalId}/convert`,
      headers: { cookie: commercialCookie },
      payload: {
        contractTitle: 'Contrato Conflitante',
        createAgendaEvent: true,
        eventDate: '2027-04-17',
        startTime: '20:00',
        endTime: '23:30',
        venueId,
        venueMode: 'salao_proprio',
        venueName: 'Salão Principal ZiNC Buffet',
      },
    });
    expect(conflictConvertRes.statusCode).toBe(409);

    // Verifica KPIs no overview e exclusão lógica da cópia
    const overviewRes = await app.inject({
      method: 'GET',
      url: '/api/v1/proposals/overview',
      headers: { cookie: commercialCookie },
    });
    expect(overviewRes.statusCode).toBe(200);
    expect(overviewRes.json().kpis.convertedCount).toBe(1);

    const delRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/proposals/${duplicatedProposalId}`,
      headers: { cookie: ownerCookie },
    });
    expect(delRes.statusCode).toBe(200);
    expect(delRes.json().deleted).toBe(true);
  });
});
