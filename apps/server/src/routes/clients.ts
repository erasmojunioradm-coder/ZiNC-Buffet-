import type { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import {
  AppError,
  ErrorCode,
  clientDuplicateCheckSchema,
  clientEventRecordPayloadSchema,
  clientPayloadSchema,
  formatCpfOrCnpj,
  onlyDigits,
} from '@zinc/shared';
import { requireAnyPermission, requirePermission } from '../auth/session.js';
import { recordAudit } from '../services/audit.js';

function safeParseStringArray(json: string): string[] {
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export async function findClientDuplicatesInCompany(
  prisma: PrismaClient,
  input: { document?: string; phones?: string[]; excludeClientId?: string },
) {
  const docDigits = onlyDigits(input.document ?? '');
  const phoneDigitsList = Array.from(
    new Set((input.phones ?? []).map((p) => onlyDigits(p)).filter((d) => d.length >= 8)),
  );

  if (!docDigits && phoneDigitsList.length === 0) {
    return [];
  }

  const matches = await prisma.client.findMany({
    where: {
      companyId: 'singleton',
      deletedAt: null,
      ...(input.excludeClientId ? { id: { not: input.excludeClientId } } : {}),
      OR: [
        ...(docDigits ? [{ document: docDigits }] : []),
        ...(phoneDigitsList.length > 0
          ? [{ phones: { some: { digits: { in: phoneDigitsList } } } }]
          : []),
      ],
    },
    select: {
      id: true,
      fullName: true,
      document: true,
      status: true,
      phones: { select: { number: true, digits: true } },
    },
  });

  return matches.map((m) => {
    const matchedReasons: string[] = [];
    if (docDigits && m.document === docDigits) {
      matchedReasons.push(`Mesmo documento (${formatCpfOrCnpj(docDigits)})`);
    }
    const matchedPhones = m.phones.filter((p) => phoneDigitsList.includes(p.digits));
    if (matchedPhones.length > 0) {
      matchedReasons.push(
        `Mesmo telefone (${matchedPhones.map((p) => p.number).join(', ')})`,
      );
    }
    return {
      clientId: m.id,
      fullName: m.fullName,
      document: m.document,
      status: m.status,
      reasons: matchedReasons,
    };
  });
}

function summarizeClientEvents(
  events: Array<{
    status: string;
    proposalCode: string;
    contractCode: string;
    contractedAmountCents: number;
    paidAmountCents: number;
  }>,
) {
  let proposalsCount = 0;
  let contractsCount = 0;
  let scheduledCount = 0;
  let completedCount = 0;
  let totalContractedCents = 0;
  let totalPaidCents = 0;

  for (const ev of events) {
    if (ev.status === 'orcamento' || ev.proposalCode) proposalsCount += 1;
    if (ev.contractCode) contractsCount += 1;
    if (ev.status === 'agendado') scheduledCount += 1;
    if (ev.status === 'realizado') completedCount += 1;
    if (ev.status !== 'cancelado') {
      totalContractedCents += ev.contractedAmountCents;
      totalPaidCents += ev.paidAmountCents;
    }
  }

  return {
    totalEventsCount: events.length,
    proposalsCount,
    contractsCount,
    scheduledCount,
    completedCount,
    totalContractedCents,
    totalPaidCents,
    totalPendingCents: Math.max(0, totalContractedCents - totalPaidCents),
  };
}

function serializeClient<
  T extends {
    id: string;
    companyId: string;
    personType: string;
    fullName: string;
    tradeName: string;
    document: string;
    rgIe: string;
    birthDate: string;
    email: string;
    additionalEmailsJson: string;
    origin: string;
    tagsJson: string;
    creditLimitCents: number;
    status: string;
    notes: string;
    anonymizedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    phones: Array<{
      id: string;
      label: string;
      number: string;
      digits: string;
      isWhatsapp: boolean;
      isPrimary: boolean;
    }>;
    addresses: Array<{
      id: string;
      type: string;
      label: string;
      zipCode: string;
      street: string;
      number: string;
      complement: string;
      neighborhood: string;
      city: string;
      state: string;
      isPrimary: boolean;
    }>;
    events: Array<{
      id: string;
      title: string;
      eventType: string;
      eventDate: string;
      guestCount: number;
      venueName: string;
      status: string;
      proposalCode: string;
      contractCode: string;
      contractedAmountCents: number;
      paidAmountCents: number;
      notes: string;
      createdAt: Date;
    }>;
  },
>(client: T, attachmentsCount = 0) {
  return {
    id: client.id,
    companyId: client.companyId,
    personType: client.personType,
    fullName: client.fullName,
    tradeName: client.tradeName,
    document: client.document,
    rgIe: client.rgIe,
    birthDate: client.birthDate,
    email: client.email,
    additionalEmails: safeParseStringArray(client.additionalEmailsJson),
    origin: client.origin,
    tags: safeParseStringArray(client.tagsJson),
    creditLimitCents: client.creditLimitCents,
    status: client.status,
    notes: client.notes,
    anonymizedAt: client.anonymizedAt ? client.anonymizedAt.toISOString() : null,
    createdAt: client.createdAt.toISOString(),
    updatedAt: client.updatedAt.toISOString(),
    phones: client.phones,
    addresses: client.addresses,
    events: client.events.map((ev) => ({
      ...ev,
      pendingAmountCents:
        ev.status === 'cancelado'
          ? 0
          : Math.max(0, ev.contractedAmountCents - ev.paidAmountCents),
      createdAt: ev.createdAt.toISOString(),
    })),
    eventStats: summarizeClientEvents(client.events),
    attachmentsCount,
  };
}

export function registerClientRoutes(app: FastifyInstance, prisma: PrismaClient): void {
  // Listagem com busca rápida por nome, telefone ou documento
  app.get('/api/v1/clients', async (request) => {
    requirePermission(request, 'clients:view');
    const query = request.query as {
      search?: string;
      status?: string;
      personType?: string;
    };

    const search = query.search?.trim() ?? '';
    const digits = onlyDigits(search);

    const clients = await prisma.client.findMany({
      where: {
        companyId: 'singleton',
        deletedAt: null,
        ...(query.status && query.status !== 'all' ? { status: query.status } : {}),
        ...(query.personType && query.personType !== 'all'
          ? { personType: query.personType }
          : {}),
        ...(search
          ? {
              OR: [
                { fullName: { contains: search } },
                { tradeName: { contains: search } },
                { email: { contains: search } },
                ...(digits ? [{ document: { contains: digits } }] : []),
                ...(digits
                  ? [{ phones: { some: { digits: { contains: digits } } } }]
                  : []),
              ],
            }
          : {}),
      },
      orderBy: [{ fullName: 'asc' }],
      include: {
        phones: true,
        addresses: true,
        events: {
          where: { deletedAt: null },
          orderBy: [{ eventDate: 'desc' }, { createdAt: 'desc' }],
        },
      },
    });

    const attachmentCounts = await prisma.attachment.groupBy({
      by: ['entityId'],
      where: {
        companyId: 'singleton',
        entityType: 'Client',
        deletedAt: null,
        entityId: { in: clients.map((c) => c.id) },
      },
      _count: { id: true },
    });
    const countMap = new Map(attachmentCounts.map((a) => [a.entityId, a._count.id]));

    return clients.map((c) => serializeClient(c, countMap.get(c.id) ?? 0));
  });

  // Verificação em tempo real de duplicidade de documento ou telefone NA MESMA empresa
  app.post('/api/v1/clients/check-duplicates', async (request) => {
    requireAnyPermission(request, ['clients:create', 'clients:edit', 'clients:view']);
    const parsed = clientDuplicateCheckSchema.parse(request.body);
    const duplicates = await findClientDuplicatesInCompany(prisma, parsed);
    return {
      hasDuplicates: duplicates.length > 0,
      matches: duplicates,
    };
  });

  // Detalhe completo do cliente
  app.get('/api/v1/clients/:id', async (request) => {
    requirePermission(request, 'clients:view');
    const { id } = request.params as { id: string };

    const client = await prisma.client.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
      include: {
        phones: true,
        addresses: true,
        events: {
          where: { deletedAt: null },
          orderBy: [{ eventDate: 'desc' }, { createdAt: 'desc' }],
        },
      },
    });

    if (!client) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Cliente não encontrado.', 404);
    }

    const attachmentsCount = await prisma.attachment.count({
      where: { companyId: 'singleton', entityType: 'Client', entityId: client.id, deletedAt: null },
    });

    const duplicateWarnings = await findClientDuplicatesInCompany(prisma, {
      excludeClientId: client.id,
      document: client.document,
      phones: client.phones.map((p) => p.digits),
    });

    return {
      ...serializeClient(client, attachmentsCount),
      duplicateWarnings,
    };
  });

  // Criar cliente
  app.post('/api/v1/clients', async (request, reply) => {
    const auth = requirePermission(request, 'clients:create');
    const parsed = clientPayloadSchema.parse(request.body);
    const docDigits = onlyDigits(parsed.document);

    const duplicateWarnings = await findClientDuplicatesInCompany(prisma, {
      document: docDigits,
      phones: parsed.phones.map((p) => p.number),
    });

    const created = await prisma.client.create({
      data: {
        companyId: 'singleton',
        personType: parsed.personType,
        fullName: parsed.fullName,
        tradeName: parsed.tradeName,
        document: docDigits,
        rgIe: parsed.rgIe,
        birthDate: parsed.birthDate,
        email: parsed.email,
        additionalEmailsJson: JSON.stringify(parsed.additionalEmails),
        origin: parsed.origin,
        tagsJson: JSON.stringify(parsed.tags),
        creditLimitCents: parsed.creditLimitCents,
        status: parsed.status,
        notes: parsed.notes,
        phones: {
          create: parsed.phones.map((p, idx) => ({
            label: p.label || 'Principal',
            number: p.number,
            digits: onlyDigits(p.number),
            isWhatsapp: p.isWhatsapp,
            isPrimary: parsed.phones.some((x) => x.isPrimary) ? p.isPrimary : idx === 0,
          })),
        },
        addresses: {
          create: parsed.addresses.map((a, idx) => ({
            type: a.type,
            label: a.label,
            zipCode: a.zipCode,
            street: a.street,
            number: a.number,
            complement: a.complement,
            neighborhood: a.neighborhood,
            city: a.city,
            state: a.state,
            isPrimary: parsed.addresses.some((x) => x.isPrimary) ? a.isPrimary : idx === 0,
          })),
        },
      },
      include: {
        phones: true,
        addresses: true,
        events: true,
      },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'CLIENT_CREATED',
      entityType: 'Client',
      entityId: created.id,
      summary: `Cliente "${created.fullName}" (${created.personType}) cadastrado.`,
      after: {
        id: created.id,
        fullName: created.fullName,
        personType: created.personType,
        status: created.status,
      },
      ipAddress: request.ip,
    });

    return reply.status(201).send({
      ...serializeClient(created, 0),
      duplicateWarnings,
    });
  });

  // Atualizar cliente
  app.put('/api/v1/clients/:id', async (request) => {
    const auth = requirePermission(request, 'clients:edit');
    const { id } = request.params as { id: string };
    const parsed = clientPayloadSchema.parse(request.body);
    const docDigits = onlyDigits(parsed.document);

    const existing = await prisma.client.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
      include: { phones: true, addresses: true },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Cliente não encontrado.', 404);
    }

    const duplicateWarnings = await findClientDuplicatesInCompany(prisma, {
      excludeClientId: existing.id,
      document: docDigits,
      phones: parsed.phones.map((p) => p.number),
    });

    const updated = await prisma.$transaction(async (tx) => {
      await tx.clientPhone.deleteMany({ where: { clientId: existing.id } });
      await tx.clientAddress.deleteMany({ where: { clientId: existing.id } });

      return tx.client.update({
        where: { id: existing.id },
        data: {
          personType: parsed.personType,
          fullName: parsed.fullName,
          tradeName: parsed.tradeName,
          document: docDigits,
          rgIe: parsed.rgIe,
          birthDate: parsed.birthDate,
          email: parsed.email,
          additionalEmailsJson: JSON.stringify(parsed.additionalEmails),
          origin: parsed.origin,
          tagsJson: JSON.stringify(parsed.tags),
          creditLimitCents: parsed.creditLimitCents,
          status: parsed.status,
          notes: parsed.notes,
          phones: {
            create: parsed.phones.map((p, idx) => ({
              label: p.label || 'Principal',
              number: p.number,
              digits: onlyDigits(p.number),
              isWhatsapp: p.isWhatsapp,
              isPrimary: parsed.phones.some((x) => x.isPrimary) ? p.isPrimary : idx === 0,
            })),
          },
          addresses: {
            create: parsed.addresses.map((a, idx) => ({
              type: a.type,
              label: a.label,
              zipCode: a.zipCode,
              street: a.street,
              number: a.number,
              complement: a.complement,
              neighborhood: a.neighborhood,
              city: a.city,
              state: a.state,
              isPrimary: parsed.addresses.some((x) => x.isPrimary) ? a.isPrimary : idx === 0,
            })),
          },
        },
        include: {
          phones: true,
          addresses: true,
          events: {
            where: { deletedAt: null },
            orderBy: [{ eventDate: 'desc' }, { createdAt: 'desc' }],
          },
        },
      });
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'CLIENT_UPDATED',
      entityType: 'Client',
      entityId: updated.id,
      summary: `Cadastro do cliente "${updated.fullName}" atualizado.`,
      before: {
        fullName: existing.fullName,
        status: existing.status,
        creditLimitCents: existing.creditLimitCents,
      },
      after: {
        fullName: updated.fullName,
        status: updated.status,
        creditLimitCents: updated.creditLimitCents,
      },
      ipAddress: request.ip,
    });

    return {
      ...serializeClient(updated),
      duplicateWarnings,
    };
  });

  // Exclusão lógica do cliente
  app.delete('/api/v1/clients/:id', async (request) => {
    const auth = requirePermission(request, 'clients:delete');
    const { id } = request.params as { id: string };

    const existing = await prisma.client.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Cliente não encontrado.', 404);
    }

    await prisma.client.update({
      where: { id: existing.id },
      data: { deletedAt: new Date() },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'CLIENT_DELETED',
      entityType: 'Client',
      entityId: existing.id,
      summary: `Cliente "${existing.fullName}" inativado (exclusão lógica).`,
      before: { fullName: existing.fullName, document: existing.document },
      ipAddress: request.ip,
    });

    return { ok: true };
  });

  // LGPD: Exportação completa dos dados do titular
  app.get('/api/v1/clients/:id/export', async (request) => {
    const auth = requirePermission(request, 'clients:export');
    const { id } = request.params as { id: string };

    const client = await prisma.client.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
      include: {
        phones: true,
        addresses: true,
        events: { where: { deletedAt: null } },
      },
    });
    if (!client) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Cliente não encontrado.', 404);
    }

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'CLIENT_LGPD_EXPORTED',
      entityType: 'Client',
      entityId: client.id,
      summary: `Exportação LGPD de dados do cliente "${client.fullName}" gerada.`,
      ipAddress: request.ip,
    });

    return {
      exportedAt: new Date().toISOString(),
      controller: 'ZiNC Buffet',
      client: serializeClient(client),
    };
  });

  // LGPD: Anonimização mantendo registros financeiros/históricos fiscais
  app.post('/api/v1/clients/:id/anonymize', async (request) => {
    const auth = requirePermission(request, 'clients:delete');
    const { id } = request.params as { id: string };

    const existing = await prisma.client.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Cliente não encontrado.', 404);
    }

    await prisma.$transaction(async (tx) => {
      await tx.clientPhone.deleteMany({ where: { clientId: existing.id } });
      await tx.clientAddress.deleteMany({ where: { clientId: existing.id } });
      await tx.client.update({
        where: { id: existing.id },
        data: {
          fullName: `Titular Anonimizado (${existing.id.slice(-6)})`,
          tradeName: '',
          document: '',
          rgIe: '',
          birthDate: '',
          email: '',
          additionalEmailsJson: '[]',
          notes: 'Dados pessoais anonimizados a pedido do titular (LGPD).',
          status: 'restrito',
          anonymizedAt: new Date(),
        },
      });
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'CLIENT_LGPD_ANONYMIZED',
      entityType: 'Client',
      entityId: existing.id,
      summary: `Dados pessoais do cliente "${existing.fullName}" anonimizados (LGPD).`,
      before: { fullName: existing.fullName },
      ipAddress: request.ip,
    });

    return { ok: true };
  });

  // Múltiplos eventos e histórico vinculados ao mesmo cliente
  app.post('/api/v1/clients/:id/events', async (request, reply) => {
    const auth = requireAnyPermission(request, ['clients:edit', 'events:create']);
    const { id } = request.params as { id: string };
    const parsed = clientEventRecordPayloadSchema.parse(request.body);

    const client = await prisma.client.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!client) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Cliente não encontrado.', 404);
    }

    const created = await prisma.clientEventRecord.create({
      data: {
        companyId: 'singleton',
        clientId: client.id,
        title: parsed.title,
        eventType: parsed.eventType,
        eventDate: parsed.eventDate,
        guestCount: parsed.guestCount,
        venueName: parsed.venueName,
        status: parsed.status,
        proposalCode: parsed.proposalCode,
        contractCode: parsed.contractCode,
        contractedAmountCents: parsed.contractedAmountCents,
        paidAmountCents: parsed.paidAmountCents,
        notes: parsed.notes,
      },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'CLIENT_EVENT_LINKED',
      entityType: 'ClientEventRecord',
      entityId: created.id,
      summary: `Evento "${created.title}" (${created.status}) vinculado ao cliente "${client.fullName}".`,
      after: created,
      ipAddress: request.ip,
    });

    return reply.status(201).send({
      ...created,
      pendingAmountCents:
        created.status === 'cancelado'
          ? 0
          : Math.max(0, created.contractedAmountCents - created.paidAmountCents),
      createdAt: created.createdAt.toISOString(),
    });
  });

  app.put('/api/v1/clients/:id/events/:eventId', async (request) => {
    const auth = requireAnyPermission(request, ['clients:edit', 'events:edit']);
    const { id, eventId } = request.params as { id: string; eventId: string };
    const parsed = clientEventRecordPayloadSchema.parse(request.body);

    const existing = await prisma.clientEventRecord.findFirst({
      where: { id: eventId, clientId: id, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Evento vinculado ao cliente não encontrado.', 404);
    }

    const updated = await prisma.clientEventRecord.update({
      where: { id: existing.id },
      data: {
        title: parsed.title,
        eventType: parsed.eventType,
        eventDate: parsed.eventDate,
        guestCount: parsed.guestCount,
        venueName: parsed.venueName,
        status: parsed.status,
        proposalCode: parsed.proposalCode,
        contractCode: parsed.contractCode,
        contractedAmountCents: parsed.contractedAmountCents,
        paidAmountCents: parsed.paidAmountCents,
        notes: parsed.notes,
      },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'CLIENT_EVENT_UPDATED',
      entityType: 'ClientEventRecord',
      entityId: updated.id,
      summary: `Histórico de evento "${updated.title}" atualizado.`,
      before: existing,
      after: updated,
      ipAddress: request.ip,
    });

    return {
      ...updated,
      pendingAmountCents:
        updated.status === 'cancelado'
          ? 0
          : Math.max(0, updated.contractedAmountCents - updated.paidAmountCents),
      createdAt: updated.createdAt.toISOString(),
    };
  });

  app.delete('/api/v1/clients/:id/events/:eventId', async (request) => {
    const auth = requireAnyPermission(request, ['clients:edit', 'events:delete']);
    const { id, eventId } = request.params as { id: string; eventId: string };

    const existing = await prisma.clientEventRecord.findFirst({
      where: { id: eventId, clientId: id, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Evento vinculado não encontrado.', 404);
    }

    await prisma.clientEventRecord.update({
      where: { id: existing.id },
      data: { deletedAt: new Date() },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'CLIENT_EVENT_REMOVED',
      entityType: 'ClientEventRecord',
      entityId: existing.id,
      summary: `Vínculo do evento "${existing.title}" removido logicamente do histórico do cliente.`,
      before: existing,
      ipAddress: request.ip,
    });

    return { ok: true };
  });
}
