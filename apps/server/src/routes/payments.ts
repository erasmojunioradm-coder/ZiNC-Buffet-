import type { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import {
  AppError,
  ErrorCode,
  PAYMENT_TRANSACTION_STATUS_LABELS,
  cardTerminalPayloadSchema,
  formatBRL,
  paymentTransactionConfirmSchema,
  paymentTransactionCreateSchema,
  paymentTransactionReconcileSchema,
  paymentTransactionRefundSchema,
  type PaymentTransactionStatus,
} from '@zinc/shared';
import { z } from 'zod';
import { requirePermission } from '../auth/session.js';
import { recordAudit } from '../services/audit.js';
import {
  buildPaymentsOverview,
  buildReconciliationCsv,
  cancelPaymentTransactionTx,
  confirmPaymentTransactionTx,
  createCardTerminalTx,
  createPaymentTransactionTx,
  deleteCardTerminalTx,
  generatePixQrSvgString,
  getPaymentTransactionDetail,
  reconcilePaymentTransactionTx,
  refundPaymentTransactionTx,
  updateCardTerminalTx,
} from '../services/payments.js';

const cancelBodySchema = z.object({
  reason: z.string().trim().max(300).optional().default(''),
});

export function registerPaymentsRoutes(app: FastifyInstance, prisma: PrismaClient): void {
  app.get('/api/v1/payments/overview', async (request) => {
    requirePermission(request, 'payments:view');
    return buildPaymentsOverview(prisma);
  });

  // -------------------------------------------------------------------------
  // Maquininhas (SumUp e outras marcas)
  // -------------------------------------------------------------------------
  app.post('/api/v1/payments/terminals', async (request, reply) => {
    const auth = requirePermission(request, 'payments:edit');
    const body = cardTerminalPayloadSchema.parse(request.body);

    const created = await prisma.$transaction((tx) => createCardTerminalTx(tx, body));

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'CARD_TERMINAL_CREATED',
      entityType: 'CardTerminal',
      entityId: created.id,
      summary: `Maquininha "${created.name}" (${created.brand} ${created.model}) cadastrada.`,
      after: created,
      ipAddress: request.ip,
    });

    return reply.status(201).send({ item: created });
  });

  app.put('/api/v1/payments/terminals/:id', async (request) => {
    const auth = requirePermission(request, 'payments:edit');
    const { id } = request.params as { id: string };
    const body = cardTerminalPayloadSchema.parse(request.body);

    const updated = await prisma.$transaction((tx) => updateCardTerminalTx(tx, id, body));

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'CARD_TERMINAL_UPDATED',
      entityType: 'CardTerminal',
      entityId: id,
      summary: `Taxas e dados da maquininha "${updated.name}" (${updated.brand}) atualizados.`,
      after: updated,
      ipAddress: request.ip,
    });

    return { item: updated };
  });

  app.delete('/api/v1/payments/terminals/:id', async (request) => {
    const auth = requirePermission(request, 'payments:edit');
    const { id } = request.params as { id: string };

    const res = await prisma.$transaction((tx) => deleteCardTerminalTx(tx, id));

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'CARD_TERMINAL_DELETED',
      entityType: 'CardTerminal',
      entityId: id,
      summary: `Maquininha ${id} desativada/removida logicamente.`,
      ipAddress: request.ip,
    });

    return res;
  });

  // -------------------------------------------------------------------------
  // Cobranças Pix, Links e Transações de Maquininha
  // -------------------------------------------------------------------------
  app.get('/api/v1/payments/transactions/:id', async (request) => {
    requirePermission(request, 'payments:view');
    const { id } = request.params as { id: string };
    return getPaymentTransactionDetail(prisma, id);
  });

  app.get('/api/v1/payments/transactions/:id/qr.svg', async (request, reply) => {
    requirePermission(request, 'payments:view');
    const { id } = request.params as { id: string };
    const tx = await prisma.paymentTransaction.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
      select: { code: true, pixPayload: true },
    });
    if (!tx || !tx.pixPayload) {
      throw new AppError(ErrorCode.NOT_FOUND, 'QR Code Pix não disponível para esta cobrança.', 404);
    }
    const svg = await generatePixQrSvgString(tx.pixPayload);
    reply.header('Content-Type', 'image/svg+xml; charset=utf-8');
    reply.header('Content-Disposition', `inline; filename="${tx.code}-pix-qr.svg"`);
    return reply.send(svg);
  });

  app.post('/api/v1/payments/transactions', async (request, reply) => {
    const auth = requirePermission(request, 'payments:create');
    const body = paymentTransactionCreateSchema.parse(request.body);

    const created = await prisma.$transaction((tx) =>
      createPaymentTransactionTx(tx, body, {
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
      action: 'PAYMENT_CHARGE_CREATED',
      entityType: 'PaymentTransaction',
      entityId: created.id,
      summary: `Cobrança ${created.code} (${formatBRL(created.grossAmountCents)}) registrada — ${PAYMENT_TRANSACTION_STATUS_LABELS[created.status as PaymentTransactionStatus] ?? created.status}.`,
      after: {
        id: created.id,
        code: created.code,
        channel: created.channel,
        grossAmountCents: created.grossAmountCents,
        feeAmountCents: created.feeAmountCents,
        netAmountCents: created.netAmountCents,
        status: created.status,
      },
      ipAddress: request.ip,
    });

    return reply.status(201).send({ item: created });
  });

  app.post('/api/v1/payments/transactions/:id/confirm', async (request) => {
    const auth = requirePermission(request, 'payments:create');
    const { id } = request.params as { id: string };
    const body = paymentTransactionConfirmSchema.parse(request.body ?? {});

    const updated = await prisma.$transaction((tx) =>
      confirmPaymentTransactionTx(tx, id, body, {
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
      action: 'PAYMENT_CHARGE_CONFIRMED',
      entityType: 'PaymentTransaction',
      entityId: id,
      summary: `Recebimento da cobrança ${updated.code} (${formatBRL(updated.grossAmountCents)}) confirmado.`,
      after: {
        status: updated.status,
        settledDate: updated.settledDate,
        financeSettlementId: updated.financeSettlementId,
      },
      ipAddress: request.ip,
    });

    return { item: updated };
  });

  app.post('/api/v1/payments/transactions/:id/cancel', async (request) => {
    const auth = requirePermission(request, 'payments:edit');
    const { id } = request.params as { id: string };
    const body = cancelBodySchema.parse(request.body ?? {});

    const updated = await prisma.$transaction((tx) =>
      cancelPaymentTransactionTx(tx, id, body.reason),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'PAYMENT_CHARGE_CANCELLED',
      entityType: 'PaymentTransaction',
      entityId: id,
      summary: `Cobrança ${updated.code} cancelada.`,
      ipAddress: request.ip,
    });

    return { item: updated };
  });

  app.post('/api/v1/payments/transactions/:id/refund', async (request) => {
    const auth = requirePermission(request, 'payments:approve');
    const { id } = request.params as { id: string };
    const body = paymentTransactionRefundSchema.parse(request.body);

    const result = await prisma.$transaction((tx) =>
      refundPaymentTransactionTx(tx, id, body, {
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
      action: 'PAYMENT_CHARGE_REFUNDED',
      entityType: 'PaymentTransaction',
      entityId: id,
      summary: `Estorno ${result.refund.refundCode} (${formatBRL(result.refund.amountCents)}) aplicado na cobrança ${result.item.code}: ${body.reason}.`,
      after: {
        status: result.item.status,
        refundedAmountCents: result.item.refundedAmountCents,
        financeReversed: result.refund.financeReversed,
      },
      ipAddress: request.ip,
    });

    return result;
  });

  app.post('/api/v1/payments/transactions/:id/reconcile', async (request) => {
    const auth = requirePermission(request, 'payments:edit');
    const { id } = request.params as { id: string };
    const body = paymentTransactionReconcileSchema.parse(request.body);

    const updated = await prisma.$transaction((tx) =>
      reconcilePaymentTransactionTx(tx, id, body, {
        userId: auth.userId,
        name: auth.name,
        email: auth.email,
      }),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: body.reconciled ? 'PAYMENT_RECONCILED' : 'PAYMENT_UNRECONCILED',
      entityType: 'PaymentTransaction',
      entityId: id,
      summary: `Conciliação da cobrança ${updated.code}: ${body.reconciled ? 'conciliada' : 'reaberta'}.`,
      ipAddress: request.ip,
    });

    return { item: updated };
  });

  app.get('/api/v1/payments/reconciliation/export', async (request, reply) => {
    requirePermission(request, 'payments:export');
    const csv = await buildReconciliationCsv(prisma);
    reply.header('Content-Type', 'text/csv; charset=utf-8');
    reply.header(
      'Content-Disposition',
      'attachment; filename="conciliacao-pix-maquininhas-zinc.csv"',
    );
    return reply.send(csv);
  });

  app.delete('/api/v1/payments/transactions/:id', async (request) => {
    const auth = requirePermission(request, 'payments:edit');
    const { id } = request.params as { id: string };

    const existing = await prisma.paymentTransaction.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Cobrança não encontrada.', 404);
    }

    await prisma.paymentTransaction.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'PAYMENT_CHARGE_DELETED',
      entityType: 'PaymentTransaction',
      entityId: id,
      summary: `Registro de pagamento ${existing.code} removido logicamente.`,
      ipAddress: request.ip,
    });

    return { deleted: true };
  });
}
