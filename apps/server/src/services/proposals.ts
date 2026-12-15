import type { Prisma, PrismaClient } from '@prisma/client';
import {
  AppError,
  DEFAULT_CONTRACT_TEMPLATES,
  ErrorCode,
  PROPOSAL_STANDARD_DISCOUNT_LIMIT_BPS,
  calculateProposalLineAmounts,
  calculateProposalTotals,
  getSaoPauloDateKey,
  renderContractTemplate,
  shiftIsoDate,
  type BuffetEventType,
  type EventVenueMode,
  type ProposalConvertPayload,
  type ProposalPayload,
  type ProposalStatus,
  type ProposalStatusActionPayload,
} from '@zinc/shared';
import type { DataPaths } from '../paths.js';
import { createAttachmentRecord } from './attachments.js';
import { createContractTx } from './contracts.js';
import { nextDocumentCode } from './culinary-recalc.js';
import { createBuffetEventTx } from './events.js';
import type { FinanceActor } from './finance.js';
import { buildProposalPdfBuffer } from './pdf-proposal.js';

type PrismaDbClient = PrismaClient | Prisma.TransactionClient;

function computeProposalLinesAndTotals(payload: ProposalPayload) {
  const adults = Math.max(0, payload.adultsCount);
  const children = Math.max(0, payload.childrenCount);
  const guestCount = adults + children;
  const durationHours = Math.max(0.5, payload.durationHours);

  const computedItems = payload.items.map((item, idx) => {
    const line = calculateProposalLineAmounts(
      {
        billingBasis: item.billingBasis,
        quantity: item.quantity,
        unitPriceCents: item.unitPriceCents,
        unitCostCents: item.unitCostCents,
      },
      adults,
      children,
      durationHours,
    );

    return {
      itemType: item.itemType,
      billingBasis: item.billingBasis,
      referenceId: item.referenceId || null,
      code: item.code || '',
      name: item.name,
      description: item.description || '',
      quantity: line.effectiveQuantity,
      unitPriceCents: Math.max(0, Math.round(item.unitPriceCents)),
      unitCostCents: Math.max(0, Math.round(item.unitCostCents)),
      totalCents: line.totalCents,
      estimatedCostTotalCents: line.estimatedCostTotalCents,
      sortOrder: idx,
    };
  });

  const totals = calculateProposalTotals({
    items: computedItems,
    discountPercentBps: payload.discountPercentBps,
    discountCents: payload.discountCents,
  });

  return {
    adultsCount: adults,
    childrenCount: children,
    guestCount,
    durationHours,
    computedItems,
    totals,
  };
}

export async function buildProposalsOverview(
  prisma: PrismaClient,
  filters?: { status?: string; search?: string },
) {
  const [proposals, clients, buffetEvents, packages, extraServices, venues, consultants, templates, company] =
    await Promise.all([
      prisma.proposal.findMany({
        where: { companyId: 'singleton', deletedAt: null },
        orderBy: [{ createdAt: 'desc' }],
        include: {
          client: {
            select: {
              id: true,
              fullName: true,
              personType: true,
              document: true,
              email: true,
            },
          },
          buffetEvent: {
            select: { id: true, code: true, title: true, eventDate: true },
          },
          buffetPackage: { select: { id: true, code: true, name: true } },
          venue: { select: { id: true, name: true } },
          consultant: { select: { id: true, name: true } },
          convertedContract: { select: { id: true, code: true, status: true } },
          _count: { select: { items: true, versions: true } },
        },
      }),
      prisma.client.findMany({
        where: { companyId: 'singleton', deletedAt: null },
        orderBy: { fullName: 'asc' },
        select: {
          id: true,
          fullName: true,
          personType: true,
          document: true,
          email: true,
          phones: { select: { number: true, isPrimary: true } },
          addresses: {
            select: {
              street: true,
              number: true,
              neighborhood: true,
              city: true,
              state: true,
              isPrimary: true,
            },
          },
        },
      }),
      prisma.buffetEvent.findMany({
        where: {
          companyId: 'singleton',
          deletedAt: null,
          status: { not: 'cancelado' },
        },
        orderBy: [{ eventDate: 'asc' }],
        select: {
          id: true,
          code: true,
          title: true,
          eventType: true,
          clientId: true,
          packageId: true,
          venueId: true,
          consultantId: true,
          venueMode: true,
          venueName: true,
          eventDate: true,
          startTime: true,
          endTime: true,
          adultsCount: true,
          childrenCount: true,
          guestCount: true,
        },
      }),
      prisma.buffetPackage.findMany({
        where: { companyId: 'singleton', deletedAt: null, active: true },
        orderBy: { name: 'asc' },
        select: {
          id: true,
          code: true,
          name: true,
          eventProfile: true,
          serviceFormat: true,
          basePricePerGuestCents: true,
          childPriceCents: true,
          estimatedCostPerGuestCents: true,
          minGuests: true,
          description: true,
        },
      }),
      prisma.extraService.findMany({
        where: { companyId: 'singleton', deletedAt: null, active: true },
        orderBy: { name: 'asc' },
        select: {
          id: true,
          code: true,
          name: true,
          category: true,
          pricingMode: true,
          salePriceCents: true,
          estimatedCostCents: true,
          minQuantity: true,
          description: true,
        },
      }),
      prisma.eventVenue.findMany({
        where: { companyId: 'singleton', deletedAt: null, active: true },
        orderBy: [{ isOwnSpace: 'desc' }, { name: 'asc' }],
        select: {
          id: true,
          name: true,
          isOwnSpace: true,
          capacityGuests: true,
          defaultFeeCents: true,
        },
      }),
      prisma.commercialConsultant.findMany({
        where: { companyId: 'singleton', deletedAt: null, active: true },
        orderBy: { name: 'asc' },
        select: { id: true, name: true },
      }),
      prisma.contractTemplate.findMany({
        where: { companyId: 'singleton', deletedAt: null, active: true },
        orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
        select: { id: true, code: true, name: true, isDefault: true, bodyText: true },
      }),
      prisma.company.findUnique({
        where: { id: 'singleton' },
        select: {
          tradeName: true,
          legalName: true,
          cnpj: true,
          phone: true,
          whatsapp: true,
          email: true,
          street: true,
          number: true,
          neighborhood: true,
          city: true,
          state: true,
        },
      }),
    ]);

  const mapped = proposals.map((p) => ({
    id: p.id,
    code: p.code,
    title: p.title,
    status: p.status as ProposalStatus,
    version: p.version,
    clientId: p.clientId,
    clientName: p.client.fullName,
    clientDocument: p.client.document,
    buffetEventId: p.buffetEventId,
    buffetEventCode: p.buffetEvent?.code ?? '',
    buffetEventTitle: p.buffetEvent?.title ?? '',
    packageId: p.packageId,
    packageName: p.buffetPackage?.name ?? '',
    venueId: p.venueId,
    venueMode: p.venueMode as EventVenueMode,
    venueName: p.venueName,
    consultantId: p.consultantId,
    consultantName: p.consultant?.name ?? '',
    convertedContractId: p.convertedContractId,
    convertedContractCode: p.convertedContract?.code ?? '',
    eventType: p.eventType as BuffetEventType,
    eventDate: p.eventDate,
    startTime: p.startTime,
    endTime: p.endTime,
    durationHours: p.durationHours,
    adultsCount: p.adultsCount,
    childrenCount: p.childrenCount,
    guestCount: p.guestCount,
    issueDate: p.issueDate,
    validUntilDate: p.validUntilDate,
    subtotalCents: p.subtotalCents,
    discountPercentBps: p.discountPercentBps,
    discountCents: p.discountCents,
    totalDiscountCents: p.totalDiscountCents,
    finalAmountCents: p.finalAmountCents,
    estimatedCostCents: p.estimatedCostCents,
    estimatedMarginCents: p.estimatedMarginCents,
    paymentTerms: p.paymentTerms,
    inclusionsText: p.inclusionsText,
    notes: p.notes,
    internalNotes: p.internalNotes,
    rejectionReason: p.rejectionReason,
    itemsCount: p._count.items,
    versionsCount: p._count.versions,
    createdAt: p.createdAt.toISOString(),
  }));

  const searchLower = filters?.search?.trim().toLowerCase() ?? '';
  const filtered = mapped.filter((p) => {
    if (filters?.status && filters.status !== 'todos' && p.status !== filters.status) {
      return false;
    }
    if (
      searchLower &&
      !`${p.code} ${p.title} ${p.clientName} ${p.buffetEventCode} ${p.packageName} ${p.venueName}`
        .toLowerCase()
        .includes(searchLower)
    ) {
      return false;
    }
    return true;
  });

  const openStatuses = new Set(['rascunho', 'enviada', 'em_negociacao']);
  const wonStatuses = new Set(['aprovada', 'convertida']);

  const openProposals = mapped.filter((p) => openStatuses.has(p.status));
  const wonProposals = mapped.filter((p) => wonStatuses.has(p.status));
  const sentOrClosed = mapped.filter((p) => p.status !== 'rascunho');
  const conversionRatePercent =
    sentOrClosed.length > 0 ? Math.round((wonProposals.length * 100) / sentOrClosed.length) : 0;

  return {
    proposals: filtered,
    kpis: {
      totalProposals: mapped.length,
      openCount: openProposals.length,
      negotiatingCount: mapped.filter((p) => p.status === 'em_negociacao').length,
      approvedOrConvertedCount: wonProposals.length,
      convertedCount: mapped.filter((p) => p.status === 'convertida').length,
      conversionRatePercent,
      openPipelineCents: openProposals.reduce((sum, p) => sum + p.finalAmountCents, 0),
      wonAmountCents: wonProposals.reduce((sum, p) => sum + p.finalAmountCents, 0),
    },
    clients,
    buffetEvents,
    packages,
    extraServices,
    venues,
    consultants,
    contractTemplates: templates,
    companySummary: company
      ? {
          name: company.tradeName || company.legalName || 'ZiNC Buffet',
          cnpj: company.cnpj,
          address: [company.street, company.number, company.neighborhood, company.city, company.state]
            .filter(Boolean)
            .join(', '),
          contact: [company.whatsapp || company.phone, company.email].filter(Boolean).join(' · '),
        }
      : { name: 'ZiNC Buffet', cnpj: '', address: '', contact: '' },
  };
}

export async function getProposalDetail(prisma: PrismaClient, proposalId: string) {
  const proposal = await prisma.proposal.findFirst({
    where: { id: proposalId, companyId: 'singleton', deletedAt: null },
    include: {
      client: {
        select: {
          id: true,
          fullName: true,
          personType: true,
          document: true,
          email: true,
          phones: { select: { number: true, isPrimary: true } },
          addresses: {
            select: {
              street: true,
              number: true,
              neighborhood: true,
              city: true,
              state: true,
              isPrimary: true,
            },
          },
        },
      },
      buffetEvent: {
        select: { id: true, code: true, title: true, eventDate: true, status: true },
      },
      buffetPackage: { select: { id: true, code: true, name: true } },
      venue: { select: { id: true, name: true, isOwnSpace: true } },
      consultant: { select: { id: true, name: true } },
      convertedContract: {
        select: { id: true, code: true, title: true, status: true, version: true },
      },
      items: { orderBy: { sortOrder: 'asc' } },
      versions: { orderBy: { versionNumber: 'desc' } },
    },
  });

  if (!proposal) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Proposta comercial não encontrada.', 404);
  }

  return { item: proposal };
}

export async function createProposalTx(
  db: PrismaDbClient,
  payload: ProposalPayload,
  actor: FinanceActor,
  canApproveDiscount: boolean,
) {
  const client = await db.client.findFirst({
    where: { id: payload.clientId, companyId: 'singleton', deletedAt: null },
  });
  if (!client) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Cliente selecionado não encontrado.', 404);
  }

  if (payload.buffetEventId) {
    const ev = await db.buffetEvent.findFirst({
      where: { id: payload.buffetEventId, companyId: 'singleton', deletedAt: null },
    });
    if (!ev) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Evento vinculado não encontrado.', 404);
    }
  }

  const calc = computeProposalLinesAndTotals(payload);
  if (calc.totals.requiresDiscountApproval && !canApproveDiscount) {
    throw new AppError(
      ErrorCode.FORBIDDEN,
      `Descontos acima de ${(PROPOSAL_STANDARD_DISCOUNT_LIMIT_BPS / 100).toFixed(
        0,
      )}% exigem permissão de aprovação (proposals:approve).`,
      403,
    );
  }

  const code = await nextDocumentCode(db, 'PROPOSAL', 'PROP-');
  const status = payload.status ?? 'rascunho';

  let clientEventRecordId: string | null = null;
  if (!payload.buffetEventId) {
    const rec = await db.clientEventRecord.create({
      data: {
        companyId: 'singleton',
        clientId: client.id,
        title: payload.title,
        eventType: payload.eventType,
        eventDate: payload.eventDate,
        guestCount: calc.guestCount,
        venueName: payload.venueName || 'Salão Principal ZiNC Buffet',
        status: status === 'aprovada' ? 'agendado' : 'orcamento',
        proposalCode: code,
        contractedAmountCents: calc.totals.finalAmountCents,
        paidAmountCents: 0,
        notes: payload.notes,
      },
    });
    clientEventRecordId = rec.id;
  }

  const created = await db.proposal.create({
    data: {
      companyId: 'singleton',
      code,
      title: payload.title,
      status,
      version: 1,
      clientId: client.id,
      buffetEventId: payload.buffetEventId || null,
      packageId: payload.packageId || null,
      venueId: payload.venueId || null,
      consultantId: payload.consultantId || null,
      clientEventRecordId,
      eventType: payload.eventType,
      eventDate: payload.eventDate,
      startTime: payload.startTime || '19:00',
      endTime: payload.endTime || '23:30',
      durationHours: calc.durationHours,
      venueMode: payload.venueMode,
      venueName: payload.venueName || 'Salão Principal ZiNC Buffet',
      adultsCount: calc.adultsCount,
      childrenCount: calc.childrenCount,
      guestCount: calc.guestCount,
      issueDate: payload.issueDate,
      validUntilDate: payload.validUntilDate,
      subtotalCents: calc.totals.subtotalCents,
      discountPercentBps: payload.discountPercentBps,
      discountCents: payload.discountCents,
      totalDiscountCents: calc.totals.totalDiscountCents,
      finalAmountCents: calc.totals.finalAmountCents,
      estimatedCostCents: calc.totals.estimatedCostCents,
      estimatedMarginCents: calc.totals.estimatedMarginCents,
      paymentTerms: payload.paymentTerms,
      inclusionsText: payload.inclusionsText,
      notes: payload.notes,
      internalNotes: payload.internalNotes,
      sentAt: status === 'enviada' ? new Date() : null,
      approvedAt: status === 'aprovada' ? new Date() : null,
      approvedByName:
        status === 'aprovada' || calc.totals.requiresDiscountApproval ? actor.name ?? '' : '',
      createdByUserId: actor.userId ?? null,
      createdByName: actor.name ?? '',
      items: {
        create: calc.computedItems,
      },
    },
    include: { items: { orderBy: { sortOrder: 'asc' } } },
  });

  await db.proposalVersion.create({
    data: {
      proposalId: created.id,
      versionNumber: 1,
      changeSummary: payload.changeSummary || 'Emissão inicial do orçamento.',
      snapshotJson: JSON.stringify({
        subtotalCents: created.subtotalCents,
        totalDiscountCents: created.totalDiscountCents,
        finalAmountCents: created.finalAmountCents,
        estimatedCostCents: created.estimatedCostCents,
        items: calc.computedItems,
      }),
      adultsCount: created.adultsCount,
      childrenCount: created.childrenCount,
      guestCount: created.guestCount,
      finalAmountCents: created.finalAmountCents,
      createdByUserId: actor.userId ?? null,
      createdByName: actor.name ?? '',
    },
  });

  return created;
}

export async function updateProposalTx(
  db: PrismaDbClient,
  proposalId: string,
  payload: ProposalPayload,
  actor: FinanceActor,
  canApproveDiscount: boolean,
) {
  const existing = await db.proposal.findFirst({
    where: { id: proposalId, companyId: 'singleton', deletedAt: null },
    include: { items: true },
  });
  if (!existing) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Proposta comercial não encontrada.', 404);
  }
  if (existing.status === 'convertida') {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      'Proposta já convertida em contrato não pode ser editada. Duplique-a para criar uma nova negociação.',
      400,
    );
  }

  const client = await db.client.findFirst({
    where: { id: payload.clientId, companyId: 'singleton', deletedAt: null },
  });
  if (!client) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Cliente selecionado não encontrado.', 404);
  }

  const calc = computeProposalLinesAndTotals(payload);
  if (calc.totals.requiresDiscountApproval && !canApproveDiscount) {
    throw new AppError(
      ErrorCode.FORBIDDEN,
      `Descontos acima de ${(PROPOSAL_STANDARD_DISCOUNT_LIMIT_BPS / 100).toFixed(
        0,
      )}% exigem permissão de aprovação (proposals:approve).`,
      403,
    );
  }

  const prevSignature = JSON.stringify(
    existing.items.map((i) => [i.name, i.quantity, i.unitPriceCents]),
  );
  const nextSignature = JSON.stringify(
    calc.computedItems.map((i) => [i.name, i.quantity, i.unitPriceCents]),
  );

  const materiallyChanged =
    prevSignature !== nextSignature ||
    existing.finalAmountCents !== calc.totals.finalAmountCents ||
    existing.guestCount !== calc.guestCount ||
    existing.paymentTerms !== payload.paymentTerms;

  const nextVersion = materiallyChanged ? existing.version + 1 : existing.version;
  const nextStatus = payload.status ?? existing.status;

  await db.proposalItem.deleteMany({ where: { proposalId: existing.id } });

  const updated = await db.proposal.update({
    where: { id: existing.id },
    data: {
      title: payload.title,
      status: nextStatus,
      version: nextVersion,
      clientId: client.id,
      buffetEventId: payload.buffetEventId || null,
      packageId: payload.packageId || null,
      venueId: payload.venueId || null,
      consultantId: payload.consultantId || null,
      eventType: payload.eventType,
      eventDate: payload.eventDate,
      startTime: payload.startTime || '19:00',
      endTime: payload.endTime || '23:30',
      durationHours: calc.durationHours,
      venueMode: payload.venueMode,
      venueName: payload.venueName || 'Salão Principal ZiNC Buffet',
      adultsCount: calc.adultsCount,
      childrenCount: calc.childrenCount,
      guestCount: calc.guestCount,
      issueDate: payload.issueDate,
      validUntilDate: payload.validUntilDate,
      subtotalCents: calc.totals.subtotalCents,
      discountPercentBps: payload.discountPercentBps,
      discountCents: payload.discountCents,
      totalDiscountCents: calc.totals.totalDiscountCents,
      finalAmountCents: calc.totals.finalAmountCents,
      estimatedCostCents: calc.totals.estimatedCostCents,
      estimatedMarginCents: calc.totals.estimatedMarginCents,
      paymentTerms: payload.paymentTerms,
      inclusionsText: payload.inclusionsText,
      notes: payload.notes,
      internalNotes: payload.internalNotes,
      sentAt: nextStatus === 'enviada' && !existing.sentAt ? new Date() : existing.sentAt,
      approvedAt:
        nextStatus === 'aprovada' && !existing.approvedAt ? new Date() : existing.approvedAt,
      approvedByName:
        nextStatus === 'aprovada' || calc.totals.requiresDiscountApproval
          ? actor.name ?? existing.approvedByName
          : existing.approvedByName,
      items: {
        create: calc.computedItems,
      },
    },
    include: { items: { orderBy: { sortOrder: 'asc' } } },
  });

  if (existing.clientEventRecordId) {
    await db.clientEventRecord
      .update({
        where: { id: existing.clientEventRecordId },
        data: {
          title: updated.title,
          eventType: updated.eventType,
          eventDate: updated.eventDate,
          guestCount: updated.guestCount,
          venueName: updated.venueName,
          contractedAmountCents: updated.finalAmountCents,
        },
      })
      .catch(() => null);
  }

  if (materiallyChanged) {
    await db.proposalVersion.create({
      data: {
        proposalId: updated.id,
        versionNumber: nextVersion,
        changeSummary:
          payload.changeSummary || `Revisão do orçamento e condições (v${nextVersion}).`,
        snapshotJson: JSON.stringify({
          subtotalCents: updated.subtotalCents,
          totalDiscountCents: updated.totalDiscountCents,
          finalAmountCents: updated.finalAmountCents,
          estimatedCostCents: updated.estimatedCostCents,
          items: calc.computedItems,
        }),
        adultsCount: updated.adultsCount,
        childrenCount: updated.childrenCount,
        guestCount: updated.guestCount,
        finalAmountCents: updated.finalAmountCents,
        createdByUserId: actor.userId ?? null,
        createdByName: actor.name ?? '',
      },
    });
  }

  return updated;
}

export async function duplicateProposalTx(
  db: PrismaDbClient,
  proposalId: string,
  actor: FinanceActor,
) {
  const source = await db.proposal.findFirst({
    where: { id: proposalId, companyId: 'singleton', deletedAt: null },
    include: { items: { orderBy: { sortOrder: 'asc' } } },
  });
  if (!source) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Proposta comercial não encontrada.', 404);
  }

  const today = getSaoPauloDateKey();
  const validUntil = shiftIsoDate(today, 10);
  const code = await nextDocumentCode(db, 'PROPOSAL', 'PROP-');

  const clonedItems = source.items.map((i, idx) => ({
    itemType: i.itemType,
    billingBasis: i.billingBasis,
    referenceId: i.referenceId,
    code: i.code,
    name: i.name,
    description: i.description,
    quantity: i.quantity,
    unitPriceCents: i.unitPriceCents,
    unitCostCents: i.unitCostCents,
    totalCents: i.totalCents,
    estimatedCostTotalCents: i.estimatedCostTotalCents,
    sortOrder: idx,
  }));

  const created = await db.proposal.create({
    data: {
      companyId: 'singleton',
      code,
      title: `${source.title} (Cópia)`,
      status: 'rascunho',
      version: 1,
      clientId: source.clientId,
      buffetEventId: source.buffetEventId,
      packageId: source.packageId,
      venueId: source.venueId,
      consultantId: source.consultantId,
      eventType: source.eventType,
      eventDate: source.eventDate,
      startTime: source.startTime,
      endTime: source.endTime,
      durationHours: source.durationHours,
      venueMode: source.venueMode,
      venueName: source.venueName,
      adultsCount: source.adultsCount,
      childrenCount: source.childrenCount,
      guestCount: source.guestCount,
      issueDate: today,
      validUntilDate: validUntil,
      subtotalCents: source.subtotalCents,
      discountPercentBps: source.discountPercentBps,
      discountCents: source.discountCents,
      totalDiscountCents: source.totalDiscountCents,
      finalAmountCents: source.finalAmountCents,
      estimatedCostCents: source.estimatedCostCents,
      estimatedMarginCents: source.estimatedMarginCents,
      paymentTerms: source.paymentTerms,
      inclusionsText: source.inclusionsText,
      notes: source.notes,
      internalNotes: source.internalNotes,
      createdByUserId: actor.userId ?? null,
      createdByName: actor.name ?? '',
      items: { create: clonedItems },
    },
    include: { items: { orderBy: { sortOrder: 'asc' } } },
  });

  await db.proposalVersion.create({
    data: {
      proposalId: created.id,
      versionNumber: 1,
      changeSummary: `Clonada a partir de ${source.code} (v${source.version}).`,
      snapshotJson: JSON.stringify({
        subtotalCents: created.subtotalCents,
        totalDiscountCents: created.totalDiscountCents,
        finalAmountCents: created.finalAmountCents,
        items: clonedItems,
      }),
      adultsCount: created.adultsCount,
      childrenCount: created.childrenCount,
      guestCount: created.guestCount,
      finalAmountCents: created.finalAmountCents,
      createdByUserId: actor.userId ?? null,
      createdByName: actor.name ?? '',
    },
  });

  return created;
}

export async function changeProposalStatusTx(
  db: PrismaDbClient,
  proposalId: string,
  payload: ProposalStatusActionPayload,
  actor: FinanceActor,
) {
  const existing = await db.proposal.findFirst({
    where: { id: proposalId, companyId: 'singleton', deletedAt: null },
  });
  if (!existing) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Proposta comercial não encontrada.', 404);
  }
  if (existing.status === 'convertida') {
    throw new AppError(
      ErrorCode.CONFLICT,
      'Proposta já convertida em contrato não pode mudar de situação.',
      409,
    );
  }

  const nextStatus = payload.status;
  return db.proposal.update({
    where: { id: existing.id },
    data: {
      status: nextStatus,
      sentAt: nextStatus === 'enviada' ? existing.sentAt ?? new Date() : existing.sentAt,
      approvedAt: nextStatus === 'aprovada' ? new Date() : existing.approvedAt,
      approvedByName:
        nextStatus === 'aprovada' ? actor.name ?? existing.approvedByName : existing.approvedByName,
      rejectedAt: nextStatus === 'recusada' ? new Date() : existing.rejectedAt,
      rejectionReason:
        nextStatus === 'recusada' ? payload.reason || 'Recusada pelo cliente.' : existing.rejectionReason,
    },
  });
}

export async function convertProposalToContractTx(
  db: PrismaDbClient,
  proposalId: string,
  payload: ProposalConvertPayload,
  actor: FinanceActor,
  canOverrideConflicts: boolean,
) {
  const [proposal, company] = await Promise.all([
    db.proposal.findFirst({
      where: { id: proposalId, companyId: 'singleton', deletedAt: null },
      include: {
        client: {
          include: {
            phones: true,
            addresses: true,
          },
        },
        buffetPackage: { select: { id: true, name: true } },
        items: { orderBy: { sortOrder: 'asc' } },
      },
    }),
    db.company.findUnique({ where: { id: 'singleton' } }),
  ]);

  if (!proposal) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Proposta comercial não encontrada.', 404);
  }
  if (proposal.status === 'convertida' && proposal.convertedContractId) {
    throw new AppError(
      ErrorCode.CONFLICT,
      'Esta proposta já foi convertida em contrato anteriormente.',
      409,
    );
  }
  if (proposal.status === 'recusada') {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      'Proposta recusada não pode ser convertida diretamente. Reabra ou duplique primeiro.',
      400,
    );
  }

  // 1. Garante ou vincula o evento na Agenda de Festas (BuffetEvent + ClientEventRecord + CostCenter)
  let buffetEventId = proposal.buffetEventId;
  let createdEventCode = '';

  if (buffetEventId) {
    const existingEv = await db.buffetEvent.findFirst({
      where: { id: buffetEventId, companyId: 'singleton', deletedAt: null },
    });
    if (existingEv) {
      createdEventCode = existingEv.code;
      await db.buffetEvent.update({
        where: { id: existingEv.id },
        data: {
          packageId: proposal.packageId ?? existingEv.packageId,
          consultantId: proposal.consultantId ?? existingEv.consultantId,
          contractedAmountCents: proposal.finalAmountCents,
          adultsCount: proposal.adultsCount,
          childrenCount: proposal.childrenCount,
          guestCount: proposal.guestCount,
          status: existingEv.status === 'pre_reserva' ? 'confirmado' : existingEv.status,
        },
      });
    } else {
      buffetEventId = null;
    }
  }

  if (!buffetEventId && payload.createAgendaEvent) {
    const createdEvtResult = await createBuffetEventTx(
      db,
      {
        title: proposal.title,
        eventType: (proposal.eventType as BuffetEventType) || 'Outro',
        status: 'confirmado',
        clientId: proposal.clientId,
        consultantId: proposal.consultantId ?? null,
        packageId: proposal.packageId ?? null,
        venueId: payload.venueId ?? proposal.venueId ?? null,
        venueMode: payload.venueMode ?? (proposal.venueMode as EventVenueMode) ?? 'salao_proprio',
        venueName: payload.venueName || proposal.venueName || 'Salão Principal ZiNC Buffet',
        venueAddress: '',
        eventDate: payload.eventDate,
        startTime: payload.startTime || proposal.startTime || '19:00',
        endTime: payload.endTime || proposal.endTime || '23:30',
        setupMinutes: 120,
        preReservationExpiresAt: '',
        adultsCount: proposal.adultsCount,
        childrenCount: proposal.childrenCount,
        staffPlannedCount: Math.max(4, Math.ceil(proposal.guestCount / 20)),
        honoreeName: '',
        themeOrColors: '',
        contractedAmountCents: proposal.finalAmountCents,
        menuNotes: proposal.items.map((i) => `${i.name} (${i.quantity}x)`).join('; '),
        logisticsNotes: '',
        internalNotes: `Gerado a partir da Proposta ${proposal.code}.`,
        allowConflictOverride: false,
      },
      actor,
      canOverrideConflicts,
    );
    buffetEventId = createdEvtResult.event.id;
    createdEventCode = createdEvtResult.event.code;
  }

  // 2. Seleciona modelo de contrato e renderiza cláusulas com dados da proposta
  let template = payload.templateId
    ? await db.contractTemplate.findFirst({
        where: { id: payload.templateId, companyId: 'singleton', deletedAt: null },
      })
    : null;
  if (!template) {
    template = await db.contractTemplate.findFirst({
      where: { companyId: 'singleton', deletedAt: null, active: true },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });
  }

  const baseTemplateText =
    template?.bodyText || DEFAULT_CONTRACT_TEMPLATES[0]!.bodyText;

  const primaryPhone =
    proposal.client.phones.find((ph) => ph.isPrimary)?.number ||
    proposal.client.phones[0]?.number ||
    '';
  const primaryAddress =
    proposal.client.addresses.find((a) => a.isPrimary) || proposal.client.addresses[0];
  const clientAddressStr = primaryAddress
    ? [
        primaryAddress.street,
        primaryAddress.number,
        primaryAddress.neighborhood,
        primaryAddress.city,
        primaryAddress.state,
      ]
        .filter(Boolean)
        .join(', ')
    : '';
  const companyAddressStr = company
    ? [company.street, company.number, company.neighborhood, company.city, company.state]
        .filter(Boolean)
        .join(', ')
    : '';

  const issueToday = getSaoPauloDateKey();
  const paymentTerms = payload.paymentTerms.trim() || proposal.paymentTerms;
  const resolvedVenueName =
    payload.venueName.trim() || proposal.venueName || 'Salão Principal ZiNC Buffet';

  const renderedBody = renderContractTemplate(baseTemplateText, {
    contractCode: `Origem: ${proposal.code}`,
    contractDate: issueToday,
    companyName: company?.tradeName || company?.legalName || 'ZiNC Buffet',
    companyCnpj: company?.cnpj || '',
    companyAddress: companyAddressStr,
    clientName: proposal.client.fullName,
    clientDocument: proposal.client.document,
    clientContact: [primaryPhone, proposal.client.email].filter(Boolean).join(' · '),
    clientAddress: clientAddressStr,
    eventTitle: proposal.title,
    eventType: proposal.eventType,
    eventDate: payload.eventDate,
    startTime: payload.startTime || proposal.startTime,
    endTime: payload.endTime || proposal.endTime,
    venueName: resolvedVenueName,
    packageName: proposal.buffetPackage?.name || proposal.items[0]?.name || 'Cardápio ZiNC Buffet',
    guestCount: proposal.guestCount,
    adultsCount: proposal.adultsCount,
    childrenCount: proposal.childrenCount,
    finalAmountCents: proposal.finalAmountCents,
    paymentTerms,
  });

  const contract = await createContractTx(
    db,
    {
      title: payload.contractTitle,
      status: payload.contractStatus,
      clientId: proposal.clientId,
      buffetEventId: buffetEventId ?? null,
      templateId: template?.id ?? null,
      consultantId: proposal.consultantId ?? null,
      contractDate: issueToday,
      eventDate: payload.eventDate,
      startTime: payload.startTime || proposal.startTime || '19:00',
      endTime: payload.endTime || proposal.endTime || '23:30',
      venueName: resolvedVenueName,
      adultsCount: proposal.adultsCount,
      childrenCount: proposal.childrenCount,
      baseAmountCents: proposal.subtotalCents,
      discountCents: proposal.totalDiscountCents,
      paymentTerms,
      bodyText: renderedBody,
      notes: payload.notes || proposal.notes,
      internalNotes: `Convertido da proposta ${proposal.code} (v${proposal.version})${
        createdEventCode ? ` · Evento ${createdEventCode}` : ''
      }.`,
      changeSummary: `Minuta gerada automaticamente pela conversão da proposta ${proposal.code}.`,
    },
    actor,
  );

  // Atualiza também código da proposta no histórico do cliente (se houver ClientEventRecord)
  if (proposal.clientEventRecordId) {
    await db.clientEventRecord
      .update({
        where: { id: proposal.clientEventRecordId },
        data: {
          proposalCode: proposal.code,
          contractCode: contract.code,
          status: 'agendado',
        },
      })
      .catch(() => null);
  }

  const updatedProposal = await db.proposal.update({
    where: { id: proposal.id },
    data: {
      status: 'convertida',
      buffetEventId: buffetEventId ?? null,
      convertedContractId: contract.id,
      convertedAt: new Date(),
      approvedAt: proposal.approvedAt ?? new Date(),
      approvedByName: proposal.approvedByName || actor.name || '',
    },
  });

  await db.proposalVersion.create({
    data: {
      proposalId: proposal.id,
      versionNumber: proposal.version + 1,
      changeSummary: `Convertida no contrato ${contract.code}${
        createdEventCode ? ` e evento ${createdEventCode}` : ''
      }.`,
      snapshotJson: JSON.stringify({
        convertedContractId: contract.id,
        convertedContractCode: contract.code,
        buffetEventId,
      }),
      adultsCount: proposal.adultsCount,
      childrenCount: proposal.childrenCount,
      guestCount: proposal.guestCount,
      finalAmountCents: proposal.finalAmountCents,
      createdByUserId: actor.userId ?? null,
      createdByName: actor.name ?? '',
    },
  });

  return {
    proposal: updatedProposal,
    contract,
    buffetEventId,
  };
}

export async function generateProposalPdfForId(prisma: PrismaClient, proposalId: string) {
  const [proposal, company] = await Promise.all([
    prisma.proposal.findFirst({
      where: { id: proposalId, companyId: 'singleton', deletedAt: null },
      include: {
        client: {
          select: {
            fullName: true,
            document: true,
            email: true,
            phones: { select: { number: true, isPrimary: true } },
          },
        },
        consultant: { select: { name: true } },
        items: { orderBy: { sortOrder: 'asc' } },
      },
    }),
    prisma.company.findUnique({ where: { id: 'singleton' } }),
  ]);

  if (!proposal) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Proposta comercial não encontrada.', 404);
  }

  const companyAddress = company
    ? [company.street, company.number, company.neighborhood, company.city, company.state]
        .filter(Boolean)
        .join(', ')
    : '';
  const companyContact = company
    ? [company.whatsapp || company.phone, company.email].filter(Boolean).join(' · ')
    : '';
  const clientPhone =
    proposal.client.phones.find((p) => p.isPrimary)?.number ||
    proposal.client.phones[0]?.number ||
    '';

  const buffer = buildProposalPdfBuffer({
    code: proposal.code,
    title: proposal.title,
    status: proposal.status,
    version: proposal.version,
    issueDate: proposal.issueDate,
    validUntilDate: proposal.validUntilDate,
    eventType: proposal.eventType,
    eventDate: proposal.eventDate,
    startTime: proposal.startTime,
    endTime: proposal.endTime,
    durationHours: proposal.durationHours,
    venueName: proposal.venueName,
    adultsCount: proposal.adultsCount,
    childrenCount: proposal.childrenCount,
    guestCount: proposal.guestCount,
    subtotalCents: proposal.subtotalCents,
    totalDiscountCents: proposal.totalDiscountCents,
    finalAmountCents: proposal.finalAmountCents,
    paymentTerms: proposal.paymentTerms,
    inclusionsText: proposal.inclusionsText,
    notes: proposal.notes,
    companyName: company?.tradeName || company?.legalName || 'ZiNC Buffet',
    companyCnpj: company?.cnpj || '',
    companyAddress,
    companyContact,
    clientName: proposal.client.fullName,
    clientDocument: proposal.client.document,
    clientContact: [clientPhone, proposal.client.email].filter(Boolean).join(' · '),
    consultantName: proposal.consultant?.name ?? '',
    items: proposal.items,
  });

  return { proposal, buffer };
}

export async function archiveProposalPdfAttachment(
  prisma: PrismaClient,
  dataPaths: DataPaths,
  proposalId: string,
  actor: { userId?: string; name?: string; email?: string; ipAddress?: string },
) {
  const { proposal, buffer } = await generateProposalPdfForId(prisma, proposalId);
  const fileName = `${proposal.code}-v${proposal.version}-${getSaoPauloDateKey()}.pdf`;
  return createAttachmentRecord(
    prisma,
    dataPaths,
    {
      entityType: 'Proposal',
      entityId: proposal.id,
      category: 'documento',
      title: `PDF Orçamento ${proposal.code} (v${proposal.version})`,
      fileName,
      mimeType: 'application/pdf',
      dataBase64: buffer.toString('base64'),
    },
    actor,
  );
}
