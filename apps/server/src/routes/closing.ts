import type { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import {
  AppError,
  ErrorCode,
  eventClosingConcludeSchema,
  eventClosingCreateSchema,
  eventClosingItemCreateSchema,
  eventClosingItemToggleSchema,
  eventClosingReopenSchema,
  eventClosingUpdateSchema,
  formatBRL,
} from '@zinc/shared';
import { requirePermission } from '../auth/session.js';
import { recordAudit } from '../services/audit.js';
import {
  addClosingItemTx,
  buildClosingOverview,
  buildClosingsCsv,
  concludeClosingTx,
  createClosingTx,
  deleteClosingItemTx,
  getClosingDetail,
  getClosingPdfPayload,
  reopenClosingTx,
  syncClosingTx,
  toggleClosingItemReimbursedTx,
  updateClosingSettingsTx,
} from '../services/closing.js';
import { buildClosingPdfBuffer } from '../services/pdf-closing.js';

export function registerClosingRoutes(app: FastifyInstance, prisma: PrismaClient): void {
  app.get('/api/v1/closing/overview', async (request) => {
    requirePermission(request, 'closing:view');
    return buildClosingOverview(prisma);
  });

  app.get('/api/v1/closing/export/csv', async (request, reply) => {
    requirePermission(request, 'closing:export');
    const csv = await buildClosingsCsv(prisma);
    reply.header('Content-Type', 'text/csv; charset=utf-8');
    reply.header(
      'Content-Disposition',
      'attachment; filename="fechamento-eventos-parceria-zinc.csv"',
    );
    return reply.send(csv);
  });

  app.get('/api/v1/closing/:id', async (request) => {
    requirePermission(request, 'closing:view');
    const { id } = request.params as { id: string };
    return getClosingDetail(prisma, id);
  });

  app.post('/api/v1/closing', async (request, reply) => {
    const auth = requirePermission(request, 'closing:create');
    const body = eventClosingCreateSchema.parse(request.body);

    const created = await prisma.$transaction((tx) =>
      createClosingTx(tx, body, {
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
      action: 'EVENT_CLOSING_CREATED',
      entityType: 'EventClosing',
      entityId: created.id,
      summary: `Fechamento ${created.code} iniciado para "${created.title}" (${created.partnerName}).`,
      after: {
        id: created.id,
        code: created.code,
        grossRevenueCents: created.grossRevenueCents,
        structureFeeCents: created.structureFeeCents,
        distributableProfitCents: created.distributableProfitCents,
      },
      ipAddress: request.ip,
    });

    return reply.status(201).send({ item: created });
  });

  app.post('/api/v1/closing/:id/sync', async (request) => {
    const auth = requirePermission(request, 'closing:create');
    const { id } = request.params as { id: string };

    const updated = await prisma.$transaction((tx) => syncClosingTx(tx, id));

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'EVENT_CLOSING_SYNCED',
      entityType: 'EventClosing',
      entityId: id,
      summary: `Base única do fechamento ${updated.code} ressincronizada com Agenda, Contratos, Estoque e Financeiro.`,
      ipAddress: request.ip,
    });

    return { item: updated };
  });

  app.put('/api/v1/closing/:id', async (request) => {
    const auth = requirePermission(request, 'closing:edit');
    const { id } = request.params as { id: string };
    const body = eventClosingUpdateSchema.parse(request.body);

    const updated = await prisma.$transaction((tx) => updateClosingSettingsTx(tx, id, body));

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'EVENT_CLOSING_UPDATED',
      entityType: 'EventClosing',
      entityId: id,
      summary: `Parâmetros de estrutura e parceria do fechamento ${updated.code} atualizados.`,
      after: {
        structureFeeBps: updated.structureFeeBps,
        structureFeeCents: updated.structureFeeCents,
        zincShareBps: updated.zincShareBps,
        partnerNetTransferCents: updated.partnerNetTransferCents,
      },
      ipAddress: request.ip,
    });

    return { item: updated };
  });

  app.post('/api/v1/closing/:id/items', async (request, reply) => {
    const auth = requirePermission(request, 'closing:edit');
    const { id } = request.params as { id: string };
    const body = eventClosingItemCreateSchema.parse(request.body);

    const result = await prisma.$transaction((tx) =>
      addClosingItemTx(tx, id, body, {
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
      action: 'EVENT_CLOSING_ITEM_ADDED',
      entityType: 'EventClosing',
      entityId: id,
      summary: `Item [${result.item.itemType}] "${result.item.description}" (${formatBRL(result.item.amountCents)}) lançado em ${result.closing.code}.`,
      after: result.item,
      ipAddress: request.ip,
    });

    return reply.status(201).send(result);
  });

  app.patch('/api/v1/closing/:id/items/:itemId/reimbursed', async (request) => {
    const auth = requirePermission(request, 'closing:edit');
    const { id, itemId } = request.params as { id: string; itemId: string };
    const body = eventClosingItemToggleSchema.parse(request.body);

    const result = await prisma.$transaction((tx) =>
      toggleClosingItemReimbursedTx(tx, id, itemId, body.reimbursed),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'EVENT_CLOSING_ITEM_REIMBURSED',
      entityType: 'EventClosing',
      entityId: id,
      summary: `Reembolso do item "${result.item.description}" marcado como ${body.reimbursed ? 'reembolsado' : 'pendente'} em ${result.closing.code}.`,
      ipAddress: request.ip,
    });

    return result;
  });

  app.delete('/api/v1/closing/:id/items/:itemId', async (request) => {
    const auth = requirePermission(request, 'closing:edit');
    const { id, itemId } = request.params as { id: string; itemId: string };

    const result = await prisma.$transaction((tx) => deleteClosingItemTx(tx, id, itemId));

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'EVENT_CLOSING_ITEM_DELETED',
      entityType: 'EventClosing',
      entityId: id,
      summary: `Lançamento ${itemId} removido do fechamento ${result.closing.code}.`,
      ipAddress: request.ip,
    });

    return result;
  });

  app.post('/api/v1/closing/:id/conclude', async (request) => {
    const auth = requirePermission(request, 'closing:approve');
    const { id } = request.params as { id: string };
    const body = eventClosingConcludeSchema.parse(request.body ?? {});

    const updated = await prisma.$transaction((tx) =>
      concludeClosingTx(tx, id, body, {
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
      action: 'EVENT_CLOSING_CONCLUDED',
      entityType: 'EventClosing',
      entityId: id,
      summary: `Fechamento ${updated.code} concluído — Lucro: ${formatBRL(updated.distributableProfitCents)} | Repasse Parceria: ${formatBRL(updated.partnerNetTransferCents)}.`,
      after: {
        status: updated.status,
        partnerFinanceEntryId: updated.partnerFinanceEntryId,
      },
      ipAddress: request.ip,
    });

    return { item: updated };
  });

  app.post('/api/v1/closing/:id/reopen', async (request) => {
    const auth = requirePermission(request, 'closing:approve');
    const { id } = request.params as { id: string };
    const body = eventClosingReopenSchema.parse(request.body);

    const updated = await prisma.$transaction((tx) => reopenClosingTx(tx, id, body.reason));

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'EVENT_CLOSING_REOPENED',
      entityType: 'EventClosing',
      entityId: id,
      summary: `Fechamento ${updated.code} reaberto: ${body.reason}.`,
      ipAddress: request.ip,
    });

    return { item: updated };
  });

  app.get('/api/v1/closing/:id/report/:mode.pdf', async (request, reply) => {
    requirePermission(request, 'closing:export');
    const { id, mode } = request.params as { id: string; mode: string };
    if (mode !== 'zinc' && mode !== 'parceria') {
      throw new AppError(
        ErrorCode.VALIDATION_ERROR,
        'Tipo de relatório PDF inválido. Use "zinc" ou "parceria".',
        400,
      );
    }

    const payload = await getClosingPdfPayload(prisma, id, mode);
    const pdfBuffer = buildClosingPdfBuffer(payload);
    reply.header('Content-Type', 'application/pdf');
    reply.header(
      'Content-Disposition',
      `inline; filename="${payload.code}-relatorio-${mode}.pdf"`,
    );
    return reply.send(pdfBuffer);
  });

  app.delete('/api/v1/closing/:id', async (request) => {
    const auth = requirePermission(request, 'closing:approve');
    const { id } = request.params as { id: string };

    const existing = await prisma.eventClosing.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Fechamento não encontrado.', 404);
    }

    await prisma.eventClosing.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'EVENT_CLOSING_DELETED',
      entityType: 'EventClosing',
      entityId: id,
      summary: `Fechamento ${existing.code} removido logicamente.`,
      ipAddress: request.ip,
    });

    return { deleted: true };
  });
}
