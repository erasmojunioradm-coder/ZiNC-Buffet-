import type { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import {
  AppError,
  CASH_FLOW_PERIODS,
  ErrorCode,
  bankAccountSchema,
  bankTransferSchema,
  calculateLateCharges,
  chartAccountSchema,
  costCenterSchema,
  financeEntryCreateSchema,
  getSaoPauloDateKey,
  installmentSettleSchema,
  openingBalancesBatchSchema,
  settlementReverseSchema,
  type CashFlowPeriod,
} from '@zinc/shared';
import { requireAnyPermission, requirePermission } from '../auth/session.js';
import { recordAudit } from '../services/audit.js';
import {
  applyOpeningBalancesBatchTx,
  buildFinanceOverview,
  createBankTransferTx,
  createFinanceEntryTx,
  recalculateBankAccountBalance,
  reverseBankTransferTx,
  reverseSettlementTx,
  settleInstallmentTx,
} from '../services/finance.js';

export function registerFinanceRoutes(app: FastifyInstance, prisma: PrismaClient): void {
  // -------------------------------------------------------------------------
  // Visão geral ("Contas e Fluxo")
  // -------------------------------------------------------------------------
  app.get('/api/v1/finance/overview', async (request) => {
    requirePermission(request, 'finance:view');
    const query = request.query as { period?: string; referenceDate?: string };
    const period: CashFlowPeriod = (CASH_FLOW_PERIODS as readonly string[]).includes(
      query.period ?? '',
    )
      ? (query.period as CashFlowPeriod)
      : 'mensal';
    const referenceDate =
      query.referenceDate && /^\d{4}-\d{2}-\d{2}$/.test(query.referenceDate)
        ? query.referenceDate
        : getSaoPauloDateKey();

    return buildFinanceOverview(prisma, period, referenceDate);
  });

  // -------------------------------------------------------------------------
  // Plano de contas (Receitas e Despesas)
  // -------------------------------------------------------------------------
  app.get('/api/v1/finance/chart-accounts', async (request) => {
    requirePermission(request, 'finance:view');
    const query = request.query as { type?: string; includeInactive?: string };
    const where: Record<string, unknown> = {
      companyId: 'singleton',
      deletedAt: null,
    };
    if (query.type === 'receita' || query.type === 'despesa') {
      where.type = query.type;
    }
    if (query.includeInactive !== 'true') {
      where.active = true;
    }

    const items = await prisma.chartAccount.findMany({
      where,
      orderBy: [{ type: 'asc' }, { code: 'asc' }, { name: 'asc' }],
    });
    return { items };
  });

  app.post('/api/v1/finance/chart-accounts', async (request, reply) => {
    const auth = requirePermission(request, 'finance:create');
    const body = chartAccountSchema.parse(request.body);

    const created = await prisma.chartAccount.create({
      data: {
        companyId: 'singleton',
        code: body.code,
        name: body.name,
        type: body.type,
        parentGroup: body.parentGroup,
        active: body.active,
      },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'CHART_ACCOUNT_CREATED',
      entityType: 'ChartAccount',
      entityId: created.id,
      summary: `Categoria financeira "${created.name}" (${created.type}) criada.`,
      after: created,
      ipAddress: request.ip,
    });

    return reply.status(201).send({ item: created });
  });

  app.put('/api/v1/finance/chart-accounts/:id', async (request) => {
    const auth = requirePermission(request, 'finance:edit');
    const { id } = request.params as { id: string };
    const body = chartAccountSchema.parse(request.body);

    const existing = await prisma.chartAccount.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Categoria financeira não encontrada.', 404);
    }

    const updated = await prisma.chartAccount.update({
      where: { id },
      data: {
        code: body.code,
        name: body.name,
        type: body.type,
        parentGroup: body.parentGroup,
        active: body.active,
      },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'CHART_ACCOUNT_UPDATED',
      entityType: 'ChartAccount',
      entityId: updated.id,
      summary: `Categoria financeira "${updated.name}" atualizada.`,
      before: existing,
      after: updated,
      ipAddress: request.ip,
    });

    return { item: updated };
  });

  app.delete('/api/v1/finance/chart-accounts/:id', async (request) => {
    const auth = requirePermission(request, 'finance:delete');
    const { id } = request.params as { id: string };

    const existing = await prisma.chartAccount.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Categoria financeira não encontrada.', 404);
    }

    const usedCount = await prisma.financeEntry.count({
      where: { chartAccountId: id, deletedAt: null },
    });
    if (usedCount > 0) {
      throw new AppError(
        ErrorCode.CONFLICT,
        'Esta categoria possui lançamentos vinculados e deve ser apenas inativada.',
        409,
      );
    }

    await prisma.chartAccount.update({
      where: { id },
      data: { active: false, deletedAt: new Date() },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'CHART_ACCOUNT_DELETED',
      entityType: 'ChartAccount',
      entityId: id,
      summary: `Categoria financeira "${existing.name}" excluída logicamente.`,
      before: existing,
      ipAddress: request.ip,
    });

    return { ok: true };
  });

  // -------------------------------------------------------------------------
  // Centros de Custo (por Evento/Festa ou Administrativo)
  // -------------------------------------------------------------------------
  app.get('/api/v1/finance/cost-centers', async (request) => {
    requirePermission(request, 'finance:view');
    const query = request.query as { type?: string; includeInactive?: string };
    const where: Record<string, unknown> = {
      companyId: 'singleton',
      deletedAt: null,
    };
    if (query.type === 'evento_festa' || query.type === 'administrativo') {
      where.type = query.type;
    }
    if (query.includeInactive !== 'true') {
      where.active = true;
    }

    const items = await prisma.costCenter.findMany({
      where,
      orderBy: [{ type: 'asc' }, { name: 'asc' }],
    });
    return { items };
  });

  app.post('/api/v1/finance/cost-centers', async (request, reply) => {
    const auth = requirePermission(request, 'finance:create');
    const body = costCenterSchema.parse(request.body);

    const created = await prisma.costCenter.create({
      data: {
        companyId: 'singleton',
        code: body.code,
        name: body.name,
        type: body.type,
        clientEventRecordId: body.clientEventRecordId ?? null,
        eventDate: body.eventDate,
        notes: body.notes,
        active: body.active,
      },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'COST_CENTER_CREATED',
      entityType: 'CostCenter',
      entityId: created.id,
      summary: `Centro de custo "${created.name}" criado.`,
      after: created,
      ipAddress: request.ip,
    });

    return reply.status(201).send({ item: created });
  });

  app.put('/api/v1/finance/cost-centers/:id', async (request) => {
    const auth = requirePermission(request, 'finance:edit');
    const { id } = request.params as { id: string };
    const body = costCenterSchema.parse(request.body);

    const existing = await prisma.costCenter.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Centro de custo não encontrado.', 404);
    }

    const updated = await prisma.costCenter.update({
      where: { id },
      data: {
        code: body.code,
        name: body.name,
        type: body.type,
        clientEventRecordId: body.clientEventRecordId ?? null,
        eventDate: body.eventDate,
        notes: body.notes,
        active: body.active,
      },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'COST_CENTER_UPDATED',
      entityType: 'CostCenter',
      entityId: updated.id,
      summary: `Centro de custo "${updated.name}" atualizado.`,
      before: existing,
      after: updated,
      ipAddress: request.ip,
    });

    return { item: updated };
  });

  app.delete('/api/v1/finance/cost-centers/:id', async (request) => {
    const auth = requirePermission(request, 'finance:delete');
    const { id } = request.params as { id: string };

    const existing = await prisma.costCenter.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Centro de custo não encontrado.', 404);
    }

    await prisma.costCenter.update({
      where: { id },
      data: { active: false, deletedAt: new Date() },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'COST_CENTER_DELETED',
      entityType: 'CostCenter',
      entityId: id,
      summary: `Centro de custo "${existing.name}" excluído logicamente.`,
      before: existing,
      ipAddress: request.ip,
    });

    return { ok: true };
  });

  // -------------------------------------------------------------------------
  // Contas bancárias, caixas e carteiras + Transferências (mesma empresa)
  // -------------------------------------------------------------------------
  app.get('/api/v1/finance/bank-accounts', async (request) => {
    requirePermission(request, 'finance:view');
    const query = request.query as { includeInactive?: string };
    const items = await prisma.bankAccount.findMany({
      where: {
        companyId: 'singleton',
        deletedAt: null,
        ...(query.includeInactive === 'true' ? {} : { active: true }),
      },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    });
    return { items };
  });

  app.post('/api/v1/finance/bank-accounts', async (request, reply) => {
    const auth = requirePermission(request, 'finance:create');
    const body = bankAccountSchema.parse(request.body);

    const created = await prisma.$transaction(async (tx) => {
      if (body.isDefault) {
        await tx.bankAccount.updateMany({
          where: { companyId: 'singleton', isDefault: true },
          data: { isDefault: false },
        });
      }
      return tx.bankAccount.create({
        data: {
          companyId: 'singleton',
          name: body.name,
          accountType: body.accountType,
          bankName: body.bankName,
          branch: body.branch,
          accountNumber: body.accountNumber,
          initialBalanceCents: body.initialBalanceCents,
          initialBalanceDate: body.initialBalanceDate || getSaoPauloDateKey(),
          currentBalanceCents: body.initialBalanceCents,
          isDefault: body.isDefault,
          active: body.active,
        },
      });
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'BANK_ACCOUNT_CREATED',
      entityType: 'BankAccount',
      entityId: created.id,
      summary: `Conta/caixa "${created.name}" cadastrada com saldo inicial de R$ ${(created.initialBalanceCents / 100).toFixed(2)}.`,
      after: created,
      ipAddress: request.ip,
    });

    return reply.status(201).send({ item: created });
  });

  app.put('/api/v1/finance/bank-accounts/:id', async (request) => {
    const auth = requirePermission(request, 'finance:edit');
    const { id } = request.params as { id: string };
    const body = bankAccountSchema.parse(request.body);

    const existing = await prisma.bankAccount.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Conta bancária ou caixa não encontrada.', 404);
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (body.isDefault) {
        await tx.bankAccount.updateMany({
          where: { companyId: 'singleton', id: { not: id }, isDefault: true },
          data: { isDefault: false },
        });
      }
      await tx.bankAccount.update({
        where: { id },
        data: {
          name: body.name,
          accountType: body.accountType,
          bankName: body.bankName,
          branch: body.branch,
          accountNumber: body.accountNumber,
          initialBalanceCents: body.initialBalanceCents,
          initialBalanceDate: body.initialBalanceDate || existing.initialBalanceDate,
          isDefault: body.isDefault,
          active: body.active,
        },
      });
      await recalculateBankAccountBalance(tx, id);
      return tx.bankAccount.findUniqueOrThrow({ where: { id } });
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'BANK_ACCOUNT_UPDATED',
      entityType: 'BankAccount',
      entityId: updated.id,
      summary: `Conta/caixa "${updated.name}" atualizada.`,
      before: existing,
      after: updated,
      ipAddress: request.ip,
    });

    return { item: updated };
  });

  app.delete('/api/v1/finance/bank-accounts/:id', async (request) => {
    const auth = requirePermission(request, 'finance:delete');
    const { id } = request.params as { id: string };

    const existing = await prisma.bankAccount.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Conta bancária ou caixa não encontrada.', 404);
    }

    const [settlementsCount, transfersCount] = await Promise.all([
      prisma.financeSettlement.count({ where: { bankAccountId: id } }),
      prisma.bankTransfer.count({
        where: { OR: [{ sourceAccountId: id }, { targetAccountId: id }] },
      }),
    ]);

    if (settlementsCount > 0 || transfersCount > 0) {
      throw new AppError(
        ErrorCode.CONFLICT,
        'Esta conta já possui movimentações registradas e pode apenas ser inativada.',
        409,
      );
    }

    await prisma.bankAccount.update({
      where: { id },
      data: { active: false, isDefault: false, deletedAt: new Date() },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'BANK_ACCOUNT_DELETED',
      entityType: 'BankAccount',
      entityId: id,
      summary: `Conta/caixa "${existing.name}" excluída logicamente.`,
      before: existing,
      ipAddress: request.ip,
    });

    return { ok: true };
  });

  app.get('/api/v1/finance/transfers', async (request) => {
    requirePermission(request, 'finance:view');
    const items = await prisma.bankTransfer.findMany({
      where: { companyId: 'singleton' },
      include: {
        sourceAccount: { select: { id: true, name: true, accountType: true } },
        targetAccount: { select: { id: true, name: true, accountType: true } },
      },
      orderBy: [{ transferDate: 'desc' }, { createdAt: 'desc' }],
      take: 100,
    });
    return { items };
  });

  app.post('/api/v1/finance/transfers', async (request, reply) => {
    const auth = requirePermission(request, 'finance:create');
    const body = bankTransferSchema.parse(request.body);

    const created = await prisma.$transaction((tx) =>
      createBankTransferTx(tx, body, {
        userId: auth.userId,
        name: auth.name,
        email: auth.email,
        ipAddress: request.ip,
      }),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'BANK_TRANSFER_CREATED',
      entityType: 'BankTransfer',
      entityId: created.id,
      summary: `Transferência ${created.code} de "${created.sourceAccount.name}" para "${created.targetAccount.name}" (${created.amountCents} centavos).`,
      after: created,
      ipAddress: request.ip,
    });

    return reply.status(201).send({ item: created });
  });

  app.post('/api/v1/finance/transfers/:id/reverse', async (request) => {
    const auth = requireAnyPermission(request, ['finance:approve', 'finance:delete']);
    const { id } = request.params as { id: string };
    const body = settlementReverseSchema.parse(request.body);

    const updated = await prisma.$transaction((tx) =>
      reverseBankTransferTx(tx, id, body.reason, {
        userId: auth.userId,
        name: auth.name,
        email: auth.email,
        ipAddress: request.ip,
      }),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'BANK_TRANSFER_REVERSED',
      entityType: 'BankTransfer',
      entityId: updated.id,
      summary: `Transferência ${updated.code} estornada. Motivo: ${body.reason}`,
      after: updated,
      ipAddress: request.ip,
    });

    return { item: updated };
  });

  // -------------------------------------------------------------------------
  // Lançamentos, Parcelas (Contas a Receber e a Pagar), Baixas e Estornos
  // -------------------------------------------------------------------------
  app.get('/api/v1/finance/entries', async (request) => {
    requirePermission(request, 'finance:view');
    const query = request.query as {
      entryType?: string;
      origin?: string;
      search?: string;
      chartAccountId?: string;
      costCenterId?: string;
    };

    const where: Record<string, unknown> = {
      companyId: 'singleton',
      deletedAt: null,
    };
    if (query.entryType === 'receber' || query.entryType === 'pagar') {
      where.entryType = query.entryType;
    }
    if (query.origin) {
      where.origin = query.origin;
    }
    if (query.chartAccountId) {
      where.chartAccountId = query.chartAccountId;
    }
    if (query.costCenterId) {
      where.costCenterId = query.costCenterId;
    }
    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { code: { contains: term } },
        { title: { contains: term } },
        { counterpartyName: { contains: term } },
      ];
    }

    const items = await prisma.financeEntry.findMany({
      where,
      include: {
        chartAccount: { select: { id: true, code: true, name: true, type: true } },
        costCenter: { select: { id: true, code: true, name: true, type: true } },
        installments: {
          orderBy: { installmentNumber: 'asc' },
          include: {
            settlements: {
              orderBy: { createdAt: 'desc' },
              include: { bankAccount: { select: { id: true, name: true } } },
            },
          },
        },
      },
      orderBy: [{ issueDate: 'desc' }, { createdAt: 'desc' }],
      take: 250,
    });

    return { items };
  });

  app.get('/api/v1/finance/entries/:id', async (request) => {
    requirePermission(request, 'finance:view');
    const { id } = request.params as { id: string };
    const today = getSaoPauloDateKey();

    const entry = await prisma.financeEntry.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
      include: {
        chartAccount: true,
        costCenter: true,
        installments: {
          orderBy: { installmentNumber: 'asc' },
          include: {
            settlements: {
              orderBy: { createdAt: 'desc' },
              include: { bankAccount: { select: { id: true, name: true } } },
            },
          },
        },
      },
    });

    if (!entry) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Lançamento financeiro não encontrado.', 404);
    }

    const installmentsWithCharges = entry.installments.map((inst) => ({
      ...inst,
      lateCharges: calculateLateCharges({
        principalCents: inst.amountCents,
        paidPrincipalCents: inst.paidAmountCents,
        dueDate: inst.dueDate,
        referenceDate: today,
        finePercentBps: entry.finePercentBps,
        dailyInterestPercentBps: entry.dailyInterestPercentBps,
      }),
    }));

    return {
      item: {
        ...entry,
        installments: installmentsWithCharges,
      },
    };
  });

  app.get('/api/v1/finance/installments', async (request) => {
    requirePermission(request, 'finance:view');
    const query = request.query as {
      entryType?: string;
      status?: string;
      origin?: string;
      search?: string;
      overdueOnly?: string;
      startDate?: string;
      endDate?: string;
    };

    const today = getSaoPauloDateKey();
    const entryWhere: Record<string, unknown> = { deletedAt: null };
    if (query.entryType === 'receber' || query.entryType === 'pagar') {
      entryWhere.entryType = query.entryType;
    }
    if (query.origin) {
      entryWhere.origin = query.origin;
    }
    if (query.search?.trim()) {
      const term = query.search.trim();
      entryWhere.OR = [
        { code: { contains: term } },
        { title: { contains: term } },
        { counterpartyName: { contains: term } },
      ];
    }

    const where: Record<string, unknown> = {
      companyId: 'singleton',
      entry: entryWhere,
    };
    if (query.status && query.status !== 'todas') {
      if (query.status === 'abertas') {
        where.status = { in: ['aberta', 'parcial', 'estornada'] };
      } else {
        where.status = query.status;
      }
    }
    if (query.startDate && /^\d{4}-\d{2}-\d{2}$/.test(query.startDate)) {
      where.dueDate = { ...((where.dueDate as object) || {}), gte: query.startDate };
    }
    if (query.endDate && /^\d{4}-\d{2}-\d{2}$/.test(query.endDate)) {
      where.dueDate = { ...((where.dueDate as object) || {}), lte: query.endDate };
    }

    const rawInstallments = await prisma.financeInstallment.findMany({
      where,
      include: {
        entry: {
          include: {
            chartAccount: { select: { id: true, code: true, name: true, type: true } },
            costCenter: { select: { id: true, code: true, name: true, type: true } },
          },
        },
        settlements: {
          orderBy: { createdAt: 'desc' },
          include: { bankAccount: { select: { id: true, name: true } } },
        },
      },
      orderBy: [{ dueDate: 'asc' }, { installmentNumber: 'asc' }],
      take: 400,
    });

    const entryIds = Array.from(new Set(rawInstallments.map((i) => i.entryId)));
    const instIds = rawInstallments.map((i) => i.id);

    const attachmentRows =
      instIds.length > 0
        ? await prisma.attachment.findMany({
            where: {
              companyId: 'singleton',
              deletedAt: null,
              OR: [
                { entityType: 'FinanceEntry', entityId: { in: entryIds } },
                { entityType: 'FinanceInstallment', entityId: { in: instIds } },
              ],
            },
            select: { entityType: true, entityId: true },
          })
        : [];

    const entryAttCount = new Map<string, number>();
    const instAttCount = new Map<string, number>();
    for (const att of attachmentRows) {
      if (att.entityType === 'FinanceEntry') {
        entryAttCount.set(att.entityId, (entryAttCount.get(att.entityId) ?? 0) + 1);
      } else {
        instAttCount.set(att.entityId, (instAttCount.get(att.entityId) ?? 0) + 1);
      }
    }

    const items = rawInstallments
      .map((inst) => {
        const lateCharges = calculateLateCharges({
          principalCents: inst.amountCents,
          paidPrincipalCents: inst.paidAmountCents,
          dueDate: inst.dueDate,
          referenceDate: today,
          finePercentBps: inst.entry.finePercentBps,
          dailyInterestPercentBps: inst.entry.dailyInterestPercentBps,
        });
        const isOverdue =
          lateCharges.daysOverdue > 0 &&
          (inst.status === 'aberta' || inst.status === 'parcial' || inst.status === 'estornada');

        return {
          ...inst,
          lateCharges,
          isOverdue,
          attachmentsCount:
            (entryAttCount.get(inst.entryId) ?? 0) + (instAttCount.get(inst.id) ?? 0),
        };
      })
      .filter((item) => (query.overdueOnly === 'true' ? item.isOverdue : true));

    return { items, referenceDate: today };
  });

  app.post('/api/v1/finance/entries', async (request, reply) => {
    const auth = requirePermission(request, 'finance:create');
    const body = financeEntryCreateSchema.parse(request.body);

    const created = await prisma.$transaction((tx) =>
      createFinanceEntryTx(tx, body, {
        userId: auth.userId,
        name: auth.name,
        email: auth.email,
        ipAddress: request.ip,
      }),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'FINANCE_ENTRY_CREATED',
      entityType: 'FinanceEntry',
      entityId: created.id,
      summary: `Lançamento ${created.code} (${created.entryType}, ${created.installmentsCount}x) "${created.title}" criado (${created.totalAmountCents} centavos).`,
      after: {
        id: created.id,
        code: created.code,
        entryType: created.entryType,
        origin: created.origin,
        totalAmountCents: created.totalAmountCents,
        installmentsCount: created.installmentsCount,
      },
      ipAddress: request.ip,
    });

    return reply.status(201).send({ item: created });
  });

  app.delete('/api/v1/finance/entries/:id', async (request) => {
    const auth = requirePermission(request, 'finance:delete');
    const { id } = request.params as { id: string };

    const existing = await prisma.financeEntry.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
      include: {
        settlements: { where: { reversedAt: null } },
      },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Lançamento financeiro não encontrado.', 404);
    }

    if (existing.settlements.length > 0) {
      throw new AppError(
        ErrorCode.CONFLICT,
        'Estorne as baixas ativas antes de cancelar/excluir este lançamento.',
        409,
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.financeEntry.update({
        where: { id },
        data: { deletedAt: new Date() },
      });
      await tx.financeInstallment.updateMany({
        where: { entryId: id },
        data: { status: 'cancelada' },
      });
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'FINANCE_ENTRY_DELETED',
      entityType: 'FinanceEntry',
      entityId: id,
      summary: `Lançamento ${existing.code} "${existing.title}" cancelado/excluído logicamente.`,
      before: { id: existing.id, code: existing.code, title: existing.title },
      ipAddress: request.ip,
    });

    return { ok: true };
  });

  app.post('/api/v1/finance/installments/:id/settle', async (request, reply) => {
    const auth = requirePermission(request, 'finance:edit');
    const { id } = request.params as { id: string };
    const body = installmentSettleSchema.parse(request.body);

    const result = await prisma.$transaction((tx) =>
      settleInstallmentTx(tx, id, body, {
        userId: auth.userId,
        name: auth.name,
        email: auth.email,
        ipAddress: request.ip,
      }),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'FINANCE_INSTALLMENT_SETTLED',
      entityType: 'FinanceSettlement',
      entityId: result.settlement.id,
      summary: `Baixa (${result.installment.status}) na parcela ${result.installment.installmentNumber}/${result.installment.totalInstallments} de ${result.entry.code}: principal ${result.settlement.principalCents}c, líquido ${result.settlement.amountCents}c via ${result.settlement.paymentMethod}.`,
      after: result.settlement,
      ipAddress: request.ip,
    });

    return reply.status(201).send(result);
  });

  app.post('/api/v1/finance/settlements/:id/reverse', async (request) => {
    const auth = requireAnyPermission(request, ['finance:approve', 'finance:delete']);
    const { id } = request.params as { id: string };
    const body = settlementReverseSchema.parse(request.body);

    const result = await prisma.$transaction((tx) =>
      reverseSettlementTx(tx, id, body.reason, {
        userId: auth.userId,
        name: auth.name,
        email: auth.email,
        ipAddress: request.ip,
      }),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'FINANCE_SETTLEMENT_REVERSED',
      entityType: 'FinanceSettlement',
      entityId: result.settlement.id,
      summary: `Baixa financeira estornada (${result.settlement.amountCents}c). Motivo: ${body.reason}`,
      after: result.settlement,
      ipAddress: request.ip,
    });

    return result;
  });

  // -------------------------------------------------------------------------
  // Saldos iniciais (implantação)
  // -------------------------------------------------------------------------
  app.post('/api/v1/finance/opening-balances', async (request, reply) => {
    const auth = requirePermission(request, 'finance:create');
    const body = openingBalancesBatchSchema.parse(request.body);

    const summary = await prisma.$transaction((tx) =>
      applyOpeningBalancesBatchTx(tx, body, {
        userId: auth.userId,
        name: auth.name,
        email: auth.email,
        ipAddress: request.ip,
      }),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'FINANCE_OPENING_BALANCES_APPLIED',
      entityType: 'FinanceEntry',
      summary: `Saldos iniciais aplicados na data de corte ${summary.cutoffDate}: ${summary.updatedAccountsCount} conta(s)/caixa(s) e ${summary.createdTitlesCount} título(s) em aberto.`,
      after: summary,
      ipAddress: request.ip,
    });

    return reply.status(201).send(summary);
  });
}
