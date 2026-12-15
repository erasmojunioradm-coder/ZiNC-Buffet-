import type { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import {
  AppError,
  ErrorCode,
  PRODUCTION_ORDER_STATUS_LABELS,
  productionDishProgressSchema,
  productionOrderCreateSchema,
  productionOrderStatusSchema,
  productionOrderUpdateSchema,
  productionTaskCreateSchema,
  productionTaskToggleSchema,
} from '@zinc/shared';
import { z } from 'zod';
import { requirePermission } from '../auth/session.js';
import type { DataPaths } from '../paths.js';
import { recordAudit } from '../services/audit.js';
import {
  archiveProductionPdfAttachment,
  buildProductionOverview,
  changeProductionStatusTx,
  createProductionOrderTx,
  createProductionTaskTx,
  deleteProductionTaskTx,
  generateProductionOrderPdfForId,
  generateRequisitionFromProductionTx,
  getProductionOrderDetail,
  toggleProductionTaskTx,
  updateProductionDishProgressTx,
  updateProductionOrderTx,
} from '../services/production.js';

const generateRequisitionSchema = z.object({
  reserveImmediately: z.boolean().optional().default(true),
});

export function registerProductionRoutes(
  app: FastifyInstance,
  prisma: PrismaClient,
  dataPaths: DataPaths,
): void {
  app.get('/api/v1/production/overview', async (request) => {
    requirePermission(request, 'production:view');
    return buildProductionOverview(prisma);
  });

  app.get('/api/v1/production/orders/:id', async (request) => {
    requirePermission(request, 'production:view');
    const { id } = request.params as { id: string };
    return getProductionOrderDetail(prisma, id);
  });

  app.post('/api/v1/production/orders', async (request, reply) => {
    const auth = requirePermission(request, 'production:create');
    const body = productionOrderCreateSchema.parse(request.body);

    const created = await prisma.$transaction((tx) =>
      createProductionOrderTx(tx, body, {
        userId: auth.userId,
        name: auth.name,
        email: auth.email,
      }),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'PRODUCTION_ORDER_CREATED',
      entityType: 'ProductionOrder',
      entityId: created.id,
      summary: `Ficha operacional ${created.code} (${created.title}) gerada para ${created.eventDate}.`,
      after: { id: created.id, code: created.code, guestCount: created.guestCount },
      ipAddress: request.ip,
    });

    return reply.status(201).send({ item: created });
  });

  app.put('/api/v1/production/orders/:id', async (request) => {
    const auth = requirePermission(request, 'production:edit');
    const { id } = request.params as { id: string };
    const body = productionOrderUpdateSchema.parse(request.body);

    const updated = await prisma.$transaction((tx) =>
      updateProductionOrderTx(tx, id, body),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'PRODUCTION_ORDER_UPDATED',
      entityType: 'ProductionOrder',
      entityId: id,
      summary: `Ficha operacional ${updated.code} atualizada (${updated.guestCount} convidados).`,
      after: updated,
      ipAddress: request.ip,
    });

    return { item: updated };
  });

  app.post('/api/v1/production/orders/:id/status', async (request) => {
    const auth = requirePermission(request, 'production:edit');
    const { id } = request.params as { id: string };
    const body = productionOrderStatusSchema.parse(request.body);

    const updated = await prisma.$transaction((tx) =>
      changeProductionStatusTx(tx, id, body),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'PRODUCTION_ORDER_STATUS_CHANGED',
      entityType: 'ProductionOrder',
      entityId: id,
      summary: `Status da ordem ${updated.code} alterado para "${PRODUCTION_ORDER_STATUS_LABELS[body.status]}".`,
      after: { status: updated.status },
      ipAddress: request.ip,
    });

    return { item: updated };
  });

  app.post('/api/v1/production/orders/:id/requisition', async (request, reply) => {
    const auth = requirePermission(request, 'production:edit');
    const { id } = request.params as { id: string };
    const body = generateRequisitionSchema.parse(request.body ?? {});

    const requisition = await prisma.$transaction((tx) =>
      generateRequisitionFromProductionTx(tx, id, body.reserveImmediately, {
        userId: auth.userId,
        name: auth.name,
        email: auth.email,
      }),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'PRODUCTION_REQUISITION_CREATED',
      entityType: 'ProductionOrder',
      entityId: id,
      summary: `Requisição de estoque ${requisition.code} gerada a partir da ficha de produção.`,
      after: { requisitionId: requisition.id, code: requisition.code, status: requisition.status },
      ipAddress: request.ip,
    });

    return reply.status(201).send({ requisition });
  });

  app.patch('/api/v1/production/orders/:id/dishes/:dishId', async (request) => {
    const auth = requirePermission(request, 'production:edit');
    const { id, dishId } = request.params as { id: string; dishId: string };
    const body = productionDishProgressSchema.parse(request.body);

    const dish = await prisma.$transaction((tx) =>
      updateProductionDishProgressTx(tx, id, dishId, body),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'PRODUCTION_DISH_UPDATED',
      entityType: 'ProductionOrder',
      entityId: id,
      summary: `Prato "${dish.recipeName}" atualizado para status "${dish.status}" (${dish.preparedPortions}/${dish.plannedPortions}).`,
      after: dish,
      ipAddress: request.ip,
    });

    return { dish };
  });

  app.post('/api/v1/production/orders/:id/tasks', async (request, reply) => {
    const auth = requirePermission(request, 'production:edit');
    const { id } = request.params as { id: string };
    const body = productionTaskCreateSchema.parse(request.body);

    const task = await prisma.$transaction((tx) =>
      createProductionTaskTx(tx, id, body),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'PRODUCTION_TASK_CREATED',
      entityType: 'ProductionOrder',
      entityId: id,
      summary: `Tarefa "${task.title}" (${task.phase}) adicionada à cozinha.`,
      after: task,
      ipAddress: request.ip,
    });

    return reply.status(201).send({ task });
  });

  app.patch('/api/v1/production/orders/:id/tasks/:taskId', async (request) => {
    const auth = requirePermission(request, 'production:edit');
    const { id, taskId } = request.params as { id: string; taskId: string };
    const body = productionTaskToggleSchema.parse(request.body);

    const task = await prisma.$transaction((tx) =>
      toggleProductionTaskTx(tx, id, taskId, body, {
        userId: auth.userId,
        name: auth.name,
        email: auth.email,
      }),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: body.completed ? 'PRODUCTION_TASK_COMPLETED' : 'PRODUCTION_TASK_REOPENED',
      entityType: 'ProductionOrder',
      entityId: id,
      summary: `Checklist (${task.phase}): "${task.title}" marcada como ${body.completed ? 'concluída' : 'pendente'}.`,
      after: task,
      ipAddress: request.ip,
    });

    return { task };
  });

  app.delete('/api/v1/production/orders/:id/tasks/:taskId', async (request) => {
    const auth = requirePermission(request, 'production:edit');
    const { id, taskId } = request.params as { id: string; taskId: string };

    const res = await prisma.$transaction((tx) =>
      deleteProductionTaskTx(tx, id, taskId),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'PRODUCTION_TASK_DELETED',
      entityType: 'ProductionOrder',
      entityId: id,
      summary: `Tarefa ${taskId} removida do checklist da cozinha.`,
      ipAddress: request.ip,
    });

    return res;
  });

  app.get('/api/v1/production/orders/:id/pdf', async (request, reply) => {
    requirePermission(request, 'production:export');
    const { id } = request.params as { id: string };
    const query = request.query as { download?: string };
    const { buffer, fileName } = await generateProductionOrderPdfForId(prisma, id);

    reply.header('Content-Type', 'application/pdf');
    reply.header(
      'Content-Disposition',
      `${query.download === '1' ? 'attachment' : 'inline'}; filename="${fileName}"`,
    );
    return reply.send(buffer);
  });

  app.post('/api/v1/production/orders/:id/archive-pdf', async (request, reply) => {
    const auth = requirePermission(request, 'production:edit');
    const { id } = request.params as { id: string };

    const attachment = await archiveProductionPdfAttachment(prisma, dataPaths, id, {
      userId: auth.userId,
      name: auth.name,
      email: auth.email,
      ipAddress: request.ip,
    });

    return reply.status(201).send({ attachment });
  });

  app.delete('/api/v1/production/orders/:id', async (request) => {
    const auth = requirePermission(request, 'production:edit');
    const { id } = request.params as { id: string };

    const existing = await prisma.productionOrder.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Ordem de produção não encontrada.', 404);
    }

    await prisma.productionOrder.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'PRODUCTION_ORDER_DELETED',
      entityType: 'ProductionOrder',
      entityId: id,
      summary: `Ordem de produção ${existing.code} removida logicamente.`,
      before: existing,
      ipAddress: request.ip,
    });

    return { deleted: true };
  });
}
