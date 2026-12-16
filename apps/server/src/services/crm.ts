import type { Prisma, PrismaClient } from '@prisma/client';
import {
  AppError,
  CRM_INTERACTION_TYPE_LABELS,
  CRM_STAGE_LABELS,
  CRM_TASTING_STATUS_LABELS,
  CRM_TEMPERATURE_LABELS,
  DEFAULT_PROPOSAL_INCLUSIONS_TEXT,
  DEFAULT_PROPOSAL_PAYMENT_TERMS,
  EVENT_TYPES,
  ErrorCode,
  calculateLeadProbabilityBps,
  getSaoPauloDateKey,
  onlyDigits,
  shiftIsoDate,
  summarizeCrmFunnel,
  type BuffetEventType,
  type CrmConvertLeadPayload,
  type CrmInteractionCreatePayload,
  type CrmInteractionType,
  type CrmLeadPayload,
  type CrmStage,
  type CrmStageMovePayload,
  type CrmTastingSchedulePayload,
  type CrmTastingStatus,
  type CrmTemperature,
  type EventVenueMode,
} from '@zinc/shared';
import { nextDocumentCode } from './culinary-recalc.js';
import { checkEventConflictsTx, createBuffetEventTx } from './events.js';
import type { FinanceActor } from './finance.js';
import { createProposalTx } from './proposals.js';

type PrismaDbClient = PrismaClient | Prisma.TransactionClient;

function normalizeEventType(raw: string): BuffetEventType {
  const match = (EVENT_TYPES as readonly string[]).find(
    (t) => t.toLowerCase() === raw.trim().toLowerCase(),
  );
  return (match ?? 'Outro') as BuffetEventType;
}

function currentSaoPauloTime(): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date());
  } catch {
    return '10:00';
  }
}

function estimateLeadBudgetFromPackage(
  pkg: { basePricePerGuestCents: number; childPriceCents: number } | null,
  adults: number,
  children: number,
): number {
  if (!pkg) return 0;
  return Math.max(0, adults * pkg.basePricePerGuestCents + children * pkg.childPriceCents);
}

export async function buildCrmOverview(
  prisma: PrismaClient,
  filters?: {
    stage?: string;
    temperature?: string;
    consultantId?: string;
    search?: string;
    onlyOverdue?: boolean;
    onlyTastings?: boolean;
  },
) {
  const todayKey = getSaoPauloDateKey(new Date());

  const [leads, clients, consultants, venues, packages] = await Promise.all([
    prisma.crmLead.findMany({
      where: { companyId: 'singleton', deletedAt: null },
      orderBy: [{ updatedAt: 'desc' }],
      include: {
        client: { select: { id: true, fullName: true } },
        consultant: { select: { id: true, name: true } },
        venue: { select: { id: true, name: true, isOwnSpace: true } },
        buffetPackage: {
          select: {
            id: true,
            code: true,
            name: true,
            basePricePerGuestCents: true,
            childPriceCents: true,
          },
        },
        convertedEvent: { select: { id: true, code: true, title: true, eventDate: true } },
        convertedProposal: { select: { id: true, code: true, title: true, status: true } },
        _count: { select: { interactions: true } },
      },
    }),
    prisma.client.findMany({
      where: { companyId: 'singleton', deletedAt: null },
      orderBy: { fullName: 'asc' },
      select: { id: true, fullName: true, email: true },
    }),
    prisma.commercialConsultant.findMany({
      where: { companyId: 'singleton', deletedAt: null, active: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, commissionPercentBps: true },
    }),
    prisma.eventVenue.findMany({
      where: { companyId: 'singleton', deletedAt: null, active: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, isOwnSpace: true, capacityGuests: true },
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
        estimatedCostPerGuestCents: true,
      },
    }),
  ]);

  const mapped = leads.map((l) => {
    const stage = l.stage as CrmStage;
    const temperature = l.temperature as CrmTemperature;
    const tastingStatus = l.tastingStatus as CrmTastingStatus;
    const isClosed = stage === 'fechado_ganho' || stage === 'perdido';
    const isOverdueFollowUp =
      !isClosed && Boolean(l.nextFollowUpDate) && l.nextFollowUpDate < todayKey;
    const isFollowUpToday =
      !isClosed && Boolean(l.nextFollowUpDate) && l.nextFollowUpDate === todayKey;

    return {
      id: l.id,
      code: l.code,
      title: l.title,
      contactName: l.contactName,
      phone: l.phone,
      whatsapp: l.whatsapp,
      email: l.email,
      origin: l.origin,
      eventType: l.eventType,
      preferredDate: l.preferredDate,
      preferredStartTime: l.preferredStartTime,
      preferredEndTime: l.preferredEndTime,
      adultsCount: l.adultsCount,
      childrenCount: l.childrenCount,
      guestCount: l.guestCount,
      estimatedBudgetCents: l.estimatedBudgetCents,
      probabilityBps: calculateLeadProbabilityBps(stage, temperature),
      temperature,
      stage,
      lossReason: l.lossReason,
      venueMode: l.venueMode as EventVenueMode,
      venueId: l.venueId,
      venueName: l.venueName || l.venue?.name || '',
      packageId: l.packageId,
      packageName: l.buffetPackage?.name ?? '',
      consultantId: l.consultantId,
      consultantName: l.consultant?.name ?? '',
      clientId: l.clientId,
      clientName: l.client?.fullName ?? '',
      convertedEventId: l.convertedEventId,
      convertedEventCode: l.convertedEvent?.code ?? '',
      convertedProposalId: l.convertedProposalId,
      convertedProposalCode: l.convertedProposal?.code ?? '',
      nextFollowUpDate: l.nextFollowUpDate,
      nextFollowUpNote: l.nextFollowUpNote,
      isOverdueFollowUp,
      isFollowUpToday,
      lastContactAt: l.lastContactAt.toISOString(),
      tastingDate: l.tastingDate,
      tastingTime: l.tastingTime,
      tastingLocation: l.tastingLocation,
      tastingStatus,
      tastingGuestsCount: l.tastingGuestsCount,
      interactionsCount: l._count.interactions,
      createdAt: l.createdAt.toISOString(),
      updatedAt: l.updatedAt.toISOString(),
    };
  });

  const summary = summarizeCrmFunnel(mapped, todayKey);

  const searchLower = filters?.search?.trim().toLowerCase() ?? '';
  const filtered = mapped.filter((item) => {
    if (filters?.stage && filters.stage !== 'todos' && item.stage !== filters.stage) {
      return false;
    }
    if (
      filters?.temperature &&
      filters.temperature !== 'todos' &&
      item.temperature !== filters.temperature
    ) {
      return false;
    }
    if (
      filters?.consultantId &&
      filters.consultantId !== 'todos' &&
      item.consultantId !== filters.consultantId
    ) {
      return false;
    }
    if (filters?.onlyOverdue && !item.isOverdueFollowUp && !item.isFollowUpToday) {
      return false;
    }
    if (
      filters?.onlyTastings &&
      item.tastingStatus !== 'agendada' &&
      item.tastingStatus !== 'remarcada'
    ) {
      return false;
    }
    if (
      searchLower &&
      !`${item.code} ${item.title} ${item.contactName} ${item.phone} ${item.whatsapp} ${item.email} ${item.eventType} ${item.origin} ${item.consultantName}`
        .toLowerCase()
        .includes(searchLower)
    ) {
      return false;
    }
    return true;
  });

  const upcomingTastings = mapped
    .filter(
      (item) =>
        (item.tastingStatus === 'agendada' || item.tastingStatus === 'remarcada') &&
        item.stage !== 'perdido',
    )
    .sort((a, b) =>
      `${a.tastingDate} ${a.tastingTime}`.localeCompare(`${b.tastingDate} ${b.tastingTime}`),
    );

  const pendingFollowUps = mapped
    .filter(
      (item) =>
        item.stage !== 'fechado_ganho' &&
        item.stage !== 'perdido' &&
        Boolean(item.nextFollowUpDate),
    )
    .sort((a, b) => a.nextFollowUpDate.localeCompare(b.nextFollowUpDate));

  return {
    todayKey,
    summary,
    leads: filtered,
    upcomingTastings,
    pendingFollowUps,
    clients,
    consultants,
    venues,
    packages,
  };
}

export async function getCrmLeadDetail(prisma: PrismaClient, leadId: string) {
  const lead = await prisma.crmLead.findFirst({
    where: { id: leadId, companyId: 'singleton', deletedAt: null },
    include: {
      client: { select: { id: true, fullName: true, email: true, document: true } },
      consultant: { select: { id: true, name: true, commissionPercentBps: true } },
      venue: { select: { id: true, name: true, isOwnSpace: true, capacityGuests: true } },
      buffetPackage: {
        select: {
          id: true,
          code: true,
          name: true,
          basePricePerGuestCents: true,
          childPriceCents: true,
          estimatedCostPerGuestCents: true,
        },
      },
      convertedEvent: {
        select: { id: true, code: true, title: true, eventDate: true, status: true },
      },
      convertedProposal: {
        select: {
          id: true,
          code: true,
          title: true,
          status: true,
          finalAmountCents: true,
        },
      },
      interactions: {
        orderBy: [{ occurredDate: 'desc' }, { createdAt: 'desc' }],
      },
    },
  });

  if (!lead) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Atendimento / lead não encontrado.', 404);
  }

  let dateAvailability: {
    checked: boolean;
    eventDate: string;
    hasBlockingConflict: boolean;
    hasWarnings: boolean;
    conflicts: Array<{
      otherEventCode: string;
      otherEventTitle: string;
      otherStartTime: string;
      otherEndTime: string;
      otherVenueName: string;
      severity: string;
      message: string;
    }>;
  } = {
    checked: false,
    eventDate: lead.preferredDate,
    hasBlockingConflict: false,
    hasWarnings: false,
    conflicts: [],
  };

  if (lead.preferredDate) {
    const check = await checkEventConflictsTx(prisma, {
      eventDate: lead.preferredDate,
      startTime: lead.preferredStartTime || '19:00',
      endTime: lead.preferredEndTime || '23:30',
      venueId: lead.venueId,
      venueMode: (lead.venueMode as EventVenueMode) || 'salao_proprio',
      venueName: lead.venueName || lead.venue?.name || 'Salão Principal ZiNC Buffet',
      status: 'pre_reserva',
    });
    dateAvailability = {
      checked: true,
      eventDate: lead.preferredDate,
      hasBlockingConflict: check.hasBlockingConflict,
      hasWarnings: check.hasWarnings,
      conflicts: check.conflicts.map((c) => ({
        otherEventCode: c.otherEventCode,
        otherEventTitle: c.otherEventTitle,
        otherStartTime: c.otherStartTime,
        otherEndTime: c.otherEndTime,
        otherVenueName: c.otherVenueName,
        severity: c.severity,
        message: c.message,
      })),
    };
  }

  return {
    item: lead,
    dateAvailability,
  };
}

export async function createCrmLeadTx(
  db: PrismaDbClient,
  payload: CrmLeadPayload,
  actor: FinanceActor,
) {
  let resolvedVenueName = payload.venueName.trim();
  if (payload.venueId) {
    const venue = await db.eventVenue.findFirst({
      where: { id: payload.venueId, companyId: 'singleton', deletedAt: null },
    });
    if (!venue) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Salão selecionado não encontrado.', 404);
    }
    if (!resolvedVenueName) resolvedVenueName = venue.name;
  } else if (payload.venueMode === 'salao_proprio' && !resolvedVenueName) {
    resolvedVenueName = 'Salão Principal ZiNC Buffet';
  }

  let pkg: { basePricePerGuestCents: number; childPriceCents: number } | null = null;
  if (payload.packageId) {
    pkg = await db.buffetPackage.findFirst({
      where: { id: payload.packageId, companyId: 'singleton', deletedAt: null },
      select: { basePricePerGuestCents: true, childPriceCents: true },
    });
    if (!pkg) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Pacote selecionado não encontrado.', 404);
    }
  }

  const adults = Math.max(0, payload.adultsCount);
  const children = Math.max(0, payload.childrenCount);
  const guestCount = adults + children;
  const estimatedBudgetCents =
    payload.estimatedBudgetCents > 0
      ? payload.estimatedBudgetCents
      : estimateLeadBudgetFromPackage(pkg, adults, children);

  const code = await nextDocumentCode(db, 'CRM_LEAD', 'CRM-');
  const todayKey = getSaoPauloDateKey(new Date());
  const nowTime = currentSaoPauloTime();

  const resolvedStage: CrmStage =
    payload.tastingDate &&
    (payload.tastingStatus === 'agendada' || payload.tastingStatus === 'remarcada') &&
    payload.stage === 'novo_contato'
      ? 'degustacao_agendada'
      : payload.stage;

  const created = await db.crmLead.create({
    data: {
      companyId: 'singleton',
      code,
      title: payload.title,
      contactName: payload.contactName,
      phone: payload.phone,
      whatsapp: payload.whatsapp || payload.phone,
      email: payload.email,
      origin: payload.origin,
      eventType: payload.eventType,
      preferredDate: payload.preferredDate,
      preferredStartTime: payload.preferredStartTime || '19:00',
      preferredEndTime: payload.preferredEndTime || '23:30',
      adultsCount: adults,
      childrenCount: children,
      guestCount,
      estimatedBudgetCents,
      temperature: payload.temperature,
      stage: resolvedStage,
      lossReason: resolvedStage === 'perdido' ? payload.lossReason : '',
      venueMode: payload.venueMode,
      venueId: payload.venueId || null,
      venueName: resolvedVenueName,
      packageId: payload.packageId || null,
      consultantId: payload.consultantId || null,
      clientId: payload.clientId || null,
      nextFollowUpDate: payload.nextFollowUpDate || shiftIsoDate(todayKey, 2),
      nextFollowUpNote:
        payload.nextFollowUpNote || 'Retornar contato com disponibilidade e opções de cardápio.',
      lastContactAt: new Date(),
      tastingDate: payload.tastingDate,
      tastingTime: payload.tastingTime,
      tastingLocation: payload.tastingLocation || resolvedVenueName,
      tastingStatus: payload.tastingDate
        ? payload.tastingStatus === 'nenhuma'
          ? 'agendada'
          : payload.tastingStatus
        : 'nenhuma',
      tastingMenuNotes: payload.tastingMenuNotes,
      tastingGuestsCount: payload.tastingGuestsCount,
      notes: payload.notes,
      internalNotes: payload.internalNotes,
      wonAt: resolvedStage === 'fechado_ganho' ? new Date() : null,
      lostAt: resolvedStage === 'perdido' ? new Date() : null,
      createdByUserId: actor.userId,
      createdByName: actor.name,
    },
  });

  await db.crmInteraction.create({
    data: {
      companyId: 'singleton',
      leadId: created.id,
      interactionType: payload.origin === 'WhatsApp' ? 'whatsapp' : 'anotacao',
      subject: `Atendimento aberto (${code})`,
      summary: `Lead "${payload.title}" recebido via ${payload.origin} para ${guestCount} convidados (${CRM_TEMPERATURE_LABELS[payload.temperature]}).`,
      occurredDate: todayKey,
      occurredTime: nowTime,
      createdByUserId: actor.userId,
      createdByName: actor.name,
    },
  });

  return created;
}

export async function updateCrmLeadTx(
  db: PrismaDbClient,
  leadId: string,
  payload: CrmLeadPayload,
  actor: FinanceActor,
) {
  const existing = await db.crmLead.findFirst({
    where: { id: leadId, companyId: 'singleton', deletedAt: null },
  });
  if (!existing) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Atendimento / lead não encontrado.', 404);
  }

  let resolvedVenueName = payload.venueName.trim();
  if (payload.venueId) {
    const venue = await db.eventVenue.findFirst({
      where: { id: payload.venueId, companyId: 'singleton', deletedAt: null },
    });
    if (!venue) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Salão selecionado não encontrado.', 404);
    }
    if (!resolvedVenueName) resolvedVenueName = venue.name;
  }

  const adults = Math.max(0, payload.adultsCount);
  const children = Math.max(0, payload.childrenCount);
  const guestCount = adults + children;

  const updated = await db.crmLead.update({
    where: { id: existing.id },
    data: {
      title: payload.title,
      contactName: payload.contactName,
      phone: payload.phone,
      whatsapp: payload.whatsapp || payload.phone,
      email: payload.email,
      origin: payload.origin,
      eventType: payload.eventType,
      preferredDate: payload.preferredDate,
      preferredStartTime: payload.preferredStartTime || '19:00',
      preferredEndTime: payload.preferredEndTime || '23:30',
      adultsCount: adults,
      childrenCount: children,
      guestCount,
      estimatedBudgetCents: payload.estimatedBudgetCents,
      temperature: payload.temperature,
      stage: payload.stage,
      lossReason: payload.stage === 'perdido' ? payload.lossReason : '',
      venueMode: payload.venueMode,
      venueId: payload.venueId || null,
      venueName: resolvedVenueName,
      packageId: payload.packageId || null,
      consultantId: payload.consultantId || null,
      clientId: payload.clientId || null,
      nextFollowUpDate: payload.nextFollowUpDate,
      nextFollowUpNote: payload.nextFollowUpNote,
      tastingDate: payload.tastingDate,
      tastingTime: payload.tastingTime,
      tastingLocation: payload.tastingLocation,
      tastingStatus: payload.tastingDate ? payload.tastingStatus : 'nenhuma',
      tastingMenuNotes: payload.tastingMenuNotes,
      tastingGuestsCount: payload.tastingGuestsCount,
      notes: payload.notes,
      internalNotes: payload.internalNotes,
      wonAt:
        payload.stage === 'fechado_ganho'
          ? existing.wonAt ?? new Date()
          : null,
      lostAt:
        payload.stage === 'perdido'
          ? existing.lostAt ?? new Date()
          : null,
    },
  });

  if (existing.stage !== payload.stage) {
    await db.crmInteraction.create({
      data: {
        companyId: 'singleton',
        leadId: existing.id,
        interactionType: 'anotacao',
        subject: `Etapa alterada para ${CRM_STAGE_LABELS[payload.stage]}`,
        summary: `Movido de "${CRM_STAGE_LABELS[existing.stage as CrmStage]}" para "${CRM_STAGE_LABELS[payload.stage]}".`,
        occurredDate: getSaoPauloDateKey(new Date()),
        occurredTime: currentSaoPauloTime(),
        createdByUserId: actor.userId,
        createdByName: actor.name,
      },
    });
  }

  return updated;
}

export async function moveCrmLeadStageTx(
  db: PrismaDbClient,
  leadId: string,
  payload: CrmStageMovePayload,
  actor: FinanceActor,
) {
  const existing = await db.crmLead.findFirst({
    where: { id: leadId, companyId: 'singleton', deletedAt: null },
  });
  if (!existing) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Atendimento / lead não encontrado.', 404);
  }

  if (payload.stage === 'perdido' && !payload.lossReason?.trim() && !existing.lossReason) {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      'Informe o motivo da perda ao encerrar o atendimento como Perdido.',
      400,
    );
  }

  const updated = await db.crmLead.update({
    where: { id: existing.id },
    data: {
      stage: payload.stage,
      lossReason: payload.stage === 'perdido' ? payload.lossReason ?? existing.lossReason : '',
      nextFollowUpDate:
        payload.nextFollowUpDate !== undefined
          ? payload.nextFollowUpDate
          : existing.nextFollowUpDate,
      nextFollowUpNote:
        payload.nextFollowUpNote !== undefined
          ? payload.nextFollowUpNote
          : existing.nextFollowUpNote,
      wonAt:
        payload.stage === 'fechado_ganho'
          ? existing.wonAt ?? new Date()
          : null,
      lostAt:
        payload.stage === 'perdido'
          ? existing.lostAt ?? new Date()
          : null,
    },
  });

  await db.crmInteraction.create({
    data: {
      companyId: 'singleton',
      leadId: existing.id,
      interactionType: 'anotacao',
      subject: `Etapa: ${CRM_STAGE_LABELS[payload.stage]}`,
      summary:
        payload.note?.trim() ||
        `Movido de "${CRM_STAGE_LABELS[existing.stage as CrmStage]}" para "${CRM_STAGE_LABELS[payload.stage]}"${
          payload.stage === 'perdido' && updated.lossReason
            ? ` (Motivo: ${updated.lossReason})`
            : ''
        }.`,
      occurredDate: getSaoPauloDateKey(new Date()),
      occurredTime: currentSaoPauloTime(),
      createdByUserId: actor.userId,
      createdByName: actor.name,
    },
  });

  return updated;
}

export async function addCrmInteractionTx(
  db: PrismaDbClient,
  leadId: string,
  payload: CrmInteractionCreatePayload,
  actor: FinanceActor,
) {
  const existing = await db.crmLead.findFirst({
    where: { id: leadId, companyId: 'singleton', deletedAt: null },
  });
  if (!existing) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Atendimento / lead não encontrado.', 404);
  }

  const occurredDate = payload.occurredDate || getSaoPauloDateKey(new Date());
  const occurredTime = payload.occurredTime || currentSaoPauloTime();

  const interaction = await db.crmInteraction.create({
    data: {
      companyId: 'singleton',
      leadId: existing.id,
      interactionType: payload.interactionType,
      subject: payload.subject,
      summary: payload.summary,
      occurredDate,
      occurredTime,
      createdByUserId: actor.userId,
      createdByName: actor.name,
    },
  });

  const leadUpdate: Prisma.CrmLeadUpdateInput = {
    lastContactAt: new Date(),
  };

  if (payload.nextFollowUpDate !== undefined) {
    leadUpdate.nextFollowUpDate = payload.nextFollowUpDate;
  }
  if (payload.nextFollowUpNote !== undefined) {
    leadUpdate.nextFollowUpNote = payload.nextFollowUpNote;
  }
  if (existing.stage === 'novo_contato') {
    leadUpdate.stage = 'qualificado';
  }

  await db.crmLead.update({
    where: { id: existing.id },
    data: leadUpdate,
  });

  return interaction;
}

export async function scheduleCrmTastingTx(
  db: PrismaDbClient,
  leadId: string,
  payload: CrmTastingSchedulePayload,
  actor: FinanceActor,
) {
  const existing = await db.crmLead.findFirst({
    where: { id: leadId, companyId: 'singleton', deletedAt: null },
  });
  if (!existing) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Atendimento / lead não encontrado.', 404);
  }

  let nextStage = existing.stage;
  if (
    (payload.tastingStatus === 'agendada' || payload.tastingStatus === 'remarcada') &&
    (existing.stage === 'novo_contato' || existing.stage === 'qualificado')
  ) {
    nextStage = 'degustacao_agendada';
  }

  const updated = await db.crmLead.update({
    where: { id: existing.id },
    data: {
      tastingDate: payload.tastingDate,
      tastingTime: payload.tastingTime,
      tastingLocation: payload.tastingLocation || existing.venueName || 'Salão Principal ZiNC Buffet',
      tastingGuestsCount: payload.tastingGuestsCount,
      tastingMenuNotes: payload.tastingMenuNotes,
      tastingStatus: payload.tastingStatus,
      stage: nextStage,
      lastContactAt: new Date(),
    },
  });

  await db.crmInteraction.create({
    data: {
      companyId: 'singleton',
      leadId: existing.id,
      interactionType: 'degustacao',
      subject: `Degustação ${CRM_TASTING_STATUS_LABELS[payload.tastingStatus]} — ${payload.tastingDate} às ${payload.tastingTime}`,
      summary: `Degustação para ${payload.tastingGuestsCount} pessoa(s) em ${updated.tastingLocation}.${
        payload.tastingMenuNotes ? ` Cardápio: ${payload.tastingMenuNotes}` : ''
      }`,
      occurredDate: getSaoPauloDateKey(new Date()),
      occurredTime: currentSaoPauloTime(),
      createdByUserId: actor.userId,
      createdByName: actor.name,
    },
  });

  return updated;
}

export async function convertCrmLeadTx(
  db: PrismaDbClient,
  leadId: string,
  payload: CrmConvertLeadPayload,
  actor: FinanceActor,
  permissions: {
    canCreateProposal: boolean;
    canCreateEvent: boolean;
    canOverrideConflicts: boolean;
  },
) {
  const lead = await db.crmLead.findFirst({
    where: { id: leadId, companyId: 'singleton', deletedAt: null },
    include: {
      buffetPackage: {
        select: {
          id: true,
          code: true,
          name: true,
          basePricePerGuestCents: true,
          childPriceCents: true,
          estimatedCostPerGuestCents: true,
        },
      },
      venue: { select: { id: true, name: true } },
    },
  });
  if (!lead) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Atendimento / lead não encontrado.', 404);
  }

  if (payload.mode === 'client_and_proposal' && !permissions.canCreateProposal) {
    throw new AppError(
      ErrorCode.FORBIDDEN,
      'Permissão proposals:create necessária para gerar proposta comercial.',
      403,
    );
  }
  if ((payload.mode === 'client_and_event' || payload.createAgendaEvent) && !permissions.canCreateEvent) {
    throw new AppError(
      ErrorCode.FORBIDDEN,
      'Permissão events:create necessária para reservar data na Agenda.',
      403,
    );
  }

  const todayKey = getSaoPauloDateKey(new Date());
  const eventDate = payload.eventDate || lead.preferredDate;
  const startTime = payload.startTime || lead.preferredStartTime || '19:00';
  const endTime = payload.endTime || lead.preferredEndTime || '23:30';

  if ((payload.mode === 'client_and_event' || payload.createAgendaEvent) && !eventDate) {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      'Informe a data do evento para criar a reserva na Agenda de Festas.',
      400,
    );
  }

  // 1. Garante cadastro do Cliente
  let resolvedClientId = lead.clientId;
  let clientCreated = false;
  if (!resolvedClientId) {
    const phoneDigits = onlyDigits(lead.whatsapp || lead.phone);
    if (phoneDigits.length >= 8) {
      const existingPhone = await db.clientPhone.findFirst({
        where: { digits: phoneDigits, client: { companyId: 'singleton', deletedAt: null } },
        select: { clientId: true },
      });
      if (existingPhone) {
        resolvedClientId = existingPhone.clientId;
      }
    }
  }

  if (!resolvedClientId) {
    const primaryPhone = lead.whatsapp || lead.phone;
    const digits = onlyDigits(primaryPhone);
    const createdClient = await db.client.create({
      data: {
        companyId: 'singleton',
        personType: 'PF',
        fullName: lead.contactName,
        email: lead.email,
        origin: lead.origin || 'WhatsApp',
        status: 'ativo',
        notes: `Originado no CRM (${lead.code}) — ${lead.title}.`,
        ...(digits.length >= 8
          ? {
              phones: {
                create: {
                  label: 'WhatsApp',
                  number: primaryPhone,
                  digits,
                  isWhatsapp: true,
                  isPrimary: true,
                },
              },
            }
          : {}),
      },
    });
    resolvedClientId = createdClient.id;
    clientCreated = true;
  }

  // 2. Evento na Agenda (opcional ou modo direto)
  let convertedEventId = lead.convertedEventId;
  let convertedEventCode = '';
  if ((payload.mode === 'client_and_event' || payload.createAgendaEvent) && !convertedEventId) {
    const createdEvent = await createBuffetEventTx(
      db,
      {
        title: lead.title,
        eventType: lead.eventType || 'Aniversário Infantil',
        status: payload.eventStatus,
        clientId: resolvedClientId,
        consultantId: lead.consultantId,
        packageId: lead.packageId,
        venueId: lead.venueId,
        venueMode: (lead.venueMode as EventVenueMode) || 'salao_proprio',
        venueName: lead.venueName || lead.venue?.name || 'Salão Principal ZiNC Buffet',
        venueAddress: '',
        eventDate,
        startTime,
        endTime,
        setupMinutes: 120,
        preReservationExpiresAt:
          payload.eventStatus === 'pre_reserva' ? shiftIsoDate(todayKey, 5) : '',
        adultsCount: lead.adultsCount,
        childrenCount: lead.childrenCount,
        staffPlannedCount: Math.max(4, Math.ceil(lead.guestCount / 18)),
        honoreeName: '',
        themeOrColors: '',
        contractedAmountCents: lead.estimatedBudgetCents,
        menuNotes: lead.tastingMenuNotes || lead.notes,
        logisticsNotes: '',
        internalNotes: `Gerado a partir do atendimento CRM ${lead.code}.`,
        allowConflictOverride: false,
      },
      actor,
      permissions.canOverrideConflicts,
    );
    convertedEventId = createdEvent.event.id;
    convertedEventCode = createdEvent.event.code;
  }

  // 3. Proposta comercial (opcional)
  let convertedProposalId = lead.convertedProposalId;
  let convertedProposalCode = '';
  if (payload.mode === 'client_and_proposal' && !convertedProposalId) {
    const validUntilDate = payload.validUntilDate || shiftIsoDate(todayKey, 10);
    const pkg = lead.buffetPackage;
    const totalGuests = Math.max(1, lead.adultsCount + lead.childrenCount);
    const fallbackPerGuest =
      lead.estimatedBudgetCents > 0 ? Math.round(lead.estimatedBudgetCents / totalGuests) : 12000;

    const items = pkg
      ? [
          ...(lead.adultsCount > 0
            ? [
                {
                  itemType: 'pacote_buffet' as const,
                  billingBasis: 'adulto' as const,
                  referenceId: pkg.id,
                  code: pkg.code,
                  name: `${pkg.name} (Adultos)`,
                  description: 'Valor por convidado adulto conforme cardápio.',
                  quantity: 1,
                  unitPriceCents: pkg.basePricePerGuestCents || fallbackPerGuest,
                  unitCostCents: pkg.estimatedCostPerGuestCents || 0,
                },
              ]
            : []),
          ...(lead.childrenCount > 0
            ? [
                {
                  itemType: 'pacote_buffet' as const,
                  billingBasis: 'crianca' as const,
                  referenceId: pkg.id,
                  code: pkg.code,
                  name: `${pkg.name} (Crianças)`,
                  description: 'Tarifa infantil do pacote selecionado.',
                  quantity: 1,
                  unitPriceCents:
                    pkg.childPriceCents > 0
                      ? pkg.childPriceCents
                      : Math.round((pkg.basePricePerGuestCents || fallbackPerGuest) / 2),
                  unitCostCents: Math.round((pkg.estimatedCostPerGuestCents || 0) / 2),
                },
              ]
            : []),
        ]
      : [
          {
            itemType: 'item_personalizado' as const,
            billingBasis: 'fixo' as const,
            referenceId: null,
            code: '',
            name: `Serviço de Buffet — ${lead.title}`,
            description: `Orçamento inicial para ${totalGuests} convidados (${lead.adultsCount} adultos e ${lead.childrenCount} crianças).`,
            quantity: 1,
            unitPriceCents: lead.estimatedBudgetCents > 0 ? lead.estimatedBudgetCents : totalGuests * 12000,
            unitCostCents: 0,
          },
        ];

    const createdProposal = await createProposalTx(
      db,
      {
        title: payload.proposalTitle?.trim() || `Orçamento — ${lead.title}`,
        status: 'enviada',
        clientId: resolvedClientId,
        buffetEventId: convertedEventId ?? null,
        packageId: lead.packageId,
        venueId: lead.venueId,
        consultantId: lead.consultantId,
        eventType: normalizeEventType(lead.eventType),
        eventDate: eventDate || '',
        startTime,
        endTime,
        durationHours: 4.5,
        venueMode: (lead.venueMode as EventVenueMode) || 'salao_proprio',
        venueName: lead.venueName || lead.venue?.name || 'Salão Principal ZiNC Buffet',
        adultsCount: lead.adultsCount,
        childrenCount: lead.childrenCount,
        issueDate: todayKey,
        validUntilDate,
        discountPercentBps: 0,
        discountCents: 0,
        paymentTerms: DEFAULT_PROPOSAL_PAYMENT_TERMS,
        inclusionsText: DEFAULT_PROPOSAL_INCLUSIONS_TEXT,
        notes: lead.notes,
        internalNotes: `Gerada automaticamente do CRM (${lead.code}).`,
        changeSummary: `Proposta originada do atendimento ${lead.code}`,
        items,
      },
      actor,
      true,
    );
    convertedProposalId = createdProposal.id;
    convertedProposalCode = createdProposal.code;
  }

  let nextStage: CrmStage = lead.stage as CrmStage;
  if (payload.mode === 'client_and_proposal' && nextStage !== 'fechado_ganho') {
    nextStage = 'proposta_enviada';
  } else if (payload.mode === 'client_and_event' && payload.eventStatus === 'confirmado') {
    nextStage = 'fechado_ganho';
  }

  const updatedLead = await db.crmLead.update({
    where: { id: lead.id },
    data: {
      clientId: resolvedClientId,
      convertedEventId,
      convertedProposalId,
      stage: nextStage,
      wonAt: nextStage === 'fechado_ganho' ? lead.wonAt ?? new Date() : lead.wonAt,
      lastContactAt: new Date(),
    },
  });

  const conversionParts: string[] = [];
  if (clientCreated) conversionParts.push('Cliente cadastrado');
  if (convertedEventCode) conversionParts.push(`Agenda ${convertedEventCode}`);
  if (convertedProposalCode) conversionParts.push(`Proposta ${convertedProposalCode}`);

  await db.crmInteraction.create({
    data: {
      companyId: 'singleton',
      leadId: lead.id,
      interactionType: payload.mode === 'client_and_proposal' ? 'proposta' : 'anotacao',
      subject: 'Conversão comercial concluída',
      summary:
        conversionParts.length > 0
          ? `Lead convertido com sucesso: ${conversionParts.join(' · ')}.`
          : 'Vínculo comercial atualizado.',
      occurredDate: todayKey,
      occurredTime: currentSaoPauloTime(),
      createdByUserId: actor.userId,
      createdByName: actor.name,
    },
  });

  return {
    lead: updatedLead,
    clientId: resolvedClientId,
    clientCreated,
    convertedEventId,
    convertedEventCode,
    convertedProposalId,
    convertedProposalCode,
  };
}

export async function softDeleteCrmLeadTx(db: PrismaDbClient, leadId: string) {
  const existing = await db.crmLead.findFirst({
    where: { id: leadId, companyId: 'singleton', deletedAt: null },
  });
  if (!existing) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Atendimento / lead não encontrado.', 404);
  }
  await db.crmLead.update({
    where: { id: existing.id },
    data: { deletedAt: new Date() },
  });
  return existing;
}

export async function buildCrmCsv(prisma: PrismaClient): Promise<string> {
  const { leads } = await buildCrmOverview(prisma);
  const esc = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const headers = [
    'Código',
    'Atendimento / Evento',
    'Contato',
    'WhatsApp / Telefone',
    'E-mail',
    'Origem',
    'Etapa',
    'Temperatura',
    'Data pretendida',
    'Convidados',
    'Orçamento estimado (R$)',
    'Consultor',
    'Próximo retorno',
    'Degustação',
    'Proposta gerada',
    'Evento Agenda',
  ];

  const rows = leads.map((l) => [
    esc(l.code),
    esc(l.title),
    esc(l.contactName),
    esc(l.whatsapp || l.phone),
    esc(l.email),
    esc(l.origin),
    esc(CRM_STAGE_LABELS[l.stage]),
    esc(CRM_TEMPERATURE_LABELS[l.temperature]),
    esc(l.preferredDate),
    esc(l.guestCount),
    esc((l.estimatedBudgetCents / 100).toFixed(2).replace('.', ',')),
    esc(l.consultantName),
    esc(l.nextFollowUpDate),
    esc(
      l.tastingDate
        ? `${l.tastingDate} ${l.tastingTime} (${CRM_TASTING_STATUS_LABELS[l.tastingStatus]})`
        : 'Não agendada',
    ),
    esc(l.convertedProposalCode),
    esc(l.convertedEventCode),
  ]);

  return `\uFEFF${[headers.map(esc).join(';'), ...rows.map((r) => r.join(';'))].join('\n')}`;
}

export { CRM_INTERACTION_TYPE_LABELS };
export type { CrmInteractionType };
