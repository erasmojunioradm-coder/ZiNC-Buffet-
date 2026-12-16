import type { Prisma, PrismaClient } from '@prisma/client';
import QRCode from 'qrcode';
import {
  AppError,
  ErrorCode,
  PAYMENT_CHARGE_CHANNEL_LABELS,
  PAYMENT_TRANSACTION_STATUS_LABELS,
  buildPixBrCodePayload,
  calculatePaymentChargeBreakdown,
  calculateRefundTotals,
  formatBRL,
  formatFeePercentBps,
  getSaoPauloDateKey,
  mapPaymentChannelToFinanceMethod,
  summarizePaymentsMetrics,
  type CardTerminalPayload,
  type PaymentChargeChannel,
  type PaymentTransactionConfirmPayload,
  type PaymentTransactionCreatePayload,
  type PaymentTransactionReconcilePayload,
  type PaymentTransactionRefundPayload,
  type PaymentTransactionStatus,
} from '@zinc/shared';
import { nextDocumentCode } from './culinary-recalc.js';
import {
  reverseSettlementTx,
  settleInstallmentTx,
  type FinanceActor,
} from './finance.js';

type PrismaDbClient = PrismaClient | Prisma.TransactionClient;

function isPixChannel(channel: PaymentChargeChannel): boolean {
  return (
    channel === 'pix_estatico_copia_cola' ||
    channel === 'pix_dinamico_manual' ||
    channel === 'maquininha_pix'
  );
}

export async function generatePixQrSvgString(pixPayload: string): Promise<string> {
  if (!pixPayload.trim()) return '';
  return QRCode.toString(pixPayload, {
    type: 'svg',
    margin: 1,
    width: 220,
    color: { dark: '#0B1E38', light: '#FFFFFF' },
  });
}

export async function buildPaymentsOverview(prisma: PrismaClient) {
  const [
    company,
    terminals,
    transactions,
    bankAccounts,
    clients,
    events,
    contracts,
    openInstallments,
  ] = await Promise.all([
    prisma.company.findUnique({
      where: { id: 'singleton' },
      select: {
        tradeName: true,
        cnpj: true,
        city: true,
        pixKeyType: true,
        pixKey: true,
        pixReceiverName: true,
        pixCity: true,
      },
    }),
    prisma.cardTerminal.findMany({
      where: { companyId: 'singleton', deletedAt: null },
      orderBy: [{ isDefault: 'desc' }, { active: 'desc' }, { name: 'asc' }],
      include: {
        defaultBankAccount: { select: { id: true, name: true, accountType: true } },
      },
    }),
    prisma.paymentTransaction.findMany({
      where: { companyId: 'singleton', deletedAt: null },
      orderBy: [{ issueDate: 'desc' }, { createdAt: 'desc' }],
      include: {
        terminal: { select: { id: true, name: true, brand: true, model: true } },
        client: { select: { id: true, fullName: true } },
        buffetEvent: { select: { id: true, code: true, title: true, eventDate: true } },
        contract: { select: { id: true, code: true, title: true } },
        bankAccount: { select: { id: true, name: true, accountType: true } },
        financeInstallment: {
          select: {
            id: true,
            installmentNumber: true,
            totalInstallments: true,
            dueDate: true,
            amountCents: true,
            paidAmountCents: true,
            status: true,
            entry: { select: { id: true, code: true, title: true } },
          },
        },
        refunds: { orderBy: { createdAt: 'desc' } },
      },
    }),
    prisma.bankAccount.findMany({
      where: { companyId: 'singleton', deletedAt: null, active: true },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
      select: { id: true, name: true, accountType: true, currentBalanceCents: true, isDefault: true },
    }),
    prisma.client.findMany({
      where: { companyId: 'singleton', deletedAt: null },
      orderBy: { fullName: 'asc' },
      take: 300,
      select: { id: true, fullName: true },
    }),
    prisma.buffetEvent.findMany({
      where: { companyId: 'singleton', deletedAt: null },
      orderBy: [{ eventDate: 'desc' }],
      take: 200,
      select: { id: true, code: true, title: true, eventDate: true, clientId: true },
    }),
    prisma.eventContract.findMany({
      where: { companyId: 'singleton', deletedAt: null },
      orderBy: [{ createdAt: 'desc' }],
      take: 200,
      select: {
        id: true,
        code: true,
        title: true,
        clientId: true,
        buffetEventId: true,
        finalAmountCents: true,
      },
    }),
    prisma.financeInstallment.findMany({
      where: {
        companyId: 'singleton',
        status: { in: ['aberta', 'parcial'] },
        entry: { entryType: 'receber', deletedAt: null },
      },
      orderBy: [{ dueDate: 'asc' }],
      take: 200,
      select: {
        id: true,
        installmentNumber: true,
        totalInstallments: true,
        dueDate: true,
        amountCents: true,
        paidAmountCents: true,
        status: true,
        entry: {
          select: {
            id: true,
            code: true,
            title: true,
            clientId: true,
            counterpartyName: true,
          },
        },
      },
    }),
  ]);

  const kpis = summarizePaymentsMetrics(transactions);

  return {
    companyPix: {
      tradeName: company?.tradeName ?? 'ZiNC Buffet',
      cnpj: company?.cnpj ?? '',
      pixKeyType: company?.pixKeyType ?? 'cnpj',
      pixKey: company?.pixKey ?? '',
      pixReceiverName: company?.pixReceiverName || company?.tradeName || 'ZiNC Buffet',
      pixCity: company?.pixCity || company?.city || 'São Paulo',
    },
    kpis,
    terminals,
    transactions,
    bankAccounts,
    clients,
    events,
    contracts,
    openInstallments,
  };
}

export async function getPaymentTransactionDetail(prisma: PrismaClient, id: string) {
  const tx = await prisma.paymentTransaction.findFirst({
    where: { id, companyId: 'singleton', deletedAt: null },
    include: {
      terminal: true,
      client: { select: { id: true, fullName: true, document: true, email: true } },
      buffetEvent: { select: { id: true, code: true, title: true, eventDate: true } },
      contract: { select: { id: true, code: true, title: true } },
      bankAccount: { select: { id: true, name: true, accountType: true } },
      financeInstallment: {
        select: {
          id: true,
          installmentNumber: true,
          totalInstallments: true,
          dueDate: true,
          amountCents: true,
          paidAmountCents: true,
          status: true,
          entry: { select: { id: true, code: true, title: true } },
        },
      },
      refunds: { orderBy: { createdAt: 'desc' } },
    },
  });

  if (!tx) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Cobrança ou transação não encontrada.', 404);
  }

  const pixQrSvg = tx.pixPayload ? await generatePixQrSvgString(tx.pixPayload) : '';
  return { item: { ...tx, pixQrSvg } };
}

export async function createCardTerminalTx(
  db: PrismaDbClient,
  payload: CardTerminalPayload,
) {
  if (payload.defaultBankAccountId) {
    const bank = await db.bankAccount.findFirst({
      where: { id: payload.defaultBankAccountId, companyId: 'singleton', deletedAt: null },
    });
    if (!bank) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Conta bancária de destino não encontrada.', 404);
    }
  }

  if (payload.isDefault) {
    await db.cardTerminal.updateMany({
      where: { companyId: 'singleton', deletedAt: null },
      data: { isDefault: false },
    });
  }

  return db.cardTerminal.create({
    data: {
      companyId: 'singleton',
      name: payload.name,
      brand: payload.brand,
      model: payload.model,
      serialNumber: payload.serialNumber,
      connectionMode: payload.connectionMode,
      defaultBankAccountId: payload.defaultBankAccountId ?? null,
      debitFeeBps: payload.debitFeeBps,
      creditCashFeeBps: payload.creditCashFeeBps,
      creditInstallment2To6FeeBps: payload.creditInstallment2To6FeeBps,
      creditInstallment7To12FeeBps: payload.creditInstallment7To12FeeBps,
      pixMachineFeeBps: payload.pixMachineFeeBps,
      anticipationFeeBps: payload.anticipationFeeBps,
      settlementDaysDebit: payload.settlementDaysDebit,
      settlementDaysCredit: payload.settlementDaysCredit,
      settlementDaysPix: payload.settlementDaysPix,
      isDefault: payload.isDefault,
      active: payload.active,
      notes: payload.notes,
    },
    include: {
      defaultBankAccount: { select: { id: true, name: true, accountType: true } },
    },
  });
}

export async function updateCardTerminalTx(
  db: PrismaDbClient,
  id: string,
  payload: CardTerminalPayload,
) {
  const existing = await db.cardTerminal.findFirst({
    where: { id, companyId: 'singleton', deletedAt: null },
  });
  if (!existing) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Maquininha não encontrada.', 404);
  }

  if (payload.defaultBankAccountId) {
    const bank = await db.bankAccount.findFirst({
      where: { id: payload.defaultBankAccountId, companyId: 'singleton', deletedAt: null },
    });
    if (!bank) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Conta bancária de destino não encontrada.', 404);
    }
  }

  if (payload.isDefault) {
    await db.cardTerminal.updateMany({
      where: { companyId: 'singleton', deletedAt: null, id: { not: id } },
      data: { isDefault: false },
    });
  }

  return db.cardTerminal.update({
    where: { id },
    data: {
      name: payload.name,
      brand: payload.brand,
      model: payload.model,
      serialNumber: payload.serialNumber,
      connectionMode: payload.connectionMode,
      defaultBankAccountId: payload.defaultBankAccountId ?? null,
      debitFeeBps: payload.debitFeeBps,
      creditCashFeeBps: payload.creditCashFeeBps,
      creditInstallment2To6FeeBps: payload.creditInstallment2To6FeeBps,
      creditInstallment7To12FeeBps: payload.creditInstallment7To12FeeBps,
      pixMachineFeeBps: payload.pixMachineFeeBps,
      anticipationFeeBps: payload.anticipationFeeBps,
      settlementDaysDebit: payload.settlementDaysDebit,
      settlementDaysCredit: payload.settlementDaysCredit,
      settlementDaysPix: payload.settlementDaysPix,
      isDefault: payload.isDefault,
      active: payload.active,
      notes: payload.notes,
    },
    include: {
      defaultBankAccount: { select: { id: true, name: true, accountType: true } },
    },
  });
}

export async function deleteCardTerminalTx(db: PrismaDbClient, id: string) {
  const existing = await db.cardTerminal.findFirst({
    where: { id, companyId: 'singleton', deletedAt: null },
  });
  if (!existing) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Maquininha não encontrada.', 404);
  }

  await db.cardTerminal.update({
    where: { id },
    data: { deletedAt: new Date(), active: false, isDefault: false },
  });
  return { deleted: true };
}

async function confirmTransactionInternalTx(
  db: PrismaDbClient,
  txId: string,
  payload: PaymentTransactionConfirmPayload,
  actor: FinanceActor,
) {
  const tx = await db.paymentTransaction.findFirst({
    where: { id: txId, companyId: 'singleton', deletedAt: null },
  });
  if (!tx) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Cobrança não encontrada.', 404);
  }
  if (tx.status !== 'pendente' && tx.status !== 'aguardando_confirmacao') {
    throw new AppError(
      ErrorCode.CONFLICT,
      `Esta cobrança está com status "${PAYMENT_TRANSACTION_STATUS_LABELS[tx.status as PaymentTransactionStatus] ?? tx.status}" e não pode ser confirmada.`,
      409,
    );
  }

  let bankAccountId = payload.bankAccountId || tx.bankAccountId;
  if (!bankAccountId) {
    const defaultBank = await db.bankAccount.findFirst({
      where: { companyId: 'singleton', deletedAt: null, active: true },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });
    bankAccountId = defaultBank?.id ?? null;
  }

  const settledDate = payload.settledDate || getSaoPauloDateKey();
  let financeSettlementId = tx.financeSettlementId;

  if (tx.financeInstallmentId && payload.autoSettleInstallment !== false && bankAccountId) {
    const installment = await db.financeInstallment.findFirst({
      where: { id: tx.financeInstallmentId, companyId: 'singleton', entry: { deletedAt: null } },
    });
    if (installment && installment.status !== 'cancelada') {
      const remaining = Math.max(0, installment.amountCents - installment.paidAmountCents);
      if (remaining > 0) {
        const principalCents = Math.min(tx.grossAmountCents, remaining);
        const settled = await settleInstallmentTx(
          db,
          installment.id,
          {
            bankAccountId,
            settledDate,
            principalCents,
            fineCents: 0,
            interestCents: 0,
            discountCents: 0,
            paymentMethod: mapPaymentChannelToFinanceMethod(tx.channel as PaymentChargeChannel),
            notes: `Recebimento via ${PAYMENT_CHARGE_CHANNEL_LABELS[tx.channel as PaymentChargeChannel] ?? tx.channel} (${tx.code})${tx.feeAmountCents > 0 ? ` — Taxa: ${formatBRL(tx.feeAmountCents)} | Líquido: ${formatBRL(tx.netAmountCents)}` : ''}.`,
          },
          actor,
        );
        financeSettlementId = settled.settlement.id;
      }
    }
  }

  const nextNotes = [tx.notes, payload.notes].filter(Boolean).join('\n');

  const updated = await db.paymentTransaction.update({
    where: { id: tx.id },
    data: {
      status: 'confirmada',
      bankAccountId,
      settledDate,
      paidAt: new Date(),
      financeSettlementId,
      nsuOrAuthCode: payload.nsuOrAuthCode || tx.nsuOrAuthCode,
      cardBrandLabel: payload.cardBrandLabel || tx.cardBrandLabel,
      cardLast4: payload.cardLast4 || tx.cardLast4,
      endToEndId: payload.endToEndId || tx.endToEndId,
      notes: nextNotes,
    },
    include: {
      terminal: { select: { id: true, name: true, brand: true, model: true } },
      client: { select: { id: true, fullName: true } },
      buffetEvent: { select: { id: true, code: true, title: true, eventDate: true } },
      contract: { select: { id: true, code: true, title: true } },
      bankAccount: { select: { id: true, name: true, accountType: true } },
      refunds: true,
    },
  });

  return updated;
}

export async function createPaymentTransactionTx(
  db: PrismaDbClient,
  payload: PaymentTransactionCreatePayload,
  actor: FinanceActor,
) {
  const company = await db.company.findUnique({
    where: { id: 'singleton' },
  });

  let terminal = null;
  if (payload.terminalId) {
    terminal = await db.cardTerminal.findFirst({
      where: { id: payload.terminalId, companyId: 'singleton', deletedAt: null },
    });
    if (!terminal) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Maquininha selecionada não encontrada.', 404);
    }
  } else if (
    payload.channel === 'maquininha_debito' ||
    payload.channel === 'maquininha_credito_avista' ||
    payload.channel === 'maquininha_credito_parcelado' ||
    payload.channel === 'maquininha_pix'
  ) {
    terminal = await db.cardTerminal.findFirst({
      where: { companyId: 'singleton', deletedAt: null, active: true },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });
  }

  let resolvedClientId = payload.clientId ?? null;
  let resolvedEventId = payload.buffetEventId ?? null;
  const resolvedContractId = payload.contractId ?? null;

  if (resolvedContractId) {
    const contract = await db.eventContract.findFirst({
      where: { id: resolvedContractId, companyId: 'singleton', deletedAt: null },
      select: { id: true, clientId: true, buffetEventId: true },
    });
    if (!contract) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Contrato vinculado não encontrado.', 404);
    }
    if (!resolvedClientId) resolvedClientId = contract.clientId;
    if (!resolvedEventId && contract.buffetEventId) resolvedEventId = contract.buffetEventId;
  }

  if (resolvedEventId) {
    const ev = await db.buffetEvent.findFirst({
      where: { id: resolvedEventId, companyId: 'singleton', deletedAt: null },
      select: { id: true, clientId: true },
    });
    if (!ev) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Evento vinculado não encontrado.', 404);
    }
    if (!resolvedClientId) resolvedClientId = ev.clientId;
  }

  if (payload.financeInstallmentId) {
    const inst = await db.financeInstallment.findFirst({
      where: {
        id: payload.financeInstallmentId,
        companyId: 'singleton',
        entry: { deletedAt: null, entryType: 'receber' },
      },
      include: { entry: { select: { clientId: true } } },
    });
    if (!inst) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Parcela a receber vinculada não encontrada.', 404);
    }
    if (!resolvedClientId && inst.entry.clientId) {
      resolvedClientId = inst.entry.clientId;
    }
  }

  let bankAccountId = payload.bankAccountId || terminal?.defaultBankAccountId || null;
  if (bankAccountId) {
    const bank = await db.bankAccount.findFirst({
      where: { id: bankAccountId, companyId: 'singleton', deletedAt: null, active: true },
    });
    if (!bank) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Conta de recebimento não encontrada.', 404);
    }
  } else {
    const defaultBank = await db.bankAccount.findFirst({
      where: { companyId: 'singleton', deletedAt: null, active: true },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });
    bankAccountId = defaultBank?.id ?? null;
  }

  const issueDate = payload.issueDate || getSaoPauloDateKey();
  const breakdown = calculatePaymentChargeBreakdown({
    grossAmountCents: payload.grossAmountCents,
    channel: payload.channel,
    installmentsCount: payload.installmentsCount,
    feeBpsOverride: payload.feeBpsOverride,
    settlementDaysOverride: payload.settlementDaysOverride,
    issueDate,
    terminal,
  });

  const code = await nextDocumentCode(db, 'PAYMENT_CHARGE', 'PAG-');
  const pixTxid = `ZINC${code.replace(/[^A-Za-z0-9]/g, '')}`.slice(0, 25);

  let pixKeyUsed = '';
  let pixPayload = '';
  if (isPixChannel(payload.channel)) {
    pixKeyUsed = payload.pixKeyOverride?.trim() || company?.pixKey?.trim() || '';
    if (!pixKeyUsed && payload.channel !== 'maquininha_pix') {
      throw new AppError(
        ErrorCode.VALIDATION_ERROR,
        'Configure a chave Pix do ZiNC Buffet em Administração → Dados da Empresa ou informe uma chave Pix para gerar o QR Code.',
        400,
      );
    }
    if (pixKeyUsed) {
      pixPayload = buildPixBrCodePayload({
        pixKey: pixKeyUsed,
        merchantName: company?.pixReceiverName || company?.tradeName || 'ZINC BUFFET',
        merchantCity: company?.pixCity || company?.city || 'SAO PAULO',
        txid: pixTxid,
        amountCents: breakdown.grossAmountCents,
        description: payload.title,
      });
    }
  }

  const paymentLinkUrl =
    payload.paymentLinkUrl.trim() ||
    (payload.channel === 'link_pagamento'
      ? `https://pagamentos.zincbuffet.local/cobranca/${code}`
      : '');

  const created = await db.paymentTransaction.create({
    data: {
      companyId: 'singleton',
      code,
      title: payload.title,
      channel: payload.channel,
      status: 'pendente',
      terminalId: terminal?.id ?? null,
      clientId: resolvedClientId,
      buffetEventId: resolvedEventId,
      contractId: resolvedContractId,
      financeInstallmentId: payload.financeInstallmentId ?? null,
      bankAccountId,
      grossAmountCents: breakdown.grossAmountCents,
      feeBps: breakdown.feeBps,
      feeAmountCents: breakdown.feeAmountCents,
      netAmountCents: breakdown.netAmountCents,
      refundedAmountCents: 0,
      installmentsCount: breakdown.installmentsCount,
      installmentAmountCents: breakdown.installmentAmountCents,
      issueDate,
      dueDate: payload.dueDate || issueDate,
      expectedSettlementDate: breakdown.expectedSettlementDate,
      pixTxid,
      pixKeyUsed,
      pixPayload,
      paymentLinkUrl,
      cardBrandLabel: payload.cardBrandLabel,
      cardLast4: payload.cardLast4,
      nsuOrAuthCode: payload.nsuOrAuthCode,
      notes: payload.notes,
      createdByUserId: actor.userId ?? null,
      createdByName: actor.name ?? '',
    },
    include: {
      terminal: { select: { id: true, name: true, brand: true, model: true } },
      client: { select: { id: true, fullName: true } },
      buffetEvent: { select: { id: true, code: true, title: true, eventDate: true } },
      contract: { select: { id: true, code: true, title: true } },
      bankAccount: { select: { id: true, name: true, accountType: true } },
      refunds: true,
    },
  });

  if (payload.confirmImmediately) {
    return confirmTransactionInternalTx(
      db,
      created.id,
      {
        bankAccountId,
        settledDate: issueDate,
        nsuOrAuthCode: payload.nsuOrAuthCode,
        cardBrandLabel: payload.cardBrandLabel,
        cardLast4: payload.cardLast4,
        endToEndId: '',
        autoSettleInstallment: payload.autoSettleInstallment,
        notes: 'Confirmação imediata no registro da cobrança.',
      },
      actor,
    );
  }

  return created;
}

export async function confirmPaymentTransactionTx(
  db: PrismaDbClient,
  id: string,
  payload: PaymentTransactionConfirmPayload,
  actor: FinanceActor,
) {
  return confirmTransactionInternalTx(db, id, payload, actor);
}

export async function cancelPaymentTransactionTx(
  db: PrismaDbClient,
  id: string,
  reason?: string,
) {
  const existing = await db.paymentTransaction.findFirst({
    where: { id, companyId: 'singleton', deletedAt: null },
  });
  if (!existing) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Cobrança não encontrada.', 404);
  }
  if (existing.status !== 'pendente' && existing.status !== 'aguardando_confirmacao') {
    throw new AppError(
      ErrorCode.CONFLICT,
      'Apenas cobranças pendentes podem ser canceladas. Use Estorno para cobranças já recebidas.',
      409,
    );
  }

  return db.paymentTransaction.update({
    where: { id },
    data: {
      status: 'cancelada',
      notes: [existing.notes, reason ? `Cancelamento: ${reason}` : ''].filter(Boolean).join('\n'),
    },
  });
}

export async function refundPaymentTransactionTx(
  db: PrismaDbClient,
  id: string,
  payload: PaymentTransactionRefundPayload,
  actor: FinanceActor,
) {
  const existing = await db.paymentTransaction.findFirst({
    where: { id, companyId: 'singleton', deletedAt: null },
  });
  if (!existing) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Transação não encontrada.', 404);
  }
  if (existing.status !== 'confirmada' && existing.status !== 'estornada_parcial') {
    throw new AppError(
      ErrorCode.CONFLICT,
      'Apenas transações confirmadas ou com estorno parcial podem ser estornadas.',
      409,
    );
  }

  const calc = calculateRefundTotals({
    grossAmountCents: existing.grossAmountCents,
    alreadyRefundedCents: existing.refundedAmountCents,
    requestedRefundCents: payload.refundAmountCents,
  });

  if (payload.refundAmountCents > calc.remainingBeforeCents || calc.appliedRefundCents <= 0) {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      `O valor do estorno excede o saldo disponível de ${formatBRL(calc.remainingBeforeCents)}.`,
      400,
    );
  }

  let financeReversed = false;
  if (
    payload.reverseFinanceSettlement &&
    calc.nextStatus === 'estornada_total' &&
    existing.financeSettlementId
  ) {
    const settlement = await db.financeSettlement.findUnique({
      where: { id: existing.financeSettlementId },
      select: { id: true, reversedAt: true },
    });
    if (settlement && !settlement.reversedAt) {
      await reverseSettlementTx(
        db,
        settlement.id,
        `Estorno total de pagamento ${existing.code}: ${payload.reason}`,
        actor,
      );
      financeReversed = true;
    }
  }

  const refundCode = await nextDocumentCode(db, 'PAYMENT_REFUND', 'EST-');

  const refund = await db.paymentRefund.create({
    data: {
      companyId: 'singleton',
      transactionId: existing.id,
      refundCode,
      amountCents: calc.appliedRefundCents,
      reason: payload.reason,
      financeReversed,
      createdByUserId: actor.userId ?? null,
      createdByName: actor.name ?? '',
    },
  });

  const updated = await db.paymentTransaction.update({
    where: { id: existing.id },
    data: {
      refundedAmountCents: calc.totalRefundedCents,
      status: calc.nextStatus,
    },
    include: {
      terminal: { select: { id: true, name: true, brand: true, model: true } },
      client: { select: { id: true, fullName: true } },
      buffetEvent: { select: { id: true, code: true, title: true, eventDate: true } },
      contract: { select: { id: true, code: true, title: true } },
      bankAccount: { select: { id: true, name: true, accountType: true } },
      refunds: { orderBy: { createdAt: 'desc' } },
    },
  });

  return { item: updated, refund };
}

export async function reconcilePaymentTransactionTx(
  db: PrismaDbClient,
  id: string,
  payload: PaymentTransactionReconcilePayload,
  actor: FinanceActor,
) {
  const existing = await db.paymentTransaction.findFirst({
    where: { id, companyId: 'singleton', deletedAt: null },
  });
  if (!existing) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Transação não encontrada.', 404);
  }

  return db.paymentTransaction.update({
    where: { id },
    data: {
      reconciled: payload.reconciled,
      reconciledAt: payload.reconciled ? new Date() : null,
      reconciledByName: payload.reconciled ? actor.name ?? 'Sistema' : '',
      reconciledNote: payload.reconciled ? payload.reconciledNote : '',
    },
  });
}

function escapeCsvCell(value: string): string {
  const text = String(value ?? '');
  if (/[;"\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export async function buildReconciliationCsv(prisma: PrismaClient): Promise<string> {
  const rows = await prisma.paymentTransaction.findMany({
    where: { companyId: 'singleton', deletedAt: null },
    orderBy: [{ issueDate: 'desc' }, { createdAt: 'desc' }],
    include: {
      terminal: { select: { name: true, brand: true } },
      client: { select: { fullName: true } },
      buffetEvent: { select: { code: true, title: true } },
      bankAccount: { select: { name: true } },
    },
  });

  const headers = [
    'Código',
    'Emissão',
    'Descrição',
    'Canal',
    'Maquininha',
    'Cliente',
    'Evento',
    'Conta Destino',
    'Parcelas',
    'Bruto (R$)',
    'Taxa (%)',
    'Taxa (R$)',
    'Líquido (R$)',
    'Estornado (R$)',
    'Status',
    'Conciliado',
    'NSU/Autorização',
    'Txid/EndToEnd',
    'Previsão Liquidação',
    'Data Recebimento',
  ];

  const lines = [headers.join(';')];
  for (const r of rows) {
    lines.push(
      [
        r.code,
        r.issueDate,
        r.title,
        PAYMENT_CHARGE_CHANNEL_LABELS[r.channel as PaymentChargeChannel] ?? r.channel,
        r.terminal ? `${r.terminal.brand} — ${r.terminal.name}` : '-',
        r.client?.fullName ?? '-',
        r.buffetEvent ? `${r.buffetEvent.code} ${r.buffetEvent.title}` : '-',
        r.bankAccount?.name ?? '-',
        `${r.installmentsCount}x`,
        (r.grossAmountCents / 100).toFixed(2).replace('.', ','),
        formatFeePercentBps(r.feeBps),
        (r.feeAmountCents / 100).toFixed(2).replace('.', ','),
        (r.netAmountCents / 100).toFixed(2).replace('.', ','),
        (r.refundedAmountCents / 100).toFixed(2).replace('.', ','),
        PAYMENT_TRANSACTION_STATUS_LABELS[r.status as PaymentTransactionStatus] ?? r.status,
        r.reconciled ? 'Sim' : 'Não',
        r.nsuOrAuthCode || '-',
        r.endToEndId || r.pixTxid || '-',
        r.expectedSettlementDate || '-',
        r.settledDate || '-',
      ]
        .map(escapeCsvCell)
        .join(';'),
    );
  }

  return `\uFEFF${lines.join('\r\n')}`;
}
