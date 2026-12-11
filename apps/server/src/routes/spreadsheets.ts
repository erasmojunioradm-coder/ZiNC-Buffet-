import type { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  AppError,
  ErrorCode,
  clientPayloadSchema,
  importClientsBatchSchema,
  importSuppliersBatchSchema,
  onlyDigits,
  supplierPayloadSchema,
} from '@zinc/shared';
import { requireAnyPermission, requirePermission } from '../auth/session.js';
import { recordAudit } from '../services/audit.js';
import {
  buildTemplateSpreadsheet,
  normalizePersonTypeInput,
  parseBirthDateNormalized,
  parseBrlToCents,
  parseSpreadsheetBuffer,
  type ImportKind,
} from '../services/spreadsheets.js';

const parseRequestSchema = z.object({
  kind: z.enum(['clients', 'suppliers']),
  fileName: z.string().trim().min(1),
  dataBase64: z.string().min(4),
});

function readMappedValue(
  row: Record<string, unknown>,
  mapping: Record<string, string>,
  fieldKey: string,
): string {
  const colName = mapping[fieldKey];
  if (!colName) return '';
  const val = row[colName];
  if (val === null || val === undefined) return '';
  return String(val).trim();
}

export function registerSpreadsheetRoutes(app: FastifyInstance, prisma: PrismaClient): void {
  // Download de planilha modelo (.xlsx ou .csv)
  app.get('/api/v1/import/templates/:kind', async (request, reply) => {
    requireAnyPermission(request, ['clients:create', 'purchases:create', 'clients:view', 'purchases:view']);
    const { kind } = request.params as { kind: string };
    const { format } = request.query as { format?: string };

    if (kind !== 'clients' && kind !== 'suppliers') {
      throw new AppError(ErrorCode.VALIDATION_ERROR, 'Tipo de modelo inválido.', 400);
    }

    const chosenFormat = format === 'csv' ? 'csv' : 'xlsx';
    const result = await buildTemplateSpreadsheet(kind as ImportKind, chosenFormat);

    reply.header('Content-Type', result.contentType);
    reply.header('Content-Disposition', `attachment; filename="${result.fileName}"`);
    reply.header('X-Content-Type-Options', 'nosniff');
    return reply.send(result.buffer);
  });

  // Leitura + detecção automática de colunas (.csv ou .xlsx)
  app.post('/api/v1/import/parse', async (request) => {
    requireAnyPermission(request, ['clients:create', 'purchases:create']);
    const parsed = parseRequestSchema.parse(request.body);
    const cleanBase64 = parsed.dataBase64.includes('base64,')
      ? parsed.dataBase64.slice(parsed.dataBase64.indexOf('base64,') + 7)
      : parsed.dataBase64;
    const buffer = Buffer.from(cleanBase64, 'base64');
    if (buffer.length === 0 || buffer.length > 6 * 1024 * 1024) {
      throw new AppError(
        ErrorCode.VALIDATION_ERROR,
        'O arquivo da planilha está vazio ou excede o limite de 6 MB.',
        400,
      );
    }
    return parseSpreadsheetBuffer(parsed.fileName, buffer, parsed.kind);
  });

  // Validação e pré-visualização de clientes antes da importação
  app.post('/api/v1/import/clients/preview', async (request) => {
    requirePermission(request, 'clients:create');
    const body = importClientsBatchSchema.parse(request.body);

    const existingClients = await prisma.client.findMany({
      where: { companyId: 'singleton', deletedAt: null },
      select: {
        id: true,
        fullName: true,
        document: true,
        phones: { select: { digits: true } },
      },
    });

    const existingDocs = new Set(existingClients.map((c) => c.document).filter(Boolean));
    const existingPhones = new Set(
      existingClients.flatMap((c) => c.phones.map((p) => p.digits)).filter(Boolean),
    );
    const batchDocs = new Set<string>();

    const previewRows = body.rows.map((rawRow, idx) => {
      const rowNumber = idx + 2;
      const rawDoc = readMappedValue(rawRow, body.mapping, 'document');
      const docDigits = onlyDigits(rawDoc);
      const personType = normalizePersonTypeInput(
        readMappedValue(rawRow, body.mapping, 'personType'),
        docDigits,
      );
      const phoneStr = readMappedValue(rawRow, body.mapping, 'phone');
      const phoneDigits = onlyDigits(phoneStr);
      const street = readMappedValue(rawRow, body.mapping, 'street');
      const zipCode = onlyDigits(readMappedValue(rawRow, body.mapping, 'zipCode'));
      const city = readMappedValue(rawRow, body.mapping, 'city');
      const state = readMappedValue(rawRow, body.mapping, 'state').toUpperCase().slice(0, 2);

      const candidate = {
        personType,
        fullName: readMappedValue(rawRow, body.mapping, 'fullName'),
        tradeName: readMappedValue(rawRow, body.mapping, 'tradeName'),
        document: rawDoc,
        rgIe: readMappedValue(rawRow, body.mapping, 'rgIe'),
        birthDate: parseBirthDateNormalized(readMappedValue(rawRow, body.mapping, 'birthDate')),
        email: readMappedValue(rawRow, body.mapping, 'email'),
        additionalEmails: [],
        phones:
          phoneDigits.length >= 8
            ? [{ label: 'Principal', number: phoneStr, isWhatsapp: true, isPrimary: true }]
            : [],
        addresses:
          street || zipCode || city
            ? [
                {
                  type: 'residencial' as const,
                  label: 'Principal',
                  zipCode,
                  street,
                  number: readMappedValue(rawRow, body.mapping, 'number'),
                  complement: '',
                  neighborhood: readMappedValue(rawRow, body.mapping, 'neighborhood'),
                  city,
                  state,
                  isPrimary: true,
                },
              ]
            : [],
        origin: readMappedValue(rawRow, body.mapping, 'origin') || 'Importação',
        tags: readMappedValue(rawRow, body.mapping, 'tags')
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        creditLimitCents: parseBrlToCents(readMappedValue(rawRow, body.mapping, 'creditLimitBRL')),
        status: 'ativo' as const,
        notes: readMappedValue(rawRow, body.mapping, 'notes'),
      };

      const validation = clientPayloadSchema.safeParse(candidate);
      if (!validation.success) {
        return {
          rowNumber,
          status: 'error' as const,
          errors: validation.error.issues.map((i) => i.message),
          data: candidate,
        };
      }

      const duplicateReasons: string[] = [];
      if (docDigits && (existingDocs.has(docDigits) || batchDocs.has(docDigits))) {
        duplicateReasons.push(`CPF/CNPJ ${docDigits} já cadastrado no ZiNC Buffet`);
      }
      if (phoneDigits && existingPhones.has(phoneDigits)) {
        duplicateReasons.push(`Telefone ${phoneStr} já cadastrado em outro cliente`);
      }

      if (docDigits) {
        batchDocs.add(docDigits);
      }

      return {
        rowNumber,
        status: duplicateReasons.length > 0 ? ('duplicate' as const) : ('valid' as const),
        errors: duplicateReasons,
        data: validation.data,
      };
    });

    return {
      total: previewRows.length,
      validCount: previewRows.filter((r) => r.status === 'valid').length,
      duplicateCount: previewRows.filter((r) => r.status === 'duplicate').length,
      errorCount: previewRows.filter((r) => r.status === 'error').length,
      rows: previewRows,
    };
  });

  // Confirmação da importação de clientes
  app.post('/api/v1/import/clients/commit', async (request, reply) => {
    const auth = requirePermission(request, 'clients:create');
    const body = importClientsBatchSchema.parse(request.body);

    const existingClients = await prisma.client.findMany({
      where: { companyId: 'singleton', deletedAt: null },
      select: {
        document: true,
        phones: { select: { digits: true } },
      },
    });
    const existingDocs = new Set(existingClients.map((c) => c.document).filter(Boolean));
    const existingPhones = new Set(
      existingClients.flatMap((c) => c.phones.map((p) => p.digits)).filter(Boolean),
    );

    const importedIds: string[] = [];
    const errors: Array<{ rowNumber: number; fullName: string; reason: string }> = [];
    let skippedDuplicates = 0;

    await prisma.$transaction(async (tx) => {
      for (let idx = 0; idx < body.rows.length; idx += 1) {
        const rawRow = body.rows[idx]!;
        const rowNumber = idx + 2;
        const rawDoc = readMappedValue(rawRow, body.mapping, 'document');
        const docDigits = onlyDigits(rawDoc);
        const personType = normalizePersonTypeInput(
          readMappedValue(rawRow, body.mapping, 'personType'),
          docDigits,
        );
        const phoneStr = readMappedValue(rawRow, body.mapping, 'phone');
        const phoneDigits = onlyDigits(phoneStr);
        const street = readMappedValue(rawRow, body.mapping, 'street');
        const zipCode = onlyDigits(readMappedValue(rawRow, body.mapping, 'zipCode'));
        const city = readMappedValue(rawRow, body.mapping, 'city');
        const state = readMappedValue(rawRow, body.mapping, 'state').toUpperCase().slice(0, 2);

        const candidate = {
          personType,
          fullName: readMappedValue(rawRow, body.mapping, 'fullName'),
          tradeName: readMappedValue(rawRow, body.mapping, 'tradeName'),
          document: rawDoc,
          rgIe: readMappedValue(rawRow, body.mapping, 'rgIe'),
          birthDate: parseBirthDateNormalized(readMappedValue(rawRow, body.mapping, 'birthDate')),
          email: readMappedValue(rawRow, body.mapping, 'email'),
          additionalEmails: [],
          phones:
            phoneDigits.length >= 8
              ? [{ label: 'Principal', number: phoneStr, isWhatsapp: true, isPrimary: true }]
              : [],
          addresses:
            street || zipCode || city
              ? [
                  {
                    type: 'residencial' as const,
                    label: 'Principal',
                    zipCode,
                    street,
                    number: readMappedValue(rawRow, body.mapping, 'number'),
                    complement: '',
                    neighborhood: readMappedValue(rawRow, body.mapping, 'neighborhood'),
                    city,
                    state,
                    isPrimary: true,
                  },
                ]
              : [],
          origin: readMappedValue(rawRow, body.mapping, 'origin') || 'Importação',
          tags: readMappedValue(rawRow, body.mapping, 'tags')
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
          creditLimitCents: parseBrlToCents(readMappedValue(rawRow, body.mapping, 'creditLimitBRL')),
          status: 'ativo' as const,
          notes: readMappedValue(rawRow, body.mapping, 'notes'),
        };

        const parsed = clientPayloadSchema.safeParse(candidate);
        if (!parsed.success) {
          errors.push({
            rowNumber,
            fullName: candidate.fullName || '(sem nome)',
            reason: parsed.error.issues.map((i) => i.message).join('; '),
          });
          continue;
        }

        const isDup =
          (docDigits !== '' && existingDocs.has(docDigits)) ||
          (phoneDigits !== '' && existingPhones.has(phoneDigits));
        if (isDup && body.skipDuplicates) {
          skippedDuplicates += 1;
          errors.push({
            rowNumber,
            fullName: parsed.data.fullName,
            reason: 'Duplicidade de documento ou telefone ignorada.',
          });
          continue;
        }

        const created = await tx.client.create({
          data: {
            companyId: 'singleton',
            personType: parsed.data.personType,
            fullName: parsed.data.fullName,
            tradeName: parsed.data.tradeName,
            document: docDigits,
            rgIe: parsed.data.rgIe,
            birthDate: parsed.data.birthDate,
            email: parsed.data.email,
            additionalEmailsJson: JSON.stringify(parsed.data.additionalEmails),
            origin: parsed.data.origin,
            tagsJson: JSON.stringify(parsed.data.tags),
            creditLimitCents: parsed.data.creditLimitCents,
            status: parsed.data.status,
            notes: parsed.data.notes,
            phones: {
              create: parsed.data.phones.map((p) => ({
                label: p.label,
                number: p.number,
                digits: onlyDigits(p.number),
                isWhatsapp: p.isWhatsapp,
                isPrimary: p.isPrimary,
              })),
            },
            addresses: {
              create: parsed.data.addresses.map((a) => ({
                type: a.type,
                label: a.label,
                zipCode: a.zipCode,
                street: a.street,
                number: a.number,
                complement: a.complement,
                neighborhood: a.neighborhood,
                city: a.city,
                state: a.state,
                isPrimary: a.isPrimary,
              })),
            },
          },
        });

        importedIds.push(created.id);
        if (docDigits) existingDocs.add(docDigits);
        if (phoneDigits) existingPhones.add(phoneDigits);
      }
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'CLIENTS_IMPORTED',
      entityType: 'Client',
      summary: `Importação em lote de clientes: ${importedIds.length} importado(s), ${skippedDuplicates} duplicado(s) ignorado(s), ${errors.length} aviso(s)/erro(s).`,
      after: {
        importedCount: importedIds.length,
        skippedDuplicates,
        errorCount: errors.length,
      },
      ipAddress: request.ip,
    });

    return reply.status(201).send({
      importedCount: importedIds.length,
      skippedDuplicates,
      errorCount: errors.length,
      errors,
    });
  });

  // Validação e pré-visualização de fornecedores
  app.post('/api/v1/import/suppliers/preview', async (request) => {
    requireAnyPermission(request, ['purchases:create', 'purchases:edit']);
    const body = importSuppliersBatchSchema.parse(request.body);

    const existingSuppliers = await prisma.supplier.findMany({
      where: { companyId: 'singleton', deletedAt: null },
      select: { document: true, companyName: true },
    });
    const existingDocs = new Set(existingSuppliers.map((s) => s.document).filter(Boolean));
    const batchDocs = new Set<string>();

    const previewRows = body.rows.map((rawRow, idx) => {
      const rowNumber = idx + 2;
      const rawDoc = readMappedValue(rawRow, body.mapping, 'document');
      const docDigits = onlyDigits(rawDoc);
      const personType =
        normalizePersonTypeInput(readMappedValue(rawRow, body.mapping, 'personType'), docDigits) ||
        'PJ';
      const catsRaw = readMappedValue(rawRow, body.mapping, 'categories');
      const categories = catsRaw
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);
      const ratingNum = Number.parseInt(readMappedValue(rawRow, body.mapping, 'rating'), 10);
      const suppliedRaw = readMappedValue(rawRow, body.mapping, 'suppliedItems');
      const suppliedItems = suppliedRaw
        .split(',')
        .map((name) => name.trim())
        .filter(Boolean)
        .map((name) => ({ name, unit: 'un', referencePriceCents: 0 }));

      const candidate = {
        personType,
        companyName: readMappedValue(rawRow, body.mapping, 'companyName'),
        tradeName: readMappedValue(rawRow, body.mapping, 'tradeName'),
        document: rawDoc,
        stateRegistration: '',
        contactName: readMappedValue(rawRow, body.mapping, 'contactName'),
        email: readMappedValue(rawRow, body.mapping, 'email'),
        phone: readMappedValue(rawRow, body.mapping, 'phone'),
        whatsapp: readMappedValue(rawRow, body.mapping, 'whatsapp'),
        zipCode: '',
        street: '',
        number: '',
        complement: '',
        neighborhood: '',
        city: readMappedValue(rawRow, body.mapping, 'city'),
        state: readMappedValue(rawRow, body.mapping, 'state').toUpperCase().slice(0, 2),
        categories: categories.length > 0 ? categories : ['Outros'],
        paymentTerms: readMappedValue(rawRow, body.mapping, 'paymentTerms') || 'À vista no Pix',
        rating: Number.isInteger(ratingNum) && ratingNum >= 1 && ratingNum <= 5 ? ratingNum : 5,
        suppliedItems,
        notes: readMappedValue(rawRow, body.mapping, 'notes'),
        active: true,
      };

      const validation = supplierPayloadSchema.safeParse(candidate);
      if (!validation.success) {
        return {
          rowNumber,
          status: 'error' as const,
          errors: validation.error.issues.map((i) => i.message),
          data: candidate,
        };
      }

      const dupReasons: string[] = [];
      if (docDigits && (existingDocs.has(docDigits) || batchDocs.has(docDigits))) {
        dupReasons.push(`Documento ${docDigits} já cadastrado em fornecedores`);
      }
      if (docDigits) batchDocs.add(docDigits);

      return {
        rowNumber,
        status: dupReasons.length > 0 ? ('duplicate' as const) : ('valid' as const),
        errors: dupReasons,
        data: validation.data,
      };
    });

    return {
      total: previewRows.length,
      validCount: previewRows.filter((r) => r.status === 'valid').length,
      duplicateCount: previewRows.filter((r) => r.status === 'duplicate').length,
      errorCount: previewRows.filter((r) => r.status === 'error').length,
      rows: previewRows,
    };
  });

  // Confirmação da importação de fornecedores
  app.post('/api/v1/import/suppliers/commit', async (request, reply) => {
    const auth = requireAnyPermission(request, ['purchases:create', 'purchases:edit']);
    const body = importSuppliersBatchSchema.parse(request.body);

    const existingSuppliers = await prisma.supplier.findMany({
      where: { companyId: 'singleton', deletedAt: null },
      select: { document: true },
    });
    const existingDocs = new Set(existingSuppliers.map((s) => s.document).filter(Boolean));

    const importedIds: string[] = [];
    const errors: Array<{ rowNumber: number; companyName: string; reason: string }> = [];
    let skippedDuplicates = 0;

    await prisma.$transaction(async (tx) => {
      for (let idx = 0; idx < body.rows.length; idx += 1) {
        const rawRow = body.rows[idx]!;
        const rowNumber = idx + 2;
        const rawDoc = readMappedValue(rawRow, body.mapping, 'document');
        const docDigits = onlyDigits(rawDoc);
        const personType =
          normalizePersonTypeInput(readMappedValue(rawRow, body.mapping, 'personType'), docDigits) ||
          'PJ';
        const catsRaw = readMappedValue(rawRow, body.mapping, 'categories');
        const categories = catsRaw
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean);
        const ratingNum = Number.parseInt(readMappedValue(rawRow, body.mapping, 'rating'), 10);
        const suppliedRaw = readMappedValue(rawRow, body.mapping, 'suppliedItems');
        const suppliedItems = suppliedRaw
          .split(',')
          .map((name) => name.trim())
          .filter(Boolean)
          .map((name) => ({ name, unit: 'un', referencePriceCents: 0 }));

        const candidate = {
          personType,
          companyName: readMappedValue(rawRow, body.mapping, 'companyName'),
          tradeName: readMappedValue(rawRow, body.mapping, 'tradeName'),
          document: rawDoc,
          stateRegistration: '',
          contactName: readMappedValue(rawRow, body.mapping, 'contactName'),
          email: readMappedValue(rawRow, body.mapping, 'email'),
          phone: readMappedValue(rawRow, body.mapping, 'phone'),
          whatsapp: readMappedValue(rawRow, body.mapping, 'whatsapp'),
          zipCode: '',
          street: '',
          number: '',
          complement: '',
          neighborhood: '',
          city: readMappedValue(rawRow, body.mapping, 'city'),
          state: readMappedValue(rawRow, body.mapping, 'state').toUpperCase().slice(0, 2),
          categories: categories.length > 0 ? categories : ['Outros'],
          paymentTerms: readMappedValue(rawRow, body.mapping, 'paymentTerms') || 'À vista no Pix',
          rating: Number.isInteger(ratingNum) && ratingNum >= 1 && ratingNum <= 5 ? ratingNum : 5,
          suppliedItems,
          notes: readMappedValue(rawRow, body.mapping, 'notes'),
          active: true,
        };

        const parsed = supplierPayloadSchema.safeParse(candidate);
        if (!parsed.success) {
          errors.push({
            rowNumber,
            companyName: candidate.companyName || '(sem nome)',
            reason: parsed.error.issues.map((i) => i.message).join('; '),
          });
          continue;
        }

        if (docDigits && existingDocs.has(docDigits) && body.skipDuplicates) {
          skippedDuplicates += 1;
          errors.push({
            rowNumber,
            companyName: parsed.data.companyName,
            reason: 'CNPJ/CPF já cadastrado ignorado.',
          });
          continue;
        }

        const created = await tx.supplier.create({
          data: {
            companyId: 'singleton',
            personType: parsed.data.personType,
            companyName: parsed.data.companyName,
            tradeName: parsed.data.tradeName,
            document: docDigits,
            stateRegistration: parsed.data.stateRegistration,
            contactName: parsed.data.contactName,
            email: parsed.data.email,
            phone: parsed.data.phone,
            whatsapp: parsed.data.whatsapp,
            zipCode: parsed.data.zipCode,
            street: parsed.data.street,
            number: parsed.data.number,
            complement: parsed.data.complement,
            neighborhood: parsed.data.neighborhood,
            city: parsed.data.city,
            state: parsed.data.state,
            categoriesJson: JSON.stringify(parsed.data.categories),
            paymentTerms: parsed.data.paymentTerms,
            rating: parsed.data.rating,
            suppliedItemsJson: JSON.stringify(parsed.data.suppliedItems),
            notes: parsed.data.notes,
            active: parsed.data.active,
          },
        });
        importedIds.push(created.id);
        if (docDigits) existingDocs.add(docDigits);
      }
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'SUPPLIERS_IMPORTED',
      entityType: 'Supplier',
      summary: `Importação em lote de fornecedores: ${importedIds.length} importado(s), ${skippedDuplicates} duplicado(s) ignorado(s), ${errors.length} aviso(s)/erro(s).`,
      after: {
        importedCount: importedIds.length,
        skippedDuplicates,
        errorCount: errors.length,
      },
      ipAddress: request.ip,
    });

    return reply.status(201).send({
      importedCount: importedIds.length,
      skippedDuplicates,
      errorCount: errors.length,
      errors,
    });
  });
}
