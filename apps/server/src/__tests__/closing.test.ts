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

describe('Etapa 14 — Fechamento e Parceria (Base Única, DRE, 30% Estrutura, Pix Compras e PDFs)', () => {
  let tempDir: string;
  let dataPaths: DataPaths;
  let prisma: PrismaClient;
  let app: FastifyInstance;
  let ownerCookie = '';
  let financeCookie = '';

  let bankAccountId = '';
  let clientId = '';
  let eventId = '';
  let closingId = '';
  let pixItemId = '';

  beforeAll(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zinc-etapa14-test-'));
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
          name: 'Dono ZiNC 14',
          cpf: '52998224725',
          email: 'dono14@zincbuffet.local',
          password: 'SenhaForte123',
        },
        company: {
          tradeName: 'ZiNC Buffet',
          legalName: 'ZiNC Buffet Eventos Ltda',
          cnpj: '11222333000181',
          legalResponsibleName: 'Dono ZiNC 14',
          legalResponsibleCpf: '52998224725',
        },
      },
    });
    expect(setupRes.statusCode).toBe(201);
    ownerCookie = extractSessionCookie(setupRes.headers);

    // Usuário financeiro sem closing:approve para testar RBAC de conclusão/reabertura
    const rolesRes = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/roles',
      headers: { cookie: ownerCookie },
    });
    const financeRole = (rolesRes.json() as Array<{ id: string; slug: string }>).find(
      (r) => r.slug === 'financeiro',
    );
    expect(financeRole).toBeTruthy();

    const createUserRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/users',
      headers: { cookie: ownerCookie },
      payload: {
        name: 'Financeiro Etapa 14',
        email: 'fin14@zincbuffet.local',
        password: 'SenhaForte123',
        roleId: financeRole!.id,
        active: true,
        mustChangePassword: false,
      },
    });
    expect(createUserRes.statusCode).toBe(201);

    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'fin14@zincbuffet.local', password: 'SenhaForte123' },
    });
    expect(loginRes.statusCode).toBe(200);
    financeCookie = extractSessionCookie(loginRes.headers);

    // Conta bancária padrão
    const bankRes = await app.inject({
      method: 'POST',
      url: '/api/v1/finance/bank-accounts',
      headers: { cookie: ownerCookie },
      payload: {
        name: 'Banco Itaú ZiNC',
        accountType: 'conta_corrente',
        bankName: 'Itaú',
        initialBalanceCents: 1000000,
        initialBalanceDate: '2026-12-01',
        isDefault: true,
      },
    });
    expect(bankRes.statusCode).toBe(201);
    bankAccountId = bankRes.json().item.id;

    // Cliente
    const clientRes = await app.inject({
      method: 'POST',
      url: '/api/v1/clients',
      headers: { cookie: ownerCookie },
      payload: {
        personType: 'PF',
        fullName: 'Marina e Lucas',
        document: '52998224725',
        phones: [{ label: 'Principal', number: '(11) 97777-2233', isWhatsapp: true, isPrimary: true }],
        addresses: [],
      },
    });
    expect(clientRes.statusCode).toBe(201);
    clientId = clientRes.json().id;

    // Evento na Agenda com centro de custo dedicado (R$ 10.000,00)
    const eventRes = await app.inject({
      method: 'POST',
      url: '/api/v1/events',
      headers: { cookie: ownerCookie },
      payload: {
        title: 'Casamento Marina e Lucas',
        eventType: 'Casamento',
        status: 'confirmado',
        clientId,
        venueMode: 'salao_proprio',
        venueName: 'Salão Principal ZiNC Buffet',
        eventDate: '2026-12-20',
        startTime: '19:00',
        endTime: '23:30',
        adultsCount: 100,
        childrenCount: 20,
        contractedAmountCents: 1000000,
      },
    });
    expect(eventRes.statusCode).toBe(201);
    eventId = eventRes.json().item.id;
    const costCenterId = eventRes.json().item.costCenterId as string;

    // Despesa direta lançada no centro de custo da festa (R$ 1.200,00)
    const chartsRes = await app.inject({
      method: 'GET',
      url: '/api/v1/finance/chart-accounts',
      headers: { cookie: ownerCookie },
    });
    const expenseChartId = (chartsRes.json().items as Array<{ id: string; type: string }>).find(
      (c) => c.type === 'despesa',
    )!.id;

    const expenseRes = await app.inject({
      method: 'POST',
      url: '/api/v1/finance/entries',
      headers: { cookie: ownerCookie },
      payload: {
        entryType: 'pagar',
        origin: 'despesa_avulsa',
        title: 'Gelo e Bebidas Casamento',
        counterpartyType: 'outro',
        counterpartyName: 'Distribuidora Paulista',
        chartAccountId: expenseChartId,
        costCenterId,
        defaultPaymentMethod: 'pix',
        issueDate: '2026-12-18',
        firstDueDate: '2026-12-18',
        totalAmountCents: 120000,
        installmentsCount: 1,
        installmentInterval: 'unico',
      },
    });
    expect(expenseRes.statusCode).toBe(201);

    // Transação de cartão confirmada com R$ 200,00 de taxa
    const payRes = await app.inject({
      method: 'POST',
      url: '/api/v1/payments/transactions',
      headers: { cookie: ownerCookie },
      payload: {
        title: 'Parcela Cartão Festa Marina e Lucas',
        channel: 'maquininha_credito_avista',
        buffetEventId: eventId,
        bankAccountId,
        grossAmountCents: 500000,
        feeBpsOverride: 400, // 4% => R$ 200,00 taxa
        issueDate: '2026-12-16',
        confirmImmediately: true,
      },
    });
    expect(payRes.statusCode).toBe(201);
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('consolida Base Única, calcula 30% estrutura, aceita Pix de compras/extras e respeita RBAC na conclusão', async () => {
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/closing',
      headers: { cookie: ownerCookie },
      payload: {
        buffetEventId: eventId,
        partnerName: 'Sócia Renata',
        structureFeeBps: 3000,
        structureBase: 'receita_bruta',
        zincShareBps: 5000,
      },
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json().item;
    expect(created.code).toBe('FEC-0001');
    expect(created.contractRevenueCents).toBe(1000000);
    expect(created.paymentFeesCents).toBe(20000);
    expect(created.autoFinanceExpensesCents).toBe(120000);
    // 30% sobre R$ 10.000,00 = R$ 3.000,00
    expect(created.structureFeeCents).toBe(300000);
    // Líquida (980.000) - 30% (300.000) - Despesas (120.000) = 560.000
    expect(created.distributableProfitCents).toBe(560000);
    expect(created.partnerNetTransferCents).toBe(280000);
    closingId = created.id;

    // Adiciona receita extra (+ R$ 1.000,00)
    const extraRes = await app.inject({
      method: 'POST',
      url: `/api/v1/closing/${closingId}/items`,
      headers: { cookie: financeCookie },
      payload: {
        itemType: 'receita_extra',
        description: 'Hora extra contratada na festa',
        amountCents: 100000,
        paidBy: 'caixa_evento',
      },
    });
    expect(extraRes.statusCode).toBe(201);
    expect(extraRes.json().closing.grossRevenueCents).toBe(1100000);
    // 30% sobre R$ 11.000,00 = R$ 3.300,00
    expect(extraRes.json().closing.structureFeeCents).toBe(330000);

    // Adiciona Pix de compra direta pago pela Parceria (R$ 400,00) com espelhamento no Contas a Pagar
    const pixItemRes = await app.inject({
      method: 'POST',
      url: `/api/v1/closing/${closingId}/items`,
      headers: { cookie: financeCookie },
      payload: {
        itemType: 'pix_compra',
        description: 'Pix hortifruti emergencial',
        amountCents: 40000,
        paidBy: 'parceria',
        payeeName: 'Hortifruti Bom Preço',
        pixKey: '11999998888',
        pixTxidOrReceipt: 'E2E-HORTI-14',
        launchInFinance: true,
      },
    });
    expect(pixItemRes.statusCode).toBe(201);
    pixItemId = pixItemRes.json().item.id;
    expect(pixItemRes.json().item.financeEntryId).toBeTruthy();

    // Verifica novo cálculo:
    // Bruto 1.100.000 - Taxas 20.000 = Líquido 1.080.000
    // - 30% Estrutura 330.000 - Despesa CC 120.000 - Pix compra 40.000 = Lucro 590.000
    // 50% Parceria = 295.000 + Reembolso Pix 40.000 = 335.000
    const closingAfterPix = pixItemRes.json().closing;
    expect(closingAfterPix.distributableProfitCents).toBe(590000);
    expect(closingAfterPix.partnerReimbursementCents).toBe(40000);
    expect(closingAfterPix.partnerNetTransferCents).toBe(335000);

    // Usuário financeiro sem closing:approve recebe 403 ao tentar concluir
    const forbiddenConclude = await app.inject({
      method: 'POST',
      url: `/api/v1/closing/${closingId}/conclude`,
      headers: { cookie: financeCookie },
      payload: { generatePartnerPayable: true },
    });
    expect(forbiddenConclude.statusCode).toBe(403);
  });

  it('conclui fechamento gerando repasse a pagar, exporta PDFs ZiNC/Parceria e CSV e permite reabrir', async () => {
    const concludeRes = await app.inject({
      method: 'POST',
      url: `/api/v1/closing/${closingId}/conclude`,
      headers: { cookie: ownerCookie },
      payload: {
        generatePartnerPayable: true,
        dueDate: '2026-12-22',
      },
    });
    expect(concludeRes.statusCode).toBe(200);
    const concluded = concludeRes.json().item;
    expect(concluded.status).toBe('concluido');
    expect(concluded.partnerFinanceEntryId).toBeTruthy();

    // Confere conta a pagar gerada no valor de R$ 3.350,00
    const payableDb = await prisma.financeEntry.findUnique({
      where: { id: concluded.partnerFinanceEntryId },
    });
    expect(payableDb).toBeTruthy();
    expect(payableDb!.entryType).toBe('pagar');
    expect(payableDb!.totalAmountCents).toBe(335000);

    // Bloqueia edição enquanto concluído
    const blockedAdd = await app.inject({
      method: 'POST',
      url: `/api/v1/closing/${closingId}/items`,
      headers: { cookie: ownerCookie },
      payload: {
        itemType: 'custo_extra',
        description: 'Tentativa bloqueada',
        amountCents: 1000,
      },
    });
    expect(blockedAdd.statusCode).toBe(409);

    // Exporta PDF ZiNC e PDF Parceria 100% offline
    const zincPdf = await app.inject({
      method: 'GET',
      url: `/api/v1/closing/${closingId}/report/zinc.pdf`,
      headers: { cookie: financeCookie },
    });
    expect(zincPdf.statusCode).toBe(200);
    expect(zincPdf.headers['content-type']).toContain('application/pdf');
    expect(zincPdf.body.startsWith('%PDF-1.4')).toBe(true);

    const partnerPdf = await app.inject({
      method: 'GET',
      url: `/api/v1/closing/${closingId}/report/parceria.pdf`,
      headers: { cookie: financeCookie },
    });
    expect(partnerPdf.statusCode).toBe(200);
    expect(partnerPdf.headers['content-type']).toContain('application/pdf');
    expect(partnerPdf.body.startsWith('%PDF-1.4')).toBe(true);

    // Exporta CSV
    const csvRes = await app.inject({
      method: 'GET',
      url: '/api/v1/closing/export/csv',
      headers: { cookie: financeCookie },
    });
    expect(csvRes.statusCode).toBe(200);
    expect(csvRes.body).toContain('FEC-0001');
    expect(csvRes.body).toContain('Sócia Renata');

    // Reabre fechamento e ressincroniza sem duplicar a conta de repasse nem o Pix já espelhado
    const reopenRes = await app.inject({
      method: 'POST',
      url: `/api/v1/closing/${closingId}/reopen`,
      headers: { cookie: ownerCookie },
      payload: { reason: 'Conferência adicional de reembolso' },
    });
    expect(reopenRes.statusCode).toBe(200);
    expect(reopenRes.json().item.status).toBe('reaberto');

    const syncRes = await app.inject({
      method: 'POST',
      url: `/api/v1/closing/${closingId}/sync`,
      headers: { cookie: financeCookie },
    });
    expect(syncRes.statusCode).toBe(200);
    expect(syncRes.json().item.autoFinanceExpensesCents).toBe(120000);

    // Marca reembolso do item Pix
    const toggleRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/closing/${closingId}/items/${pixItemId}/reimbursed`,
      headers: { cookie: financeCookie },
      payload: { reimbursed: true },
    });
    expect(toggleRes.statusCode).toBe(200);
    expect(toggleRes.json().item.reimbursed).toBe(true);
  });
});
