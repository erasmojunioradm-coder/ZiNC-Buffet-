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

function extractSessionCookie(headers: Record<string, string | string[] | undefined>): string {
  const raw = headers['set-cookie'];
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const found = list.find((item) => item.startsWith('zinc_session='));
  if (!found) {
    throw new Error('Cookie zinc_session não foi enviado na resposta.');
  }
  return found.split(';')[0]!;
}

// 1x1 PNG mínimo válido (magic bytes PNG reais) para testar comprovante anexado
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

describe('Etapa 7 — Financeiro base (Contas, Parcelas, Juros/Multa, Baixas, Estornos, Transferências e Saldos Iniciais)', () => {
  let tempDir: string;
  let dataPaths: DataPaths;
  let prisma: PrismaClient;
  let app: FastifyInstance;
  let ownerCookie = '';

  let receitaChartId = '';
  let despesaChartId = '';
  let costCenterEventId = '';
  let defaultCaixaId = '';
  let bancoContaId = '';
  let firstInstallmentId = '';
  let overdueInstallmentId = '';
  let firstSettlementId = '';

  beforeAll(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zinc-etapa7-test-'));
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
          email: 'dono7@zincbuffet.local',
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

  it('bloqueia acesso não autenticado e carrega plano de contas, centros de custo e caixa padrão semeados', async () => {
    const unauth = await app.inject({ method: 'GET', url: '/api/v1/finance/overview' });
    expect(unauth.statusCode).toBe(401);

    const [chartsRes, ccRes, banksRes] = await Promise.all([
      app.inject({
        method: 'GET',
        url: '/api/v1/finance/chart-accounts',
        headers: { cookie: ownerCookie },
      }),
      app.inject({
        method: 'GET',
        url: '/api/v1/finance/cost-centers',
        headers: { cookie: ownerCookie },
      }),
      app.inject({
        method: 'GET',
        url: '/api/v1/finance/bank-accounts',
        headers: { cookie: ownerCookie },
      }),
    ]);

    expect(chartsRes.statusCode).toBe(200);
    const charts = chartsRes.json().items as Array<{ id: string; type: string; name: string }>;
    expect(charts.length).toBeGreaterThanOrEqual(10);
    receitaChartId = charts.find((c) => c.type === 'receita')!.id;
    despesaChartId = charts.find((c) => c.type === 'despesa')!.id;

    expect(ccRes.statusCode).toBe(200);
    expect(ccRes.json().items.length).toBeGreaterThanOrEqual(2);

    expect(banksRes.statusCode).toBe(200);
    const banks = banksRes.json().items as Array<{ id: string; name: string; isDefault: boolean }>;
    expect(banks.length).toBeGreaterThanOrEqual(1);
    defaultCaixaId = banks.find((b) => b.isDefault)?.id ?? banks[0]!.id;
  });

  it('cria centro de custo de evento, conta bancária, realiza transferência interna e estorna transferência', async () => {
    const ccRes = await app.inject({
      method: 'POST',
      url: '/api/v1/finance/cost-centers',
      headers: { cookie: ownerCookie },
      payload: {
        code: 'EVT-2026-01',
        name: 'Casamento Helena & Lucas',
        type: 'evento_festa',
        eventDate: '2026-08-22',
      },
    });
    expect(ccRes.statusCode).toBe(201);
    costCenterEventId = ccRes.json().item.id;

    const bankRes = await app.inject({
      method: 'POST',
      url: '/api/v1/finance/bank-accounts',
      headers: { cookie: ownerCookie },
      payload: {
        name: 'Conta Corrente Itaú Buffet',
        accountType: 'conta_corrente',
        bankName: 'Itaú',
        branch: '1234',
        accountNumber: '98765-0',
        initialBalanceCents: 100000, // R$ 1.000,00
        initialBalanceDate: '2026-01-01',
        isDefault: false,
      },
    });
    expect(bankRes.statusCode).toBe(201);
    bancoContaId = bankRes.json().item.id;
    expect(bankRes.json().item.currentBalanceCents).toBe(100000);

    // Transfere R$ 250,00 (25000c) da Conta Itaú para o Caixa Interno
    const trfRes = await app.inject({
      method: 'POST',
      url: '/api/v1/finance/transfers',
      headers: { cookie: ownerCookie },
      payload: {
        sourceAccountId: bancoContaId,
        targetAccountId: defaultCaixaId,
        amountCents: 25000,
        transferDate: '2026-05-10',
        paymentMethod: 'transferencia',
        description: 'Reforço de troco e caixa interno',
      },
    });
    expect(trfRes.statusCode).toBe(201);
    const transferId = trfRes.json().item.id;
    expect(trfRes.json().item.code).toMatch(/^TRF-/);

    const banksAfterTrf = await app.inject({
      method: 'GET',
      url: '/api/v1/finance/bank-accounts',
      headers: { cookie: ownerCookie },
    });
    const list1 = banksAfterTrf.json().items as Array<{ id: string; currentBalanceCents: number }>;
    expect(list1.find((b) => b.id === bancoContaId)!.currentBalanceCents).toBe(75000);
    expect(list1.find((b) => b.id === defaultCaixaId)!.currentBalanceCents).toBe(25000);

    // Estorna a transferência e verifica reversão exata dos saldos
    const revRes = await app.inject({
      method: 'POST',
      url: `/api/v1/finance/transfers/${transferId}/reverse`,
      headers: { cookie: ownerCookie },
      payload: { reason: 'Lançamento duplicado de transferência' },
    });
    expect(revRes.statusCode).toBe(200);
    expect(revRes.json().item.reversedAt).toBeTruthy();

    const banksAfterRev = await app.inject({
      method: 'GET',
      url: '/api/v1/finance/bank-accounts',
      headers: { cookie: ownerCookie },
    });
    const list2 = banksAfterRev.json().items as Array<{ id: string; currentBalanceCents: number }>;
    expect(list2.find((b) => b.id === bancoContaId)!.currentBalanceCents).toBe(100000);
    expect(list2.find((b) => b.id === defaultCaixaId)!.currentBalanceCents).toBe(0);
  });

  it('cria lançamento parcelado em 3x com rateio exato de centavos e despesa operacional avulsa', async () => {
    const entryRes = await app.inject({
      method: 'POST',
      url: '/api/v1/finance/entries',
      headers: { cookie: ownerCookie },
      payload: {
        entryType: 'receber',
        origin: 'manual',
        title: 'Contrato Casamento Helena & Lucas',
        counterpartyType: 'cliente',
        counterpartyName: 'Helena Souza',
        chartAccountId: receitaChartId,
        costCenterId: costCenterEventId,
        defaultPaymentMethod: 'pix',
        issueDate: '2026-05-01',
        firstDueDate: '2026-05-15',
        totalAmountCents: 10000, // R$ 100,00 em 3x -> 3334 + 3333 + 3333
        installmentsCount: 3,
        installmentInterval: 'mensal',
        finePercentBps: 200,
        dailyInterestPercentBps: 33,
      },
    });
    expect(entryRes.statusCode).toBe(201);
    const created = entryRes.json().item;
    expect(created.code).toMatch(/^FIN-/);
    expect(created.installments).toHaveLength(3);
    expect(created.installments.map((i: { amountCents: number }) => i.amountCents)).toEqual([
      3334, 3333, 3333,
    ]);
    firstInstallmentId = created.installments[0].id;

    // Despesa operacional avulsa (gás/energia) sem pedido de compra, com vencimento atrasado
    const expRes = await app.inject({
      method: 'POST',
      url: '/api/v1/finance/entries',
      headers: { cookie: ownerCookie },
      payload: {
        entryType: 'pagar',
        origin: 'despesa_avulsa',
        title: 'Conta de Gás Industrial Cozinha',
        counterpartyType: 'fornecedor',
        counterpartyName: 'Ultragaz',
        chartAccountId: despesaChartId,
        defaultPaymentMethod: 'boleto',
        issueDate: '2020-01-01',
        firstDueDate: '2020-01-10', // vencida há vários dias para testar cálculo de juros e multa
        totalAmountCents: 50000,
        installmentsCount: 1,
        installmentInterval: 'unico',
        finePercentBps: 200, // 2%
        dailyInterestPercentBps: 10, // 0,10%/dia
      },
    });
    expect(expRes.statusCode).toBe(201);
    overdueInstallmentId = expRes.json().item.installments[0].id;

    // Consulta detalhe com cálculo de juros e multa
    const listOverdue = await app.inject({
      method: 'GET',
      url: '/api/v1/finance/installments?overdueOnly=true',
      headers: { cookie: ownerCookie },
    });
    expect(listOverdue.statusCode).toBe(200);
    const foundOverdue = (listOverdue.json().items as Array<{
      id: string;
      isOverdue: boolean;
      lateCharges: { daysOverdue: number; fineCents: number; interestCents: number };
    }>).find((i) => i.id === overdueInstallmentId);
    expect(foundOverdue).toBeDefined();
    expect(foundOverdue!.isOverdue).toBe(true);
    expect(foundOverdue!.lateCharges.daysOverdue).toBeGreaterThan(0);
    expect(foundOverdue!.lateCharges.fineCents).toBe(1000); // 2% de 50000
    expect(foundOverdue!.lateCharges.interestCents).toBeGreaterThan(0);
  });

  it('realiza baixa parcial, anexa comprovante, conclui quitação com juros/multa e estorna baixa restaurando saldo', async () => {
    // 1) Baixa parcial da 1ª parcela (3334c): paga 1500c via Pix na Conta Itaú (saldo inicial 100000 -> 101500)
    const partialRes = await app.inject({
      method: 'POST',
      url: `/api/v1/finance/installments/${firstInstallmentId}/settle`,
      headers: { cookie: ownerCookie },
      payload: {
        bankAccountId: bancoContaId,
        settledDate: '2026-05-15',
        principalCents: 1500,
        fineCents: 0,
        interestCents: 0,
        discountCents: 0,
        paymentMethod: 'pix',
        notes: 'Entrada parcial via Pix',
      },
    });
    expect(partialRes.statusCode).toBe(201);
    expect(partialRes.json().installment.status).toBe('parcial');
    expect(partialRes.json().installment.paidAmountCents).toBe(1500);
    firstSettlementId = partialRes.json().settlement.id;

    // 2) Anexa comprovante à parcela (FinanceInstallment)
    const attRes = await app.inject({
      method: 'POST',
      url: '/api/v1/attachments',
      headers: { cookie: ownerCookie },
      payload: {
        entityType: 'FinanceInstallment',
        entityId: firstInstallmentId,
        category: 'comprovante',
        title: 'Comprovante Pix Parcela 1',
        fileName: 'comprovante-pix.png',
        mimeType: 'image/png',
        dataBase64: TINY_PNG_BASE64,
      },
    });
    expect(attRes.statusCode).toBe(201);

    const instListAfterAtt = await app.inject({
      method: 'GET',
      url: '/api/v1/finance/installments?entryType=receber',
      headers: { cookie: ownerCookie },
    });
    const instWithAtt = (instListAfterAtt.json().items as Array<{
      id: string;
      attachmentsCount: number;
    }>).find((i) => i.id === firstInstallmentId);
    expect(instWithAtt!.attachmentsCount).toBe(1);

    // 3) Quita o restante (1834c) + R$ 1,00 de multa (100c) + R$ 0,50 de juros (50c) = 1984c líquidos
    const fullRes = await app.inject({
      method: 'POST',
      url: `/api/v1/finance/installments/${firstInstallmentId}/settle`,
      headers: { cookie: ownerCookie },
      payload: {
        bankAccountId: bancoContaId,
        settledDate: '2026-05-20',
        principalCents: 1834,
        fineCents: 100,
        interestCents: 50,
        discountCents: 0,
        paymentMethod: 'pix',
        notes: 'Quitação restante',
      },
    });
    expect(fullRes.statusCode).toBe(201);
    expect(fullRes.json().installment.status).toBe('paga');
    expect(fullRes.json().installment.paidAmountCents).toBe(3334);
    expect(fullRes.json().settlement.amountCents).toBe(1984);

    // Saldo Conta Itaú = 100000 + 1500 + 1984 = 103484
    const banksAfterSettle = await app.inject({
      method: 'GET',
      url: '/api/v1/finance/bank-accounts',
      headers: { cookie: ownerCookie },
    });
    const itauAfterSettle = (banksAfterSettle.json().items as Array<{
      id: string;
      currentBalanceCents: number;
    }>).find((b) => b.id === bancoContaId)!;
    expect(itauAfterSettle.currentBalanceCents).toBe(103484);

    // 4) Estorna a primeira baixa (1500c): parcela volta para 'parcial' e saldo volta para 101984
    const revSettleRes = await app.inject({
      method: 'POST',
      url: `/api/v1/finance/settlements/${firstSettlementId}/reverse`,
      headers: { cookie: ownerCookie },
      payload: { reason: 'Pix estornado pelo banco' },
    });
    expect(revSettleRes.statusCode).toBe(200);
    expect(revSettleRes.json().installment.status).toBe('parcial');
    expect(revSettleRes.json().installment.paidAmountCents).toBe(1834);

    const banksAfterReverse = await app.inject({
      method: 'GET',
      url: '/api/v1/finance/bank-accounts',
      headers: { cookie: ownerCookie },
    });
    const itauAfterReverse = (banksAfterReverse.json().items as Array<{
      id: string;
      currentBalanceCents: number;
    }>).find((b) => b.id === bancoContaId)!;
    expect(itauAfterReverse.currentBalanceCents).toBe(101984);
  });

  it('aplica saldos iniciais (contas e títulos em aberto), importa planilha de saldos iniciais e gera visão geral semanal/mensal/anual', async () => {
    const openingRes = await app.inject({
      method: 'POST',
      url: '/api/v1/finance/opening-balances',
      headers: { cookie: ownerCookie },
      payload: {
        cutoffDate: '2026-05-01',
        accounts: [{ bankAccountId: defaultCaixaId, balanceCents: 35000 }],
        titles: [
          {
            entryType: 'receber',
            title: 'Saldo em aberto Festa 15 Anos Sofia',
            counterpartyName: 'Marcos Pereira',
            chartAccountId: receitaChartId,
            dueDate: '2026-06-15',
            amountCents: 450000,
            paymentMethod: 'pix',
            notes: 'Parcela restante implantada',
          },
        ],
      },
    });
    expect(openingRes.statusCode).toBe(201);
    expect(openingRes.json().updatedAccountsCount).toBe(1);
    expect(openingRes.json().createdTitlesCount).toBe(1);

    // Importa planilha Excel de saldos iniciais
    const tplRes = await app.inject({
      method: 'GET',
      url: '/api/v1/import/templates/opening_balances?format=xlsx',
      headers: { cookie: ownerCookie },
    });
    expect(tplRes.statusCode).toBe(200);

    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet('Saldos');
    sheet.addRow(['Tipo', 'Descricao', 'Contraparte', 'Categoria', 'Vencimento', 'Valor', 'Forma']);
    sheet.addRow([
      'pagar',
      'Fornecedor de bebidas saldo inicial',
      'Distribuidora Prime',
      'Compras de insumos',
      '2026-06-20',
      '1.250,00',
      'boleto',
    ]);
    sheet.addRow(['receber', '', 'Sem Titulo', 'Receita', '2026-06-20', '100,00', 'pix']); // inválida
    const buffer = Buffer.from(await wb.xlsx.writeBuffer());

    const parseRes = await app.inject({
      method: 'POST',
      url: '/api/v1/import/parse',
      headers: { cookie: ownerCookie },
      payload: {
        kind: 'opening_balances',
        fileName: 'saldos-iniciais.xlsx',
        dataBase64: buffer.toString('base64'),
      },
    });
    expect(parseRes.statusCode).toBe(200);

    const previewRes = await app.inject({
      method: 'POST',
      url: '/api/v1/import/opening_balances/preview',
      headers: { cookie: ownerCookie },
      payload: {
        cutoffDate: '2026-05-01',
        rows: parseRes.json().rows,
        mapping: parseRes.json().suggestedMapping,
      },
    });
    expect(previewRes.statusCode).toBe(200);
    expect(previewRes.json().validCount).toBe(1);
    expect(previewRes.json().errorCount).toBe(1);

    const commitRes = await app.inject({
      method: 'POST',
      url: '/api/v1/import/opening_balances/commit',
      headers: { cookie: ownerCookie },
      payload: {
        cutoffDate: '2026-05-01',
        rows: parseRes.json().rows,
        mapping: parseRes.json().suggestedMapping,
      },
    });
    expect(commitRes.statusCode).toBe(201);
    expect(commitRes.json().importedCount).toBe(1);
    expect(commitRes.json().errorCount).toBe(1);

    // Testa overview nos 3 períodos (semanal, mensal, anual)
    for (const period of ['semanal', 'mensal', 'anual']) {
      const ovRes = await app.inject({
        method: 'GET',
        url: `/api/v1/finance/overview?period=${period}&referenceDate=2026-05-25`,
        headers: { cookie: ownerCookie },
      });
      expect(ovRes.statusCode).toBe(200);
      const ov = ovRes.json();
      expect(ov.period).toBe(period);
      expect(ov.series.length).toBeGreaterThanOrEqual(5);
      expect(ov.kpis.receivedInCents).toBeGreaterThanOrEqual(1984);
      expect(ov.kpis.openReceivableCents).toBeGreaterThanOrEqual(450000);
      expect(ov.kpis.openPayableCents).toBeGreaterThanOrEqual(125000);
    }
  });
});
