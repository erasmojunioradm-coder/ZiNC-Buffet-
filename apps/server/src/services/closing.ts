import type { Prisma, PrismaClient } from '@prisma/client';
import {
  AppError,
  CLOSING_ITEM_TYPE_LABELS,
  CLOSING_PAYER_LABELS,
  CLOSING_STATUS_LABELS,
  ErrorCode,
  calculateEventClosingSummary,
  formatFeePercentBps,
  getSaoPauloDateKey,
  summarizeClosingsOverview,
  type ClosingItemType,
  type ClosingStatus,
  type EventClosingConcludePayload,
  type EventClosingCreatePayload,
  type EventClosingItemCreatePayload,
  type EventClosingUpdatePayload,
} from '@zinc/shared';
import { nextDocumentCode } from './culinary-recalc.js';
import { createFinanceEntryTx, type FinanceActor } from './finance.js';
import type { ClosingPdfInput, ClosingPdfMode } from './pdf-closing.js';

type PrismaDbClient = PrismaClient | Prisma.TransactionClient;

export interface ClosingSnapshotData {
  syncedAt: string;
  contracts: Array<{ id: string; code: string; title: string; status: string; finalAmountCents: number }>;
  payments: Array<{ id: string; code: string; title: string; channel: string; grossAmountCents: number; feeAmountCents: number; netAmountCents: number; refundedAmountCents: number }>;
  financeEntries: Array<{ id: string; code: string; title: string; entryType: string; totalAmountCents: number; issueDate: string }>;
  requisitions: Array<{ id: string; code: string; status: string; estimatedCostCents: number; itemsCount: number }>;
  commissions: Array<{ id: string; consultantName: string; contractCode: string; commissionAmountCents: number; status: string }>;
}

async function gatherEventBaseSnapshotTx(
  db: PrismaDbClient,
  buffetEventId: string,
  excludeFinanceEntryIds: string[] = [],
) {
  const ev = await db.buffetEvent.findFirst({
    where: { id: buffetEventId, companyId: 'singleton', deletedAt: null },
    include: {
      client: { select: { id: true, fullName: true } },
      eventContracts: {
        where: { deletedAt: null, status: { notIn: ['cancelado', 'distrato'] } },
        orderBy: [{ createdAt: 'desc' }],
        select: { id: true, code: true, title: true, status: true, finalAmountCents: true },
      },
      paymentTransactions: {
        where: {
          deletedAt: null,
          status: { in: ['confirmada', 'estornada_parcial'] },
        },
        select: {
          id: true,
          code: true,
          title: true,
          channel: true,
          grossAmountCents: true,
          feeAmountCents: true,
          netAmountCents: true,
          refundedAmountCents: true,
        },
      },
      productionOrders: {
        where: { deletedAt: null, requisitionId: { not: null } },
        select: { requisitionId: true },
      },
    },
  });

  if (!ev) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Evento não encontrado na Agenda.', 404);
  }

  // Receita contratual consolidada: soma contratos vigentes ou usa o valor contratado no evento
  const contractsSum = ev.eventContracts.reduce((acc, c) => acc + c.finalAmountCents, 0);
  const contractRevenueCents =
    ev.eventContracts.length > 0 ? contractsSum : Math.max(0, ev.contractedAmountCents);

  // Recebimentos confirmados e taxas de maquininha/meios de pagamento
  let receivedFromPaymentsCents = 0;
  let autoPaymentFeesCents = 0;
  for (const pt of ev.paymentTransactions) {
    receivedFromPaymentsCents += Math.max(0, pt.grossAmountCents - pt.refundedAmountCents);
    autoPaymentFeesCents += Math.max(0, pt.feeAmountCents);
  }

  // Centro de custo da festa (Contas a Receber / Contas a Pagar)
  const financeEntries = ev.costCenterId
    ? await db.financeEntry.findMany({
        where: {
          companyId: 'singleton',
          costCenterId: ev.costCenterId,
          deletedAt: null,
          ...(excludeFinanceEntryIds.length > 0 ? { id: { notIn: excludeFinanceEntryIds } } : {}),
        },
        include: {
          installments: { select: { paidAmountCents: true } },
        },
        orderBy: [{ issueDate: 'asc' }],
      })
    : [];

  let autoFinanceExpensesCents = 0;
  let receivedFromFinanceCents = 0;
  for (const fe of financeEntries) {
    if (fe.entryType === 'pagar') {
      autoFinanceExpensesCents += fe.totalAmountCents;
    } else if (fe.entryType === 'receber') {
      receivedFromFinanceCents += fe.installments.reduce((s, inst) => s + inst.paidAmountCents, 0);
    }
  }

  const receivedAmountCents = Math.max(
    receivedFromPaymentsCents,
    receivedFromFinanceCents,
    ev.paidAmountCents,
  );

  // Requisições de estoque vinculadas à festa (por ProductionOrder ou ClientEventRecord)
  const linkedReqIds = Array.from(
    new Set(
      ev.productionOrders
        .map((po) => po.requisitionId)
        .filter((id): id is string => Boolean(id)),
    ),
  );

  const reqOrFilters: Prisma.EventStockRequisitionWhereInput[] = [];
  if (linkedReqIds.length > 0) reqOrFilters.push({ id: { in: linkedReqIds } });
  if (ev.clientEventRecordId) reqOrFilters.push({ clientEventRecordId: ev.clientEventRecordId });

  const requisitions =
    reqOrFilters.length > 0
      ? await db.eventStockRequisition.findMany({
          where: {
            companyId: 'singleton',
            status: { not: 'cancelada' },
            OR: reqOrFilters,
          },
          include: {
            items: {
              include: {
                supplyItem: {
                  select: { purchaseCostCents: true, conversionFactor: true },
                },
              },
            },
          },
        })
      : [];

  let autoSuppliesCostCents = 0;
  const reqSnapshots: ClosingSnapshotData['requisitions'] = [];

  for (const req of requisitions) {
    let reqCost = 0;
    for (const item of req.items) {
      const effectiveUsed =
        item.usedQtyConsumption > 0
          ? item.usedQtyConsumption
          : item.withdrawnQtyConsumption > 0
            ? Math.max(0, item.withdrawnQtyConsumption - item.usableLeftoverQty)
            : item.reservedQtyConsumption > 0
              ? item.reservedQtyConsumption
              : item.requestedQtyConsumption;

      const factor = item.supplyItem.conversionFactor > 0 ? item.supplyItem.conversionFactor : 1;
      const unitCost = item.supplyItem.purchaseCostCents / factor;
      reqCost += Math.round(effectiveUsed * unitCost);
    }
    autoSuppliesCostCents += reqCost;
    reqSnapshots.push({
      id: req.id,
      code: req.code,
      status: req.status,
      estimatedCostCents: reqCost,
      itemsCount: req.items.length,
    });
  }

  // Comissões comerciais vinculadas aos contratos ou cliente + data do evento
  const contractCodes = ev.eventContracts.map((c) => c.code).filter(Boolean);
  const commissionOrFilters: Prisma.ConsultantCommissionWhereInput[] = [];
  if (contractCodes.length > 0) {
    commissionOrFilters.push({ contractCode: { in: contractCodes } });
  }
  if (ev.clientId && ev.eventDate) {
    commissionOrFilters.push({ clientId: ev.clientId, eventDate: ev.eventDate });
  }

  const commissions =
    commissionOrFilters.length > 0
      ? await db.consultantCommission.findMany({
          where: {
            companyId: 'singleton',
            deletedAt: null,
            status: { not: 'cancelada' },
            OR: commissionOrFilters,
          },
          include: {
            consultant: { select: { name: true } },
          },
        })
      : [];

  const autoCommissionsCents = commissions.reduce((acc, c) => acc + c.commissionAmountCents, 0);

  const snapshot: ClosingSnapshotData = {
    syncedAt: new Date().toISOString(),
    contracts: ev.eventContracts,
    payments: ev.paymentTransactions,
    financeEntries: financeEntries.map((fe) => ({
      id: fe.id,
      code: fe.code,
      title: fe.title,
      entryType: fe.entryType,
      totalAmountCents: fe.totalAmountCents,
      issueDate: fe.issueDate,
    })),
    requisitions: reqSnapshots,
    commissions: commissions.map((c) => ({
      id: c.id,
      consultantName: c.consultant.name,
      contractCode: c.contractCode,
      commissionAmountCents: c.commissionAmountCents,
      status: c.status,
    })),
  };

  return {
    event: ev,
    contractRevenueCents,
    receivedAmountCents,
    autoPaymentFeesCents,
    autoSuppliesCostCents,
    autoFinanceExpensesCents,
    autoCommissionsCents,
    snapshot,
  };
}

export async function recalculateClosingTotalsTx(db: PrismaDbClient, closingId: string) {
  const closing = await db.eventClosing.findFirst({
    where: { id: closingId, companyId: 'singleton', deletedAt: null },
    include: { items: { orderBy: [{ occurredDate: 'asc' }, { createdAt: 'asc' }] } },
  });
  if (!closing) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Fechamento de evento não encontrado.', 404);
  }

  const calc = calculateEventClosingSummary({
    contractRevenueCents: closing.contractRevenueCents,
    autoPaymentFeesCents: closing.paymentFeesCents,
    autoSuppliesCostCents: closing.autoSuppliesCostCents,
    autoFinanceExpensesCents: closing.autoFinanceExpensesCents,
    autoCommissionsCents: closing.autoCommissionsCents,
    taxPercentBps: closing.taxPercentBps,
    structureFeeBps: closing.structureFeeBps,
    structureBase: closing.structureBase,
    structureFeeOverrideCents: closing.structureFeeOverrideCents,
    zincShareBps: closing.zincShareBps,
    items: closing.items,
  });

  return db.eventClosing.update({
    where: { id: closing.id },
    data: {
      extraRevenueCents: calc.extraRevenueCents,
      discountsCents: calc.discountsCents,
      grossRevenueCents: calc.grossRevenueCents,
      taxDeductionCents: calc.taxDeductionCents,
      netRevenueCents: calc.netRevenueCents,
      structureFeeCents: calc.structureFeeCents,
      pixPurchasesCents: calc.pixPurchasesCents,
      manualStaffCostsCents: calc.manualStaffCostsCents,
      manualOtherCostsCents: calc.manualOtherCostsCents,
      totalDirectCostsCents: calc.totalDirectCostsCents,
      distributableProfitCents: calc.distributableProfitCents,
      marginPercentBps: calc.marginPercentBps,
      partnerShareBps: calc.partnerShareBps,
      zincProfitShareCents: calc.zincProfitShareCents,
      partnerProfitShareCents: calc.partnerProfitShareCents,
      zincReimbursementCents: calc.zincReimbursementCents,
      partnerReimbursementCents: calc.partnerReimbursementCents,
      zincTotalRetentionCents: calc.zincTotalRetentionCents,
      partnerNetTransferCents: calc.partnerNetTransferCents,
    },
    include: {
      items: { orderBy: [{ occurredDate: 'asc' }, { createdAt: 'asc' }] },
      buffetEvent: {
        select: {
          id: true,
          code: true,
          title: true,
          eventDate: true,
          status: true,
          guestCount: true,
          venueName: true,
        },
      },
    },
  });
}

export async function buildClosingOverview(prisma: PrismaClient) {
  const [closings, events, bankAccounts] = await Promise.all([
    prisma.eventClosing.findMany({
      where: { companyId: 'singleton', deletedAt: null },
      orderBy: [{ eventDate: 'desc' }, { createdAt: 'desc' }],
      include: {
        buffetEvent: {
          select: { id: true, code: true, title: true, eventDate: true, status: true },
        },
        _count: { select: { items: true } },
      },
    }),
    prisma.buffetEvent.findMany({
      where: {
        companyId: 'singleton',
        deletedAt: null,
        status: { not: 'cancelado' },
      },
      orderBy: [{ eventDate: 'desc' }],
      take: 250,
      select: {
        id: true,
        code: true,
        title: true,
        eventDate: true,
        status: true,
        venueName: true,
        guestCount: true,
        contractedAmountCents: true,
        client: { select: { fullName: true } },
      },
    }),
    prisma.bankAccount.findMany({
      where: { companyId: 'singleton', deletedAt: null, active: true },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
      select: { id: true, name: true, accountType: true, isDefault: true },
    }),
  ]);

  const kpis = summarizeClosingsOverview(closings);
  const closedEventIds = new Set(closings.map((c) => c.buffetEventId));

  return {
    kpis,
    closings,
    availableEvents: events.map((e) => ({
      ...e,
      clientName: e.client.fullName,
      hasClosing: closedEventIds.has(e.id),
    })),
    bankAccounts,
  };
}

export async function getClosingDetail(prisma: PrismaClient, id: string) {
  const closing = await prisma.eventClosing.findFirst({
    where: { id, companyId: 'singleton', deletedAt: null },
    include: {
      items: { orderBy: [{ occurredDate: 'asc' }, { createdAt: 'asc' }] },
      buffetEvent: {
        select: {
          id: true,
          code: true,
          title: true,
          eventDate: true,
          status: true,
          guestCount: true,
          venueName: true,
          costCenterId: true,
        },
      },
    },
  });

  if (!closing) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Fechamento não encontrado.', 404);
  }

  let snapshot: ClosingSnapshotData = {
    syncedAt: closing.lastSyncedAt.toISOString(),
    contracts: [],
    payments: [],
    financeEntries: [],
    requisitions: [],
    commissions: [],
  };
  try {
    const parsed = JSON.parse(closing.sourceSnapshotJson) as Partial<ClosingSnapshotData>;
    snapshot = {
      syncedAt: parsed.syncedAt ?? closing.lastSyncedAt.toISOString(),
      contracts: Array.isArray(parsed.contracts) ? parsed.contracts : [],
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
      financeEntries: Array.isArray(parsed.financeEntries) ? parsed.financeEntries : [],
      requisitions: Array.isArray(parsed.requisitions) ? parsed.requisitions : [],
      commissions: Array.isArray(parsed.commissions) ? parsed.commissions : [],
    };
  } catch {
    // fallback vazio
  }

  return { item: closing, snapshot };
}

export async function createClosingTx(
  db: PrismaDbClient,
  payload: EventClosingCreatePayload,
  actor: FinanceActor,
) {
  const existing = await db.eventClosing.findFirst({
    where: {
      companyId: 'singleton',
      buffetEventId: payload.buffetEventId,
      deletedAt: null,
    },
  });
  if (existing) {
    throw new AppError(
      ErrorCode.CONFLICT,
      `Este evento já possui o fechamento ${existing.code}. Abra o fechamento existente para continuar.`,
      409,
    );
  }

  const base = await gatherEventBaseSnapshotTx(db, payload.buffetEventId);
  const code = await nextDocumentCode(db, 'EVENT_CLOSING', 'FEC-');

  const calc = calculateEventClosingSummary({
    contractRevenueCents: base.contractRevenueCents,
    autoPaymentFeesCents: base.autoPaymentFeesCents,
    autoSuppliesCostCents: base.autoSuppliesCostCents,
    autoFinanceExpensesCents: base.autoFinanceExpensesCents,
    autoCommissionsCents: base.autoCommissionsCents,
    taxPercentBps: payload.taxPercentBps,
    structureFeeBps: payload.structureFeeBps,
    structureBase: payload.structureBase,
    zincShareBps: payload.zincShareBps,
    items: [],
  });

  return db.eventClosing.create({
    data: {
      companyId: 'singleton',
      code,
      buffetEventId: base.event.id,
      costCenterId: base.event.costCenterId,
      title: `${base.event.code} — ${base.event.title}`,
      status: 'em_conferencia',
      eventDate: base.event.eventDate,
      clientName: base.event.client.fullName,
      venueName: base.event.venueName,
      guestCount: base.event.guestCount,
      partnerName: payload.partnerName,
      contractRevenueCents: base.contractRevenueCents,
      receivedAmountCents: base.receivedAmountCents,
      extraRevenueCents: calc.extraRevenueCents,
      discountsCents: calc.discountsCents,
      grossRevenueCents: calc.grossRevenueCents,
      paymentFeesCents: base.autoPaymentFeesCents,
      taxPercentBps: payload.taxPercentBps,
      taxDeductionCents: calc.taxDeductionCents,
      netRevenueCents: calc.netRevenueCents,
      structureFeeBps: calc.structureFeeBps,
      structureBase: payload.structureBase,
      structureFeeCents: calc.structureFeeCents,
      autoSuppliesCostCents: base.autoSuppliesCostCents,
      autoFinanceExpensesCents: base.autoFinanceExpensesCents,
      autoCommissionsCents: base.autoCommissionsCents,
      pixPurchasesCents: calc.pixPurchasesCents,
      manualStaffCostsCents: calc.manualStaffCostsCents,
      manualOtherCostsCents: calc.manualOtherCostsCents,
      totalDirectCostsCents: calc.totalDirectCostsCents,
      distributableProfitCents: calc.distributableProfitCents,
      marginPercentBps: calc.marginPercentBps,
      zincShareBps: calc.zincShareBps,
      partnerShareBps: calc.partnerShareBps,
      zincProfitShareCents: calc.zincProfitShareCents,
      partnerProfitShareCents: calc.partnerProfitShareCents,
      zincReimbursementCents: calc.zincReimbursementCents,
      partnerReimbursementCents: calc.partnerReimbursementCents,
      zincTotalRetentionCents: calc.zincTotalRetentionCents,
      partnerNetTransferCents: calc.partnerNetTransferCents,
      sourceSnapshotJson: JSON.stringify(base.snapshot),
      notes: payload.notes,
      createdByUserId: actor.userId ?? null,
      createdByName: actor.name ?? '',
    },
    include: {
      items: true,
      buffetEvent: {
        select: { id: true, code: true, title: true, eventDate: true, status: true },
      },
    },
  });
}

export async function syncClosingTx(db: PrismaDbClient, closingId: string) {
  const existing = await db.eventClosing.findFirst({
    where: { id: closingId, companyId: 'singleton', deletedAt: null },
    include: { items: { select: { financeEntryId: true } } },
  });
  if (!existing) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Fechamento não encontrado.', 404);
  }
  if (existing.status === 'concluido') {
    throw new AppError(
      ErrorCode.CONFLICT,
      'Fechamento concluído não pode ser ressincronizado. Reabra o fechamento antes de atualizar a base.',
      409,
    );
  }

  const excludeEntryIds = [
    ...(existing.partnerFinanceEntryId ? [existing.partnerFinanceEntryId] : []),
    ...existing.items.map((i) => i.financeEntryId).filter((id): id is string => Boolean(id)),
  ];

  const base = await gatherEventBaseSnapshotTx(db, existing.buffetEventId, excludeEntryIds);

  await db.eventClosing.update({
    where: { id: existing.id },
    data: {
      costCenterId: base.event.costCenterId,
      title: `${base.event.code} — ${base.event.title}`,
      eventDate: base.event.eventDate,
      clientName: base.event.client.fullName,
      venueName: base.event.venueName,
      guestCount: base.event.guestCount,
      contractRevenueCents: base.contractRevenueCents,
      receivedAmountCents: base.receivedAmountCents,
      paymentFeesCents: base.autoPaymentFeesCents,
      autoSuppliesCostCents: base.autoSuppliesCostCents,
      autoFinanceExpensesCents: base.autoFinanceExpensesCents,
      autoCommissionsCents: base.autoCommissionsCents,
      sourceSnapshotJson: JSON.stringify(base.snapshot),
      lastSyncedAt: new Date(),
    },
  });

  return recalculateClosingTotalsTx(db, existing.id);
}

export async function updateClosingSettingsTx(
  db: PrismaDbClient,
  closingId: string,
  payload: EventClosingUpdatePayload,
) {
  const existing = await db.eventClosing.findFirst({
    where: { id: closingId, companyId: 'singleton', deletedAt: null },
  });
  if (!existing) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Fechamento não encontrado.', 404);
  }
  if (existing.status === 'concluido') {
    throw new AppError(
      ErrorCode.CONFLICT,
      'Este fechamento já foi concluído. Reabra para editar percentuais ou observações.',
      409,
    );
  }

  await db.eventClosing.update({
    where: { id: existing.id },
    data: {
      partnerName: payload.partnerName,
      structureFeeBps: payload.structureFeeBps,
      structureBase: payload.structureBase,
      structureFeeOverrideCents: payload.structureFeeOverrideCents ?? null,
      taxPercentBps: payload.taxPercentBps,
      zincShareBps: payload.zincShareBps,
      notes: payload.notes,
      partnerNotes: payload.partnerNotes,
    },
  });

  return recalculateClosingTotalsTx(db, existing.id);
}

export async function addClosingItemTx(
  db: PrismaDbClient,
  closingId: string,
  payload: EventClosingItemCreatePayload,
  actor: FinanceActor,
) {
  const existing = await db.eventClosing.findFirst({
    where: { id: closingId, companyId: 'singleton', deletedAt: null },
  });
  if (!existing) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Fechamento não encontrado.', 404);
  }
  if (existing.status === 'concluido') {
    throw new AppError(
      ErrorCode.CONFLICT,
      'Fechamento concluído está bloqueado. Reabra para lançar extras ou Pix de compras.',
      409,
    );
  }

  const occurredDate = payload.occurredDate || existing.eventDate || getSaoPauloDateKey();
  let financeEntryId: string | null = null;

  // Opcional: espelhar compra Pix ou despesa avulsa diretamente no Contas a Pagar da festa
  if (
    payload.launchInFinance &&
    (payload.itemType === 'pix_compra' ||
      payload.itemType === 'custo_equipe' ||
      payload.itemType === 'custo_extra')
  ) {
    const preferredChartCode = payload.itemType === 'custo_equipe' ? '2.04' : '2.01';
    const chart =
      (await db.chartAccount.findFirst({
        where: { companyId: 'singleton', code: preferredChartCode, type: 'despesa', deletedAt: null },
      })) ??
      (await db.chartAccount.findFirst({
        where: { companyId: 'singleton', type: 'despesa', deletedAt: null },
        orderBy: { code: 'asc' },
      }));

    if (chart) {
      const createdEntry = await createFinanceEntryTx(
        db,
        {
          entryType: 'pagar',
          origin: payload.itemType === 'custo_equipe' ? 'escala_equipe' : 'despesa_avulsa',
          title: `[${existing.code}] ${payload.description}`,
          description: `Lançado via Fechamento ${existing.code}${payload.payeeName ? ` — Favorecido: ${payload.payeeName}` : ''}`,
          counterpartyType: 'outro',
          counterpartyName: payload.payeeName || 'Despesa de Evento',
          clientId: null,
          supplierId: null,
          employeeId: null,
          clientEventRecordId: null,
          chartAccountId: chart.id,
          costCenterId: existing.costCenterId,
          defaultPaymentMethod: payload.itemType === 'pix_compra' ? 'pix' : 'transferencia',
          issueDate: occurredDate,
          firstDueDate: occurredDate,
          totalAmountCents: payload.amountCents,
          installmentsCount: 1,
          installmentInterval: 'unico',
          finePercentBps: 0,
          dailyInterestPercentBps: 0,
          isOpeningBalance: false,
          notes: payload.notes,
          confirmImmediateSettlement: Boolean(payload.bankAccountId),
          immediateBankAccountId: payload.bankAccountId ?? null,
        },
        actor,
      );
      financeEntryId = createdEntry.id;
    }
  }

  const createdItem = await db.eventClosingItem.create({
    data: {
      companyId: 'singleton',
      closingId: existing.id,
      itemType: payload.itemType,
      categoryLabel:
        payload.categoryLabel ||
        CLOSING_ITEM_TYPE_LABELS[payload.itemType as ClosingItemType] ||
        '',
      description: payload.description,
      amountCents: payload.amountCents,
      occurredDate,
      paidBy: payload.paidBy,
      pixKey: payload.pixKey,
      pixTxidOrReceipt: payload.pixTxidOrReceipt,
      payeeName: payload.payeeName,
      reimbursed: payload.reimbursed,
      financeEntryId,
      notes: payload.notes,
      createdByUserId: actor.userId ?? null,
      createdByName: actor.name ?? '',
    },
  });

  const closing = await recalculateClosingTotalsTx(db, existing.id);
  return { item: createdItem, closing };
}

export async function toggleClosingItemReimbursedTx(
  db: PrismaDbClient,
  closingId: string,
  itemId: string,
  reimbursed: boolean,
) {
  const existing = await db.eventClosing.findFirst({
    where: { id: closingId, companyId: 'singleton', deletedAt: null },
  });
  if (!existing) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Fechamento não encontrado.', 404);
  }
  if (existing.status === 'concluido') {
    throw new AppError(ErrorCode.CONFLICT, 'Reabra o fechamento para alterar reembolsos.', 409);
  }

  const item = await db.eventClosingItem.findFirst({
    where: { id: itemId, closingId: existing.id },
  });
  if (!item) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Item de fechamento não encontrado.', 404);
  }

  const updatedItem = await db.eventClosingItem.update({
    where: { id: item.id },
    data: { reimbursed },
  });

  const closing = await recalculateClosingTotalsTx(db, existing.id);
  return { item: updatedItem, closing };
}

export async function deleteClosingItemTx(
  db: PrismaDbClient,
  closingId: string,
  itemId: string,
) {
  const existing = await db.eventClosing.findFirst({
    where: { id: closingId, companyId: 'singleton', deletedAt: null },
  });
  if (!existing) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Fechamento não encontrado.', 404);
  }
  if (existing.status === 'concluido') {
    throw new AppError(ErrorCode.CONFLICT, 'Reabra o fechamento para remover lançamentos.', 409);
  }

  const item = await db.eventClosingItem.findFirst({
    where: { id: itemId, closingId: existing.id },
  });
  if (!item) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Item de fechamento não encontrado.', 404);
  }

  await db.eventClosingItem.delete({ where: { id: item.id } });
  const closing = await recalculateClosingTotalsTx(db, existing.id);
  return { deleted: true, closing };
}

export async function concludeClosingTx(
  db: PrismaDbClient,
  closingId: string,
  payload: EventClosingConcludePayload,
  actor: FinanceActor,
) {
  const existing = await recalculateClosingTotalsTx(db, closingId);
  if (existing.status === 'concluido') {
    throw new AppError(ErrorCode.CONFLICT, 'Este fechamento já está concluído.', 409);
  }

  let partnerFinanceEntryId = existing.partnerFinanceEntryId;
  if (
    payload.generatePartnerPayable &&
    !partnerFinanceEntryId &&
    existing.partnerNetTransferCents > 0
  ) {
    const chart =
      (await db.chartAccount.findFirst({
        where: { companyId: 'singleton', type: 'despesa', deletedAt: null },
        orderBy: { code: 'asc' },
      })) ?? null;

    if (chart) {
      const today = getSaoPauloDateKey();
      const dueDate = payload.dueDate || today;
      const entry = await createFinanceEntryTx(
        db,
        {
          entryType: 'pagar',
          origin: 'manual',
          title: `Repasse Parceria (${existing.partnerName}) — ${existing.code}`,
          description: `Acerto financeiro do evento ${existing.title}.`,
          counterpartyType: 'outro',
          counterpartyName: existing.partnerName,
          clientId: null,
          supplierId: null,
          employeeId: null,
          clientEventRecordId: null,
          chartAccountId: chart.id,
          costCenterId: existing.costCenterId,
          defaultPaymentMethod: 'pix',
          issueDate: today,
          firstDueDate: dueDate,
          totalAmountCents: existing.partnerNetTransferCents,
          installmentsCount: 1,
          installmentInterval: 'unico',
          finePercentBps: 0,
          dailyInterestPercentBps: 0,
          isOpeningBalance: false,
          notes: payload.notes || `Gerado automaticamente ao concluir ${existing.code}.`,
          confirmImmediateSettlement: false,
          immediateBankAccountId: payload.bankAccountId ?? null,
        },
        actor,
      );
      partnerFinanceEntryId = entry.id;
    }
  }

  const nextNotes = [existing.notes, payload.notes].filter(Boolean).join('\n');

  return db.eventClosing.update({
    where: { id: existing.id },
    data: {
      status: 'concluido',
      concludedAt: new Date(),
      concludedByName: actor.name ?? 'Gestão ZiNC',
      partnerFinanceEntryId,
      notes: nextNotes,
    },
    include: {
      items: { orderBy: [{ occurredDate: 'asc' }, { createdAt: 'asc' }] },
      buffetEvent: {
        select: { id: true, code: true, title: true, eventDate: true, status: true },
      },
    },
  });
}

export async function reopenClosingTx(
  db: PrismaDbClient,
  closingId: string,
  reason: string,
) {
  const existing = await db.eventClosing.findFirst({
    where: { id: closingId, companyId: 'singleton', deletedAt: null },
  });
  if (!existing) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Fechamento não encontrado.', 404);
  }
  if (existing.status !== 'concluido') {
    throw new AppError(
      ErrorCode.CONFLICT,
      'Apenas fechamentos concluídos podem ser reabertos.',
      409,
    );
  }

  return db.eventClosing.update({
    where: { id: existing.id },
    data: {
      status: 'reaberto',
      reopenedAt: new Date(),
      reopenReason: reason,
    },
    include: {
      items: { orderBy: [{ occurredDate: 'asc' }, { createdAt: 'asc' }] },
      buffetEvent: {
        select: { id: true, code: true, title: true, eventDate: true, status: true },
      },
    },
  });
}

export async function getClosingPdfPayload(
  prisma: PrismaClient,
  closingId: string,
  mode: ClosingPdfMode,
): Promise<ClosingPdfInput> {
  const [company, closing] = await Promise.all([
    prisma.company.findUnique({ where: { id: 'singleton' } }),
    prisma.eventClosing.findFirst({
      where: { id: closingId, companyId: 'singleton', deletedAt: null },
      include: { items: { orderBy: [{ occurredDate: 'asc' }, { createdAt: 'asc' }] } },
    }),
  ]);

  if (!closing) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Fechamento não encontrado.', 404);
  }

  const addressParts = [
    company?.street,
    company?.number,
    company?.neighborhood,
    company?.city && company?.state ? `${company.city}/${company.state}` : company?.city,
  ].filter(Boolean);

  return {
    mode,
    code: closing.code,
    title: closing.title,
    status: closing.status,
    eventDate: closing.eventDate,
    clientName: closing.clientName,
    venueName: closing.venueName,
    guestCount: closing.guestCount,
    partnerName: closing.partnerName,
    companyName: company?.tradeName || 'ZiNC Buffet',
    companyCnpj: company?.cnpj || '',
    companyAddress: addressParts.join(', '),
    contractRevenueCents: closing.contractRevenueCents,
    receivedAmountCents: closing.receivedAmountCents,
    extraRevenueCents: closing.extraRevenueCents,
    discountsCents: closing.discountsCents,
    grossRevenueCents: closing.grossRevenueCents,
    paymentFeesCents: closing.paymentFeesCents,
    taxPercentBps: closing.taxPercentBps,
    taxDeductionCents: closing.taxDeductionCents,
    netRevenueCents: closing.netRevenueCents,
    structureFeeBps: closing.structureFeeBps,
    structureBase: closing.structureBase,
    structureFeeCents: closing.structureFeeCents,
    autoSuppliesCostCents: closing.autoSuppliesCostCents,
    autoFinanceExpensesCents: closing.autoFinanceExpensesCents,
    autoCommissionsCents: closing.autoCommissionsCents,
    pixPurchasesCents: closing.pixPurchasesCents,
    manualStaffCostsCents: closing.manualStaffCostsCents,
    manualOtherCostsCents: closing.manualOtherCostsCents,
    totalDirectCostsCents: closing.totalDirectCostsCents,
    distributableProfitCents: closing.distributableProfitCents,
    marginPercentBps: closing.marginPercentBps,
    zincShareBps: closing.zincShareBps,
    partnerShareBps: closing.partnerShareBps,
    zincProfitShareCents: closing.zincProfitShareCents,
    partnerProfitShareCents: closing.partnerProfitShareCents,
    zincReimbursementCents: closing.zincReimbursementCents,
    partnerReimbursementCents: closing.partnerReimbursementCents,
    zincTotalRetentionCents: closing.zincTotalRetentionCents,
    partnerNetTransferCents: closing.partnerNetTransferCents,
    concludedByName: closing.concludedByName,
    notes: closing.notes,
    partnerNotes: closing.partnerNotes,
    items: closing.items,
  };
}

function escapeCsvCell(value: string): string {
  const text = String(value ?? '');
  if (/[;"\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export async function buildClosingsCsv(prisma: PrismaClient): Promise<string> {
  const rows = await prisma.eventClosing.findMany({
    where: { companyId: 'singleton', deletedAt: null },
    orderBy: [{ eventDate: 'desc' }, { createdAt: 'desc' }],
  });

  const headers = [
    'Código',
    'Evento',
    'Data',
    'Cliente',
    'Parceria',
    'Situação',
    'Receita Bruta (R$)',
    'Taxas + Impostos (R$)',
    'Receita Líquida (R$)',
    '30% Estrutura ZiNC (R$)',
    'Custos Diretos (R$)',
    'Pix de Compras (R$)',
    'Lucro Partilhável (R$)',
    'Margem (%)',
    'Cota ZiNC (R$)',
    'Total Retido ZiNC (R$)',
    'Cota Parceria (R$)',
    'Repasse Parceria (R$)',
  ];

  const fmt = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');
  const lines = [headers.join(';')];

  for (const r of rows) {
    lines.push(
      [
        r.code,
        r.title,
        r.eventDate,
        r.clientName,
        r.partnerName,
        CLOSING_STATUS_LABELS[r.status as ClosingStatus] ?? r.status,
        fmt(r.grossRevenueCents),
        fmt(r.paymentFeesCents + r.taxDeductionCents),
        fmt(r.netRevenueCents),
        fmt(r.structureFeeCents),
        fmt(r.totalDirectCostsCents),
        fmt(r.pixPurchasesCents),
        fmt(r.distributableProfitCents),
        formatFeePercentBps(r.marginPercentBps),
        fmt(r.zincProfitShareCents),
        fmt(r.zincTotalRetentionCents),
        fmt(r.partnerProfitShareCents),
        fmt(r.partnerNetTransferCents),
      ]
        .map(escapeCsvCell)
        .join(';'),
    );
  }

  return `\uFEFF${lines.join('\r\n')}`;
}

export { CLOSING_PAYER_LABELS };
