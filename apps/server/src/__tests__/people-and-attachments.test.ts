import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildServer } from '../app.js';
import { initializeDatabase } from '../database.js';
import { ensureDataPaths, type DataPaths } from '../paths.js';
import { resolveSafeAttachmentPath } from '../services/attachments.js';

function extractSessionCookie(headers: Record<string, string | string[] | undefined>): string {
  const raw = headers['set-cookie'];
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const found = list.find((item) => item.startsWith('zinc_session='));
  if (!found) {
    throw new Error('Cookie zinc_session não foi enviado na resposta.');
  }
  return found.split(';')[0]!;
}

// 1x1 PNG transparente válido (magic bytes 89 50 4E 47)
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

describe('Etapa 5 — Cadastros de pessoas, múltiplos eventos, importação CSV/Excel e anexos', () => {
  let tempDir: string;
  let dataPaths: DataPaths;
  let prisma: PrismaClient;
  let app: FastifyInstance;
  let ownerCookie = '';
  let clientId = '';
  let attachmentId = '';

  beforeAll(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zinc-etapa5-test-'));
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
          name: 'Dono ZiNC',
          cpf: '52998224725',
          email: 'dono5@zincbuffet.local',
          password: 'SenhaForte123',
        },
        company: {
          tradeName: 'ZiNC Buffet',
          legalName: 'ZiNC Buffet Eventos Ltda',
          cnpj: '11222333000181',
          legalResponsibleName: 'Dono ZiNC',
          legalResponsibleCpf: '52998224725',
        },
      },
    });
    expect(setupRes.statusCode).toBe(201);
    ownerCookie = extractSessionCookie(setupRes.headers);
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('valida CPF para PF e CNPJ para PJ e recusa documentos inválidos', async () => {
    const invalidPf = await app.inject({
      method: 'POST',
      url: '/api/v1/clients',
      headers: { cookie: ownerCookie },
      payload: {
        personType: 'PF',
        fullName: 'Cliente CPF Inválido',
        document: '11111111111',
      },
    });
    expect(invalidPf.statusCode).toBe(400);
    expect(invalidPf.json().error.code).toBe('VALIDATION_ERROR');

    const invalidPj = await app.inject({
      method: 'POST',
      url: '/api/v1/clients',
      headers: { cookie: ownerCookie },
      payload: {
        personType: 'PJ',
        fullName: 'Empresa CNPJ Inválido Ltda',
        document: '12345678000100',
      },
    });
    expect(invalidPj.statusCode).toBe(400);

    const validClientRes = await app.inject({
      method: 'POST',
      url: '/api/v1/clients',
      headers: { cookie: ownerCookie },
      payload: {
        personType: 'PF',
        fullName: 'Camila Ferreira Mendes',
        document: '52998224725',
        email: 'camila@exemplo.com.br',
        origin: 'Instagram',
        tags: ['Casamento', 'VIP'],
        creditLimitCents: 2500000,
        status: 'ativo',
        phones: [
          { label: 'WhatsApp', number: '(11) 98888-7766', isWhatsapp: true, isPrimary: true },
        ],
        addresses: [
          {
            type: 'local_evento',
            label: 'Salão Principal',
            zipCode: '01310100',
            street: 'Av. Paulista',
            number: '1000',
            city: 'São Paulo',
            state: 'SP',
            isPrimary: true,
          },
        ],
      },
    });
    expect(validClientRes.statusCode).toBe(201);
    const created = validClientRes.json();
    expect(created.companyId).toBe('singleton');
    expect(created.creditLimitCents).toBe(2500000);
    clientId = created.id;
  });

  it('detecta duplicidade de documento e telefone apenas dentro da mesma empresa (ZiNC Buffet)', async () => {
    const dupRes = await app.inject({
      method: 'POST',
      url: '/api/v1/clients/check-duplicates',
      headers: { cookie: ownerCookie },
      payload: {
        document: '529.982.247-25',
        phones: ['11988887766'],
      },
    });
    expect(dupRes.statusCode).toBe(200);
    const body = dupRes.json();
    expect(body.hasDuplicates).toBe(true);
    expect(body.matches).toHaveLength(1);
    expect(body.matches[0].clientId).toBe(clientId);
    expect(body.matches[0].reasons.length).toBe(2);

    // Ao editar o próprio registro (excludeClientId), não deve acusar duplicidade consigo mesmo
    const selfRes = await app.inject({
      method: 'POST',
      url: '/api/v1/clients/check-duplicates',
      headers: { cookie: ownerCookie },
      payload: {
        excludeClientId: clientId,
        document: '52998224725',
        phones: ['11988887766'],
      },
    });
    expect(selfRes.statusCode).toBe(200);
    expect(selfRes.json().hasDuplicates).toBe(false);
  });

  it('permite vincular múltiplos eventos/festas ao mesmo cliente com totais consolidados', async () => {
    const ev1 = await app.inject({
      method: 'POST',
      url: `/api/v1/clients/${clientId}/events`,
      headers: { cookie: ownerCookie },
      payload: {
        title: 'Casamento Camila e Bruno',
        eventType: 'Casamento',
        eventDate: '2026-11-21',
        guestCount: 180,
        venueName: 'Espaço ZiNC Buffet',
        status: 'agendado',
        proposalCode: 'PROP-0001',
        contractCode: 'CONT-0001',
        contractedAmountCents: 3800000,
        paidAmountCents: 1500000,
      },
    });
    expect(ev1.statusCode).toBe(201);

    const ev2 = await app.inject({
      method: 'POST',
      url: `/api/v1/clients/${clientId}/events`,
      headers: { cookie: ownerCookie },
      payload: {
        title: 'Bodas de Papel Camila e Bruno',
        eventType: 'Bodas',
        eventDate: '2027-11-21',
        guestCount: 60,
        status: 'orcamento',
        proposalCode: 'PROP-0014',
        contractedAmountCents: 1200000,
        paidAmountCents: 0,
      },
    });
    expect(ev2.statusCode).toBe(201);

    const detail = await app.inject({
      method: 'GET',
      url: `/api/v1/clients/${clientId}`,
      headers: { cookie: ownerCookie },
    });
    expect(detail.statusCode).toBe(200);
    const data = detail.json();
    expect(data.events).toHaveLength(2);
    expect(data.eventStats.totalEventsCount).toBe(2);
    expect(data.eventStats.scheduledCount).toBe(1);
    expect(data.eventStats.proposalsCount).toBe(2);
    expect(data.eventStats.contractsCount).toBe(1);
    expect(data.eventStats.totalContractedCents).toBe(5000000);
    expect(data.eventStats.totalPaidCents).toBe(1500000);
    expect(data.eventStats.totalPendingCents).toBe(3500000);
  });

  it('cadastra fornecedores, equipe/freelancers (sem login automático) e fecha comissões', async () => {
    const supRes = await app.inject({
      method: 'POST',
      url: '/api/v1/suppliers',
      headers: { cookie: ownerCookie },
      payload: {
        personType: 'PJ',
        companyName: 'Hortifrúti Central Paulista Ltda',
        tradeName: 'Central Hortifrúti',
        document: '11222333000181',
        categories: ['Hortifrúti', 'Mercearia e Laticínios'],
        paymentTerms: '14 dias no boleto',
        rating: 5,
        suppliedItems: [{ name: 'Tomate cereja', unit: 'kg', referencePriceCents: 1850 }],
      },
    });
    expect(supRes.statusCode).toBe(201);
    expect(supRes.json().rating).toBe(5);

    const teamRes = await app.inject({
      method: 'POST',
      url: '/api/v1/team',
      headers: { cookie: ownerCookie },
      payload: {
        fullName: 'Marcos Vinícius Garçom',
        staffRole: 'garcom',
        employmentType: 'diarista_freelancer',
        dailyRateCents: 22000,
        availability: {
          weekdays: [5, 6, 0], // Sexta, sábado e domingo
          blockedDates: ['2026-12-26'],
          availableDates: [],
        },
      },
    });
    expect(teamRes.statusCode).toBe(201);
    expect(teamRes.json().userId).toBeNull();

    // Sábado 2026-12-19 deve estar disponível; Sábado 2026-12-26 bloqueado
    const availSaturday = await app.inject({
      method: 'GET',
      url: '/api/v1/team?date=2026-12-19',
      headers: { cookie: ownerCookie },
    });
    expect(availSaturday.json().some((m: { id: string }) => m.id === teamRes.json().id)).toBe(true);

    const blockedSaturday = await app.inject({
      method: 'GET',
      url: '/api/v1/team?date=2026-12-26',
      headers: { cookie: ownerCookie },
    });
    expect(blockedSaturday.json().some((m: { id: string }) => m.id === teamRes.json().id)).toBe(
      false,
    );

    const consultantRes = await app.inject({
      method: 'POST',
      url: '/api/v1/consultants',
      headers: { cookie: ownerCookie },
      payload: {
        name: 'Fernanda Consultora',
        commissionPercentBps: 400, // 4,00%
      },
    });
    expect(consultantRes.statusCode).toBe(201);

    const commissionRes = await app.inject({
      method: 'POST',
      url: '/api/v1/commissions',
      headers: { cookie: ownerCookie },
      payload: {
        consultantId: consultantRes.json().id,
        clientId,
        eventTitle: 'Casamento Camila e Bruno',
        proposalCode: 'PROP-0001',
        contractCode: 'CONT-0001',
        baseAmountCents: 3800000,
        status: 'prevista',
      },
    });
    expect(commissionRes.statusCode).toBe(201);
    expect(commissionRes.json().commissionAmountCents).toBe(152000); // 4% de R$ 38.000 = R$ 1.520

    const closeRes = await app.inject({
      method: 'POST',
      url: `/api/v1/consultants/${consultantRes.json().id}/close-commissions`,
      headers: { cookie: ownerCookie },
      payload: { targetStatus: 'paga', paymentMethod: 'Pix' },
    });
    expect(closeRes.statusCode).toBe(200);
    expect(closeRes.json().updatedCount).toBe(1);
    expect(closeRes.json().totalAmountCents).toBe(152000);
  });

  it('armazena, valida assinatura binária, previne path traversal e exclui anexos genéricos', async () => {
    expect(() => resolveSafeAttachmentPath(dataPaths.attachmentsDir, '../../etc/passwd')).toThrow();

    // Arquivo falso dizendo ser PNG mas com bytes de texto
    const spoofRes = await app.inject({
      method: 'POST',
      url: '/api/v1/attachments',
      headers: { cookie: ownerCookie },
      payload: {
        entityType: 'Client',
        entityId: clientId,
        category: 'documento',
        fileName: 'falso.png',
        mimeType: 'image/png',
        dataBase64: Buffer.from('<script>alert(1)</script>').toString('base64'),
      },
    });
    expect(spoofRes.statusCode).toBe(400);

    // Upload real de PNG vinculado ao cliente
    const uploadRes = await app.inject({
      method: 'POST',
      url: '/api/v1/attachments',
      headers: { cookie: ownerCookie },
      payload: {
        entityType: 'Client',
        entityId: clientId,
        category: 'layout_salao',
        title: 'Planta do salão',
        fileName: 'layout-salao.png',
        mimeType: 'image/png',
        dataBase64: TINY_PNG_BASE64,
      },
    });
    expect(uploadRes.statusCode).toBe(201);
    attachmentId = uploadRes.json().id;

    const listRes = await app.inject({
      method: 'GET',
      url: `/api/v1/attachments?entityType=Client&entityId=${clientId}`,
      headers: { cookie: ownerCookie },
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json()).toHaveLength(1);

    const fileRes = await app.inject({
      method: 'GET',
      url: `/api/v1/attachments/${attachmentId}/file`,
      headers: { cookie: ownerCookie },
    });
    expect(fileRes.statusCode).toBe(200);
    expect(fileRes.headers['x-content-type-options']).toBe('nosniff');
    expect(fileRes.headers['content-security-policy']).toBe('sandbox');

    const delRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/attachments/${attachmentId}`,
      headers: { cookie: ownerCookie },
    });
    expect(delRes.statusCode).toBe(200);

    const listAfter = await app.inject({
      method: 'GET',
      url: `/api/v1/attachments?entityType=Client&entityId=${clientId}`,
      headers: { cookie: ownerCookie },
    });
    expect(listAfter.json()).toHaveLength(0);
  });

  it('importa clientes via Excel (.xlsx) e CSV com pré-visualização, validação e detecção de duplicados', async () => {
    // 1. Download de modelo XLSX
    const tplRes = await app.inject({
      method: 'GET',
      url: '/api/v1/import/templates/clients?format=xlsx',
      headers: { cookie: ownerCookie },
    });
    expect(tplRes.statusCode).toBe(200);

    // 2. Gera planilha .xlsx com 1 linha válida, 1 duplicada e 1 com CPF inválido
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Clientes');
    ws.addRow(['Tipo', 'Nome', 'CPF/CNPJ', 'Telefone', 'Origem']);
    ws.addRow(['PF', 'Rafael Oliveira Lima', '39053344705', '(11) 97777-1111', 'Google']);
    ws.addRow(['PF', 'Camila Repetida', '52998224725', '(11) 98888-7766', 'Instagram']);
    ws.addRow(['PF', 'João Documento Errado', '99999999999', '(11) 96666-2222', 'Site']);

    const xlsxBuffer = Buffer.from(await wb.xlsx.writeBuffer());
    const parseRes = await app.inject({
      method: 'POST',
      url: '/api/v1/import/parse',
      headers: { cookie: ownerCookie },
      payload: {
        kind: 'clients',
        fileName: 'clientes-teste.xlsx',
        dataBase64: xlsxBuffer.toString('base64'),
      },
    });
    expect(parseRes.statusCode).toBe(200);
    const parsed = parseRes.json();
    expect(parsed.totalRows).toBe(3);

    const previewRes = await app.inject({
      method: 'POST',
      url: '/api/v1/import/clients/preview',
      headers: { cookie: ownerCookie },
      payload: {
        rows: parsed.rows,
        mapping: parsed.suggestedMapping,
        skipDuplicates: true,
      },
    });
    expect(previewRes.statusCode).toBe(200);
    const preview = previewRes.json();
    expect(preview.validCount).toBe(1);
    expect(preview.duplicateCount).toBe(1);
    expect(preview.errorCount).toBe(1);

    const commitRes = await app.inject({
      method: 'POST',
      url: '/api/v1/import/clients/commit',
      headers: { cookie: ownerCookie },
      payload: {
        rows: parsed.rows,
        mapping: parsed.suggestedMapping,
        skipDuplicates: true,
      },
    });
    expect(commitRes.statusCode).toBe(201);
    const committed = commitRes.json();
    expect(committed.importedCount).toBe(1);
    expect(committed.skippedDuplicates).toBe(1);
    expect(committed.errorCount).toBe(2);
  });

  it('permite exportar e anonimizar dados pessoais do cliente (LGPD)', async () => {
    const exportRes = await app.inject({
      method: 'GET',
      url: `/api/v1/clients/${clientId}/export`,
      headers: { cookie: ownerCookie },
    });
    expect(exportRes.statusCode).toBe(200);
    expect(exportRes.json().client.fullName).toBe('Camila Ferreira Mendes');

    const anonRes = await app.inject({
      method: 'POST',
      url: `/api/v1/clients/${clientId}/anonymize`,
      headers: { cookie: ownerCookie },
    });
    expect(anonRes.statusCode).toBe(200);

    const afterAnon = await app.inject({
      method: 'GET',
      url: `/api/v1/clients/${clientId}`,
      headers: { cookie: ownerCookie },
    });
    expect(afterAnon.statusCode).toBe(200);
    expect(afterAnon.json().fullName).toContain('Titular Anonimizado');
    expect(afterAnon.json().document).toBe('');
    expect(afterAnon.json().eventStats.totalContractedCents).toBe(5000000);
  });
});
