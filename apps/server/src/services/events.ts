import type { Prisma, PrismaClient } from '@prisma/client';
import {
  AppError,
  DEFAULT_EVENT_CHECKLIST_TEMPLATE,
  DEFAULT_EVENT_TIMELINE_TEMPLATE,
  ErrorCode,
  detectEventConflicts,
  getSaoPauloDateKey,
  isPreReservationExpired,
  mapBuffetStatusToClientEventStatus,
  shiftIsoDate,
  type BuffetEventPayload,
  type BuffetEventStatus,
  type ConflictCheckExistingEvent,
  type EventChecklistItemPayload,
  type EventConflictCheckPayload,
  type EventGuestPayload,
  type EventStatusChangePayload,
  type EventTimelineItemPayload,
  type EventVenueMode,
  type EventVenuePayload,
} from '@zinc/shared';
import { nextDocumentCode } from './culinary-recalc.js';
import type { FinanceActor } from './finance.js';

type PrismaDbClient = PrismaClient | Prisma.TransactionClient;

export async function checkEventConflictsTx(
  db: PrismaDbClient,
  candidate: EventConflictCheckPayload,
) {
  const venue = candidate.venueId
    ? await db.eventVenue.findFirst({
        where: { id: candidate.venueId, companyId: 'singleton', deletedAt: null },
      })
    : null;

  const candidateVenueName = candidate.venueName || venue?.name || '';
  const sameDateEvents = await db.buffetEvent.findMany({
    where: {
      companyId: 'singleton',
      deletedAt: null,
      eventDate: candidate.eventDate,
      status: { notIn: ['cancelado', 'adiado'] },
    },
    include: {
      venue: { select: { turnaroundMinutes: true } },
    },
  });

  const existing: ConflictCheckExistingEvent[] = sameDateEvents.map((ev) => ({
    id: ev.id,
    code: ev.code,
    title: ev.title,
    eventDate: ev.eventDate,
    startTime: ev.startTime,
    endTime: ev.endTime,
    venueId: ev.venueId,
    venueMode: ev.venueMode,
    venueName: ev.venueName,
    status: ev.status,
    turnaroundMinutes: ev.venue?.turnaroundMinutes ?? 60,
  }));

  return detectEventConflicts(
    {
      id: candidate.id,
      eventDate: candidate.eventDate,
      startTime: candidate.startTime,
      endTime: candidate.endTime,
      venueId: candidate.venueId,
      venueMode: candidate.venueMode,
      venueName: candidateVenueName,
      status: candidate.status,
    },
    existing,
    venue?.turnaroundMinutes ?? 60,
  );
}

export async function createBuffetEventTx(
  db: PrismaDbClient,
  payload: BuffetEventPayload,
  actor: FinanceActor,
  canOverrideConflicts: boolean,
) {
  const client = await db.client.findFirst({
    where: { id: payload.clientId, companyId: 'singleton', deletedAt: null },
  });
  if (!client) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Cliente selecionado não encontrado.', 404);
  }

  let resolvedVenueName = payload.venueName.trim();
  let resolvedVenueAddress = payload.venueAddress.trim();
  if (payload.venueId) {
    const venue = await db.eventVenue.findFirst({
      where: { id: payload.venueId, companyId: 'singleton', deletedAt: null },
    });
    if (!venue) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Salão / espaço selecionado não encontrado.', 404);
    }
    if (!resolvedVenueName) resolvedVenueName = venue.name;
    if (!resolvedVenueAddress && venue.address) resolvedVenueAddress = venue.address;
  } else if (payload.venueMode === 'salao_proprio' && !resolvedVenueName) {
    resolvedVenueName = 'Salão Principal ZiNC Buffet';
  }

  const conflictAnalysis = await checkEventConflictsTx(db, {
    eventDate: payload.eventDate,
    startTime: payload.startTime,
    endTime: payload.endTime,
    venueId: payload.venueId ?? null,
    venueMode: payload.venueMode,
    venueName: resolvedVenueName,
    status: payload.status,
  });

  if (conflictAnalysis.hasBlockingConflict) {
    if (!payload.allowConflictOverride) {
      throw new AppError(
        ErrorCode.CONFLICT,
        conflictAnalysis.conflicts.find((c) => c.severity === 'blocking')?.message ??
          'Conflito de espaço e horário com outro evento já agendado.',
        409,
        { conflicts: conflictAnalysis.conflicts },
      );
    }
    if (!canOverrideConflicts) {
      throw new AppError(
        ErrorCode.FORBIDDEN,
        'Somente usuários com permissão de aprovação na agenda (events:approve) podem autorizar sobreposição de horário.',
        403,
      );
    }
  }

  const code = await nextDocumentCode(db, 'EVENT', 'EVT-');
  const guestCount = Math.max(0, payload.adultsCount + payload.childrenCount);
  const preResExpiry =
    payload.status === 'pre_reserva'
      ? payload.preReservationExpiresAt || shiftIsoDate(getSaoPauloDateKey(), 7)
      : payload.preReservationExpiresAt || '';

  const clientEventRecord = await db.clientEventRecord.create({
    data: {
      companyId: 'singleton',
      clientId: client.id,
      title: payload.title,
      eventType: payload.eventType,
      eventDate: payload.eventDate,
      guestCount,
      venueName: resolvedVenueName,
      status: mapBuffetStatusToClientEventStatus(payload.status),
      contractedAmountCents: payload.contractedAmountCents,
      paidAmountCents: 0,
      notes: payload.internalNotes,
    },
  });

  const costCenter = await db.costCenter.create({
    data: {
      companyId: 'singleton',
      code: `CC-${code}`,
      name: `${code} · ${payload.title}`,
      type: 'evento_festa',
      clientEventRecordId: clientEventRecord.id,
      eventDate: payload.eventDate,
      notes: `Centro de custo automático do evento ${code} (${client.fullName}).`,
      active: true,
    },
  });

  const created = await db.buffetEvent.create({
    data: {
      companyId: 'singleton',
      code,
      title: payload.title,
      eventType: payload.eventType,
      status: payload.status,
      clientId: client.id,
      clientEventRecordId: clientEventRecord.id,
      consultantId: payload.consultantId || null,
      packageId: payload.packageId || null,
      venueId: payload.venueId || null,
      costCenterId: costCenter.id,
      venueMode: payload.venueMode,
      venueName: resolvedVenueName,
      venueAddress: resolvedVenueAddress,
      eventDate: payload.eventDate,
      startTime: payload.startTime,
      endTime: payload.endTime,
      setupMinutes: payload.setupMinutes,
      preReservationExpiresAt: preResExpiry,
      adultsCount: payload.adultsCount,
      childrenCount: payload.childrenCount,
      guestCount,
      staffPlannedCount: payload.staffPlannedCount,
      honoreeName: payload.honoreeName,
      themeOrColors: payload.themeOrColors,
      contractedAmountCents: payload.contractedAmountCents,
      paidAmountCents: 0,
      menuNotes: payload.menuNotes,
      logisticsNotes: payload.logisticsNotes,
      internalNotes: payload.internalNotes,
      conflictOverrideByName: conflictAnalysis.hasBlockingConflict ? actor.name ?? '' : '',
      createdByUserId: actor.userId ?? null,
      createdByName: actor.name ?? '',
    },
  });

  for (let i = 0; i < DEFAULT_EVENT_CHECKLIST_TEMPLATE.length; i++) {
    const tpl = DEFAULT_EVENT_CHECKLIST_TEMPLATE[i]!;
    await db.buffetEventChecklistItem.create({
      data: {
        eventId: created.id,
        phase: tpl.phase,
        title: tpl.title,
        dueDate: shiftIsoDate(payload.eventDate, -tpl.daysBefore),
        responsibleName: tpl.responsibleName,
        completed: false,
        sortOrder: i,
      },
    });
  }

  for (let i = 0; i < DEFAULT_EVENT_TIMELINE_TEMPLATE.length; i++) {
    const tpl = DEFAULT_EVENT_TIMELINE_TEMPLATE[i]!;
    await db.buffetEventTimelineItem.create({
      data: {
        eventId: created.id,
        time: tpl.time,
        title: tpl.title,
        responsibleName: tpl.responsibleName,
        durationMinutes: tpl.durationMinutes,
        notes: tpl.notes,
        done: false,
        sortOrder: i,
      },
    });
  }

  return {
    event: created,
    conflicts: conflictAnalysis.conflicts,
  };
}

export async function updateBuffetEventTx(
  db: PrismaDbClient,
  eventId: string,
  payload: BuffetEventPayload,
  actor: FinanceActor,
  canOverrideConflicts: boolean,
) {
  const existing = await db.buffetEvent.findFirst({
    where: { id: eventId, companyId: 'singleton', deletedAt: null },
  });
  if (!existing) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Evento não encontrado.', 404);
  }

  const client = await db.client.findFirst({
    where: { id: payload.clientId, companyId: 'singleton', deletedAt: null },
  });
  if (!client) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Cliente selecionado não encontrado.', 404);
  }

  let resolvedVenueName = payload.venueName.trim();
  let resolvedVenueAddress = payload.venueAddress.trim();
  if (payload.venueId) {
    const venue = await db.eventVenue.findFirst({
      where: { id: payload.venueId, companyId: 'singleton', deletedAt: null },
    });
    if (!venue) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Salão / espaço selecionado não encontrado.', 404);
    }
    if (!resolvedVenueName) resolvedVenueName = venue.name;
    if (!resolvedVenueAddress && venue.address) resolvedVenueAddress = venue.address;
  } else if (payload.venueMode === 'salao_proprio' && !resolvedVenueName) {
    resolvedVenueName = 'Salão Principal ZiNC Buffet';
  }

  const conflictAnalysis = await checkEventConflictsTx(db, {
    id: existing.id,
    eventDate: payload.eventDate,
    startTime: payload.startTime,
    endTime: payload.endTime,
    venueId: payload.venueId ?? null,
    venueMode: payload.venueMode,
    venueName: resolvedVenueName,
    status: payload.status,
  });

  if (conflictAnalysis.hasBlockingConflict) {
    if (!payload.allowConflictOverride) {
      throw new AppError(
        ErrorCode.CONFLICT,
        conflictAnalysis.conflicts.find((c) => c.severity === 'blocking')?.message ??
          'Conflito de espaço e horário com outro evento já agendado.',
        409,
        { conflicts: conflictAnalysis.conflicts },
      );
    }
    if (!canOverrideConflicts) {
      throw new AppError(
        ErrorCode.FORBIDDEN,
        'Somente usuários com permissão de aprovação na agenda (events:approve) podem autorizar sobreposição de horário.',
        403,
      );
    }
  }

  const guestCount = Math.max(0, payload.adultsCount + payload.childrenCount);
  const updated = await db.buffetEvent.update({
    where: { id: existing.id },
    data: {
      title: payload.title,
      eventType: payload.eventType,
      status: payload.status,
      clientId: client.id,
      consultantId: payload.consultantId || null,
      packageId: payload.packageId || null,
      venueId: payload.venueId || null,
      venueMode: payload.venueMode,
      venueName: resolvedVenueName,
      venueAddress: resolvedVenueAddress,
      eventDate: payload.eventDate,
      startTime: payload.startTime,
      endTime: payload.endTime,
      setupMinutes: payload.setupMinutes,
      preReservationExpiresAt: payload.preReservationExpiresAt || '',
      adultsCount: payload.adultsCount,
      childrenCount: payload.childrenCount,
      guestCount,
      staffPlannedCount: payload.staffPlannedCount,
      honoreeName: payload.honoreeName,
      themeOrColors: payload.themeOrColors,
      contractedAmountCents: payload.contractedAmountCents,
      menuNotes: payload.menuNotes,
      logisticsNotes: payload.logisticsNotes,
      internalNotes: payload.internalNotes,
      conflictOverrideByName: conflictAnalysis.hasBlockingConflict
        ? actor.name ?? existing.conflictOverrideByName
        : '',
    },
  });

  if (existing.clientEventRecordId) {
    await db.clientEventRecord
      .update({
        where: { id: existing.clientEventRecordId },
        data: {
          clientId: client.id,
          title: payload.title,
          eventType: payload.eventType,
          eventDate: payload.eventDate,
          guestCount,
          venueName: resolvedVenueName,
          status: mapBuffetStatusToClientEventStatus(payload.status),
          contractedAmountCents: payload.contractedAmountCents,
        },
      })
      .catch(() => null);
  }

  if (existing.costCenterId) {
    await db.costCenter
      .update({
        where: { id: existing.costCenterId },
        data: {
          name: `${existing.code} · ${payload.title}`,
          eventDate: payload.eventDate,
        },
      })
      .catch(() => null);
  }

  return {
    event: updated,
    conflicts: conflictAnalysis.conflicts,
  };
}

export async function changeBuffetEventStatusTx(
  db: PrismaDbClient,
  eventId: string,
  payload: EventStatusChangePayload,
  actor: FinanceActor,
  canOverrideConflicts: boolean,
) {
  const existing = await db.buffetEvent.findFirst({
    where: { id: eventId, companyId: 'singleton', deletedAt: null },
  });
  if (!existing) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Evento não encontrado.', 404);
  }

  const nextDate = payload.newEventDate?.trim() || existing.eventDate;
  const nextStart = payload.newStartTime?.trim() || existing.startTime;
  const nextEnd = payload.newEndTime?.trim() || existing.endTime;

  if (
    payload.status === 'confirmado' ||
    payload.status === 'em_execucao' ||
    payload.status === 'pre_reserva'
  ) {
    const conflictAnalysis = await checkEventConflictsTx(db, {
      id: existing.id,
      eventDate: nextDate,
      startTime: nextStart,
      endTime: nextEnd,
      venueId: existing.venueId,
      venueMode: existing.venueMode as EventVenueMode,
      venueName: existing.venueName,
      status: payload.status,
    });
    if (conflictAnalysis.hasBlockingConflict) {
      if (!payload.allowConflictOverride) {
        throw new AppError(
          ErrorCode.CONFLICT,
          conflictAnalysis.conflicts.find((c) => c.severity === 'blocking')?.message ??
            'Conflito de espaço e horário impede esta mudança de status.',
          409,
          { conflicts: conflictAnalysis.conflicts },
        );
      }
      if (!canOverrideConflicts) {
        throw new AppError(
          ErrorCode.FORBIDDEN,
          'Permissão events:approve necessária para confirmar evento em horário conflitante.',
          403,
        );
      }
    }
  }

  const reasonNote = payload.reason
    ? `${existing.internalNotes ? `${existing.internalNotes}\n` : ''}[${payload.status}] ${payload.reason}`
    : existing.internalNotes;

  const updated = await db.buffetEvent.update({
    where: { id: existing.id },
    data: {
      status: payload.status,
      eventDate: nextDate,
      startTime: nextStart,
      endTime: nextEnd,
      cancelReason: payload.status === 'cancelado' ? payload.reason : existing.cancelReason,
      internalNotes: reasonNote,
      conflictOverrideByName:
        payload.allowConflictOverride && actor.name ? actor.name : existing.conflictOverrideByName,
    },
  });

  if (existing.clientEventRecordId) {
    await db.clientEventRecord
      .update({
        where: { id: existing.clientEventRecordId },
        data: {
          eventDate: nextDate,
          status: mapBuffetStatusToClientEventStatus(payload.status),
        },
      })
      .catch(() => null);
  }

  return updated;
}

export async function buildEventsOverview(
  prisma: PrismaClient,
  filters?: { month?: string; status?: string; venueId?: string; referenceDate?: string },
) {
  const today = filters?.referenceDate || getSaoPauloDateKey();
  const in30Days = shiftIsoDate(today, 30);

  const [allEvents, venues, clients, packages, consultants] = await Promise.all([
    prisma.buffetEvent.findMany({
      where: { companyId: 'singleton', deletedAt: null },
      orderBy: [{ eventDate: 'asc' }, { startTime: 'asc' }],
      include: {
        client: { select: { id: true, fullName: true, status: true } },
        venue: { select: { id: true, name: true, capacityGuests: true, turnaroundMinutes: true } },
        buffetPackage: { select: { id: true, code: true, name: true, basePricePerGuestCents: true, childPriceCents: true } },
        consultant: { select: { id: true, name: true } },
        checklistItems: { select: { id: true, completed: true } },
        guests: { select: { id: true, dietaryNotes: true, rsvpStatus: true } },
      },
    }),
    prisma.eventVenue.findMany({
      where: { companyId: 'singleton', deletedAt: null },
      orderBy: [{ isOwnSpace: 'desc' }, { name: 'asc' }],
    }),
    prisma.client.findMany({
      where: { companyId: 'singleton', deletedAt: null },
      orderBy: { fullName: 'asc' },
      select: { id: true, fullName: true, personType: true, status: true },
    }),
    prisma.buffetPackage.findMany({
      where: { companyId: 'singleton', deletedAt: null, active: true },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        code: true,
        name: true,
        basePricePerGuestCents: true,
        childPriceCents: true,
        minGuests: true,
      },
    }),
    prisma.commercialConsultant.findMany({
      where: { companyId: 'singleton', deletedAt: null, active: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, commissionPercentBps: true },
    }),
  ]);

  const activeByDate = new Map<string, number>();
  for (const ev of allEvents) {
    if (ev.status !== 'cancelado' && ev.status !== 'adiado') {
      activeByDate.set(ev.eventDate, (activeByDate.get(ev.eventDate) ?? 0) + 1);
    }
  }

  const enriched = allEvents.map((ev) => {
    const checklistTotal = ev.checklistItems.length;
    const checklistDone = ev.checklistItems.filter((item) => item.completed).length;
    const dietaryAlertCount = ev.guests.filter((g) => g.dietaryNotes.trim().length > 0).length;
    const expiredPreReservation = isPreReservationExpired(
      ev.status,
      ev.preReservationExpiresAt,
      today,
    );
    const sameDayCount = activeByDate.get(ev.eventDate) ?? 0;

    return {
      id: ev.id,
      code: ev.code,
      title: ev.title,
      eventType: ev.eventType,
      status: ev.status as BuffetEventStatus,
      clientId: ev.clientId,
      clientName: ev.client.fullName,
      clientStatus: ev.client.status,
      clientEventRecordId: ev.clientEventRecordId,
      consultantId: ev.consultantId,
      consultantName: ev.consultant?.name ?? '',
      packageId: ev.packageId,
      packageName: ev.buffetPackage?.name ?? '',
      venueId: ev.venueId,
      venueMode: ev.venueMode as EventVenueMode,
      venueName: ev.venueName || ev.venue?.name || '',
      venueAddress: ev.venueAddress,
      eventDate: ev.eventDate,
      startTime: ev.startTime,
      endTime: ev.endTime,
      setupMinutes: ev.setupMinutes,
      preReservationExpiresAt: ev.preReservationExpiresAt,
      expiredPreReservation,
      adultsCount: ev.adultsCount,
      childrenCount: ev.childrenCount,
      guestCount: ev.guestCount,
      staffPlannedCount: ev.staffPlannedCount,
      honoreeName: ev.honoreeName,
      themeOrColors: ev.themeOrColors,
      contractedAmountCents: ev.contractedAmountCents,
      paidAmountCents: ev.paidAmountCents,
      menuNotes: ev.menuNotes,
      logisticsNotes: ev.logisticsNotes,
      internalNotes: ev.internalNotes,
      cancelReason: ev.cancelReason,
      conflictOverrideByName: ev.conflictOverrideByName,
      checklistTotal,
      checklistDone,
      guestsCount: ev.guests.length,
      dietaryAlertCount,
      hasSameDaySimultaneous: sameDayCount > 1 && ev.status !== 'cancelado' && ev.status !== 'adiado',
      createdAt: ev.createdAt.toISOString(),
    };
  });

  const filtered = enriched.filter((ev) => {
    if (filters?.month && !ev.eventDate.startsWith(filters.month)) return false;
    if (filters?.status && filters.status !== 'todos' && ev.status !== filters.status) return false;
    if (filters?.venueId && filters.venueId !== 'todos' && ev.venueId !== filters.venueId) return false;
    return true;
  });

  const upcoming30DaysCount = enriched.filter(
    (ev) =>
      ev.eventDate >= today &&
      ev.eventDate <= in30Days &&
      ev.status !== 'cancelado' &&
      ev.status !== 'realizado',
  ).length;
  const confirmedCount = enriched.filter(
    (ev) => ev.status === 'confirmado' || ev.status === 'em_execucao',
  ).length;
  const preReservationCount = enriched.filter((ev) => ev.status === 'pre_reserva').length;
  const expiredPreReservationCount = enriched.filter((ev) => ev.expiredPreReservation).length;
  const simultaneousDatesCount = Array.from(activeByDate.values()).filter((cnt) => cnt > 1).length;
  const realizedCount = enriched.filter((ev) => ev.status === 'realizado').length;

  return {
    referenceDate: today,
    kpis: {
      totalEvents: enriched.length,
      upcoming30DaysCount,
      confirmedCount,
      preReservationCount,
      expiredPreReservationCount,
      simultaneousDatesCount,
      realizedCount,
    },
    events: filtered,
    allEventsCalendar: enriched,
    venues,
    clients,
    packages,
    consultants,
  };
}

export async function getBuffetEventDetail(prisma: PrismaClient, eventId: string) {
  const event = await prisma.buffetEvent.findFirst({
    where: { id: eventId, companyId: 'singleton', deletedAt: null },
    include: {
      client: {
        select: {
          id: true,
          fullName: true,
          document: true,
          email: true,
          status: true,
          phones: { select: { number: true, isWhatsapp: true, isPrimary: true } },
        },
      },
      venue: true,
      buffetPackage: { select: { id: true, code: true, name: true, basePricePerGuestCents: true, childPriceCents: true } },
      consultant: { select: { id: true, name: true } },
      costCenter: { select: { id: true, code: true, name: true } },
      checklistItems: { orderBy: [{ sortOrder: 'asc' }, { dueDate: 'asc' }] },
      timelineItems: { orderBy: [{ time: 'asc' }, { sortOrder: 'asc' }] },
      guests: { orderBy: [{ name: 'asc' }] },
    },
  });

  if (!event) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Evento não encontrado.', 404);
  }

  const [linkedRequisitions, linkedFinanceEntries, linkedContracts, conflictSummary] =
    await Promise.all([
      prisma.eventStockRequisition.findMany({
        where: {
          companyId: 'singleton',
          OR: [
            ...(event.clientEventRecordId
              ? [{ clientEventRecordId: event.clientEventRecordId }]
              : []),
            { eventDate: event.eventDate, eventTitle: event.title },
          ],
        },
        select: {
          id: true,
          code: true,
          eventTitle: true,
          eventDate: true,
          status: true,
          guestCount: true,
        },
      }),
      prisma.financeEntry.findMany({
        where: {
          companyId: 'singleton',
          deletedAt: null,
          OR: [
            ...(event.costCenterId ? [{ costCenterId: event.costCenterId }] : []),
            ...(event.clientEventRecordId
              ? [{ clientEventRecordId: event.clientEventRecordId }]
              : []),
          ],
        },
        select: {
          id: true,
          code: true,
          entryType: true,
          title: true,
          totalAmountCents: true,
          issueDate: true,
        },
      }),
      prisma.eventContract.findMany({
        where: {
          companyId: 'singleton',
          deletedAt: null,
          buffetEventId: event.id,
        },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          code: true,
          title: true,
          status: true,
          version: true,
          finalAmountCents: true,
          signedAt: true,
        },
      }),
      checkEventConflictsTx(prisma, {
        id: event.id,
        eventDate: event.eventDate,
        startTime: event.startTime,
        endTime: event.endTime,
        venueId: event.venueId,
        venueMode: event.venueMode as EventVenueMode,
        venueName: event.venueName,
        status: event.status as BuffetEventStatus,
      }),
    ]);

  return {
    item: event,
    conflicts: conflictSummary.conflicts,
    linkedRequisitions,
    linkedFinanceEntries,
    linkedContracts,
  };
}

export async function addChecklistItemTx(
  db: PrismaDbClient,
  eventId: string,
  payload: EventChecklistItemPayload,
) {
  const event = await db.buffetEvent.findFirst({
    where: { id: eventId, companyId: 'singleton', deletedAt: null },
  });
  if (!event) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Evento não encontrado.', 404);
  }
  const count = await db.buffetEventChecklistItem.count({ where: { eventId } });
  return db.buffetEventChecklistItem.create({
    data: {
      eventId,
      phase: payload.phase,
      title: payload.title,
      dueDate: payload.dueDate || event.eventDate,
      responsibleName: payload.responsibleName,
      completed: false,
      sortOrder: count,
    },
  });
}

export async function addTimelineItemTx(
  db: PrismaDbClient,
  eventId: string,
  payload: EventTimelineItemPayload,
) {
  const event = await db.buffetEvent.findFirst({
    where: { id: eventId, companyId: 'singleton', deletedAt: null },
  });
  if (!event) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Evento não encontrado.', 404);
  }
  const count = await db.buffetEventTimelineItem.count({ where: { eventId } });
  return db.buffetEventTimelineItem.create({
    data: {
      eventId,
      time: payload.time,
      title: payload.title,
      responsibleName: payload.responsibleName,
      durationMinutes: payload.durationMinutes,
      notes: payload.notes,
      done: false,
      sortOrder: count,
    },
  });
}

export async function addGuestTx(
  db: PrismaDbClient,
  eventId: string,
  payload: EventGuestPayload,
) {
  const event = await db.buffetEvent.findFirst({
    where: { id: eventId, companyId: 'singleton', deletedAt: null },
  });
  if (!event) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Evento não encontrado.', 404);
  }
  return db.buffetEventGuest.create({
    data: {
      eventId,
      name: payload.name,
      ageGroup: payload.ageGroup,
      tableLabel: payload.tableLabel,
      rsvpStatus: payload.rsvpStatus,
      dietaryNotes: payload.dietaryNotes,
      checkedIn: payload.checkedIn,
      notes: payload.notes,
    },
  });
}

export async function createOrUpdateVenueTx(
  db: PrismaDbClient,
  payload: EventVenuePayload,
  venueId?: string,
) {
  if (venueId) {
    const existing = await db.eventVenue.findFirst({
      where: { id: venueId, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Salão / espaço não encontrado.', 404);
    }
    return db.eventVenue.update({
      where: { id: venueId },
      data: {
        name: payload.name,
        isOwnSpace: payload.isOwnSpace,
        capacityGuests: payload.capacityGuests,
        turnaroundMinutes: payload.turnaroundMinutes,
        defaultFeeCents: payload.defaultFeeCents,
        address: payload.address,
        notes: payload.notes,
        active: payload.active,
      },
    });
  }

  return db.eventVenue.create({
    data: {
      companyId: 'singleton',
      name: payload.name,
      isOwnSpace: payload.isOwnSpace,
      capacityGuests: payload.capacityGuests,
      turnaroundMinutes: payload.turnaroundMinutes,
      defaultFeeCents: payload.defaultFeeCents,
      address: payload.address,
      notes: payload.notes,
      active: payload.active,
    },
  });
}

export async function buildSidebarBadgeCounts(prisma: PrismaClient) {
  const today = getSaoPauloDateKey();
  const in30Days = shiftIsoDate(today, 30);

  const [upcomingEvents, pendingContracts, pendingInventories] = await Promise.all([
    prisma.buffetEvent.count({
      where: {
        companyId: 'singleton',
        deletedAt: null,
        eventDate: { gte: today, lte: in30Days },
        status: { in: ['pre_reserva', 'confirmado', 'em_execucao'] },
      },
    }),
    prisma.eventContract.count({
      where: {
        companyId: 'singleton',
        deletedAt: null,
        status: { in: ['rascunho', 'aguardando_assinatura'] },
      },
    }),
    prisma.inventorySession.count({
      where: {
        companyId: 'singleton',
        status: 'em_andamento',
      },
    }),
  ]);

  return {
    upcomingEvents,
    pendingContracts,
    approvals: pendingInventories,
  };
}
