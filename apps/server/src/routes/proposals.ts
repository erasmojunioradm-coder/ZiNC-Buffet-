import type { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import {
  AppError,
  ErrorCode,
  proposalConvertSchema,
  proposalPayloadSchema,
  proposalStatusActionSchema,
} from '@zinc/shared';
import { requireAnyPermission, requirePermission } from '../auth/session.js';
import type { DataPaths } from '../paths.js';
import { recordAudit } from '../services/audit.js';
import {
  archiveProposalPdfAttachment,
  buildProposalsOverview,
  changeProposalStatusTx,
  convertProposalToContractTx,
  createProposalTx,
  duplicateProposalTx,
  generateProposalPdfForId,
  getProposalDetail,
  updateProposalTx,
} from '../services/proposals.js';

export function registerProposalRoutes(
  app: FastifyInstance,
  prisma: PrismaClient,
  dataPaths: DataPaths,
): void {
  // Visão geral, KPIs e cadastros auxiliares do construtor de orçamento
  app.get('/api/v1/proposals/overview', async (request) => {
    requirePermission(request, 'proposals:view');
    const query = request.query as { status?: string; search?: string };
    return buildProposalsOverview(prisma, query);
  });

  app.get('/api/v1/proposals', async (request) => {
    requirePermission(request, 'proposals:view');
    const query = request.query as { status?: string; search?: string };
    const ov = await buildProposalsOverview(prisma, query);
    return { items: ov.proposals, kpis: ov.kpis };
  });

  app.get('/api/v1/proposals/:id', async (request) => {
    requirePermission(request, 'proposals:view');
    const { id } = request.params as { id: string };
    return getProposalDetail(prisma, id);
  });

  app.post('/api/v1/proposals', async (request, reply) => {
    const auth = requirePermission(request, 'proposals:create');
    const body = proposalPayloadSchema.parse(request.body);
    const canApproveDiscount = auth.permissions.includes('proposals:approve');

    const created = await prisma.$transaction((tx) =>
      createProposalTx(
        tx,
        body,
        { userId: auth.userId, name: auth.name, email: auth.email },
        canApproveDiscount,
      ),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'PROPOSAL_CREATED',
      entityType: 'Proposal',
      entityId: created.id,
      summary: `Proposta ${created.code} "${created.title}" emitida (v${created.version}, ${created.guestCount} convidados).`,
      after: {
        code: created.code,
        finalAmountCents: created.finalAmountCents,
        totalDiscountCents: created.totalDiscountCents,
      },
      ipAddress: request.ip,
    });

    return reply.status(201).send({ item: created });
  });

  app.put('/api/v1/proposals/:id', async (request) => {
    const auth = requirePermission(request, 'proposals:edit');
    const { id } = request.params as { id: string };
    const body = proposalPayloadSchema.parse(request.body);
    const canApproveDiscount = auth.permissions.includes('proposals:approve');

    const updated = await prisma.$transaction((tx) =>
      updateProposalTx(
        tx,
        id,
        body,
        { userId: auth.userId, name: auth.name, email: auth.email },
        canApproveDiscount,
      ),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'PROPOSAL_UPDATED',
      entityType: 'Proposal',
      entityId: updated.id,
      summary: `Proposta ${updated.code} atualizada para versão v${updated.version}.`,
      after: {
        code: updated.code,
        version: updated.version,
        finalAmountCents: updated.finalAmountCents,
      },
      ipAddress: request.ip,
    });

    return { item: updated };
  });

  // Duplicar orçamento para simular cenários
  app.post('/api/v1/proposals/:id/duplicate', async (request, reply) => {
    const auth = requirePermission(request, 'proposals:create');
    const { id } = request.params as { id: string };

    const created = await prisma.$transaction((tx) =>
      duplicateProposalTx(tx, id, {
        userId: auth.userId,
        name: auth.name,
        email: auth.email,
      }),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'PROPOSAL_DUPLICATED',
      entityType: 'Proposal',
      entityId: created.id,
      summary: `Nova proposta ${created.code} gerada a partir de cópia.`,
      after: { code: created.code, title: created.title },
      ipAddress: request.ip,
    });

    return reply.status(201).send({ item: created });
  });

  // Mudança de status (enviada, em negociação, aprovada, recusada, expirada)
  app.post('/api/v1/proposals/:id/status', async (request) => {
    const auth = requirePermission(request, 'proposals:edit');
    const { id } = request.params as { id: string };
    const body = proposalStatusActionSchema.parse(request.body);

    const updated = await prisma.$transaction((tx) =>
      changeProposalStatusTx(tx, id, body, {
        userId: auth.userId,
        name: auth.name,
        email: auth.email,
      }),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'PROPOSAL_STATUS_CHANGED',
      entityType: 'Proposal',
      entityId: updated.id,
      summary: `Proposta ${updated.code} alterada para situação "${updated.status}".`,
      after: { status: updated.status, rejectionReason: updated.rejectionReason },
      ipAddress: request.ip,
    });

    return { item: updated };
  });

  // Conversão direta em Evento na Agenda + Contrato Jurídico
  app.post('/api/v1/proposals/:id/convert', async (request, reply) => {
    const auth = requirePermission(request, 'contracts:create');
    requireAnyPermission(request, ['proposals:edit', 'proposals:approve', 'contracts:create']);
    const { id } = request.params as { id: string };
    const body = proposalConvertSchema.parse(request.body);
    const canOverrideConflicts = auth.permissions.includes('events:approve');

    const result = await prisma.$transaction((tx) =>
      convertProposalToContractTx(
        tx,
        id,
        body,
        { userId: auth.userId, name: auth.name, email: auth.email },
        canOverrideConflicts,
      ),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'PROPOSAL_CONVERTED_TO_CONTRACT',
      entityType: 'Proposal',
      entityId: result.proposal.id,
      summary: `Proposta ${result.proposal.code} convertida no contrato ${result.contract.code}.`,
      after: {
        proposalCode: result.proposal.code,
        contractCode: result.contract.code,
        buffetEventId: result.buffetEventId,
      },
      ipAddress: request.ip,
    });

    return reply.status(201).send(result);
  });

  // Exclusão lógica
  app.delete('/api/v1/proposals/:id', async (request) => {
    const auth = requirePermission(request, 'proposals:delete');
    const { id } = request.params as { id: string };
    const existing = await prisma.proposal.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Proposta comercial não encontrada.', 404);
    }

    await prisma.proposal.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'PROPOSAL_DELETED',
      entityType: 'Proposal',
      entityId: id,
      summary: `Proposta ${existing.code} "${existing.title}" removida logicamente.`,
      before: existing,
      ipAddress: request.ip,
    });

    return { deleted: true };
  });

  // Geração e arquivamento de PDF offline da Proposta
  app.get('/api/v1/proposals/:id/pdf', async (request, reply) => {
    requireAnyPermission(request, ['proposals:export', 'proposals:view']);
    const { id } = request.params as { id: string };
    const { download } = request.query as { download?: string };
    const { proposal, buffer } = await generateProposalPdfForId(prisma, id);

    const disposition = download === '1' ? 'attachment' : 'inline';
    reply.header('Content-Type', 'application/pdf');
    reply.header(
      'Content-Disposition',
      `${disposition}; filename="${proposal.code}-v${proposal.version}.pdf"`,
    );
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Cache-Control', 'private, max-age=60');
    return reply.send(buffer);
  });

  app.post('/api/v1/proposals/:id/archive-pdf', async (request, reply) => {
    const auth = requirePermission(request, 'proposals:edit');
    const { id } = request.params as { id: string };
    const attachment = await archiveProposalPdfAttachment(prisma, dataPaths, id, {
      userId: auth.userId,
      name: auth.name,
      email: auth.email,
      ipAddress: request.ip,
    });
    return reply.status(201).send(attachment);
  });
}
