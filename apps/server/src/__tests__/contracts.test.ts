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

describe('Etapa 10 — Contratos de Eventos, Modelos, Assinatura SHA-256, Aditivos e PDF', () => {
  let tempDir: string;
  let dataPaths: DataPaths;
  let prisma: PrismaClient;
  let app: FastifyInstance;
  let ownerCookie = '';
  let restrictedCookie = '';

  let clientId = '';
  let buffetEventId = '';
  let clientEventRecordId = '';
  let customTemplateId = '';
  let contractId = '';
  let draftAddendumId = '';

  beforeAll(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zinc-etapa10-test-'));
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
          name: 'Dono ZiNC 10',
          cpf: '52998224725',
          email: 'dono10@zincbuffet.local',
          password: 'SenhaForte123',
        },
        company: {
          tradeName: 'ZiNC Buffet',
          legalName: 'ZiNC Buffet Eventos Ltda',
          cnpj: '11222333000181',
          legalResponsibleName: 'Dono ZiNC 10',
          legalResponsibleCpf: '52998224725',
        },
      },
    });
    expect(setupRes.statusCode).toBe(201);
    ownerCookie = extractSessionCookie(setupRes.headers);

    // Cria perfil/usuário comercial restrito com contracts:view/create/edit mas SEM contracts:approve
    const roleRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/roles',
      headers: { cookie: ownerCookie },
      payload: {
        name: 'Assistente Contratos Sem Aprovação',
        description: 'Pode emitir e editar rascunhos, mas não aprovar aditivos.',
        isAdmin: false,
        permissions: ['contracts:view', 'contracts:create', 'contracts:edit', 'contracts:export'],
      },
    });
    expect(roleRes.statusCode).toBe(201);
    const restrictedRoleId = roleRes.json().id;

    const userRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/users',
      headers: { cookie: ownerCookie },
      payload: {
        name: 'Assistente Contrato',
        email: 'assistente10@zincbuffet.local',
        password: 'SenhaForte123',
        roleId: restrictedRoleId,
        active: true,
        mustChangePassword: false,
      },
    });
    expect(userRes.statusCode).toBe(201);

    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: {
        email: 'assistente10@zincbuffet.local',
        password: 'SenhaForte123',
      },
    });
    expect(loginRes.statusCode).toBe(200);
    restrictedCookie = extractSessionCookie(loginRes.headers);

    // Cria cliente e evento na agenda
    const clientRes = await app.inject({
      method: 'POST',
      url: '/api/v1/clients',
      headers: { cookie: ownerCookie },
      payload: {
        personType: 'PF',
        fullName: 'Helena Campos Monteiro',
        document: '52998224725',
        email: 'helena@example.local',
        origin: 'Indicação',
        phones: [{ label: 'WhatsApp', number: '(11) 97777-2222', isWhatsapp: true, isPrimary: true }],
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
    const ownVenueId = venuesRes.json().items[0].id;

    const evtRes = await app.inject({
      method: 'POST',
      url: '/api/v1/events',
      headers: { cookie: ownerCookie },
      payload: {
        title: 'Casamento Helena & Rafael',
        eventType: 'Casamento',
        status: 'confirmado',
        clientId,
        venueId: ownVenueId,
        venueMode: 'salao_proprio',
        venueName: 'Salão Principal ZiNC Buffet',
        eventDate: '2026-12-28',
        startTime: '19:30',
        endTime: '23:59',
        adultsCount: 120,
        childrenCount: 15,
        contractedAmountCents: 2_200_000,
      },
    });
    expect(evtRes.statusCode).toBe(201);
    buffetEventId = evtRes.json().item.id;
    clientEventRecordId = evtRes.json().item.clientEventRecordId;
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('semeia os 3 modelos padrão de contrato e permite cadastrar modelo personalizado', async () => {
    const listRes = await app.inject({
      method: 'GET',
      url: '/api/v1/contracts/templates',
      headers: { cookie: ownerCookie },
    });
    expect(listRes.statusCode).toBe(200);
    const templates = listRes.json().items as Array<{ code: string; isDefault: boolean }>;
    expect(templates.length).toBeGreaterThanOrEqual(3);
    expect(templates.some((t) => t.code === 'MOD-PADRAO' && t.isDefault)).toBe(true);
    expect(templates.some((t) => t.code === 'MOD-CASAMENTO')).toBe(true);
    expect(templates.some((t) => t.code === 'MOD-CORP')).toBe(true);

    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/contracts/templates',
      headers: { cookie: ownerCookie },
      payload: {
        name: 'Modelo Formatura ZiNC',
        eventProfile: 'Formatura',
        description: 'Cláusulas com open bar não alcoólico e pista estendida.',
        bodyText:
          'CONTRATO {{CONTRATO_CODIGO}} - {{EMPRESA_NOME}} para {{CLIENTE_NOME}} em {{EVENTO_DATA}} no valor de {{VALOR_TOTAL}}.',
        isDefault: false,
        active: true,
      },
    });
    expect(createRes.statusCode).toBe(201);
    customTemplateId = createRes.json().item.id;
    expect(createRes.json().item.code).toMatch(/^MOD-/);
  });

  it('emite contrato vinculado ao evento, atualiza contador lateral, gera v1 e envia/assina com selo SHA-256', async () => {
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/contracts',
      headers: { cookie: ownerCookie },
      payload: {
        title: 'Contrato Casamento Helena & Rafael',
        status: 'rascunho',
        clientId,
        buffetEventId,
        templateId: customTemplateId,
        contractDate: '2026-12-15',
        eventDate: '2026-12-28',
        startTime: '19:30',
        endTime: '23:59',
        venueName: 'Salão Principal ZiNC Buffet',
        adultsCount: 120,
        childrenCount: 15,
        baseAmountCents: 2_500_000,
        discountCents: 100_000,
        paymentTerms: '30% na assinatura e saldo até 10 dias antes da festa.',
        bodyText:
          'CONTRATO DE BUFFET\nContratante: Helena Campos Monteiro\nEvento: Casamento Helena & Rafael em 28/12/2026.\nValor ajustado: R$ 24.000,00.',
      },
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json().item;
    contractId = created.id;
    expect(created.code).toBe('CONT-0001');
    expect(created.version).toBe(1);
    expect(created.finalAmountCents).toBe(2_400_000);
    expect(created.guestCount).toBe(135);

    // Contador lateral deve acusar contrato pendente (rascunho)
    const badgesPendingRes = await app.inject({
      method: 'GET',
      url: '/api/v1/events/summary-badges',
      headers: { cookie: ownerCookie },
    });
    expect(badgesPendingRes.statusCode).toBe(200);
    expect(badgesPendingRes.json().pendingContracts).toBe(1);

    // Verifica sincronização automática com BuffetEvent e ClientEventRecord
    const syncedEvent = await prisma.buffetEvent.findUnique({ where: { id: buffetEventId } });
    expect(syncedEvent?.contractedAmountCents).toBe(2_400_000);
    const syncedClientEvent = await prisma.clientEventRecord.findUnique({
      where: { id: clientEventRecordId },
    });
    expect(syncedClientEvent?.contractCode).toBe('CONT-0001');

    // Detalhe do evento também deve listar o contrato vinculado
    const eventDetailRes = await app.inject({
      method: 'GET',
      url: `/api/v1/events/${buffetEventId}`,
      headers: { cookie: ownerCookie },
    });
    expect(eventDetailRes.statusCode).toBe(200);
    expect(eventDetailRes.json().linkedContracts.length).toBe(1);

    // Envia para assinatura
    const sendRes = await app.inject({
      method: 'POST',
      url: `/api/v1/contracts/${contractId}/send`,
      headers: { cookie: ownerCookie },
    });
    expect(sendRes.statusCode).toBe(200);
    expect(sendRes.json().item.status).toBe('aguardando_assinatura');

    // Assina digitalmente com rubrica PNG
    const signRes = await app.inject({
      method: 'POST',
      url: `/api/v1/contracts/${contractId}/sign`,
      headers: { cookie: ownerCookie },
      payload: {
        signerName: 'Helena Campos Monteiro',
        signerDocument: '52998224725',
        signerEmail: 'helena@example.local',
        signatureMode: 'assinatura_eletronica_interna',
        signatureDataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        notes: 'Assinado na recepção do ZiNC Buffet.',
      },
    });
    expect(signRes.statusCode).toBe(200);
    const signed = signRes.json().item;
    expect(signed.status).toBe('assinado');
    expect(signed.version).toBe(2);
    expect(signed.signatureHash).toMatch(/^[a-f0-9]{64}$/);

    // Após assinado, contador de contratos pendentes cai para 0
    const badgesAfterSignRes = await app.inject({
      method: 'GET',
      url: '/api/v1/events/summary-badges',
      headers: { cookie: ownerCookie },
    });
    expect(badgesAfterSignRes.json().pendingContracts).toBe(0);
  });

  it('exige permissão contracts:approve para editar contrato assinado ou aprovar aditivo e recalcula totais no v3', async () => {
    // Usuário sem contracts:approve não pode alterar minuta já assinada
    const forbiddenEdit = await app.inject({
      method: 'PUT',
      url: `/api/v1/contracts/${contractId}`,
      headers: { cookie: restrictedCookie },
      payload: {
        title: 'Tentativa sem alçada',
        clientId,
        buffetEventId,
        contractDate: '2026-12-15',
        eventDate: '2026-12-28',
        adultsCount: 120,
        childrenCount: 15,
        baseAmountCents: 2_500_000,
        discountCents: 100_000,
        bodyText: 'Cláusula alterada sem autorização gerencial em contrato assinado.',
      },
    });
    expect(forbiddenEdit.statusCode).toBe(403);

    // Usuário sem contracts:approve não pode aprovar aditivo imediatamente
    const forbiddenImmediateAdd = await app.inject({
      method: 'POST',
      url: `/api/v1/contracts/${contractId}/addendums`,
      headers: { cookie: restrictedCookie },
      payload: {
        addendumType: 'acrescimo_convidados',
        title: 'Inclusão de 15 convidados extras e ilha de massas',
        description: 'Mesa extra solicitada pelos noivos.',
        guestDelta: 15,
        amountDeltaCents: 350_000,
        effectiveDate: '2026-12-18',
        approveImmediately: true,
      },
    });
    expect(forbiddenImmediateAdd.statusCode).toBe(403);

    // Usuário sem contracts:approve pode registrar aditivo em rascunho (aguardando aprovação gerencial)
    const addDraftRes = await app.inject({
      method: 'POST',
      url: `/api/v1/contracts/${contractId}/addendums`,
      headers: { cookie: restrictedCookie },
      payload: {
        addendumType: 'acrescimo_convidados',
        title: 'Inclusão de 15 convidados extras e ilha de massas',
        description: 'Mesa extra solicitada pelos noivos.',
        guestDelta: 15,
        amountDeltaCents: 350_000,
        effectiveDate: '2026-12-18',
        approveImmediately: false,
      },
    });
    expect(addDraftRes.statusCode).toBe(201);
    draftAddendumId = addDraftRes.json().item.id;
    expect(addDraftRes.json().item.code).toBe('ADT-01');
    expect(addDraftRes.json().item.status).toBe('rascunho');

    // Usuário restrito não pode aprovar o aditivo
    const forbiddenApprove = await app.inject({
      method: 'POST',
      url: `/api/v1/contracts/${contractId}/addendums/${draftAddendumId}/approve`,
      headers: { cookie: restrictedCookie },
    });
    expect(forbiddenApprove.statusCode).toBe(403);

    // Dono aprova o aditivo -> incrementa valor, convidados, versão (v3) e atualiza evento
    const approveRes = await app.inject({
      method: 'POST',
      url: `/api/v1/contracts/${contractId}/addendums/${draftAddendumId}/approve`,
      headers: { cookie: ownerCookie },
    });
    expect(approveRes.statusCode).toBe(200);
    expect(approveRes.json().item.status).toBe('aprovado');
    expect(approveRes.json().contract.version).toBe(3);
    expect(approveRes.json().contract.addendumsTotalCents).toBe(350_000);
    expect(approveRes.json().contract.finalAmountCents).toBe(2_750_000);
    expect(approveRes.json().contract.guestCount).toBe(150);

    const syncedEvent = await prisma.buffetEvent.findUnique({ where: { id: buffetEventId } });
    expect(syncedEvent?.contractedAmountCents).toBe(2_750_000);
    expect(syncedEvent?.guestCount).toBe(150);

    const detailRes = await app.inject({
      method: 'GET',
      url: `/api/v1/contracts/${contractId}`,
      headers: { cookie: ownerCookie },
    });
    expect(detailRes.statusCode).toBe(200);
    expect(detailRes.json().item.versions.length).toBeGreaterThanOrEqual(3);
    expect(detailRes.json().item.addendums.length).toBe(1);
  });

  it('gera PDF offline válido (%PDF-1.4), arquiva na tabela Attachment e processa distrato/exclusão lógica', async () => {
    const pdfRes = await app.inject({
      method: 'GET',
      url: `/api/v1/contracts/${contractId}/pdf?download=1`,
      headers: { cookie: ownerCookie },
    });
    expect(pdfRes.statusCode).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(pdfRes.headers['content-disposition']).toContain('CONT-0001-v3.pdf');
    const pdfText = pdfRes.rawPayload.toString('latin1');
    expect(pdfText.startsWith('%PDF-1.4')).toBe(true);
    expect(pdfText.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(pdfText).toContain('CONT-0001');

    const archiveRes = await app.inject({
      method: 'POST',
      url: `/api/v1/contracts/${contractId}/archive-pdf`,
      headers: { cookie: ownerCookie },
    });
    expect(archiveRes.statusCode).toBe(201);
    const archived = archiveRes.json();
    expect(archived.entityType).toBe('Contract');
    expect(archived.entityId).toBe(contractId);
    expect(archived.mimeType).toBe('application/pdf');

    // Verifica que o anexo aparece no endpoint genérico de anexos
    const attachmentsRes = await app.inject({
      method: 'GET',
      url: `/api/v1/attachments?entityType=Contract&entityId=${contractId}`,
      headers: { cookie: ownerCookie },
    });
    expect(attachmentsRes.statusCode).toBe(200);
    expect(attachmentsRes.json().length).toBe(1);

    // Distrato do contrato
    const cancelRes = await app.inject({
      method: 'POST',
      url: `/api/v1/contracts/${contractId}/cancel`,
      headers: { cookie: ownerCookie },
      payload: {
        reason: 'Solicitação de cancelamento formalizada pelo contratante.',
      },
    });
    expect(cancelRes.statusCode).toBe(200);
    expect(cancelRes.json().item.status).toBe('distratado');
    expect(cancelRes.json().item.version).toBe(4);

    // Exclusão lógica
    const delRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/contracts/${contractId}`,
      headers: { cookie: ownerCookie },
    });
    expect(delRes.statusCode).toBe(200);
    expect(delRes.json().deleted).toBe(true);

    const overviewAfterDel = await app.inject({
      method: 'GET',
      url: '/api/v1/contracts/overview',
      headers: { cookie: ownerCookie },
    });
    expect(overviewAfterDel.statusCode).toBe(200);
    expect(overviewAfterDel.json().contracts).toHaveLength(0);
  });
});
