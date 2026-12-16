import type { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import {
  crmConvertLeadSchema,
  crmInteractionCreateSchema,
  crmLeadPayloadSchema,
  crmStageMoveSchema,
  crmTastingScheduleSchema,
} from '@zinc/shared';
import { requirePermission } from '../auth/session.js';
import { recordAudit } from '../services/audit.js';
import {
  addCrmInteractionTx,
  buildCrmCsv,
  buildCrmOverview,
  convertCrmLeadTx,
  createCrmLeadTx,
  getCrmLeadDetail,
  moveCrmLeadStageTx,
  scheduleCrmTastingTx,
  softDeleteCrmLeadTx,
  updateCrmLeadTx,
} from '../services/crm.js';

export function registerCrmRoutes(app: FastifyInstance, prisma: PrismaClient): void {
  app.get('/api/v1/crm/overview', async (request) => {
    requirePermission(request, 'crm:view');
    const q = request.query as {
      stage?: string;
      temperature?: string;
      consultantId?: string;
      search?: string;
      onlyOverdue?: string;
      onlyTastings?: string;
    };
    return buildCrmOverview(prisma, {
      stage: q.stage,
      temperature: q.temperature,
      consultantId: q.consultantId,
      search: q.search,
      onlyOverdue: q.onlyOverdue === '1' || q.onlyOverdue === 'true',
      onlyTastings: q.onlyTastings === '1' || q.onlyTastings === 'true',
    });
  });

  app.get('/api/v1/crm/leads/:id', async (request) => {
    requirePermission(request, 'crm:view');
    const { id } = request.params as { id: string };
    return getCrmLeadDetail(prisma, id);
  });

  app.post('/api/v1/crm/leads', async (request, reply) => {
    const auth = requirePermission(request, 'crm:create');
    const payload = crmLeadPayloadSchema.parse(request.body);
    const created = await prisma.$transaction((tx) =>
      createCrmLeadTx(tx, payload, {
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
      ipAddress: request.ip,
      action: 'crm.lead.create',
      entityType: 'CrmLead',
      entityId: created.id,
      summary: `Novo atendimento CRM ${created.code} (${created.title}) para ${created.contactName}.`,
      after: created,
    });

    return reply.status(201).send(created);
  });

  app.put('/api/v1/crm/leads/:id', async (request) => {
    const auth = requirePermission(request, 'crm:edit');
    const { id } = request.params as { id: string };
    const payload = crmLeadPayloadSchema.parse(request.body);
    const updated = await prisma.$transaction((tx) =>
      updateCrmLeadTx(tx, id, payload, {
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
      ipAddress: request.ip,
      action: 'crm.lead.update',
      entityType: 'CrmLead',
      entityId: updated.id,
      summary: `Atendimento CRM ${updated.code} atualizado (${updated.stage}).`,
      after: updated,
    });

    return updated;
  });

  app.patch('/api/v1/crm/leads/:id/stage', async (request) => {
    const auth = requirePermission(request, 'crm:edit');
    const { id } = request.params as { id: string };
    const payload = crmStageMoveSchema.parse(request.body);
    const updated = await prisma.$transaction((tx) =>
      moveCrmLeadStageTx(tx, id, payload, {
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
      ipAddress: request.ip,
      action: 'crm.lead.stage_move',
      entityType: 'CrmLead',
      entityId: updated.id,
      summary: `Lead ${updated.code} movido para etapa "${updated.stage}".`,
      after: updated,
    });

    return updated;
  });

  app.post('/api/v1/crm/leads/:id/interactions', async (request, reply) => {
    const auth = requirePermission(request, 'crm:edit');
    const { id } = request.params as { id: string };
    const payload = crmInteractionCreateSchema.parse(request.body);
    const interaction = await prisma.$transaction((tx) =>
      addCrmInteractionTx(tx, id, payload, {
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
      ipAddress: request.ip,
      action: 'crm.interaction.create',
      entityType: 'CrmLead',
      entityId: id,
      summary: `Interação (${interaction.interactionType}) registrada no atendimento: ${interaction.subject}.`,
      after: interaction,
    });

    return reply.status(201).send(interaction);
  });

  app.post('/api/v1/crm/leads/:id/tasting', async (request) => {
    const auth = requirePermission(request, 'crm:edit');
    const { id } = request.params as { id: string };
    const payload = crmTastingScheduleSchema.parse(request.body);
    const updated = await prisma.$transaction((tx) =>
      scheduleCrmTastingTx(tx, id, payload, {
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
      ipAddress: request.ip,
      action: 'crm.tasting.schedule',
      entityType: 'CrmLead',
      entityId: updated.id,
      summary: `Degustação do atendimento ${updated.code} definida para ${updated.tastingDate} às ${updated.tastingTime} (${updated.tastingStatus}).`,
      after: updated,
    });

    return updated;
  });

  app.post('/api/v1/crm/leads/:id/convert', async (request, reply) => {
    const auth = requirePermission(request, 'crm:edit');
    const { id } = request.params as { id: string };
    const payload = crmConvertLeadSchema.parse(request.body);
    const result = await prisma.$transaction((tx) =>
      convertCrmLeadTx(
        tx,
        id,
        payload,
        {
          userId: auth.userId,
          name: auth.name,
          email: auth.email,
          ipAddress: request.ip,
        },
        {
          canCreateProposal: auth.isOwner || auth.permissions.includes('proposals:create'),
          canCreateEvent: auth.isOwner || auth.permissions.includes('events:create'),
          canOverrideConflicts: auth.isOwner || auth.permissions.includes('events:approve'),
        },
      ),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      ipAddress: request.ip,
      action: 'crm.lead.convert',
      entityType: 'CrmLead',
      entityId: result.lead.id,
      summary: `Conversão comercial do atendimento ${result.lead.code} (${payload.mode}).`,
      after: result,
    });

    return reply.status(201).send(result);
  });

  app.delete('/api/v1/crm/leads/:id', async (request) => {
    const auth = requirePermission(request, 'crm:delete');
    const { id } = request.params as { id: string };
    const removed = await prisma.$transaction((tx) => softDeleteCrmLeadTx(tx, id));

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      ipAddress: request.ip,
      action: 'crm.lead.delete',
      entityType: 'CrmLead',
      entityId: removed.id,
      summary: `Atendimento CRM ${removed.code} (${removed.title}) removido.`,
      before: removed,
    });

    return { ok: true, id: removed.id };
  });

  app.get('/api/v1/crm/export/csv', async (request, reply) => {
    requirePermission(request, 'crm:export');
    const csv = await buildCrmCsv(prisma);
    reply.header('Content-Type', 'text/csv; charset=utf-8');
    reply.header('Content-Disposition', 'attachment; filename="crm-atendimentos-zinc-buffet.csv"');
    return reply.send(csv);
  });
}
