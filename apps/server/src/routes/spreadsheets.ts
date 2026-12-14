import type { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  AppError,
  ErrorCode,
  MENU_CATEGORIES,
  STORAGE_LOCATIONS,
  SUPPLY_GROUPS,
  calculateGrossFromNet,
  calculateRecipeTotals,
  clientPayloadSchema,
  importClientsBatchSchema,
  importRecipesBatchSchema,
  importSuppliersBatchSchema,
  importSuppliesBatchSchema,
  onlyDigits,
  recipePayloadSchema,
  supplierPayloadSchema,
  supplyItemPayloadSchema,
  type MenuCategory,
  type StorageLocation,
  type SupplyGroup,
} from '@zinc/shared';
import { requireAnyPermission, requirePermission } from '../auth/session.js';
import { recordAudit } from '../services/audit.js';
import { nextDocumentCode } from '../services/culinary-recalc.js';
import {
  buildTemplateSpreadsheet,
  normalizePersonTypeInput,
  parseBirthDateNormalized,
  parseBrlToCents,
  parseDecimalInput,
  parseSpreadsheetBuffer,
  type ImportKind,
} from '../services/spreadsheets.js';
import {
  PAYMENT_METHODS,
  getSaoPauloDateKey,
  importOpeningBalancesBatchSchema,
  type PaymentMethod,
} from '@zinc/shared';
import { createFinanceEntryTx } from '../services/finance.js';

const parseRequestSchema = z.object({
  kind: z.enum(['clients', 'suppliers', 'supplies', 'recipes', 'opening_balances']),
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

function normalizeTextKey(val: string): string {
  return val
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function normalizeSupplyGroup(raw: string): SupplyGroup {
  const norm = normalizeTextKey(raw);
  if ((SUPPLY_GROUPS as readonly string[]).includes(norm)) return norm as SupplyGroup;
  if (norm.includes('bebid')) return 'bebida';
  if (norm.includes('descart') || norm.includes('consumo')) return 'descartavel_consumo';
  if (norm.includes('higien') || norm.includes('limpez')) return 'higiene_limpeza';
  if (norm.includes('embal')) return 'embalagem';
  return 'alimento';
}

function normalizeStorageLocation(raw: string): StorageLocation {
  const norm = normalizeTextKey(raw);
  if ((STORAGE_LOCATIONS as readonly string[]).includes(norm)) return norm as StorageLocation;
  if (norm.includes('fria') || norm.includes('gelad') || norm.includes('refrig')) return 'camara_fria';
  if (norm.includes('freez') || norm.includes('congel')) return 'freezer';
  if (norm.includes('adega')) return 'adega';
  if (norm.includes('descart') || norm.includes('embal')) return 'deposito_descartaveis';
  return 'despensa_seca';
}

function normalizeMenuCategory(raw: string): MenuCategory {
  const norm = normalizeTextKey(raw);
  if ((MENU_CATEGORIES as readonly string[]).includes(norm)) return norm as MenuCategory;
  if (norm.includes('coquetel')) return 'formato_coquetel';
  if (norm.includes('brunch')) return 'formato_brunch';
  if (norm.includes('coffee')) return 'formato_coffee_break';
  if (norm.includes('entrad')) return 'entradas';
  if (norm.includes('salgad')) return 'salgados';
  if (norm.includes('acompanh')) return 'acompanhamentos';
  if (norm.includes('mass')) return 'massas';
  if (norm.includes('churras') || norm.includes('estacao')) return 'estacao_gourmet_churrasco';
  if (norm.includes('sobremes')) return 'sobremesas';
  if (norm.includes('bolo')) return 'bolos';
  if (norm.includes('doce')) return 'doces';
  if (norm.includes('alcool') && norm.includes('nao')) return 'bebidas_nao_alcoolicas';
  if (norm.includes('alcool')) return 'bebidas_alcoolicas';
  if (norm.includes('bebid')) return 'bebidas_nao_alcoolicas';
  return 'pratos_principais';
}

interface ParsedIngredientToken {
  ref: string;
  grossQty: number;
  netQty: number;
}

function parseIngredientsText(raw: string): ParsedIngredientToken[] {
  if (!raw.trim()) return [];
  return raw
    .split(/[;|]/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk) => {
      const parts = chunk.split(':').map((p) => p.trim());
      const ref = parts[0] ?? '';
      const grossQty = parseDecimalInput(parts[1], 0);
      const netQty = parts[2] !== undefined ? parseDecimalInput(parts[2], grossQty) : grossQty;
      return { ref, grossQty, netQty };
    })
    .filter((item) => item.ref.length > 0);
}

export function registerSpreadsheetRoutes(app: FastifyInstance, prisma: PrismaClient): void {
  // Download de planilha modelo (.xlsx ou .csv)
  app.get('/api/v1/import/templates/:kind', async (request, reply) => {
    requireAnyPermission(request, [
      'clients:create',
      'purchases:create',
      'clients:view',
      'purchases:view',
      'menus:create',
      'menus:view',
      'inventory:create',
      'inventory:view',
      'finance:create',
      'finance:view',
    ]);
    const { kind } = request.params as { kind: string };
    const { format } = request.query as { format?: string };

    if (
      kind !== 'clients' &&
      kind !== 'suppliers' &&
      kind !== 'supplies' &&
      kind !== 'recipes' &&
      kind !== 'opening_balances'
    ) {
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
    requireAnyPermission(request, [
      'clients:create',
      'purchases:create',
      'menus:create',
      'inventory:create',
      'finance:create',
    ]);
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

  // =========================================================================
  // IMPORTAÇÃO DE INSUMOS E INGREDIENTES
  // =========================================================================

  app.post('/api/v1/import/supplies/preview', async (request) => {
    requireAnyPermission(request, ['menus:create', 'inventory:create', 'menus:edit']);
    const body = importSuppliesBatchSchema.parse(request.body);

    const existing = await prisma.supplyItem.findMany({
      where: { companyId: 'singleton', deletedAt: null },
      select: { name: true, code: true },
    });
    const existingNames = new Set(existing.map((s) => normalizeTextKey(s.name)));
    const existingCodes = new Set(existing.map((s) => s.code.toUpperCase()).filter(Boolean));
    const batchNames = new Set<string>();

    const previewRows = body.rows.map((rawRow, idx) => {
      const rowNumber = idx + 2;
      const code = readMappedValue(rawRow, body.mapping, 'code').toUpperCase();
      const name = readMappedValue(rawRow, body.mapping, 'name');
      const conversionFactor = parseDecimalInput(
        readMappedValue(rawRow, body.mapping, 'conversionFactor'),
        1,
      );
      const yieldPercent = parseDecimalInput(
        readMappedValue(rawRow, body.mapping, 'yieldPercent'),
        100,
      );

      const candidate = {
        code,
        name,
        supplyGroup: normalizeSupplyGroup(readMappedValue(rawRow, body.mapping, 'supplyGroup')),
        categoryLabel: readMappedValue(rawRow, body.mapping, 'categoryLabel'),
        purchaseUnit: readMappedValue(rawRow, body.mapping, 'purchaseUnit') || 'kg',
        consumptionUnit: readMappedValue(rawRow, body.mapping, 'consumptionUnit') || 'g',
        conversionFactor,
        yieldPercent,
        purchaseCostCents: parseBrlToCents(readMappedValue(rawRow, body.mapping, 'purchaseCostBRL')),
        defaultShelfLifeDays: Math.max(
          0,
          Math.round(
            parseDecimalInput(readMappedValue(rawRow, body.mapping, 'defaultShelfLifeDays'), 30),
          ),
        ),
        minStockConsumption: Math.max(
          0,
          parseDecimalInput(readMappedValue(rawRow, body.mapping, 'minStockConsumption'), 0),
        ),
        storageLocation: normalizeStorageLocation(
          readMappedValue(rawRow, body.mapping, 'storageLocation'),
        ),
        supplierName: readMappedValue(rawRow, body.mapping, 'supplierName'),
        barcode: '',
        allergenInfo: readMappedValue(rawRow, body.mapping, 'allergenInfo'),
        notes: readMappedValue(rawRow, body.mapping, 'notes'),
        active: true,
      };

      const validation = supplyItemPayloadSchema.safeParse(candidate);
      if (!validation.success) {
        return {
          rowNumber,
          status: 'error' as const,
          errors: validation.error.issues.map((i) => i.message),
          data: { ...candidate, fullName: candidate.name, document: candidate.code || '-' },
        };
      }

      const normName = normalizeTextKey(candidate.name);
      const dupReasons: string[] = [];
      if (existingNames.has(normName) || batchNames.has(normName)) {
        dupReasons.push(`Insumo "${candidate.name}" já cadastrado`);
      }
      if (code && existingCodes.has(code)) {
        dupReasons.push(`Código ${code} já utilizado`);
      }
      if (normName) batchNames.add(normName);

      return {
        rowNumber,
        status: dupReasons.length > 0 ? ('duplicate' as const) : ('valid' as const),
        errors: dupReasons,
        data: { ...validation.data, fullName: validation.data.name, document: candidate.code || '-' },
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

  app.post('/api/v1/import/supplies/commit', async (request, reply) => {
    const auth = requireAnyPermission(request, ['menus:create', 'inventory:create', 'menus:edit']);
    const body = importSuppliesBatchSchema.parse(request.body);

    const existing = await prisma.supplyItem.findMany({
      where: { companyId: 'singleton', deletedAt: null },
      select: { name: true, code: true },
    });
    const existingNames = new Set(existing.map((s) => normalizeTextKey(s.name)));
    const existingCodes = new Set(existing.map((s) => s.code.toUpperCase()).filter(Boolean));

    const importedIds: string[] = [];
    const errors: Array<{ rowNumber: number; fullName: string; reason: string }> = [];
    let skippedDuplicates = 0;

    await prisma.$transaction(async (tx) => {
      for (let idx = 0; idx < body.rows.length; idx += 1) {
        const rawRow = body.rows[idx]!;
        const rowNumber = idx + 2;
        const rawCode = readMappedValue(rawRow, body.mapping, 'code').toUpperCase();
        const name = readMappedValue(rawRow, body.mapping, 'name');
        const conversionFactor = parseDecimalInput(
          readMappedValue(rawRow, body.mapping, 'conversionFactor'),
          1,
        );
        const yieldPercent = parseDecimalInput(
          readMappedValue(rawRow, body.mapping, 'yieldPercent'),
          100,
        );

        const candidate = {
          code: rawCode,
          name,
          supplyGroup: normalizeSupplyGroup(readMappedValue(rawRow, body.mapping, 'supplyGroup')),
          categoryLabel: readMappedValue(rawRow, body.mapping, 'categoryLabel'),
          purchaseUnit: readMappedValue(rawRow, body.mapping, 'purchaseUnit') || 'kg',
          consumptionUnit: readMappedValue(rawRow, body.mapping, 'consumptionUnit') || 'g',
          conversionFactor,
          yieldPercent,
          purchaseCostCents: parseBrlToCents(readMappedValue(rawRow, body.mapping, 'purchaseCostBRL')),
          defaultShelfLifeDays: Math.max(
            0,
            Math.round(
              parseDecimalInput(readMappedValue(rawRow, body.mapping, 'defaultShelfLifeDays'), 30),
            ),
          ),
          minStockConsumption: Math.max(
            0,
            parseDecimalInput(readMappedValue(rawRow, body.mapping, 'minStockConsumption'), 0),
          ),
          storageLocation: normalizeStorageLocation(
            readMappedValue(rawRow, body.mapping, 'storageLocation'),
          ),
          supplierName: readMappedValue(rawRow, body.mapping, 'supplierName'),
          barcode: '',
          allergenInfo: readMappedValue(rawRow, body.mapping, 'allergenInfo'),
          notes: readMappedValue(rawRow, body.mapping, 'notes'),
          active: true,
        };

        const parsed = supplyItemPayloadSchema.safeParse(candidate);
        if (!parsed.success) {
          errors.push({
            rowNumber,
            fullName: candidate.name || '(sem nome)',
            reason: parsed.error.issues.map((i) => i.message).join('; '),
          });
          continue;
        }

        const normName = normalizeTextKey(parsed.data.name);
        const isDup = existingNames.has(normName) || (rawCode !== '' && existingCodes.has(rawCode));
        if (isDup && body.skipDuplicates) {
          skippedDuplicates += 1;
          errors.push({
            rowNumber,
            fullName: parsed.data.name,
            reason: 'Insumo ou código já cadastrado ignorado.',
          });
          continue;
        }

        const finalCode =
          rawCode && !existingCodes.has(rawCode)
            ? rawCode
            : await nextDocumentCode(tx, 'SUPPLY', 'INS-');

        const created = await tx.supplyItem.create({
          data: {
            companyId: 'singleton',
            code: finalCode,
            name: parsed.data.name,
            supplyGroup: parsed.data.supplyGroup,
            categoryLabel: parsed.data.categoryLabel,
            purchaseUnit: parsed.data.purchaseUnit,
            consumptionUnit: parsed.data.consumptionUnit,
            conversionFactor: parsed.data.conversionFactor,
            yieldPercent: parsed.data.yieldPercent,
            purchaseCostCents: parsed.data.purchaseCostCents,
            defaultShelfLifeDays: parsed.data.defaultShelfLifeDays,
            minStockConsumption: parsed.data.minStockConsumption,
            storageLocation: parsed.data.storageLocation,
            supplierName: parsed.data.supplierName,
            barcode: '',
            allergenInfo: parsed.data.allergenInfo,
            notes: parsed.data.notes,
            active: parsed.data.active,
          },
        });

        importedIds.push(created.id);
        existingNames.add(normName);
        existingCodes.add(finalCode);
      }
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'SUPPLIES_IMPORTED',
      entityType: 'SupplyItem',
      summary: `Importação em lote de insumos: ${importedIds.length} importado(s), ${skippedDuplicates} duplicado(s) ignorado(s), ${errors.length} erro(s).`,
      ipAddress: request.ip,
    });

    return reply.status(201).send({
      importedCount: importedIds.length,
      skippedDuplicates,
      errorCount: errors.length,
      errors,
    });
  });

  // =========================================================================
  // IMPORTAÇÃO DE FICHAS TÉCNICAS (RECEITAS)
  // =========================================================================

  app.post('/api/v1/import/recipes/preview', async (request) => {
    requireAnyPermission(request, ['menus:create', 'menus:edit']);
    const body = importRecipesBatchSchema.parse(request.body);

    const [existingRecipes, supplies] = await Promise.all([
      prisma.recipe.findMany({
        where: { companyId: 'singleton', deletedAt: null },
        select: { name: true, code: true },
      }),
      prisma.supplyItem.findMany({
        where: { companyId: 'singleton', deletedAt: null },
      }),
    ]);

    const existingNames = new Set(existingRecipes.map((r) => normalizeTextKey(r.name)));
    const supplyByCode = new Map(supplies.map((s) => [s.code.toUpperCase(), s]));
    const supplyByName = new Map(supplies.map((s) => [normalizeTextKey(s.name), s]));
    const batchNames = new Set<string>();

    const previewRows = body.rows.map((rawRow, idx) => {
      const rowNumber = idx + 2;
      const name = readMappedValue(rawRow, body.mapping, 'name');
      const code = readMappedValue(rawRow, body.mapping, 'code').toUpperCase();
      const ingText = readMappedValue(rawRow, body.mapping, 'ingredientsText');
      const tokens = parseIngredientsText(ingText);

      const rowErrors: string[] = [];
      const resolvedIngredients: Array<{
        supplyItemId: string;
        grossQuantity: number;
        netQuantity: number;
        unit: string;
        notes: string;
      }> = [];

      for (const tok of tokens) {
        const sup =
          supplyByCode.get(tok.ref.toUpperCase()) ?? supplyByName.get(normalizeTextKey(tok.ref));
        if (!sup) {
          rowErrors.push(`Insumo "${tok.ref}" não encontrado no cadastro`);
          continue;
        }
        if (tok.grossQty <= 0) {
          rowErrors.push(`Quantidade inválida para "${tok.ref}"`);
          continue;
        }
        const net =
          tok.netQty > 0
            ? tok.netQty
            : Math.round(tok.grossQty * (sup.yieldPercent / 100) * 1000) / 1000;
        resolvedIngredients.push({
          supplyItemId: sup.id,
          grossQuantity: tok.grossQty,
          netQuantity: Math.min(net, tok.grossQty),
          unit: sup.consumptionUnit,
          notes: '',
        });
      }

      const candidate = {
        code,
        name,
        category: normalizeMenuCategory(readMappedValue(rawRow, body.mapping, 'category')),
        serviceFormat: readMappedValue(rawRow, body.mapping, 'serviceFormat') || 'Almoço ou Jantar',
        prepSummary: readMappedValue(rawRow, body.mapping, 'prepSummary'),
        yieldPortions: parseDecimalInput(readMappedValue(rawRow, body.mapping, 'yieldPortions'), 10),
        yieldUnit: readMappedValue(rawRow, body.mapping, 'yieldUnit') || 'porções',
        adultAvgConsumption: parseDecimalInput(
          readMappedValue(rawRow, body.mapping, 'adultAvgConsumption'),
          1,
        ),
        childAvgConsumption: parseDecimalInput(
          readMappedValue(rawRow, body.mapping, 'childAvgConsumption'),
          0.5,
        ),
        cakeMass: readMappedValue(rawRow, body.mapping, 'cakeMass'),
        cakeFilling: readMappedValue(rawRow, body.mapping, 'cakeFilling'),
        notes: readMappedValue(rawRow, body.mapping, 'notes'),
        active: true,
        ingredients: resolvedIngredients,
      };

      const validation = recipePayloadSchema.safeParse(candidate);
      if (!validation.success) {
        rowErrors.push(...validation.error.issues.map((i) => i.message));
      }

      if (rowErrors.length > 0) {
        return {
          rowNumber,
          status: 'error' as const,
          errors: rowErrors,
          data: { ...candidate, fullName: candidate.name, document: candidate.code || '-' },
        };
      }

      const normName = normalizeTextKey(name);
      const dupReasons: string[] = [];
      if (existingNames.has(normName) || batchNames.has(normName)) {
        dupReasons.push(`Ficha técnica "${name}" já cadastrada`);
      }
      if (normName) batchNames.add(normName);

      return {
        rowNumber,
        status: dupReasons.length > 0 ? ('duplicate' as const) : ('valid' as const),
        errors: dupReasons,
        data: { ...candidate, fullName: candidate.name, document: candidate.code || '-' },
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

  app.post('/api/v1/import/recipes/commit', async (request, reply) => {
    const auth = requireAnyPermission(request, ['menus:create', 'menus:edit']);
    const body = importRecipesBatchSchema.parse(request.body);

    const [existingRecipes, supplies] = await Promise.all([
      prisma.recipe.findMany({
        where: { companyId: 'singleton', deletedAt: null },
        select: { name: true, code: true },
      }),
      prisma.supplyItem.findMany({
        where: { companyId: 'singleton', deletedAt: null },
      }),
    ]);

    const existingNames = new Set(existingRecipes.map((r) => normalizeTextKey(r.name)));
    const existingCodes = new Set(existingRecipes.map((r) => r.code.toUpperCase()).filter(Boolean));
    const supplyByCode = new Map(supplies.map((s) => [s.code.toUpperCase(), s]));
    const supplyByName = new Map(supplies.map((s) => [normalizeTextKey(s.name), s]));
    const supplyById = new Map(supplies.map((s) => [s.id, s]));

    const importedIds: string[] = [];
    const errors: Array<{ rowNumber: number; fullName: string; reason: string }> = [];
    let skippedDuplicates = 0;

    await prisma.$transaction(async (tx) => {
      for (let idx = 0; idx < body.rows.length; idx += 1) {
        const rawRow = body.rows[idx]!;
        const rowNumber = idx + 2;
        const name = readMappedValue(rawRow, body.mapping, 'name');
        const rawCode = readMappedValue(rawRow, body.mapping, 'code').toUpperCase();
        const ingText = readMappedValue(rawRow, body.mapping, 'ingredientsText');
        const tokens = parseIngredientsText(ingText);

        const rowErrors: string[] = [];
        const resolvedIngredients: Array<{
          supplyItemId: string;
          grossQuantity: number;
          netQuantity: number;
          unit: string;
          notes: string;
        }> = [];

        for (const tok of tokens) {
          const sup =
            supplyByCode.get(tok.ref.toUpperCase()) ?? supplyByName.get(normalizeTextKey(tok.ref));
          if (!sup) {
            rowErrors.push(`Insumo "${tok.ref}" não encontrado`);
            continue;
          }
          if (tok.grossQty <= 0) {
            rowErrors.push(`Quantidade inválida para "${tok.ref}"`);
            continue;
          }
          const net =
            tok.netQty > 0
              ? tok.netQty
              : Math.round(tok.grossQty * (sup.yieldPercent / 100) * 1000) / 1000;
          resolvedIngredients.push({
            supplyItemId: sup.id,
            grossQuantity: tok.grossQty,
            netQuantity: Math.min(net, tok.grossQty),
            unit: sup.consumptionUnit,
            notes: '',
          });
        }

        const candidate = {
          code: rawCode,
          name,
          category: normalizeMenuCategory(readMappedValue(rawRow, body.mapping, 'category')),
          serviceFormat:
            readMappedValue(rawRow, body.mapping, 'serviceFormat') || 'Almoço ou Jantar',
          prepSummary: readMappedValue(rawRow, body.mapping, 'prepSummary'),
          yieldPortions: parseDecimalInput(readMappedValue(rawRow, body.mapping, 'yieldPortions'), 10),
          yieldUnit: readMappedValue(rawRow, body.mapping, 'yieldUnit') || 'porções',
          adultAvgConsumption: parseDecimalInput(
            readMappedValue(rawRow, body.mapping, 'adultAvgConsumption'),
            1,
          ),
          childAvgConsumption: parseDecimalInput(
            readMappedValue(rawRow, body.mapping, 'childAvgConsumption'),
            0.5,
          ),
          cakeMass: readMappedValue(rawRow, body.mapping, 'cakeMass'),
          cakeFilling: readMappedValue(rawRow, body.mapping, 'cakeFilling'),
          notes: readMappedValue(rawRow, body.mapping, 'notes'),
          active: true,
          ingredients: resolvedIngredients,
        };

        const parsed = recipePayloadSchema.safeParse(candidate);
        if (!parsed.success || rowErrors.length > 0) {
          const msgs = [...rowErrors];
          if (!parsed.success) msgs.push(...parsed.error.issues.map((i) => i.message));
          errors.push({
            rowNumber,
            fullName: name || '(sem nome)',
            reason: msgs.join('; '),
          });
          continue;
        }

        const normName = normalizeTextKey(parsed.data.name);
        if (existingNames.has(normName) && body.skipDuplicates) {
          skippedDuplicates += 1;
          errors.push({
            rowNumber,
            fullName: parsed.data.name,
            reason: 'Ficha técnica já cadastrada ignorada.',
          });
          continue;
        }

        const finalCode =
          rawCode && !existingCodes.has(rawCode)
            ? rawCode
            : await nextDocumentCode(tx, 'RECIPE', 'FIC-');

        const totals = calculateRecipeTotals({
          yieldPortions: parsed.data.yieldPortions,
          adultAvgConsumption: parsed.data.adultAvgConsumption,
          childAvgConsumption: parsed.data.childAvgConsumption,
          ingredients: parsed.data.ingredients.map((ing) => {
            const sup = supplyById.get(ing.supplyItemId)!;
            return {
              grossQuantity: ing.grossQuantity,
              netQuantity: ing.netQuantity > 0 ? ing.netQuantity : calculateGrossFromNet(0, 100),
              purchaseCostCents: sup.purchaseCostCents,
              conversionFactor: sup.conversionFactor,
            };
          }),
        });

        const created = await tx.recipe.create({
          data: {
            companyId: 'singleton',
            code: finalCode,
            name: parsed.data.name,
            category: parsed.data.category,
            serviceFormat: parsed.data.serviceFormat,
            prepSummary: parsed.data.prepSummary,
            yieldPortions: parsed.data.yieldPortions,
            yieldUnit: parsed.data.yieldUnit,
            adultAvgConsumption: parsed.data.adultAvgConsumption,
            childAvgConsumption: parsed.data.childAvgConsumption,
            cakeMass: parsed.data.cakeMass,
            cakeFilling: parsed.data.cakeFilling,
            totalCostCents: totals.totalCostCents,
            costPerPortionCents: totals.costPerPortionCents,
            costPerAdultCents: totals.costPerAdultCents,
            costPerChildCents: totals.costPerChildCents,
            notes: parsed.data.notes,
            active: true,
            ingredients: {
              create: parsed.data.ingredients.map((ing, i) => ({
                supplyItemId: ing.supplyItemId,
                grossQuantity: ing.grossQuantity,
                netQuantity: ing.netQuantity,
                unit: ing.unit,
                notes: ing.notes ?? '',
                sortOrder: i,
              })),
            },
          },
        });

        importedIds.push(created.id);
        existingNames.add(normName);
        existingCodes.add(finalCode);
      }
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'RECIPES_IMPORTED',
      entityType: 'Recipe',
      summary: `Importação em lote de fichas técnicas: ${importedIds.length} importada(s), ${skippedDuplicates} duplicada(s) ignorada(s), ${errors.length} erro(s).`,
      ipAddress: request.ip,
    });

    return reply.status(201).send({
      importedCount: importedIds.length,
      skippedDuplicates,
      errorCount: errors.length,
      errors,
    });
  });

  // Pré-visualização de importação de saldos iniciais (contas a receber e pagar em aberto)
  app.post('/api/v1/import/opening_balances/preview', async (request) => {
    requirePermission(request, 'finance:create');
    const rawBody = request.body as Record<string, unknown>;
    const body = importOpeningBalancesBatchSchema.parse({
      ...rawBody,
      cutoffDate:
        typeof rawBody?.cutoffDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawBody.cutoffDate)
          ? rawBody.cutoffDate
          : getSaoPauloDateKey(),
    });

    const chartAccounts = await prisma.chartAccount.findMany({
      where: { companyId: 'singleton', deletedAt: null, active: true },
      orderBy: [{ code: 'asc' }, { name: 'asc' }],
    });

    const previewRows = body.rows.map((rawRow, idx) => {
      const rowNumber = idx + 2;
      const rawType = normalizeTextKey(readMappedValue(rawRow, body.mapping, 'entryType'));
      const entryType: 'receber' | 'pagar' = rawType.includes('pag') || rawType.includes('desp')
        ? 'pagar'
        : 'receber';
      const title = readMappedValue(rawRow, body.mapping, 'title');
      const counterpartyName = readMappedValue(rawRow, body.mapping, 'counterpartyName');
      const chartAccountName = readMappedValue(rawRow, body.mapping, 'chartAccountName');
      const dueDate = parseBirthDateNormalized(readMappedValue(rawRow, body.mapping, 'dueDate'));
      const amountCents = parseBrlToCents(readMappedValue(rawRow, body.mapping, 'amountBRL'));
      const rawMethod = normalizeTextKey(readMappedValue(rawRow, body.mapping, 'paymentMethod'));
      const paymentMethod: PaymentMethod = (PAYMENT_METHODS as readonly string[]).includes(rawMethod)
        ? (rawMethod as PaymentMethod)
        : rawMethod.includes('din')
          ? 'dinheiro'
          : rawMethod.includes('transf')
            ? 'transferencia'
            : rawMethod.includes('deb')
              ? 'cartao_debito'
              : rawMethod.includes('cred')
                ? 'cartao_credito'
                : rawMethod.includes('bol')
                  ? 'boleto'
                  : 'pix';
      const notes = readMappedValue(rawRow, body.mapping, 'notes');

      const expectedChartType = entryType === 'receber' ? 'receita' : 'despesa';
      const matchedChart =
        chartAccounts.find(
          (acc) =>
            acc.type === expectedChartType &&
            (normalizeTextKey(acc.name) === normalizeTextKey(chartAccountName) ||
              normalizeTextKey(acc.code) === normalizeTextKey(chartAccountName)),
        ) ?? chartAccounts.find((acc) => acc.type === expectedChartType);

      const rowErrors: string[] = [];
      if (!title || title.length < 2) rowErrors.push('Descrição do título obrigatória.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) rowErrors.push('Vencimento inválido (use AAAA-MM-DD ou DD/MM/AAAA).');
      if (amountCents <= 0) rowErrors.push('Valor em aberto deve ser maior que zero.');
      if (!matchedChart) rowErrors.push('Nenhuma categoria do plano de contas disponível.');

      return {
        rowNumber,
        status: rowErrors.length > 0 ? ('error' as const) : ('valid' as const),
        errors: rowErrors,
        data: {
          entryType,
          title,
          counterpartyName,
          chartAccountId: matchedChart?.id ?? '',
          chartAccountName: matchedChart?.name ?? chartAccountName,
          dueDate,
          amountCents,
          paymentMethod,
          notes,
        },
      };
    });

    return {
      total: previewRows.length,
      validCount: previewRows.filter((r) => r.status === 'valid').length,
      duplicateCount: 0,
      errorCount: previewRows.filter((r) => r.status === 'error').length,
      rows: previewRows,
    };
  });

  // Confirmação de importação de saldos iniciais (contas a receber e pagar em aberto)
  app.post('/api/v1/import/opening_balances/commit', async (request, reply) => {
    const auth = requirePermission(request, 'finance:create');
    const rawBody = request.body as Record<string, unknown>;
    const body = importOpeningBalancesBatchSchema.parse({
      ...rawBody,
      cutoffDate:
        typeof rawBody?.cutoffDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawBody.cutoffDate)
          ? rawBody.cutoffDate
          : getSaoPauloDateKey(),
    });

    const chartAccounts = await prisma.chartAccount.findMany({
      where: { companyId: 'singleton', deletedAt: null, active: true },
      orderBy: [{ code: 'asc' }, { name: 'asc' }],
    });

    const importedIds: string[] = [];
    const errors: Array<{ rowNumber: number; fullName: string; reason: string }> = [];

    await prisma.$transaction(async (tx) => {
      for (let idx = 0; idx < body.rows.length; idx += 1) {
        const rawRow = body.rows[idx]!;
        const rowNumber = idx + 2;
        const rawType = normalizeTextKey(readMappedValue(rawRow, body.mapping, 'entryType'));
        const entryType: 'receber' | 'pagar' =
          rawType.includes('pag') || rawType.includes('desp') ? 'pagar' : 'receber';
        const title = readMappedValue(rawRow, body.mapping, 'title');
        const counterpartyName = readMappedValue(rawRow, body.mapping, 'counterpartyName');
        const chartAccountName = readMappedValue(rawRow, body.mapping, 'chartAccountName');
        const dueDate = parseBirthDateNormalized(readMappedValue(rawRow, body.mapping, 'dueDate'));
        const amountCents = parseBrlToCents(readMappedValue(rawRow, body.mapping, 'amountBRL'));
        const rawMethod = normalizeTextKey(readMappedValue(rawRow, body.mapping, 'paymentMethod'));
        const paymentMethod: PaymentMethod = (PAYMENT_METHODS as readonly string[]).includes(rawMethod)
          ? (rawMethod as PaymentMethod)
          : rawMethod.includes('din')
            ? 'dinheiro'
            : rawMethod.includes('transf')
              ? 'transferencia'
              : rawMethod.includes('deb')
                ? 'cartao_debito'
                : rawMethod.includes('cred')
                  ? 'cartao_credito'
                  : rawMethod.includes('bol')
                    ? 'boleto'
                    : 'pix';
        const notes = readMappedValue(rawRow, body.mapping, 'notes');

        const expectedChartType = entryType === 'receber' ? 'receita' : 'despesa';
        const matchedChart =
          chartAccounts.find(
            (acc) =>
              acc.type === expectedChartType &&
              (normalizeTextKey(acc.name) === normalizeTextKey(chartAccountName) ||
                normalizeTextKey(acc.code) === normalizeTextKey(chartAccountName)),
          ) ?? chartAccounts.find((acc) => acc.type === expectedChartType);

        if (!title || title.length < 2 || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate) || amountCents <= 0 || !matchedChart) {
          errors.push({
            rowNumber,
            fullName: title || '(sem título)',
            reason: 'Campos obrigatórios inválidos ou categoria não localizada.',
          });
          continue;
        }

        const created = await createFinanceEntryTx(
          tx,
          {
            entryType,
            origin: 'saldo_inicial',
            title,
            description: `Importação de saldo inicial (corte ${body.cutoffDate})`,
            counterpartyType: entryType === 'receber' ? 'cliente' : 'fornecedor',
            counterpartyName,
            clientId: null,
            supplierId: null,
            employeeId: null,
            clientEventRecordId: null,
            chartAccountId: matchedChart.id,
            costCenterId: null,
            defaultPaymentMethod: paymentMethod,
            issueDate: body.cutoffDate,
            firstDueDate: dueDate,
            totalAmountCents: amountCents,
            installmentsCount: 1,
            installmentInterval: 'unico',
            finePercentBps: 200,
            dailyInterestPercentBps: 33,
            isOpeningBalance: true,
            notes,
            confirmImmediateSettlement: false,
            immediateBankAccountId: null,
          },
          {
            userId: auth.userId,
            name: auth.name,
            email: auth.email,
            ipAddress: request.ip,
          },
        );
        importedIds.push(created.id);
      }
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'OPENING_BALANCES_IMPORTED',
      entityType: 'FinanceEntry',
      summary: `Importação em lote de saldos iniciais (corte ${body.cutoffDate}): ${importedIds.length} título(s) importado(s), ${errors.length} erro(s).`,
      ipAddress: request.ip,
    });

    return reply.status(201).send({
      importedCount: importedIds.length,
      skippedDuplicates: 0,
      errorCount: errors.length,
      errors,
    });
  });
}
