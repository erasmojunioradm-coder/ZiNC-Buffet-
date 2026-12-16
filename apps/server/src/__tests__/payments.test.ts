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

describe('Etapa 13 — Pix e Maquininhas (SumUp, QR BR Code, Baixa, Estorno e Conciliação)', () => {
  let tempDir: string;
  let dataPaths: DataPaths;
  let prisma: PrismaClient;
  let app: FastifyInstance;
  let ownerCookie = '';
  let financeUserCookie = '';

  let bankAccountId = '';
  let clientId = '';
  let installment1Id = '';
  let installment2Id = '';
  let terminalId = '';
  let pixChargeId = '';
  let cardChargeId = '';

  beforeAll(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zinc-etapa13-test-'));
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
          name: 'Dono ZiNC 13',
          cpf: '52998224725',
          email: 'dono13@zincbuffet.local',
          password: 'SenhaForte123',
        },
        company: {
          tradeName: 'ZiNC Buffet',
          legalName: 'ZiNC Buffet Eventos Ltda',
          cnpj: '11222333000181',
          legalResponsibleName: 'Dono ZiNC 13',
          legalResponsibleCpf: '52998224725',
        },
      },
    });
    expect(setupRes.statusCode).toBe(201);
    ownerCookie = extractSessionCookie(setupRes.headers);

    // Configura chave Pix na empresa
    const companyPutRes = await app.inject({
      method: 'PUT',
      url: '/api/v1/company',
      headers: { cookie: ownerCookie },
      payload: {
        tradeName: 'ZiNC Buffet',
        legalName: 'ZiNC Buffet Eventos Ltda',
        cnpj: '11222333000181',
        city: 'São Paulo',
        state: 'SP',
        legalResponsibleName: 'Dono ZiNC 13',
        legalResponsibleCpf: '52998224725',
        pixKeyType: 'cnpj',
        pixKey: '11222333000181',
        pixReceiverName: 'ZiNC Buffet',
        pixCity: 'Sao Paulo',
      },
    });
    expect(companyPutRes.statusCode).toBe(200);

    // Cria usuário financeiro sem permissão payments:approve para testar RBAC de estorno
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
        name: 'Analista Financeira Camila',
        email: 'camila13@zincbuffet.local',
        password: 'SenhaForte123',
        roleId: financeRole!.id,
        active: true,
        mustChangePassword: false,
      },
    });
    expect(createUserRes.statusCode).toBe(201);

    const loginUserRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'camila13@zincbuffet.local', password: 'SenhaForte123' },
    });
    expect(loginUserRes.statusCode).toBe(200);
    financeUserCookie = extractSessionCookie(loginUserRes.headers);

    // Conta bancária para recebimentos
    const bankRes = await app.inject({
      method: 'POST',
      url: '/api/v1/finance/bank-accounts',
      headers: { cookie: ownerCookie },
      payload: {
        name: 'Conta Itaú ZiNC',
        accountType: 'conta_corrente',
        bankName: 'Itaú',
        initialBalanceCents: 0,
        initialBalanceDate: '2026-12-01',
        isDefault: true,
      },
    });
    expect(bankRes.statusCode).toBe(201);
    bankAccountId = bankRes.json().item.id;

    // Cliente + Lançamento a Receber em 2x de R$ 1.000,00
    const clientRes = await app.inject({
      method: 'POST',
      url: '/api/v1/clients',
      headers: { cookie: ownerCookie },
      payload: {
        personType: 'PF',
        fullName: 'Rafael e Júlia',
        document: '52998224725',
        phones: [{ label: 'WhatsApp', number: '(11) 98888-1234', isWhatsapp: true, isPrimary: true }],
        addresses: [],
      },
    });
    expect(clientRes.statusCode).toBe(201);
    clientId = clientRes.json().id;

    const chartsRes = await app.inject({
      method: 'GET',
      url: '/api/v1/finance/chart-accounts',
      headers: { cookie: ownerCookie },
    });
    const receitaChartId = (chartsRes.json().items as Array<{ id: string; type: string }>).find(
      (c) => c.type === 'receita',
    )!.id;

    const entryRes = await app.inject({
      method: 'POST',
      url: '/api/v1/finance/entries',
      headers: { cookie: ownerCookie },
      payload: {
        entryType: 'receber',
        origin: 'contrato_evento',
        title: 'Contrato Festa Rafael e Júlia',
        counterpartyType: 'cliente',
        counterpartyName: 'Rafael e Júlia',
        clientId,
        chartAccountId: receitaChartId,
        defaultPaymentMethod: 'pix',
        issueDate: '2026-12-10',
        firstDueDate: '2026-12-15',
        totalAmountCents: 200000,
        installmentsCount: 2,
        installmentInterval: 'mensal',
      },
    });
    expect(entryRes.statusCode).toBe(201);
    const installments = entryRes.json().item.installments as Array<{ id: string }>;
    installment1Id = installments[0]!.id;
    installment2Id = installments[1]!.id;
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('cadastra maquininha SumUp, gera cobrança Pix com QR SVG offline e confirma com baixa automática', async () => {
    const termRes = await app.inject({
      method: 'POST',
      url: '/api/v1/payments/terminals',
      headers: { cookie: ownerCookie },
      payload: {
        name: 'SumUp Solo Salão',
        brand: 'SumUp',
        model: 'Solo',
        connectionMode: 'sumup_solo',
        defaultBankAccountId: bankAccountId,
        debitFeeBps: 135,
        creditCashFeeBps: 310,
        creditInstallment2To6FeeBps: 490,
        creditInstallment7To12FeeBps: 690,
        pixMachineFeeBps: 0,
        settlementDaysDebit: 1,
        settlementDaysCredit: 1,
        settlementDaysPix: 0,
        isDefault: true,
      },
    });
    expect(termRes.statusCode).toBe(201);
    terminalId = termRes.json().item.id;

    // Gera cobrança Pix para Parcela 1 (R$ 1.000,00)
    const pixRes = await app.inject({
      method: 'POST',
      url: '/api/v1/payments/transactions',
      headers: { cookie: ownerCookie },
      payload: {
        title: 'Sinal Pix Festa Rafael e Júlia',
        channel: 'pix_estatico_copia_cola',
        financeInstallmentId: installment1Id,
        bankAccountId,
        grossAmountCents: 100000,
        issueDate: '2026-12-15',
      },
    });
    expect(pixRes.statusCode).toBe(201);
    const pixTx = pixRes.json().item;
    expect(pixTx.code).toBe('PAG-0001');
    expect(pixTx.feeAmountCents).toBe(0);
    expect(pixTx.netAmountCents).toBe(100000);
    expect(pixTx.pixPayload.startsWith('000201')).toBe(true);
    expect(pixTx.pixPayload).toContain('11222333000181');
    pixChargeId = pixTx.id;

    // Baixa SVG offline do QR Code
    const qrRes = await app.inject({
      method: 'GET',
      url: `/api/v1/payments/transactions/${pixChargeId}/qr.svg`,
      headers: { cookie: ownerCookie },
    });
    expect(qrRes.statusCode).toBe(200);
    expect(qrRes.headers['content-type']).toContain('image/svg+xml');
    expect(qrRes.body).toContain('<svg');

    // Confirma recebimento Pix -> deve quitar Parcela 1 e atualizar saldo bancário
    const confirmRes = await app.inject({
      method: 'POST',
      url: `/api/v1/payments/transactions/${pixChargeId}/confirm`,
      headers: { cookie: ownerCookie },
      payload: {
        bankAccountId,
        settledDate: '2026-12-15',
        endToEndId: 'E11222333202612150001',
        autoSettleInstallment: true,
      },
    });
    expect(confirmRes.statusCode).toBe(200);
    expect(confirmRes.json().item.status).toBe('confirmada');
    expect(confirmRes.json().item.financeSettlementId).toBeTruthy();

    const inst1Db = await prisma.financeInstallment.findUnique({ where: { id: installment1Id } });
    expect(inst1Db!.status).toBe('paga');
    expect(inst1Db!.paidAmountCents).toBe(100000);

    const bankDb = await prisma.bankAccount.findUnique({ where: { id: bankAccountId } });
    expect(bankDb!.currentBalanceCents).toBe(100000);
  });

  it('calcula taxa da SumUp 3x, impede estorno sem permissão e executa estorno parcial e total com reversão financeira', async () => {
    // Venda parcelada 3x na SumUp (4,90% = 490 bps => taxa R$ 49,00 / líquido R$ 951,00)
    const cardRes = await app.inject({
      method: 'POST',
      url: '/api/v1/payments/transactions',
      headers: { cookie: ownerCookie },
      payload: {
        title: 'Parcela 2 Cartão SumUp 3x',
        channel: 'maquininha_credito_parcelado',
        terminalId,
        financeInstallmentId: installment2Id,
        bankAccountId,
        grossAmountCents: 100000,
        installmentsCount: 3,
        issueDate: '2026-12-15',
        cardBrandLabel: 'Visa',
        cardLast4: '4321',
        nsuOrAuthCode: 'SUMUP-998811',
        confirmImmediately: true,
      },
    });
    expect(cardRes.statusCode).toBe(201);
    const cardTx = cardRes.json().item;
    expect(cardTx.code).toBe('PAG-0002');
    expect(cardTx.feeBps).toBe(490);
    expect(cardTx.feeAmountCents).toBe(4900);
    expect(cardTx.netAmountCents).toBe(95100);
    expect(cardTx.status).toBe('confirmada');
    expect(cardTx.financeSettlementId).toBeTruthy();
    cardChargeId = cardTx.id;

    // Saldo bancário após confirmação: 100.000 + 100.000 = 200.000
    const bankAfterCard = await prisma.bankAccount.findUnique({ where: { id: bankAccountId } });
    expect(bankAfterCard!.currentBalanceCents).toBe(200000);

    // Usuário sem payments:approve recebe 403 ao tentar estornar
    const forbiddenRefund = await app.inject({
      method: 'POST',
      url: `/api/v1/payments/transactions/${cardChargeId}/refund`,
      headers: { cookie: financeUserCookie },
      payload: { refundAmountCents: 20000, reason: 'Tentativa sem alçada' },
    });
    expect(forbiddenRefund.statusCode).toBe(403);

    // Estorno parcial de R$ 300,00 (EST-0001)
    const partialRefund = await app.inject({
      method: 'POST',
      url: `/api/v1/payments/transactions/${cardChargeId}/refund`,
      headers: { cookie: ownerCookie },
      payload: {
        refundAmountCents: 30000,
        reason: 'Ajuste de desconto combinado',
        reverseFinanceSettlement: true,
      },
    });
    expect(partialRefund.statusCode).toBe(200);
    expect(partialRefund.json().item.status).toBe('estornada_parcial');
    expect(partialRefund.json().refund.refundCode).toBe('EST-0001');
    expect(partialRefund.json().refund.financeReversed).toBe(false);

    // Estorno do restante (R$ 700,00 -> EST-0002) deve estornar baixa financeira e voltar saldo para R$ 1.000,00
    const fullRefund = await app.inject({
      method: 'POST',
      url: `/api/v1/payments/transactions/${cardChargeId}/refund`,
      headers: { cookie: ownerCookie },
      payload: {
        refundAmountCents: 70000,
        reason: 'Troca de forma de pagamento pelo cliente',
        reverseFinanceSettlement: true,
      },
    });
    expect(fullRefund.statusCode).toBe(200);
    expect(fullRefund.json().item.status).toBe('estornada_total');
    expect(fullRefund.json().refund.refundCode).toBe('EST-0002');
    expect(fullRefund.json().refund.financeReversed).toBe(true);

    const inst2After = await prisma.financeInstallment.findUnique({ where: { id: installment2Id } });
    expect(inst2After!.paidAmountCents).toBe(0);

    const bankAfterRefund = await prisma.bankAccount.findUnique({ where: { id: bankAccountId } });
    expect(bankAfterRefund!.currentBalanceCents).toBe(100000);
  });

  it('concilia cobrança, exporta CSV de conciliação e executa exclusão lógica', async () => {
    const recRes = await app.inject({
      method: 'POST',
      url: `/api/v1/payments/transactions/${pixChargeId}/reconcile`,
      headers: { cookie: ownerCookie },
      payload: { reconciled: true, reconciledNote: 'Conferido no extrato Itaú 15/12' },
    });
    expect(recRes.statusCode).toBe(200);
    expect(recRes.json().item.reconciled).toBe(true);

    const csvRes = await app.inject({
      method: 'GET',
      url: '/api/v1/payments/reconciliation/export',
      headers: { cookie: ownerCookie },
    });
    expect(csvRes.statusCode).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.body).toContain('PAG-0001');
    expect(csvRes.body).toContain('PAG-0002');
    expect(csvRes.body).toContain('SumUp');

    const overviewRes = await app.inject({
      method: 'GET',
      url: '/api/v1/payments/overview',
      headers: { cookie: ownerCookie },
    });
    expect(overviewRes.statusCode).toBe(200);
    const kpis = overviewRes.json().kpis as {
      grossConfirmedCents: number;
      pixConfirmedCents: number;
      totalRefundedCents: number;
      reconciledCount: number;
    };
    expect(kpis.grossConfirmedCents).toBe(100000);
    expect(kpis.pixConfirmedCents).toBe(100000);
    expect(kpis.totalRefundedCents).toBe(100000);
    expect(kpis.reconciledCount).toBe(1);

    const delRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/payments/transactions/${cardChargeId}`,
      headers: { cookie: ownerCookie },
    });
    expect(delRes.statusCode).toBe(200);

    const afterDel = await app.inject({
      method: 'GET',
      url: `/api/v1/payments/transactions/${cardChargeId}`,
      headers: { cookie: ownerCookie },
    });
    expect(afterDel.statusCode).toBe(404);
  });
});
