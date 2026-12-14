import type { Prisma, PrismaClient } from '@prisma/client';
import {
  AppError,
  ErrorCode,
  addDaysIsoDate,
  addMonthsIsoDate,
  calculateLateCharges,
  computeInstallmentStatus,
  generateInstallmentSchedule,
  getSaoPauloDateKey,
  type BankTransferPayload,
  type CashFlowPeriod,
  type FinanceEntryCreatePayload,
  type InstallmentSettlePayload,
  type OpeningBalancesBatchPayload,
} from '@zinc/shared';
import { nextDocumentCode } from './culinary-recalc.js';

type PrismaDbClient = PrismaClient | Prisma.TransactionClient;

export interface FinanceActor {
  userId?: string | null;
  name?: string;
  email?: string;
  ipAddress?: string;
}

export async function recalculateBankAccountBalance(
  db: PrismaDbClient,
  bankAccountId: string,
): Promise<number> {
  const account = await db.bankAccount.findUnique({
    where: { id: bankAccountId },
  });
  if (!account || account.deletedAt) {
    return 0;
  }

  const [settlements, transfersOut, transfersIn] = await Promise.all([
    db.financeSettlement.findMany({
      where: { bankAccountId, reversedAt: null },
      select: {
        amountCents: true,
        entry: { select: { entryType: true, deletedAt: true } },
      },
    }),
    db.bankTransfer.findMany({
      where: { sourceAccountId: bankAccountId, reversedAt: null },
      select: { amountCents: true },
    }),
    db.bankTransfer.findMany({
      where: { targetAccountId: bankAccountId, reversedAt: null },
      select: { amountCents: true },
    }),
  ]);

  let balance = account.initialBalanceCents;
  for (const s of settlements) {
    if (s.entry.deletedAt) continue;
    if (s.entry.entryType === 'receber') {
      balance += s.amountCents;
    } else {
      balance -= s.amountCents;
    }
  }
  for (const t of transfersIn) {
    balance += t.amountCents;
  }
  for (const t of transfersOut) {
    balance -= t.amountCents;
  }

  await db.bankAccount.update({
    where: { id: bankAccountId },
    data: { currentBalanceCents: balance },
  });

  return balance;
}

export async function recalculateClientEventPaidAmount(
  db: PrismaDbClient,
  clientEventRecordId: string | null | undefined,
): Promise<void> {
  if (!clientEventRecordId) return;
  const eventRecord = await db.clientEventRecord.findUnique({
    where: { id: clientEventRecordId },
  });
  if (!eventRecord || eventRecord.deletedAt) return;

  const entries = await db.financeEntry.findMany({
    where: {
      companyId: 'singleton',
      clientEventRecordId,
      entryType: 'receber',
      deletedAt: null,
    },
    select: {
      settlements: {
        where: { reversedAt: null },
        select: { principalCents: true },
      },
    },
  });

  let paid = 0;
  for (const entry of entries) {
    for (const s of entry.settlements) {
      paid += s.principalCents;
    }
  }

  await db.clientEventRecord.update({
    where: { id: clientEventRecordId },
    data: { paidAmountCents: paid },
  });
}

export async function createFinanceEntryTx(
  db: PrismaDbClient,
  payload: FinanceEntryCreatePayload,
  actor: FinanceActor,
) {
  const chartAccount = await db.chartAccount.findFirst({
    where: { id: payload.chartAccountId, companyId: 'singleton', deletedAt: null },
  });
  if (!chartAccount) {
    throw new AppError(
      ErrorCode.NOT_FOUND,
      'Categoria do plano de contas não encontrada.',
      404,
    );
  }
  if (
    (payload.entryType === 'receber' && chartAccount.type !== 'receita') ||
    (payload.entryType === 'pagar' && chartAccount.type !== 'despesa')
  ) {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      `A categoria "${chartAccount.name}" é de ${chartAccount.type}, incompatível com ${payload.entryType === 'receber' ? 'conta a receber' : 'conta a pagar'}.`,
      400,
    );
  }

  if (payload.costCenterId) {
    const cc = await db.costCenter.findFirst({
      where: { id: payload.costCenterId, companyId: 'singleton', deletedAt: null },
    });
    if (!cc) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Centro de custo não encontrado.', 404);
    }
  }

  let resolvedCounterpartyName = payload.counterpartyName.trim();
  if (payload.clientId) {
    const client = await db.client.findFirst({
      where: { id: payload.clientId, companyId: 'singleton', deletedAt: null },
      select: { fullName: true },
    });
    if (!client) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Cliente vinculado não encontrado.', 404);
    }
    if (!resolvedCounterpartyName) resolvedCounterpartyName = client.fullName;
  }
  if (payload.supplierId) {
    const supplier = await db.supplier.findFirst({
      where: { id: payload.supplierId, companyId: 'singleton', deletedAt: null },
      select: { companyName: true, tradeName: true },
    });
    if (!supplier) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Fornecedor vinculado não encontrado.', 404);
    }
    if (!resolvedCounterpartyName) {
      resolvedCounterpartyName = supplier.tradeName || supplier.companyName;
    }
  }
  if (payload.employeeId) {
    const employee = await db.employee.findFirst({
      where: { id: payload.employeeId, companyId: 'singleton', deletedAt: null },
      select: { fullName: true },
    });
    if (!employee) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Integrante de equipe vinculado não encontrado.', 404);
    }
    if (!resolvedCounterpartyName) resolvedCounterpartyName = employee.fullName;
  }

  const customAmountsCents =
    payload.customInstallments && payload.customInstallments.length > 0
      ? payload.customInstallments.map((c) => c.amountCents)
      : undefined;

  let generated;
  try {
    generated = generateInstallmentSchedule({
      totalCents: payload.totalAmountCents,
      count: payload.installmentsCount,
      firstDueDate: payload.firstDueDate,
      interval: payload.installmentInterval,
      customAmountsCents,
    });
  } catch (err) {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      err instanceof Error ? err.message : 'Erro ao gerar parcelas do lançamento.',
      400,
    );
  }

  const finalInstallments = generated.map((item, idx) => {
    const custom = payload.customInstallments?.[idx];
    return {
      installmentNumber: item.installmentNumber,
      totalInstallments: item.totalInstallments,
      dueDate: custom?.dueDate ?? item.dueDate,
      amountCents: custom?.amountCents ?? item.amountCents,
      notes: custom?.notes ?? '',
    };
  });

  const code = await nextDocumentCode(db, 'FINANCE_ENTRY', 'FIN-');

  const created = await db.financeEntry.create({
    data: {
      companyId: 'singleton',
      code,
      entryType: payload.entryType,
      origin: payload.origin,
      title: payload.title,
      description: payload.description,
      counterpartyType: payload.counterpartyType,
      counterpartyName: resolvedCounterpartyName,
      clientId: payload.clientId ?? null,
      supplierId: payload.supplierId ?? null,
      employeeId: payload.employeeId ?? null,
      clientEventRecordId: payload.clientEventRecordId ?? null,
      chartAccountId: payload.chartAccountId,
      costCenterId: payload.costCenterId ?? null,
      defaultPaymentMethod: payload.defaultPaymentMethod,
      issueDate: payload.issueDate,
      totalAmountCents: payload.totalAmountCents,
      installmentsCount: finalInstallments.length,
      installmentInterval: finalInstallments.length === 1 ? 'unico' : payload.installmentInterval,
      finePercentBps: payload.finePercentBps,
      dailyInterestPercentBps: payload.dailyInterestPercentBps,
      isOpeningBalance: payload.isOpeningBalance,
      notes: payload.notes,
      createdByUserId: actor.userId ?? null,
      createdByName: actor.name ?? '',
      installments: {
        create: finalInstallments.map((inst) => ({
          companyId: 'singleton',
          installmentNumber: inst.installmentNumber,
          totalInstallments: inst.totalInstallments,
          dueDate: inst.dueDate,
          amountCents: inst.amountCents,
          status: 'aberta',
          notes: inst.notes,
        })),
      },
    },
    include: {
      chartAccount: true,
      costCenter: true,
      installments: { orderBy: { installmentNumber: 'asc' } },
    },
  });

  if (
    payload.confirmImmediateSettlement &&
    payload.immediateBankAccountId &&
    created.installments.length === 1
  ) {
    const singleInst = created.installments[0]!;
    await settleInstallmentTx(
      db,
      singleInst.id,
      {
        bankAccountId: payload.immediateBankAccountId,
        settledDate: payload.issueDate,
        principalCents: singleInst.amountCents,
        fineCents: 0,
        interestCents: 0,
        discountCents: 0,
        paymentMethod: payload.defaultPaymentMethod,
        notes: 'Liquidação imediata confirmada no lançamento.',
      },
      actor,
    );
  }

  return db.financeEntry.findUniqueOrThrow({
    where: { id: created.id },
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
}

export async function settleInstallmentTx(
  db: PrismaDbClient,
  installmentId: string,
  payload: InstallmentSettlePayload,
  actor: FinanceActor,
) {
  const installment = await db.financeInstallment.findFirst({
    where: {
      id: installmentId,
      companyId: 'singleton',
      entry: { deletedAt: null },
    },
    include: {
      entry: true,
    },
  });

  if (!installment) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Parcela financeira não encontrada.', 404);
  }
  if (installment.status === 'cancelada') {
    throw new AppError(ErrorCode.CONFLICT, 'Esta parcela está cancelada e não pode ser baixada.', 409);
  }

  const remainingPrincipal = Math.max(0, installment.amountCents - installment.paidAmountCents);
  if (remainingPrincipal === 0) {
    throw new AppError(ErrorCode.CONFLICT, 'Esta parcela já está totalmente quitada.', 409);
  }
  if (payload.principalCents > remainingPrincipal) {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      'O valor principal informado excede o saldo em aberto desta parcela.',
      400,
    );
  }

  const bankAccount = await db.bankAccount.findFirst({
    where: { id: payload.bankAccountId, companyId: 'singleton', deletedAt: null, active: true },
  });
  if (!bankAccount) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Conta bancária ou caixa ativo não encontrado.', 404);
  }

  const cashAmountCents = Math.max(
    0,
    payload.principalCents + payload.fineCents + payload.interestCents - payload.discountCents,
  );
  if (cashAmountCents <= 0) {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      'O desconto não pode anular ou superar o total líquido da baixa.',
      400,
    );
  }

  const settlement = await db.financeSettlement.create({
    data: {
      companyId: 'singleton',
      installmentId: installment.id,
      entryId: installment.entryId,
      bankAccountId: bankAccount.id,
      settledDate: payload.settledDate,
      amountCents: cashAmountCents,
      principalCents: payload.principalCents,
      fineCents: payload.fineCents,
      interestCents: payload.interestCents,
      discountCents: payload.discountCents,
      paymentMethod: payload.paymentMethod,
      notes: payload.notes,
      createdByUserId: actor.userId ?? null,
      createdByName: actor.name ?? '',
    },
    include: {
      bankAccount: { select: { id: true, name: true } },
    },
  });

  const nextPaidPrincipal = installment.paidAmountCents + payload.principalCents;
  const nextStatus = computeInstallmentStatus({
    amountCents: installment.amountCents,
    paidPrincipalCents: nextPaidPrincipal,
  });

  const updatedInstallment = await db.financeInstallment.update({
    where: { id: installment.id },
    data: {
      paidAmountCents: nextPaidPrincipal,
      finePaidCents: installment.finePaidCents + payload.fineCents,
      interestPaidCents: installment.interestPaidCents + payload.interestCents,
      discountCents: installment.discountCents + payload.discountCents,
      status: nextStatus,
    },
  });

  await recalculateBankAccountBalance(db, bankAccount.id);
  await recalculateClientEventPaidAmount(db, installment.entry.clientEventRecordId);

  return {
    settlement,
    installment: updatedInstallment,
    entry: installment.entry,
  };
}

export async function reverseSettlementTx(
  db: PrismaDbClient,
  settlementId: string,
  reason: string,
  actor: FinanceActor,
) {
  const settlement = await db.financeSettlement.findFirst({
    where: { id: settlementId, companyId: 'singleton' },
    include: {
      installment: true,
      entry: true,
    },
  });

  if (!settlement) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Baixa financeira não encontrada.', 404);
  }
  if (settlement.reversedAt) {
    throw new AppError(ErrorCode.CONFLICT, 'Esta baixa financeira já foi estornada.', 409);
  }

  const reversedSettlement = await db.financeSettlement.update({
    where: { id: settlement.id },
    data: {
      reversedAt: new Date(),
      reversedByUserId: actor.userId ?? null,
      reversedByName: actor.name ?? '',
      reverseReason: reason,
    },
  });

  const activeRemaining = await db.financeSettlement.findMany({
    where: { installmentId: settlement.installmentId, reversedAt: null },
    select: {
      principalCents: true,
      fineCents: true,
      interestCents: true,
      discountCents: true,
    },
  });

  let paidPrincipal = 0;
  let finePaid = 0;
  let interestPaid = 0;
  let discount = 0;
  for (const s of activeRemaining) {
    paidPrincipal += s.principalCents;
    finePaid += s.fineCents;
    interestPaid += s.interestCents;
    discount += s.discountCents;
  }

  const nextStatus = computeInstallmentStatus({
    amountCents: settlement.installment.amountCents,
    paidPrincipalCents: paidPrincipal,
    reversedOnly: activeRemaining.length === 0,
  });

  const updatedInstallment = await db.financeInstallment.update({
    where: { id: settlement.installmentId },
    data: {
      paidAmountCents: paidPrincipal,
      finePaidCents: finePaid,
      interestPaidCents: interestPaid,
      discountCents: discount,
      status: nextStatus,
    },
  });

  await recalculateBankAccountBalance(db, settlement.bankAccountId);
  await recalculateClientEventPaidAmount(db, settlement.entry.clientEventRecordId);

  return {
    settlement: reversedSettlement,
    installment: updatedInstallment,
  };
}

export async function createBankTransferTx(
  db: PrismaDbClient,
  payload: BankTransferPayload,
  actor: FinanceActor,
) {
  const [source, target] = await Promise.all([
    db.bankAccount.findFirst({
      where: { id: payload.sourceAccountId, companyId: 'singleton', deletedAt: null, active: true },
    }),
    db.bankAccount.findFirst({
      where: { id: payload.targetAccountId, companyId: 'singleton', deletedAt: null, active: true },
    }),
  ]);

  if (!source || !target) {
    throw new AppError(
      ErrorCode.NOT_FOUND,
      'Conta de origem ou destino não encontrada/inativa nesta empresa.',
      404,
    );
  }

  const code = await nextDocumentCode(db, 'BANK_TRANSFER', 'TRF-');

  const transfer = await db.bankTransfer.create({
    data: {
      companyId: 'singleton',
      code,
      sourceAccountId: source.id,
      targetAccountId: target.id,
      amountCents: payload.amountCents,
      transferDate: payload.transferDate,
      paymentMethod: payload.paymentMethod,
      description: payload.description,
      notes: payload.notes,
      createdByUserId: actor.userId ?? null,
      createdByName: actor.name ?? '',
    },
    include: {
      sourceAccount: { select: { id: true, name: true } },
      targetAccount: { select: { id: true, name: true } },
    },
  });

  await recalculateBankAccountBalance(db, source.id);
  await recalculateBankAccountBalance(db, target.id);

  return transfer;
}

export async function reverseBankTransferTx(
  db: PrismaDbClient,
  transferId: string,
  reason: string,
  actor: FinanceActor,
) {
  const transfer = await db.bankTransfer.findFirst({
    where: { id: transferId, companyId: 'singleton' },
  });
  if (!transfer) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Transferência entre contas não encontrada.', 404);
  }
  if (transfer.reversedAt) {
    throw new AppError(ErrorCode.CONFLICT, 'Esta transferência já foi estornada.', 409);
  }

  const updated = await db.bankTransfer.update({
    where: { id: transfer.id },
    data: {
      reversedAt: new Date(),
      reversedByUserId: actor.userId ?? null,
      reversedByName: actor.name ?? '',
      reverseReason: reason,
    },
  });

  await recalculateBankAccountBalance(db, transfer.sourceAccountId);
  await recalculateBankAccountBalance(db, transfer.targetAccountId);

  return updated;
}

export async function applyOpeningBalancesBatchTx(
  db: PrismaDbClient,
  payload: OpeningBalancesBatchPayload,
  actor: FinanceActor,
) {
  for (const acc of payload.accounts) {
    const existing = await db.bankAccount.findFirst({
      where: { id: acc.bankAccountId, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Conta/caixa informada não foi encontrada.', 404);
    }
    await db.bankAccount.update({
      where: { id: existing.id },
      data: {
        initialBalanceCents: acc.balanceCents,
        initialBalanceDate: payload.cutoffDate,
      },
    });
    await recalculateBankAccountBalance(db, existing.id);
  }

  const createdEntries = [];
  for (const title of payload.titles) {
    const created = await createFinanceEntryTx(
      db,
      {
        entryType: title.entryType,
        origin: 'saldo_inicial',
        title: title.title,
        description: `Implantação de saldo inicial (data de corte ${payload.cutoffDate})`,
        counterpartyType: title.clientId ? 'cliente' : title.supplierId ? 'fornecedor' : 'outro',
        counterpartyName: title.counterpartyName,
        clientId: title.clientId ?? null,
        supplierId: title.supplierId ?? null,
        employeeId: null,
        clientEventRecordId: null,
        chartAccountId: title.chartAccountId,
        costCenterId: title.costCenterId ?? null,
        defaultPaymentMethod: title.paymentMethod,
        issueDate: payload.cutoffDate,
        firstDueDate: title.dueDate,
        totalAmountCents: title.amountCents,
        installmentsCount: 1,
        installmentInterval: 'unico',
        finePercentBps: 200,
        dailyInterestPercentBps: 33,
        isOpeningBalance: true,
        notes: title.notes,
        confirmImmediateSettlement: false,
        immediateBankAccountId: null,
      },
      actor,
    );
    createdEntries.push(created);
  }

  return {
    updatedAccountsCount: payload.accounts.length,
    createdTitlesCount: createdEntries.length,
    cutoffDate: payload.cutoffDate,
  };
}

function getBucketRangeAndLabels(period: CashFlowPeriod, referenceDate: string) {
  const buckets: Array<{ key: string; label: string; startDate: string; endDate: string }> = [];

  if (period === 'semanal') {
    for (let i = 7; i >= 0; i -= 1) {
      const endDate = addDaysIsoDate(referenceDate, -(i * 7));
      const startDate = addDaysIsoDate(endDate, -6);
      const [, sm = '01', sd = '01'] = startDate.split('-');
      const [, em = '01', ed = '01'] = endDate.split('-');
      buckets.push({
        key: `${startDate}_${endDate}`,
        label: `${sd}/${sm}–${ed}/${em}`,
        startDate,
        endDate,
      });
    }
    return buckets;
  }

  if (period === 'anual') {
    const currentYear = Number(referenceDate.slice(0, 4)) || 2026;
    for (let y = currentYear - 4; y <= currentYear; y += 1) {
      buckets.push({
        key: String(y),
        label: String(y),
        startDate: `${y}-01-01`,
        endDate: `${y}-12-31`,
      });
    }
    return buckets;
  }

  // mensal (últimos 6 meses até o mês atual)
  const monthNames = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  const currentMonthAnchor = `${referenceDate.slice(0, 7)}-01`;
  for (let i = 5; i >= 0; i -= 1) {
    const startDate = addMonthsIsoDate(currentMonthAnchor, -i);
    const nextMonthStart = addMonthsIsoDate(startDate, 1);
    const endDate = addDaysIsoDate(nextMonthStart, -1);
    const year = startDate.slice(2, 4);
    const monthIndex = Math.max(0, Math.min(11, Number(startDate.slice(5, 7)) - 1));
    buckets.push({
      key: startDate.slice(0, 7),
      label: `${monthNames[monthIndex]}/${year}`,
      startDate,
      endDate,
    });
  }
  return buckets;
}

export async function buildFinanceOverview(
  prisma: PrismaClient,
  period: CashFlowPeriod,
  referenceDate = getSaoPauloDateKey(),
) {
  const buckets = getBucketRangeAndLabels(period, referenceDate);
  const globalStart = buckets[0]?.startDate ?? referenceDate;
  const globalEnd = buckets[buckets.length - 1]?.endDate ?? referenceDate;

  const [accounts, settlements, openInstallments, recentTransfers] = await Promise.all([
    prisma.bankAccount.findMany({
      where: { companyId: 'singleton', deletedAt: null },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    }),
    prisma.financeSettlement.findMany({
      where: {
        companyId: 'singleton',
        reversedAt: null,
        settledDate: { gte: globalStart, lte: globalEnd },
        entry: { deletedAt: null },
      },
      include: {
        entry: {
          select: {
            entryType: true,
            title: true,
            chartAccount: { select: { name: true, type: true } },
          },
        },
        bankAccount: { select: { name: true } },
      },
      orderBy: [{ settledDate: 'desc' }, { createdAt: 'desc' }],
    }),
    prisma.financeInstallment.findMany({
      where: {
        companyId: 'singleton',
        status: { in: ['aberta', 'parcial', 'estornada'] },
        entry: { deletedAt: null },
      },
      include: {
        entry: {
          select: {
            entryType: true,
            finePercentBps: true,
            dailyInterestPercentBps: true,
          },
        },
      },
    }),
    prisma.bankTransfer.findMany({
      where: { companyId: 'singleton', reversedAt: null },
      include: {
        sourceAccount: { select: { name: true } },
        targetAccount: { select: { name: true } },
      },
      orderBy: [{ transferDate: 'desc' }, { createdAt: 'desc' }],
      take: 10,
    }),
  ]);

  let receivedInCents = 0;
  let paidOutCents = 0;
  const expenseByCategoryMap = new Map<string, number>();
  const revenueByCategoryMap = new Map<string, number>();

  for (const s of settlements) {
    if (s.entry.entryType === 'receber') {
      receivedInCents += s.amountCents;
      const key = s.entry.chartAccount.name;
      revenueByCategoryMap.set(key, (revenueByCategoryMap.get(key) ?? 0) + s.amountCents);
    } else {
      paidOutCents += s.amountCents;
      const key = s.entry.chartAccount.name;
      expenseByCategoryMap.set(key, (expenseByCategoryMap.get(key) ?? 0) + s.amountCents);
    }
  }

  let openReceivableCents = 0;
  let openPayableCents = 0;
  let overdueReceivableCents = 0;
  let overduePayableCents = 0;

  for (const inst of openInstallments) {
    const charges = calculateLateCharges({
      principalCents: inst.amountCents,
      paidPrincipalCents: inst.paidAmountCents,
      dueDate: inst.dueDate,
      referenceDate,
      finePercentBps: inst.entry.finePercentBps,
      dailyInterestPercentBps: inst.entry.dailyInterestPercentBps,
    });
    if (inst.entry.entryType === 'receber') {
      openReceivableCents += charges.outstandingPrincipalCents;
      if (charges.daysOverdue > 0) {
        overdueReceivableCents += charges.outstandingPrincipalCents;
      }
    } else {
      openPayableCents += charges.outstandingPrincipalCents;
      if (charges.daysOverdue > 0) {
        overduePayableCents += charges.outstandingPrincipalCents;
      }
    }
  }

  const totalCashBalanceCents = accounts
    .filter((a) => a.active)
    .reduce((sum, a) => sum + a.currentBalanceCents, 0);

  const series = buckets.map((bucket) => {
    let entradas = 0;
    let saidas = 0;
    for (const s of settlements) {
      if (s.settledDate >= bucket.startDate && s.settledDate <= bucket.endDate) {
        if (s.entry.entryType === 'receber') {
          entradas += s.amountCents;
        } else {
          saidas += s.amountCents;
        }
      }
    }
    return {
      key: bucket.key,
      label: bucket.label,
      startDate: bucket.startDate,
      endDate: bucket.endDate,
      receivedCents: entradas,
      paidCents: saidas,
      netCents: entradas - saidas,
    };
  });

  const expenseBreakdown = Array.from(expenseByCategoryMap.entries())
    .map(([label, valueCents]) => ({ label, valueCents }))
    .sort((a, b) => b.valueCents - a.valueCents);

  const revenueBreakdown = Array.from(revenueByCategoryMap.entries())
    .map(([label, valueCents]) => ({ label, valueCents }))
    .sort((a, b) => b.valueCents - a.valueCents);

  return {
    period,
    referenceDate,
    rangeStart: globalStart,
    rangeEnd: globalEnd,
    kpis: {
      receivedInCents,
      paidOutCents,
      cashResultCents: receivedInCents - paidOutCents,
      totalCashBalanceCents,
      openReceivableCents,
      openPayableCents,
      netOpenBalanceCents: openReceivableCents - openPayableCents,
      overdueReceivableCents,
      overduePayableCents,
    },
    series,
    expenseBreakdown,
    revenueBreakdown,
    accounts,
    recentSettlements: settlements.slice(0, 12),
    recentTransfers,
  };
}
