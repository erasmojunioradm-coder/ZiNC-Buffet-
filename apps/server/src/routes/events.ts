import type { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import {
  AppError,
  ErrorCode,
  buffetEventPayloadSchema,
  eventChecklistItemPayloadSchema,
  eventChecklistToggleSchema,
  eventConflictCheckSchema,
  eventGuestPayloadSchema,
  eventStatusChangeSchema,
  eventTimelineItemPayloadSchema,
  eventVenuePayloadSchema,
} from '@zinc/shared';
import { requirePermission } from '../auth/session.js';
import { recordAudit } from '../services/audit.js';
import {
  addChecklistItemTx,
  addGuestTx,
  addTimelineItemTx,
  buildEventsOverview,
  buildSidebarBadgeCounts,
  changeBuffetEventStatusTx,
  checkEventConflictsTx,
  createBuffetEventTx,
  createOrUpdateVenueTx,
  getBuffetEventDetail,
  updateBuffetEventTx,
} from '../services/events.js';

export function registerEventsRoutes(app: FastifyInstance, prisma: PrismaClient): void {
  // Contadores ao vivo do menu lateral
  app.get('/api/v1/events/summary-badges', async (request) => {
    if (!request.auth) {
      return { upcomingEvents: 0, pendingContracts: 0, approvals: 0 };
    }
    return buildSidebarBadgeCounts(prisma);
  });

  // Visão geral, calendário, KPIs e listas auxiliares
  app.get('/api/v1/events/overview', async (request) => {
    requirePermission(request, 'events:view');
    const query = request.query as {
      month?: string;
      status?: string;
      venueId?: string;
      referenceDate?: string;
    };
    return buildEventsOverview(prisma, query);
  });

  // Salões e espaços de eventos
  app.get('/api/v1/events/venues', async (request) => {
    requirePermission(request, 'events:view');
    const items = await prisma.eventVenue.findMany({
      where: { companyId: 'singleton', deletedAt: null },
      orderBy: [{ isOwnSpace: 'desc' }, { name: 'asc' }],
    });
    return { items };
  });

  app.post('/api/v1/events/venues', async (request, reply) => {
    const auth = requirePermission(request, 'events:create');
    const body = eventVenuePayloadSchema.parse(request.body);
    const created = await prisma.$transaction((tx) => createOrUpdateVenueTx(tx, body));

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'EVENT_VENUE_CREATED',
      entityType: 'EventVenue',
      entityId: created.id,
      summary: `Espaço de eventos "${created.name}" (${created.capacityGuests} convidados) cadastrado.`,
      after: created,
      ipAddress: request.ip,
    });

    return reply.status(201).send({ item: created });
  });

  app.put('/api/v1/events/venues/:id', async (request) => {
    const auth = requirePermission(request, 'events:edit');
    const { id } = request.params as { id: string };
    const body = eventVenuePayloadSchema.parse(request.body);
    const updated = await prisma.$transaction((tx) => createOrUpdateVenueTx(tx, body, id));

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'EVENT_VENUE_UPDATED',
      entityType: 'EventVenue',
      entityId: updated.id,
      summary: `Espaço de eventos "${updated.name}" atualizado.`,
      after: updated,
      ipAddress: request.ip,
    });

    return { item: updated };
  });

  app.delete('/api/v1/events/venues/:id', async (request) => {
    const auth = requirePermission(request, 'events:delete');
    const { id } = request.params as { id: string };
    const existing = await prisma.eventVenue.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Espaço de eventos não encontrado.', 404);
    }
    await prisma.eventVenue.update({
      where: { id },
      data: { deletedAt: new Date(), active: false },
    });
    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'EVENT_VENUE_DELETED',
      entityType: 'EventVenue',
      entityId: id,
      summary: `Espaço "${existing.name}" removido logicamente.`,
      before: existing,
      ipAddress: request.ip,
    });
    return { deleted: true };
  });

  // Checagem em tempo real de conflitos de data/espaço/horário
  app.post('/api/v1/events/check-conflicts', async (request) => {
    requirePermission(request, 'events:view');
    const body = eventConflictCheckSchema.parse(request.body);
    return checkEventConflictsTx(prisma, body);
  });

  // Lista e criação de eventos
  app.get('/api/v1/events', async (request) => {
    requirePermission(request, 'events:view');
    const query = request.query as { month?: string; status?: string; venueId?: string };
    const ov = await buildEventsOverview(prisma, query);
    return { items: ov.events, kpis: ov.kpis };
  });

  app.get('/api/v1/events/:id', async (request) => {
    requirePermission(request, 'events:view');
    const { id } = request.params as { id: string };
    return getBuffetEventDetail(prisma, id);
  });

  app.post('/api/v1/events', async (request, reply) => {
    const auth = requirePermission(request, 'events:create');
    const body = buffetEventPayloadSchema.parse(request.body);
    const canApprove = auth.permissions.includes('events:approve');

    const result = await prisma.$transaction((tx) =>
      createBuffetEventTx(
        tx,
        body,
        { userId: auth.userId, name: auth.name, email: auth.email },
        canApprove,
      ),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'BUFFET_EVENT_CREATED',
      entityType: 'BuffetEvent',
      entityId: result.event.id,
      summary: `Evento ${result.event.code} "${result.event.title}" agendado para ${result.event.eventDate} (${result.event.status}).`,
      after: result.event,
      ipAddress: request.ip,
    });

    return reply.status(201).send({ item: result.event, conflicts: result.conflicts });
  });

  app.put('/api/v1/events/:id', async (request) => {
    const auth = requirePermission(request, 'events:edit');
    const { id } = request.params as { id: string };
    const body = buffetEventPayloadSchema.parse(request.body);
    const canApprove = auth.permissions.includes('events:approve');

    const result = await prisma.$transaction((tx) =>
      updateBuffetEventTx(
        tx,
        id,
        body,
        { userId: auth.userId, name: auth.name, email: auth.email },
        canApprove,
      ),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'BUFFET_EVENT_UPDATED',
      entityType: 'BuffetEvent',
      entityId: result.event.id,
      summary: `Evento ${result.event.code} "${result.event.title}" atualizado (${result.event.eventDate}).`,
      after: result.event,
      ipAddress: request.ip,
    });

    return { item: result.event, conflicts: result.conflicts };
  });

  app.post('/api/v1/events/:id/status', async (request) => {
    const auth = requirePermission(request, 'events:edit');
    const { id } = request.params as { id: string };
    const body = eventStatusChangeSchema.parse(request.body);
    const canApprove = auth.permissions.includes('events:approve');

    const updated = await prisma.$transaction((tx) =>
      changeBuffetEventStatusTx(
        tx,
        id,
        body,
        { userId: auth.userId, name: auth.name, email: auth.email },
        canApprove,
      ),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'BUFFET_EVENT_STATUS_CHANGED',
      entityType: 'BuffetEvent',
      entityId: updated.id,
      summary: `Status do evento ${updated.code} alterado para "${updated.status}" (${updated.eventDate}).`,
      after: updated,
      ipAddress: request.ip,
    });

    return { item: updated };
  });

  app.delete('/api/v1/events/:id', async (request) => {
    const auth = requirePermission(request, 'events:delete');
    const { id } = request.params as { id: string };
    const existing = await prisma.buffetEvent.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Evento não encontrado.', 404);
    }

    await prisma.$transaction(async (tx) => {
      await tx.buffetEvent.update({
        where: { id },
        data: { deletedAt: new Date(), status: 'cancelado' },
      });
      if (existing.clientEventRecordId) {
        await tx.clientEventRecord
          .update({
            where: { id: existing.clientEventRecordId },
            data: { deletedAt: new Date() },
          })
          .catch(() => null);
      }
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'BUFFET_EVENT_DELETED',
      entityType: 'BuffetEvent',
      entityId: id,
      summary: `Evento ${existing.code} "${existing.title}" removido logicamente.`,
      before: existing,
      ipAddress: request.ip,
    });

    return { deleted: true };
  });

  // Checklist pré-evento
  app.post('/api/v1/events/:id/checklist', async (request, reply) => {
    requirePermission(request, 'events:edit');
    const { id } = request.params as { id: string };
    const body = eventChecklistItemPayloadSchema.parse(request.body);
    const created = await prisma.$transaction((tx) => addChecklistItemTx(tx, id, body));
    return reply.status(201).send({ item: created });
  });

  app.patch('/api/v1/events/:id/checklist/:itemId', async (request) => {
    const auth = requirePermission(request, 'events:edit');
    const { id, itemId } = request.params as { id: string; itemId: string };
    const body = eventChecklistToggleSchema.parse(request.body);
    const existing = await prisma.buffetEventChecklistItem.findFirst({
      where: { id: itemId, eventId: id },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Item de checklist não encontrado.', 404);
    }
    const updated = await prisma.buffetEventChecklistItem.update({
      where: { id: itemId },
      data: {
        completed: body.completed,
        completedAt: body.completed ? new Date() : null,
        completedByName: body.completed ? auth.name : '',
      },
    });
    return { item: updated };
  });

  // Cronograma / Roteiro do Dia D
  app.post('/api/v1/events/:id/timeline', async (request, reply) => {
    requirePermission(request, 'events:edit');
    const { id } = request.params as { id: string };
    const body = eventTimelineItemPayloadSchema.parse(request.body);
    const created = await prisma.$transaction((tx) => addTimelineItemTx(tx, id, body));
    return reply.status(201).send({ item: created });
  });

  app.patch('/api/v1/events/:id/timeline/:itemId', async (request) => {
    requirePermission(request, 'events:edit');
    const { id, itemId } = request.params as { id: string; itemId: string };
    const { done } = request.body as { done?: boolean };
    const existing = await prisma.buffetEventTimelineItem.findFirst({
      where: { id: itemId, eventId: id },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Momento do cronograma não encontrado.', 404);
    }
    const updated = await prisma.buffetEventTimelineItem.update({
      where: { id: itemId },
      data: { done: Boolean(done) },
    });
    return { item: updated };
  });

  // Lista de convidados, RSVP e restrições alimentares
  app.post('/api/v1/events/:id/guests', async (request, reply) => {
    requirePermission(request, 'events:edit');
    const { id } = request.params as { id: string };
    const body = eventGuestPayloadSchema.parse(request.body);
    const created = await prisma.$transaction((tx) => addGuestTx(tx, id, body));
    return reply.status(201).send({ item: created });
  });

  app.patch('/api/v1/events/:id/guests/:guestId', async (request) => {
    requirePermission(request, 'events:edit');
    const { id, guestId } = request.params as { id: string; guestId: string };
    const existing = await prisma.buffetEventGuest.findFirst({
      where: { id: guestId, eventId: id },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Convidado não encontrado.', 404);
    }
    const body = eventGuestPayloadSchema.partial().parse(request.body);
    const updated = await prisma.buffetEventGuest.update({
      where: { id: guestId },
      data: {
        name: body.name ?? existing.name,
        ageGroup: body.ageGroup ?? existing.ageGroup,
        tableLabel: body.tableLabel ?? existing.tableLabel,
        rsvpStatus: body.rsvpStatus ?? existing.rsvpStatus,
        dietaryNotes: body.dietaryNotes ?? existing.dietaryNotes,
        checkedIn: body.checkedIn ?? existing.checkedIn,
        notes: body.notes ?? existing.notes,
      },
    });
    return { item: updated };
  });

  app.delete('/api/v1/events/:id/guests/:guestId', async (request) => {
    requirePermission(request, 'events:edit');
    const { id, guestId } = request.params as { id: string; guestId: string };
    const existing = await prisma.buffetEventGuest.findFirst({
      where: { id: guestId, eventId: id },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Convidado não encontrado.', 404);
    }
    await prisma.buffetEventGuest.delete({ where: { id: guestId } });
    return { deleted: true };
  });
}
