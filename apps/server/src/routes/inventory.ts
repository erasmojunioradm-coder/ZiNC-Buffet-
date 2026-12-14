import type { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import {
  AppError,
  ErrorCode,
  assetMovementPayloadSchema,
  eventRequisitionCreateSchema,
  eventRequisitionReturnSchema,
  inventoryApproveSchema,
  inventoryCountRowSubmitSchema,
  inventorySessionCreateSchema,
  nfeXmlParseSchema,
  operationalAssetPayloadSchema,
  purchaseOrderCreateSchema,
  purchaseOrderReceiveSchema,
  stockMovementActionSchema,
  supplyLotEntrySchema,
} from '@zinc/shared';
import { requirePermission } from '../auth/session.js';
import { recordAudit } from '../services/audit.js';
import {
  approveInventorySessionTx,
  buildAccountantAssetExport,
  buildGroupedShoppingList,
  buildInventoryOverview,
  buildInventoryReports,
  calculateMenuSupplyNeeds,
  cancelEventRequisitionTx,
  createEventRequisitionTx,
  createInventorySessionTx,
  createOperationalAssetTx,
  createPurchaseOrderTx,
  executeStockMovementTx,
  receivePurchaseOrderTx,
  recordAssetMovementTx,
  registerSupplyLotEntryTx,
  reserveEventRequisitionTx,
  returnEventRequisitionTx,
  submitInventoryCountTx,
  withdrawEventRequisitionTx,
} from '../services/inventory.js';
import { parseNfeXml } from '../services/nfe-xml.js';

function normalizeLookupName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function registerInventoryRoutes(app: FastifyInstance, prisma: PrismaClient): void {
  // -------------------------------------------------------------------------
  // Visão geral, lotes e movimentações de insumos
  // -------------------------------------------------------------------------
  app.get('/api/v1/inventory/overview', async (request) => {
    requirePermission(request, 'inventory:view');
    const query = request.query as { referenceDate?: string };
    return buildInventoryOverview(prisma, query.referenceDate);
  });

  app.get('/api/v1/inventory/lots', async (request) => {
    requirePermission(request, 'inventory:view');
    const query = request.query as { supplyItemId?: string; storageLocation?: string; includeEmpty?: string };
    const where: Record<string, unknown> = { companyId: 'singleton' };
    if (query.supplyItemId) where.supplyItemId = query.supplyItemId;
    if (query.storageLocation) where.storageLocation = query.storageLocation;
    if (query.includeEmpty !== 'true') {
      where.remainingQtyConsumption = { gt: 0 };
    }
    const items = await prisma.supplyLot.findMany({
      where,
      orderBy: [{ expiryDate: 'asc' }, { createdAt: 'asc' }],
      include: {
        supplyItem: {
          select: { id: true, code: true, name: true, consumptionUnit: true, purchaseUnit: true, conversionFactor: true },
        },
      },
    });
    return { items };
  });

  app.post('/api/v1/inventory/lots/entry', async (request, reply) => {
    const auth = requirePermission(request, 'inventory:create');
    const body = supplyLotEntrySchema.parse(request.body);

    const result = await prisma.$transaction((tx) =>
      registerSupplyLotEntryTx(tx, body, {
        userId: auth.userId,
        name: auth.name,
        email: auth.email,
      }),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: body.isInitialBalance ? 'STOCK_INITIAL_BALANCE_ENTRY' : 'STOCK_LOT_ENTRY',
      entityType: 'SupplyLot',
      entityId: result.lot.id,
      summary: `${body.isInitialBalance ? 'Saldo inicial' : 'Entrada'} de ${result.supply.name}: ${result.lot.initialQtyConsumption} ${result.supply.consumptionUnit} (Lote ${result.lot.lotNumber}).`,
      after: result.lot,
      ipAddress: request.ip,
    });

    return reply.status(201).send({ lot: result.lot, movement: result.movement });
  });

  app.get('/api/v1/inventory/movements', async (request) => {
    requirePermission(request, 'inventory:view');
    const query = request.query as { supplyItemId?: string; movementType?: string; limit?: string };
    const take = Math.min(500, Math.max(20, Number(query.limit ?? 150) || 150));
    const where: Record<string, unknown> = { companyId: 'singleton' };
    if (query.supplyItemId) where.supplyItemId = query.supplyItemId;
    if (query.movementType) where.movementType = query.movementType;

    const items = await prisma.stockMovement.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }],
      take,
      include: {
        supplyItem: { select: { code: true, name: true, consumptionUnit: true } },
        lot: { select: { lotNumber: true, expiryDate: true } },
      },
    });
    return { items };
  });

  app.post('/api/v1/inventory/movements', async (request, reply) => {
    const auth = requirePermission(request, 'inventory:create');
    const body = stockMovementActionSchema.parse(request.body);

    const result = await prisma.$transaction((tx) =>
      executeStockMovementTx(tx, body, {
        userId: auth.userId,
        name: auth.name,
        email: auth.email,
      }),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: `STOCK_MOVEMENT_${body.movementType.toUpperCase()}`,
      entityType: 'StockMovement',
      entityId: result.movements[0]?.id ?? '',
      summary: `Movimentação (${body.movementType}) de ${body.quantityConsumption} unidades: ${body.reason}`,
      after: result.movements,
      ipAddress: request.ip,
    });

    return reply.status(201).send(result);
  });

  app.get('/api/v1/inventory/price-history', async (request) => {
    requirePermission(request, 'inventory:view');
    const query = request.query as { supplyItemId?: string };
    const where: Record<string, unknown> = { companyId: 'singleton' };
    if (query.supplyItemId) where.supplyItemId = query.supplyItemId;

    const items = await prisma.supplyPriceHistory.findMany({
      where,
      orderBy: [{ recordedDate: 'desc' }, { createdAt: 'desc' }],
      take: 200,
      include: { supplyItem: { select: { code: true, name: true, purchaseUnit: true } } },
    });
    return { items };
  });

  // -------------------------------------------------------------------------
  // Utensílios, equipamentos e patrimônio operacional
  // -------------------------------------------------------------------------
  app.get('/api/v1/inventory/assets', async (request) => {
    requirePermission(request, 'inventory:view');
    const [assets, movements] = await Promise.all([
      prisma.operationalAsset.findMany({
        where: { companyId: 'singleton', deletedAt: null },
        orderBy: [{ category: 'asc' }, { name: 'asc' }],
      }),
      prisma.assetMovement.findMany({
        where: { companyId: 'singleton' },
        orderBy: [{ createdAt: 'desc' }],
        take: 100,
        include: { asset: { select: { code: true, name: true } } },
      }),
    ]);

    return { items: assets, movements };
  });

  app.get('/api/v1/inventory/assets/accountant-export', async (request) => {
    requirePermission(request, 'inventory:export');
    const query = request.query as { referenceDate?: string };
    const items = await buildAccountantAssetExport(prisma, query.referenceDate);
    return { items };
  });

  app.post('/api/v1/inventory/assets', async (request, reply) => {
    const auth = requirePermission(request, 'inventory:create');
    const body = operationalAssetPayloadSchema.parse(request.body);

    const created = await prisma.$transaction((tx) =>
      createOperationalAssetTx(tx, body, {
        userId: auth.userId,
        name: auth.name,
        email: auth.email,
      }),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'ASSET_CREATED',
      entityType: 'OperationalAsset',
      entityId: created.id,
      summary: `Patrimônio/utensílio "${created.name}" (${created.code}) cadastrado.`,
      after: created,
      ipAddress: request.ip,
    });

    return reply.status(201).send({ item: created });
  });

  app.put('/api/v1/inventory/assets/:id', async (request) => {
    const auth = requirePermission(request, 'inventory:edit');
    const { id } = request.params as { id: string };
    const body = operationalAssetPayloadSchema.parse(request.body);

    const existing = await prisma.operationalAsset.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Utensílio ou equipamento não encontrado.', 404);
    }

    const updated = await prisma.operationalAsset.update({
      where: { id },
      data: {
        name: body.name,
        category: body.category,
        controlMode: body.controlMode,
        serialNumber: body.serialNumber,
        barcodeOrQr: body.barcodeOrQr || existing.barcodeOrQr,
        quantity: body.controlMode === 'individual' ? 1 : body.quantity,
        location: body.location,
        condition: body.condition,
        responsibleName: body.responsibleName,
        acquisitionDate: body.acquisitionDate,
        acquisitionCostCents: body.acquisitionCostCents,
        isPatrimonial: body.isPatrimonial,
        annualDepreciationRateBps: body.annualDepreciationRateBps,
        residualValueCents: body.residualValueCents,
        usefulLifeMonths: body.usefulLifeMonths,
        notes: body.notes,
        active: body.active,
      },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'ASSET_UPDATED',
      entityType: 'OperationalAsset',
      entityId: id,
      summary: `Patrimônio/utensílio "${updated.name}" (${updated.code}) atualizado.`,
      before: existing,
      after: updated,
      ipAddress: request.ip,
    });

    return { item: updated };
  });

  app.delete('/api/v1/inventory/assets/:id', async (request) => {
    const auth = requirePermission(request, 'inventory:delete');
    const { id } = request.params as { id: string };
    const existing = await prisma.operationalAsset.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Utensílio ou equipamento não encontrado.', 404);
    }
    await prisma.operationalAsset.update({
      where: { id },
      data: { deletedAt: new Date(), active: false },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'ASSET_DELETED',
      entityType: 'OperationalAsset',
      entityId: id,
      summary: `Patrimônio/utensílio "${existing.name}" (${existing.code}) removido.`,
      before: existing,
      ipAddress: request.ip,
    });

    return { deleted: true };
  });

  app.post('/api/v1/inventory/assets/:id/movements', async (request, reply) => {
    const auth = requirePermission(request, 'inventory:edit');
    const { id } = request.params as { id: string };
    const body = assetMovementPayloadSchema.parse(request.body);

    const result = await prisma.$transaction((tx) =>
      recordAssetMovementTx(tx, id, body, {
        userId: auth.userId,
        name: auth.name,
        email: auth.email,
      }),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'ASSET_MOVEMENT_RECORDED',
      entityType: 'OperationalAsset',
      entityId: id,
      summary: `Movimentação (${body.movementType}) no item "${result.asset.name}": ${body.reason}`,
      after: result.movement,
      ipAddress: request.ip,
    });

    return reply.status(201).send(result);
  });

  // -------------------------------------------------------------------------
  // Inventário físico (Insumos e Patrimônio)
  // -------------------------------------------------------------------------
  app.get('/api/v1/inventory/sessions', async (request) => {
    requirePermission(request, 'inventory:view');
    const sessions = await prisma.inventorySession.findMany({
      where: { companyId: 'singleton' },
      orderBy: [{ createdAt: 'desc' }],
      include: { counts: { orderBy: [{ itemName: 'asc' }, { lotNumber: 'asc' }] } },
    });
    return { items: sessions };
  });

  app.get('/api/v1/inventory/sessions/:id', async (request) => {
    requirePermission(request, 'inventory:view');
    const { id } = request.params as { id: string };
    const session = await prisma.inventorySession.findFirst({
      where: { id, companyId: 'singleton' },
      include: { counts: { orderBy: [{ itemName: 'asc' }, { lotNumber: 'asc' }] } },
    });
    if (!session) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Sessão de inventário não encontrada.', 404);
    }
    return { item: session };
  });

  app.post('/api/v1/inventory/sessions', async (request, reply) => {
    const auth = requirePermission(request, 'inventory:create');
    const body = inventorySessionCreateSchema.parse(request.body);

    const session = await prisma.$transaction((tx) =>
      createInventorySessionTx(tx, body, {
        userId: auth.userId,
        name: auth.name,
        email: auth.email,
      }),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'INVENTORY_SESSION_CREATED',
      entityType: 'InventorySession',
      entityId: session.id,
      summary: `Sessão de inventário ${session.code} (${session.scope} · ${session.title}) iniciada com ${session.counts.length} itens.`,
      after: { id: session.id, code: session.code, scope: session.scope, countRows: session.counts.length },
      ipAddress: request.ip,
    });

    return reply.status(201).send({ item: session });
  });

  app.post('/api/v1/inventory/sessions/:id/count', async (request) => {
    const auth = requirePermission(request, 'inventory:edit');
    const { id } = request.params as { id: string };
    const body = inventoryCountRowSubmitSchema.parse(request.body);

    const updatedRow = await prisma.$transaction((tx) =>
      submitInventoryCountTx(tx, id, body, {
        userId: auth.userId,
        name: auth.name,
        email: auth.email,
      }),
    );

    return { countRow: updatedRow };
  });

  app.post('/api/v1/inventory/sessions/:id/approve', async (request) => {
    const auth = requirePermission(request, 'inventory:approve');
    const { id } = request.params as { id: string };
    const body = inventoryApproveSchema.parse(request.body);

    const updated = await prisma.$transaction((tx) =>
      approveInventorySessionTx(tx, id, body.decision, body.notes, {
        userId: auth.userId,
        name: auth.name,
        email: auth.email,
      }),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: body.decision === 'aprovar' ? 'INVENTORY_SESSION_APPROVED' : 'INVENTORY_SESSION_REJECTED',
      entityType: 'InventorySession',
      entityId: updated.id,
      summary: `Inventário ${updated.code} ${body.decision === 'aprovar' ? 'aprovado com ajustes auditáveis' : 'rejeitado'}.`,
      after: { id: updated.id, status: updated.status, decision: body.decision, notes: body.notes },
      ipAddress: request.ip,
    });

    return { item: updated };
  });

  // -------------------------------------------------------------------------
  // Requisições e reservas por evento + Lista de compras agrupada
  // -------------------------------------------------------------------------
  app.get('/api/v1/inventory/requisitions', async (request) => {
    requirePermission(request, 'inventory:view');
    const items = await prisma.eventStockRequisition.findMany({
      where: { companyId: 'singleton' },
      orderBy: [{ eventDate: 'asc' }, { createdAt: 'desc' }],
      include: {
        items: {
          include: {
            supplyItem: { select: { id: true, code: true, name: true, consumptionUnit: true } },
          },
        },
      },
    });
    return { items };
  });

  app.get('/api/v1/inventory/requisitions/calculate-from-menu', async (request) => {
    requirePermission(request, 'inventory:view');
    const query = request.query as {
      recipeId?: string;
      packageId?: string;
      adultsCount?: string;
      childrenCount?: string;
    };
    const items = await calculateMenuSupplyNeeds(prisma, {
      recipeId: query.recipeId || null,
      packageId: query.packageId || null,
      adultsCount: Math.max(0, Number(query.adultsCount ?? 100) || 0),
      childrenCount: Math.max(0, Number(query.childrenCount ?? 0) || 0),
    });
    return { items };
  });

  app.post('/api/v1/inventory/requisitions', async (request, reply) => {
    const auth = requirePermission(request, 'inventory:create');
    const body = eventRequisitionCreateSchema.parse(request.body);

    const created = await prisma.$transaction((tx) =>
      createEventRequisitionTx(tx, body, {
        userId: auth.userId,
        name: auth.name,
        email: auth.email,
      }),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'EVENT_REQUISITION_CREATED',
      entityType: 'EventStockRequisition',
      entityId: created.id,
      summary: `Requisição ${created.code} para "${created.eventTitle}" (${created.eventDate}) criada (${created.status}).`,
      after: created,
      ipAddress: request.ip,
    });

    return reply.status(201).send({ item: created });
  });

  app.post('/api/v1/inventory/requisitions/:id/reserve', async (request) => {
    const auth = requirePermission(request, 'inventory:edit');
    const { id } = request.params as { id: string };

    const updated = await prisma.$transaction((tx) =>
      reserveEventRequisitionTx(tx, id, {
        userId: auth.userId,
        name: auth.name,
        email: auth.email,
      }),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'EVENT_REQUISITION_RESERVED',
      entityType: 'EventStockRequisition',
      entityId: updated.id,
      summary: `Estoque reservado para a requisição ${updated.code} (${updated.eventTitle}).`,
      ipAddress: request.ip,
    });

    return { item: updated };
  });

  app.post('/api/v1/inventory/requisitions/:id/withdraw', async (request) => {
    const auth = requirePermission(request, 'inventory:edit');
    const { id } = request.params as { id: string };

    const updated = await prisma.$transaction((tx) =>
      withdrawEventRequisitionTx(tx, id, {
        userId: auth.userId,
        name: auth.name,
        email: auth.email,
      }),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'EVENT_REQUISITION_WITHDRAWN',
      entityType: 'EventStockRequisition',
      entityId: updated.id,
      summary: `Baixa para produção executada (FEFO) na requisição ${updated.code} (${updated.eventTitle}).`,
      ipAddress: request.ip,
    });

    return { item: updated };
  });

  app.post('/api/v1/inventory/requisitions/:id/return', async (request) => {
    const auth = requirePermission(request, 'inventory:edit');
    const { id } = request.params as { id: string };
    const body = eventRequisitionReturnSchema.parse(request.body);

    const updated = await prisma.$transaction((tx) =>
      returnEventRequisitionTx(tx, id, body, {
        userId: auth.userId,
        name: auth.name,
        email: auth.email,
      }),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'EVENT_REQUISITION_RETURNED',
      entityType: 'EventStockRequisition',
      entityId: updated.id,
      summary: `Consumo real e sobras lançados na requisição ${updated.code} (${updated.eventTitle}).`,
      after: updated,
      ipAddress: request.ip,
    });

    return { item: updated };
  });

  app.post('/api/v1/inventory/requisitions/:id/cancel', async (request) => {
    const auth = requirePermission(request, 'inventory:edit');
    const { id } = request.params as { id: string };

    const updated = await prisma.$transaction((tx) =>
      cancelEventRequisitionTx(tx, id, {
        userId: auth.userId,
        name: auth.name,
        email: auth.email,
      }),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'EVENT_REQUISITION_CANCELED',
      entityType: 'EventStockRequisition',
      entityId: updated.id,
      summary: `Requisição ${updated.code} cancelada e reservas liberadas.`,
      ipAddress: request.ip,
    });

    return { item: updated };
  });

  app.get('/api/v1/inventory/grouped-shopping-list', async (request) => {
    requirePermission(request, 'purchases:view');
    const query = request.query as {
      requisitionIds?: string;
      startDate?: string;
      endDate?: string;
      includeRestockOnly?: string;
    };
    const requisitionIds = query.requisitionIds
      ? query.requisitionIds
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : undefined;

    return buildGroupedShoppingList(prisma, {
      requisitionIds,
      startDate: query.startDate,
      endDate: query.endDate,
      includeRestockOnly: query.includeRestockOnly !== 'false',
    });
  });

  app.get('/api/v1/inventory/reports', async (request) => {
    requirePermission(request, 'inventory:view');
    const query = request.query as { startDate?: string; endDate?: string; referenceDate?: string };
    return buildInventoryReports(prisma, query);
  });

  // -------------------------------------------------------------------------
  // Compras, recebimento parcial/total e importação de NF-e XML
  // -------------------------------------------------------------------------
  app.get('/api/v1/purchases', async (request) => {
    requirePermission(request, 'purchases:view');
    const items = await prisma.purchaseOrder.findMany({
      where: { companyId: 'singleton', deletedAt: null },
      orderBy: [{ orderDate: 'desc' }, { createdAt: 'desc' }],
      include: {
        items: {
          include: {
            supplyItem: { select: { id: true, code: true, name: true, consumptionUnit: true } },
          },
        },
      },
    });
    return { items };
  });

  app.post('/api/v1/purchases/parse-nfe-xml', async (request) => {
    requirePermission(request, 'purchases:create');
    const body = nfeXmlParseSchema.parse(request.body);
    const parsed = parseNfeXml(body.xmlContent);

    const [suppliers, supplies] = await Promise.all([
      prisma.supplier.findMany({
        where: { companyId: 'singleton', deletedAt: null },
        select: { id: true, companyName: true, tradeName: true, document: true },
      }),
      prisma.supplyItem.findMany({
        where: { companyId: 'singleton', deletedAt: null },
        select: {
          id: true,
          code: true,
          name: true,
          barcode: true,
          purchaseUnit: true,
          conversionFactor: true,
          storageLocation: true,
        },
      }),
    ]);

    const matchedSupplier =
      suppliers.find(
        (s) => parsed.supplierCnpj && s.document.replace(/\D/g, '') === parsed.supplierCnpj,
      ) ?? null;

    const matchedItems = parsed.items.map((item) => {
      const normalizedItemName = normalizeLookupName(item.name);
      const matchedSupply =
        supplies.find((s) => item.ean && s.barcode && s.barcode.trim() === item.ean) ??
        supplies.find((s) => {
          const norm = normalizeLookupName(s.name);
          return norm === normalizedItemName || normalizedItemName.includes(norm) || norm.includes(normalizedItemName);
        }) ??
        null;

      return {
        ...item,
        matchedSupplyId: matchedSupply?.id ?? null,
        matchedSupplyName: matchedSupply?.name ?? null,
        matchedConversionFactor: matchedSupply?.conversionFactor ?? 1,
        matchedStorageLocation: matchedSupply?.storageLocation ?? 'despensa_seca',
      };
    });

    return {
      nfe: {
        ...parsed,
        matchedSupplierId: matchedSupplier?.id ?? null,
        matchedSupplierName: matchedSupplier
          ? matchedSupplier.tradeName || matchedSupplier.companyName
          : parsed.supplierName,
        items: matchedItems,
      },
    };
  });

  app.post('/api/v1/purchases', async (request, reply) => {
    const auth = requirePermission(request, 'purchases:create');
    const body = purchaseOrderCreateSchema.parse(request.body);

    const created = await prisma.$transaction((tx) =>
      createPurchaseOrderTx(tx, body, {
        userId: auth.userId,
        name: auth.name,
        email: auth.email,
      }),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'PURCHASE_ORDER_CREATED',
      entityType: 'PurchaseOrder',
      entityId: created.id,
      summary: `Pedido de compra ${created.code} para ${created.supplierName} criado (${created.items.length} itens).`,
      after: created,
      ipAddress: request.ip,
    });

    return reply.status(201).send({ item: created });
  });

  app.post('/api/v1/purchases/:id/receive', async (request) => {
    const auth = requirePermission(request, 'purchases:edit');
    const { id } = request.params as { id: string };
    const body = purchaseOrderReceiveSchema.parse(request.body);

    const updated = await prisma.$transaction((tx) =>
      receivePurchaseOrderTx(tx, id, body, {
        userId: auth.userId,
        name: auth.name,
        email: auth.email,
      }),
    );

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'PURCHASE_ORDER_RECEIVED',
      entityType: 'PurchaseOrder',
      entityId: updated.id,
      summary: `Recebimento do pedido ${updated.code} (${updated.status})${updated.financeEntryId ? ' com geração de conta a pagar' : ''}.`,
      after: updated,
      ipAddress: request.ip,
    });

    return { item: updated };
  });

  app.delete('/api/v1/purchases/:id', async (request) => {
    const auth = requirePermission(request, 'purchases:delete');
    const { id } = request.params as { id: string };
    const existing = await prisma.purchaseOrder.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Pedido de compra não encontrado.', 404);
    }
    if (existing.status === 'recebido_parcial' || existing.status === 'recebido_total') {
      throw new AppError(
        ErrorCode.CONFLICT,
        'Pedidos com recebimento já efetuado no estoque não podem ser excluídos.',
        409,
      );
    }
    await prisma.purchaseOrder.update({
      where: { id },
      data: { status: 'cancelado', deletedAt: new Date() },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'PURCHASE_ORDER_DELETED',
      entityType: 'PurchaseOrder',
      entityId: id,
      summary: `Pedido de compra ${existing.code} cancelado/removido.`,
      before: existing,
      ipAddress: request.ip,
    });

    return { deleted: true };
  });
}
