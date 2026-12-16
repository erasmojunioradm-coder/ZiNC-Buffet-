import type { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import {
  ATTACHMENT_ENTITY_TYPES,
  AppError,
  ErrorCode,
  type AttachmentEntityType,
} from '@zinc/shared';
import { requireAnyPermission } from '../auth/session.js';
import type { DataPaths } from '../paths.js';
import {
  createAttachmentRecord,
  listAttachmentsForEntity,
  readAttachmentFile,
  softDeleteAttachment,
} from '../services/attachments.js';

const VIEW_PERMISSIONS = [
  'attachments:view',
  'clients:view',
  'purchases:view',
  'team:view',
  'consultants:view',
  'events:view',
  'proposals:view',
  'contracts:view',
  'production:view',
  'finance:view',
  'payments:view',
  'closing:view',
  'crm:view',
  'admin:users',
];

const CREATE_PERMISSIONS = [
  'attachments:create',
  'clients:create',
  'clients:edit',
  'purchases:create',
  'purchases:edit',
  'inventory:create',
  'inventory:edit',
  'team:create',
  'team:edit',
  'consultants:create',
  'consultants:edit',
  'events:edit',
  'proposals:edit',
  'contracts:edit',
  'production:edit',
  'finance:create',
  'payments:create',
  'payments:edit',
  'closing:create',
  'closing:edit',
  'crm:create',
  'crm:edit',
  'admin:users',
];

const DELETE_PERMISSIONS = [
  'attachments:delete',
  'clients:delete',
  'clients:edit',
  'purchases:delete',
  'purchases:edit',
  'inventory:delete',
  'inventory:edit',
  'team:delete',
  'team:edit',
  'consultants:delete',
  'events:edit',
  'events:delete',
  'proposals:edit',
  'proposals:delete',
  'contracts:edit',
  'contracts:delete',
  'production:edit',
  'finance:edit',
  'closing:edit',
  'closing:approve',
  'finance:delete',
  'payments:edit',
  'crm:edit',
  'crm:delete',
  'admin:users',
];

export function registerAttachmentRoutes(
  app: FastifyInstance,
  prisma: PrismaClient,
  dataPaths: DataPaths,
): void {
  app.get('/api/v1/attachments', async (request) => {
    requireAnyPermission(request, VIEW_PERMISSIONS);
    const query = request.query as { entityType?: string; entityId?: string };
    const entityType = query.entityType?.trim();
    const entityId = query.entityId?.trim();

    if (
      !entityType ||
      !entityId ||
      !ATTACHMENT_ENTITY_TYPES.includes(entityType as AttachmentEntityType)
    ) {
      throw new AppError(
        ErrorCode.VALIDATION_ERROR,
        'Informe entityType e entityId válidos para consultar anexos.',
        400,
      );
    }

    return listAttachmentsForEntity(prisma, entityType as AttachmentEntityType, entityId);
  });

  app.post('/api/v1/attachments', async (request, reply) => {
    const auth = requireAnyPermission(request, CREATE_PERMISSIONS);
    const created = await createAttachmentRecord(prisma, dataPaths, request.body, {
      userId: auth.userId,
      name: auth.name,
      email: auth.email,
      ipAddress: request.ip,
    });
    return reply.status(201).send(created);
  });

  app.get('/api/v1/attachments/:id/file', async (request, reply) => {
    requireAnyPermission(request, VIEW_PERMISSIONS);
    const { id } = request.params as { id: string };
    const { download } = request.query as { download?: string };
    const { record, buffer } = await readAttachmentFile(prisma, dataPaths, id);

    const safeFileName = record.fileName.replace(/["\r\n]/g, '_');
    const disposition = download === '1' ? 'attachment' : 'inline';

    reply.header('Content-Type', record.mimeType);
    reply.header('Content-Disposition', `${disposition}; filename="${safeFileName}"`);
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Content-Security-Policy', 'sandbox');
    reply.header('Cache-Control', 'private, max-age=300');
    return reply.send(buffer);
  });

  app.delete('/api/v1/attachments/:id', async (request) => {
    const auth = requireAnyPermission(request, DELETE_PERMISSIONS);
    const { id } = request.params as { id: string };
    return softDeleteAttachment(prisma, id, {
      userId: auth.userId,
      name: auth.name,
      email: auth.email,
      ipAddress: request.ip,
    });
  });
}
