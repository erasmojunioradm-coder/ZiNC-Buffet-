import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { PrismaClient } from '@prisma/client';
import {
  ALLOWED_ATTACHMENT_MIMES,
  AppError,
  ErrorCode,
  MAX_ATTACHMENT_SIZE_BYTES,
  attachmentUploadSchema,
  type AttachmentCategory,
  type AttachmentEntityType,
} from '@zinc/shared';
import type { DataPaths } from '../paths.js';
import { recordAudit } from './audit.js';

const MIME_TO_EXT: Record<(typeof ALLOWED_ATTACHMENT_MIMES)[number], string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

function sanitizeFileName(rawName: string, fallbackExt: string): string {
  const base = path.basename(rawName || 'anexo')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!base) return `anexo${fallbackExt}`;
  return base.slice(0, 140);
}

function stripBase64Prefix(raw: string): string {
  const idx = raw.indexOf('base64,');
  if (idx !== -1 && raw.slice(0, idx + 7).startsWith('data:')) {
    return raw.slice(idx + 7);
  }
  return raw;
}

function verifyMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 4) return false;
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (mimeType === 'application/pdf') {
    return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  return false;
}

export function resolveSafeAttachmentPath(attachmentsDir: string, storedRelPath: string): string {
  const baseDir = path.resolve(attachmentsDir);
  const resolved = path.resolve(baseDir, storedRelPath);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new AppError(
      ErrorCode.FORBIDDEN,
      'Caminho de anexo inválido ou fora do diretório permitido.',
      403,
    );
  }
  return resolved;
}

export interface AttachmentActor {
  userId?: string | null;
  name?: string;
  email?: string;
  ipAddress?: string;
}

export async function createAttachmentRecord(
  prisma: PrismaClient,
  dataPaths: DataPaths,
  rawPayload: unknown,
  actor: AttachmentActor,
) {
  const parsed = attachmentUploadSchema.parse(rawPayload);
  const ext = MIME_TO_EXT[parsed.mimeType];
  const cleanBase64 = stripBase64Prefix(parsed.dataBase64.trim());
  const buffer = Buffer.from(cleanBase64, 'base64');

  if (buffer.length === 0) {
    throw new AppError(ErrorCode.VALIDATION_ERROR, 'O arquivo enviado está vazio.', 400);
  }
  if (buffer.length > MAX_ATTACHMENT_SIZE_BYTES) {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      'O anexo ultrapassa o limite máximo de 5 MB.',
      400,
    );
  }
  if (!verifyMagicBytes(buffer, parsed.mimeType)) {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      'O conteúdo do arquivo não corresponde ao tipo declarado (aceitos apenas JPG, PNG, WebP e PDF).',
      400,
    );
  }

  const now = new Date();
  const ym = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const storedName = `${crypto.randomUUID()}${ext}`;
  const storedRelPath = path.join(parsed.entityType.toLowerCase(), ym, storedName);
  const absFilePath = resolveSafeAttachmentPath(dataPaths.attachmentsDir, storedRelPath);

  fs.mkdirSync(path.dirname(absFilePath), { recursive: true });
  fs.writeFileSync(absFilePath, buffer);

  const safeOriginalName = sanitizeFileName(parsed.fileName, ext);

  const created = await prisma.attachment.create({
    data: {
      companyId: 'singleton',
      entityType: parsed.entityType,
      entityId: parsed.entityId,
      category: parsed.category,
      title: parsed.title || safeOriginalName,
      fileName: safeOriginalName,
      storedRelPath,
      mimeType: parsed.mimeType,
      sizeBytes: buffer.length,
      uploadedByUserId: actor.userId ?? null,
      uploadedByName: actor.name ?? 'Sistema',
    },
  });

  await recordAudit(prisma, {
    actorUserId: actor.userId,
    actorName: actor.name,
    actorEmail: actor.email,
    action: 'ATTACHMENT_UPLOADED',
    entityType: 'Attachment',
    entityId: created.id,
    summary: `Anexo "${created.fileName}" (${created.category}) vinculado a ${created.entityType}:${created.entityId}.`,
    after: {
      id: created.id,
      entityType: created.entityType,
      entityId: created.entityId,
      category: created.category,
      fileName: created.fileName,
      sizeBytes: created.sizeBytes,
    },
    ipAddress: actor.ipAddress,
  });

  return serializeAttachment(created);
}

export async function listAttachmentsForEntity(
  prisma: PrismaClient,
  entityType: AttachmentEntityType,
  entityId: string,
) {
  const rows = await prisma.attachment.findMany({
    where: {
      companyId: 'singleton',
      entityType,
      entityId,
      deletedAt: null,
    },
    orderBy: { createdAt: 'desc' },
  });
  return rows.map(serializeAttachment);
}

export async function readAttachmentFile(
  prisma: PrismaClient,
  dataPaths: DataPaths,
  id: string,
) {
  const record = await prisma.attachment.findFirst({
    where: { id, companyId: 'singleton', deletedAt: null },
  });
  if (!record) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Anexo não encontrado.', 404);
  }
  const absPath = resolveSafeAttachmentPath(dataPaths.attachmentsDir, record.storedRelPath);
  if (!fs.existsSync(absPath)) {
    throw new AppError(
      ErrorCode.NOT_FOUND,
      'Arquivo físico do anexo não localizado na pasta de dados.',
      404,
    );
  }
  const buffer = fs.readFileSync(absPath);
  return { record, buffer };
}

export async function softDeleteAttachment(
  prisma: PrismaClient,
  id: string,
  actor: AttachmentActor,
) {
  const existing = await prisma.attachment.findFirst({
    where: { id, companyId: 'singleton', deletedAt: null },
  });
  if (!existing) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Anexo não encontrado.', 404);
  }

  await prisma.attachment.update({
    where: { id: existing.id },
    data: { deletedAt: new Date() },
  });

  await recordAudit(prisma, {
    actorUserId: actor.userId,
    actorName: actor.name,
    actorEmail: actor.email,
    action: 'ATTACHMENT_DELETED',
    entityType: 'Attachment',
    entityId: existing.id,
    summary: `Anexo "${existing.fileName}" removido logicamente de ${existing.entityType}:${existing.entityId}.`,
    before: {
      fileName: existing.fileName,
      category: existing.category,
      entityType: existing.entityType,
      entityId: existing.entityId,
    },
    ipAddress: actor.ipAddress,
  });

  return { ok: true };
}

export function serializeAttachment(row: {
  id: string;
  entityType: string;
  entityId: string;
  category: string;
  title: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedByName: string;
  createdAt: Date;
}) {
  return {
    id: row.id,
    entityType: row.entityType as AttachmentEntityType,
    entityId: row.entityId,
    category: row.category as AttachmentCategory,
    title: row.title,
    fileName: row.fileName,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    uploadedByName: row.uploadedByName,
    createdAt: row.createdAt.toISOString(),
    fileUrl: `/api/v1/attachments/${row.id}/file`,
    isImage: row.mimeType.startsWith('image/'),
    isPdf: row.mimeType === 'application/pdf',
  };
}
