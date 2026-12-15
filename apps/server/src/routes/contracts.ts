import type { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import {
  AppError,
  ErrorCode,
  contractAddendumPayloadSchema,
  contractCancelSchema,
  contractPayloadSchema,
  contractSignSchema,
  contractTemplatePayloadSchema,
} from '@zinc/shared';
import { requireAnyPermission, requirePermission } from '../auth/session.js';
import type { DataPaths } from '../paths.js';
import { recordAudit } from '../services/audit.js';
import {
  addContractAddendumTx,
  approveContractAddendumTx,
  archiveContractPdfAttachment,
  buildContractsOverview,
  cancelContractTx,
  createContractTx,
  createOrUpdateTemplateTx,
  generateContractPdfForId,
  getContractDetail,
  sendContractForSignatureTx,
  signContractTx,
  updateContractTx,
} from '../services/contracts.js';

export function registerContractRoutes(
  app: FastifyInstance,
  prisma: PrismaClient,
  dataPaths: DataPaths,
): void {
  // Visão geral, KPIs, contratos, modelos e cadastros auxiliares
  app.get('/api/v1/contracts/overview', async (request) => {
    requirePermission(request, 'contracts:view');
    const query = request.query as { status?: string; search?: string };
    return buildContractsOverview(prisma, query);
  });

  // Modelos de contrato
  app.get('/api/v1/contracts/templates', async (request) => {
    requirePermission(request, 'contracts:view');
    const items = await prisma.contractTemplate.findMany({
      where: { companyId: 'singleton', deletedAt: null },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    });
    return { items };
  });

  app.post('/api/v1/contracts/templates', async (request, reply) => {
    const auth = requirePermission(request, 'contracts:create');
    const body = contractTemplatePayloadSchema.parse(request.body);
    const created = await prisma.$transaction((tx) => createOrUpdateTemplateTx(tx, body));

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'CONTRACT_TEMPLATE_CREATED',
      entityType: 'ContractTemplate',
      entityId: created.id,
      summary: `Modelo de contrato "${created.name}" (${created.code}) criado.`,
      after: created,
      ipAddress: request.ip,
    });

    return reply.status(201).send({ item: created });
  });

  app.put('/api/v1/contracts/templates/:id', async (request) => {
    const auth = requirePermission(request, 'contracts:edit');
    const { id } = request.params as { id: string };
    const body = contractTemplatePayloadSchema.parse(request.body);
    const updated = await prisma.$transaction((tx) => createOrUpdateTemplateTx(tx, body, id));

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'CONTRACT_TEMPLATE_UPDATED',
      entityType: 'ContractTemplate',
      entityId: updated.id,
      summary: `Modelo de contrato "${updated.name}" atualizado.`,
      after: updated,
      ipAddress: request.ip,
    });

    return { item: updated };
  });

  app.delete('/api/v1/contracts/templates/:id', async (request) => {
    const auth = requirePermission(request, 'contracts:delete');
    const { id } = request.params as { id: string };
    const existing = await prisma.contractTemplate.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Modelo de contrato não encontrado.', 404);
    }
    await prisma.contractTemplate.update({
      where: { id },
      data: { deletedAt: new Date(), active: false, isDefault: false },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'CONTRACT_TEMPLATE_DELETED',
      entityType: 'ContractTemplate',
      entityId: id,
      summary: `Modelo de contrato "${existing.name}" removido logicamente.`,
      before: existing,
      ipAddress: request.ip,
    });
    return { deleted: true };
  });

  // Lista, detalhes e CRUD de contratos
  app.get('/api/v1/contracts', async (request) => {
    requirePermission(request, 'contracts:view');
    const query = request.query as { status?: string; search?: string };
    const ov = await buildContractsOverview(prisma, query);
    return { items: ov.contracts, kpis: ov.kpis };
  });

  app.get('/api/v1/contracts/:id', async (request) => {
    requirePermission(request, 'contracts:view');
    const { id } = request.params as { id: string };
    return getContractDetail(prisma, id);
  });

  app.post('/api/v1/contracts', async (request, reply) => {
    const auth = requirePermission(request, 'contracts:create');
    const body = contractPayloadSchema.parse(request.body);
    const created = await prisma.$transaction((tx) =>
      createContractTx(tx, body, {
        userId: auth.userId,
        name: auth.name,
        email: auth.email,
      }),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'CONTRACT_CREATED',
      entityType: 'EventContract',
      entityId: created.id,
      summary: `Contrato ${created.code} "${created.title}" emitido (v${created.version}).`,
      after: created,
      ipAddress: request.ip,
    });

    return reply.status(201).send({ item: created });
  });

  app.put('/api/v1/contracts/:id', async (request) => {
    const auth = requirePermission(request, 'contracts:edit');
    const { id } = request.params as { id: string };
    const body = contractPayloadSchema.parse(request.body);
    const canApprove = auth.permissions.includes('contracts:approve');

    const updated = await prisma.$transaction((tx) =>
      updateContractTx(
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
      action: 'CONTRACT_UPDATED',
      entityType: 'EventContract',
      entityId: updated.id,
      summary: `Contrato ${updated.code} atualizado para versão v${updated.version}.`,
      after: updated,
      ipAddress: request.ip,
    });

    return { item: updated };
  });

  // Enviar para assinatura
  app.post('/api/v1/contracts/:id/send', async (request) => {
    const auth = requirePermission(request, 'contracts:edit');
    const { id } = request.params as { id: string };
    const updated = await prisma.$transaction((tx) => sendContractForSignatureTx(tx, id));

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'CONTRACT_SENT_FOR_SIGNATURE',
      entityType: 'EventContract',
      entityId: updated.id,
      summary: `Contrato ${updated.code} enviado para assinatura.`,
      after: updated,
      ipAddress: request.ip,
    });

    return { item: updated };
  });

  // Registrar assinatura digital / presencial
  app.post('/api/v1/contracts/:id/sign', async (request) => {
    const auth = requirePermission(request, 'contracts:edit');
    const { id } = request.params as { id: string };
    const body = contractSignSchema.parse(request.body);

    const updated = await prisma.$transaction((tx) =>
      signContractTx(tx, id, body, {
        userId: auth.userId,
        name: auth.name,
        email: auth.email,
      }),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'CONTRACT_SIGNED',
      entityType: 'EventContract',
      entityId: updated.id,
      summary: `Contrato ${updated.code} assinado por ${updated.signedByName} (${updated.signatureMode}).`,
      after: {
        code: updated.code,
        status: updated.status,
        signedByName: updated.signedByName,
        signatureHash: updated.signatureHash,
      },
      ipAddress: request.ip,
    });

    return { item: updated };
  });

  // Aditivos contratuais
  app.post('/api/v1/contracts/:id/addendums', async (request, reply) => {
    const auth = requirePermission(request, 'contracts:edit');
    const { id } = request.params as { id: string };
    const body = contractAddendumPayloadSchema.parse(request.body);
    const canApprove = auth.permissions.includes('contracts:approve');

    const addendum = await prisma.$transaction((tx) =>
      addContractAddendumTx(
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
      action: 'CONTRACT_ADDENDUM_CREATED',
      entityType: 'ContractAddendum',
      entityId: addendum.id,
      summary: `Aditivo ${addendum.code} "${addendum.title}" (${addendum.status}) registrado no contrato.`,
      after: addendum,
      ipAddress: request.ip,
    });

    return reply.status(201).send({ item: addendum });
  });

  app.post('/api/v1/contracts/:id/addendums/:addendumId/approve', async (request) => {
    const auth = requirePermission(request, 'contracts:approve');
    const { id, addendumId } = request.params as { id: string; addendumId: string };

    const result = await prisma.$transaction((tx) =>
      approveContractAddendumTx(tx, id, addendumId, {
        userId: auth.userId,
        name: auth.name,
        email: auth.email,
      }),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'CONTRACT_ADDENDUM_APPROVED',
      entityType: 'ContractAddendum',
      entityId: result.addendum.id,
      summary: `Aditivo ${result.addendum.code} aprovado no contrato ${result.contract.code} (novo total: ${result.contract.finalAmountCents}).`,
      after: result.addendum,
      ipAddress: request.ip,
    });

    return { item: result.addendum, contract: result.contract };
  });

  // Distrato / cancelamento do contrato
  app.post('/api/v1/contracts/:id/cancel', async (request) => {
    const auth = requireAnyPermission(request, ['contracts:delete', 'contracts:approve']);
    const { id } = request.params as { id: string };
    const body = contractCancelSchema.parse(request.body);

    const updated = await prisma.$transaction((tx) =>
      cancelContractTx(tx, id, body, {
        userId: auth.userId,
        name: auth.name,
        email: auth.email,
      }),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'CONTRACT_CANCELLED',
      entityType: 'EventContract',
      entityId: updated.id,
      summary: `Distrato registrado para o contrato ${updated.code}: ${body.reason}.`,
      after: updated,
      ipAddress: request.ip,
    });

    return { item: updated };
  });

  // Exclusão lógica
  app.delete('/api/v1/contracts/:id', async (request) => {
    const auth = requirePermission(request, 'contracts:delete');
    const { id } = request.params as { id: string };
    const existing = await prisma.eventContract.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Contrato não encontrado.', 404);
    }

    await prisma.eventContract.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'CONTRACT_DELETED',
      entityType: 'EventContract',
      entityId: id,
      summary: `Contrato ${existing.code} "${existing.title}" removido logicamente.`,
      before: existing,
      ipAddress: request.ip,
    });

    return { deleted: true };
  });

  // Exportação PDF e arquivamento em Anexos
  app.get('/api/v1/contracts/:id/pdf', async (request, reply) => {
    requireAnyPermission(request, ['contracts:export', 'contracts:view']);
    const { id } = request.params as { id: string };
    const { download } = request.query as { download?: string };
    const { contract, buffer } = await generateContractPdfForId(prisma, id);

    const disposition = download === '1' ? 'attachment' : 'inline';
    reply.header('Content-Type', 'application/pdf');
    reply.header(
      'Content-Disposition',
      `${disposition}; filename="${contract.code}-v${contract.version}.pdf"`,
    );
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Cache-Control', 'private, max-age=60');
    return reply.send(buffer);
  });

  app.post('/api/v1/contracts/:id/archive-pdf', async (request, reply) => {
    const auth = requirePermission(request, 'contracts:edit');
    const { id } = request.params as { id: string };
    const attachment = await archiveContractPdfAttachment(prisma, dataPaths, id, {
      userId: auth.userId,
      name: auth.name,
      email: auth.email,
      ipAddress: request.ip,
    });
    return reply.status(201).send(attachment);
  });
}
