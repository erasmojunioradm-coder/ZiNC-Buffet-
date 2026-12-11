import type { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import {
  AppError,
  ErrorCode,
  onlyDigits,
  supplierPayloadSchema,
} from '@zinc/shared';
import { requireAnyPermission, requirePermission } from '../auth/session.js';
import { recordAudit } from '../services/audit.js';

function safeParseJsonArray<T>(raw: string, fallback: T[]): T[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    return fallback;
  }
}

function serializeSupplier<
  T extends {
    id: string;
    companyId: string;
    personType: string;
    companyName: string;
    tradeName: string;
    document: string;
    stateRegistration: string;
    contactName: string;
    email: string;
    phone: string;
    whatsapp: string;
    zipCode: string;
    street: string;
    number: string;
    complement: string;
    neighborhood: string;
    city: string;
    state: string;
    categoriesJson: string;
    paymentTerms: string;
    rating: number;
    suppliedItemsJson: string;
    notes: string;
    active: boolean;
    createdAt: Date;
    updatedAt: Date;
  },
>(supplier: T, attachmentsCount = 0) {
  return {
    id: supplier.id,
    companyId: supplier.companyId,
    personType: supplier.personType,
    companyName: supplier.companyName,
    tradeName: supplier.tradeName,
    document: supplier.document,
    stateRegistration: supplier.stateRegistration,
    contactName: supplier.contactName,
    email: supplier.email,
    phone: supplier.phone,
    whatsapp: supplier.whatsapp,
    zipCode: supplier.zipCode,
    street: supplier.street,
    number: supplier.number,
    complement: supplier.complement,
    neighborhood: supplier.neighborhood,
    city: supplier.city,
    state: supplier.state,
    categories: safeParseJsonArray<string>(supplier.categoriesJson, []),
    paymentTerms: supplier.paymentTerms,
    rating: supplier.rating,
    suppliedItems: safeParseJsonArray<{ name: string; unit?: string; referencePriceCents?: number }>(
      supplier.suppliedItemsJson,
      [],
    ),
    notes: supplier.notes,
    active: supplier.active,
    attachmentsCount,
    createdAt: supplier.createdAt.toISOString(),
    updatedAt: supplier.updatedAt.toISOString(),
  };
}

export function registerSupplierRoutes(app: FastifyInstance, prisma: PrismaClient): void {
  app.get('/api/v1/suppliers', async (request) => {
    requireAnyPermission(request, ['purchases:view', 'inventory:view', 'menus:view']);
    const query = request.query as { search?: string; category?: string; active?: string };
    const search = query.search?.trim() ?? '';
    const digits = onlyDigits(search);

    const rows = await prisma.supplier.findMany({
      where: {
        companyId: 'singleton',
        deletedAt: null,
        ...(query.active === 'true' ? { active: true } : query.active === 'false' ? { active: false } : {}),
        ...(search
          ? {
              OR: [
                { companyName: { contains: search } },
                { tradeName: { contains: search } },
                { contactName: { contains: search } },
                { suppliedItemsJson: { contains: search } },
                ...(digits ? [{ document: { contains: digits } }] : []),
              ],
            }
          : {}),
      },
      orderBy: [{ companyName: 'asc' }],
    });

    const filtered =
      query.category && query.category !== 'all'
        ? rows.filter((s) =>
            safeParseJsonArray<string>(s.categoriesJson, []).includes(query.category!),
          )
        : rows;

    const attachmentCounts = await prisma.attachment.groupBy({
      by: ['entityId'],
      where: {
        companyId: 'singleton',
        entityType: 'Supplier',
        deletedAt: null,
        entityId: { in: filtered.map((s) => s.id) },
      },
      _count: { id: true },
    });
    const countMap = new Map(attachmentCounts.map((a) => [a.entityId, a._count.id]));

    return filtered.map((s) => serializeSupplier(s, countMap.get(s.id) ?? 0));
  });

  app.get('/api/v1/suppliers/:id', async (request) => {
    requireAnyPermission(request, ['purchases:view', 'inventory:view']);
    const { id } = request.params as { id: string };
    const supplier = await prisma.supplier.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!supplier) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Fornecedor não encontrado.', 404);
    }
    const attachmentsCount = await prisma.attachment.count({
      where: { companyId: 'singleton', entityType: 'Supplier', entityId: supplier.id, deletedAt: null },
    });
    return serializeSupplier(supplier, attachmentsCount);
  });

  app.post('/api/v1/suppliers', async (request, reply) => {
    const auth = requireAnyPermission(request, ['purchases:create', 'purchases:edit']);
    const parsed = supplierPayloadSchema.parse(request.body);
    const docDigits = onlyDigits(parsed.document);

    const created = await prisma.supplier.create({
      data: {
        companyId: 'singleton',
        personType: parsed.personType,
        companyName: parsed.companyName,
        tradeName: parsed.tradeName,
        document: docDigits,
        stateRegistration: parsed.stateRegistration,
        contactName: parsed.contactName,
        email: parsed.email,
        phone: parsed.phone,
        whatsapp: parsed.whatsapp,
        zipCode: parsed.zipCode,
        street: parsed.street,
        number: parsed.number,
        complement: parsed.complement,
        neighborhood: parsed.neighborhood,
        city: parsed.city,
        state: parsed.state,
        categoriesJson: JSON.stringify(parsed.categories),
        paymentTerms: parsed.paymentTerms,
        rating: parsed.rating,
        suppliedItemsJson: JSON.stringify(parsed.suppliedItems),
        notes: parsed.notes,
        active: parsed.active,
      },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'SUPPLIER_CREATED',
      entityType: 'Supplier',
      entityId: created.id,
      summary: `Fornecedor "${created.companyName}" cadastrado (${parsed.categories.join(', ')}).`,
      after: { id: created.id, companyName: created.companyName, categories: parsed.categories },
      ipAddress: request.ip,
    });

    return reply.status(201).send(serializeSupplier(created, 0));
  });

  app.put('/api/v1/suppliers/:id', async (request) => {
    const auth = requireAnyPermission(request, ['purchases:edit', 'purchases:create']);
    const { id } = request.params as { id: string };
    const parsed = supplierPayloadSchema.parse(request.body);
    const docDigits = onlyDigits(parsed.document);

    const existing = await prisma.supplier.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Fornecedor não encontrado.', 404);
    }

    const updated = await prisma.supplier.update({
      where: { id: existing.id },
      data: {
        personType: parsed.personType,
        companyName: parsed.companyName,
        tradeName: parsed.tradeName,
        document: docDigits,
        stateRegistration: parsed.stateRegistration,
        contactName: parsed.contactName,
        email: parsed.email,
        phone: parsed.phone,
        whatsapp: parsed.whatsapp,
        zipCode: parsed.zipCode,
        street: parsed.street,
        number: parsed.number,
        complement: parsed.complement,
        neighborhood: parsed.neighborhood,
        city: parsed.city,
        state: parsed.state,
        categoriesJson: JSON.stringify(parsed.categories),
        paymentTerms: parsed.paymentTerms,
        rating: parsed.rating,
        suppliedItemsJson: JSON.stringify(parsed.suppliedItems),
        notes: parsed.notes,
        active: parsed.active,
      },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'SUPPLIER_UPDATED',
      entityType: 'Supplier',
      entityId: updated.id,
      summary: `Fornecedor "${updated.companyName}" atualizado.`,
      before: { companyName: existing.companyName, rating: existing.rating, active: existing.active },
      after: { companyName: updated.companyName, rating: updated.rating, active: updated.active },
      ipAddress: request.ip,
    });

    return serializeSupplier(updated);
  });

  app.delete('/api/v1/suppliers/:id', async (request) => {
    const auth = requirePermission(request, 'purchases:delete');
    const { id } = request.params as { id: string };

    const existing = await prisma.supplier.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Fornecedor não encontrado.', 404);
    }

    await prisma.supplier.update({
      where: { id: existing.id },
      data: { active: false, deletedAt: new Date() },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'SUPPLIER_DELETED',
      entityType: 'Supplier',
      entityId: existing.id,
      summary: `Fornecedor "${existing.companyName}" inativado (exclusão lógica).`,
      before: { companyName: existing.companyName },
      ipAddress: request.ip,
    });

    return { ok: true };
  });
}
