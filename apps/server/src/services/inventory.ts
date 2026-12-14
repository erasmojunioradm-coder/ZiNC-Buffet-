import type { Prisma, PrismaClient } from '@prisma/client';
import {
  AppError,
  ErrorCode,
  allocateLotsFefo,
  calculateAssetDepreciation,
  computeAbcClassification,
  computeGroupedShoppingList,
  evaluateLotExpiryStatus,
  getSaoPauloDateKey,
  type AssetMovementPayload,
  type EventRequisitionCreatePayload,
  type EventRequisitionReturnPayload,
  type GroupedShoppingDemandInput,
  type InventoryCountRowSubmitPayload,
  type InventorySessionCreatePayload,
  type OperationalAssetPayload,
  type PurchaseClassification,
  type PurchaseOrderCreatePayload,
  type PurchaseOrderReceivePayload,
  type StockMovementActionPayload,
  type SupplyLotEntryPayload,
} from '@zinc/shared';
import { recordAudit } from './audit.js';
import { nextDocumentCode, recalculateRecipesForSupplies } from './culinary-recalc.js';
import { createFinanceEntryTx, type FinanceActor } from './finance.js';

type PrismaDbClient = PrismaClient | Prisma.TransactionClient;

function roundQty(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function lotCostForConsumptionQty(
  quantityConsumption: number,
  conversionFactor: number,
  unitPurchaseCostCents: number,
): number {
  const factor = Math.max(0.0001, conversionFactor || 1);
  return Math.max(0, Math.round((quantityConsumption / factor) * unitPurchaseCostCents));
}

function defaultChartAccountKeywordForPurchase(classification: PurchaseClassification): string {
  switch (classification) {
    case 'bebida':
      return 'bebidas';
    case 'material_consumo':
      return 'descart';
    case 'equipamento_patrimonio':
      return 'manuten';
    case 'despesa_operacional':
      return 'aluguel';
    case 'insumo_alimenticio':
    default:
      return 'alimentos';
  }
}

export async function buildInventoryOverview(prisma: PrismaClient, referenceDate?: string) {
  const today = referenceDate && /^\d{4}-\d{2}-\d{2}$/.test(referenceDate)
    ? referenceDate
    : getSaoPauloDateKey();

  const [supplies, lots, movements, priceHistory, assetsCount, openRequisitionsCount, openOrdersCount] =
    await Promise.all([
      prisma.supplyItem.findMany({
        where: { companyId: 'singleton', deletedAt: null },
        orderBy: [{ supplyGroup: 'asc' }, { name: 'asc' }],
      }),
      prisma.supplyLot.findMany({
        where: { companyId: 'singleton', remainingQtyConsumption: { gt: 0 } },
        orderBy: [{ expiryDate: 'asc' }, { createdAt: 'asc' }],
      }),
      prisma.stockMovement.findMany({
        where: { companyId: 'singleton' },
        orderBy: [{ createdAt: 'desc' }],
        take: 150,
        include: {
          supplyItem: { select: { code: true, name: true, consumptionUnit: true, purchaseUnit: true } },
          lot: { select: { lotNumber: true, expiryDate: true } },
        },
      }),
      prisma.supplyPriceHistory.findMany({
        where: { companyId: 'singleton' },
        orderBy: [{ recordedDate: 'desc' }, { createdAt: 'desc' }],
        take: 100,
        include: {
          supplyItem: { select: { code: true, name: true, purchaseUnit: true } },
        },
      }),
      prisma.operationalAsset.count({
        where: { companyId: 'singleton', deletedAt: null, active: true },
      }),
      prisma.eventStockRequisition.count({
        where: { companyId: 'singleton', status: { in: ['aberta', 'reservada', 'retirada_producao'] } },
      }),
      prisma.purchaseOrder.count({
        where: { companyId: 'singleton', deletedAt: null, status: { in: ['rascunho', 'enviado', 'recebido_parcial'] } },
      }),
    ]);

  const lotsBySupply = new Map<string, typeof lots>();
  for (const lot of lots) {
    const arr = lotsBySupply.get(lot.supplyItemId) ?? [];
    arr.push(lot);
    lotsBySupply.set(lot.supplyItemId, arr);
  }

  let totalStockValueCents = 0;
  let belowMinCount = 0;
  let expiringSoonLotsCount = 0;
  let expiredLotsCount = 0;

  const alerts: Array<{
    id: string;
    severity: 'danger' | 'warning' | 'info';
    kind: 'vencido' | 'vencendo' | 'estoque_minimo' | 'sem_estoque';
    supplyItemId: string;
    supplyName: string;
    lotId?: string;
    lotNumber?: string;
    expiryDate?: string;
    message: string;
  }> = [];

  const positions = supplies.map((sup) => {
    const itemLots = lotsBySupply.get(sup.id) ?? [];
    let onHandQty = 0;
    let expiredQty = 0;
    let reservedQty = 0;
    let itemValuationCents = 0;
    let nextExpiryDate = '';

    for (const lot of itemLots) {
      const expStatus = evaluateLotExpiryStatus(lot.expiryDate, today, 15);
      reservedQty += lot.reservedQtyConsumption;
      if (expStatus === 'vencido') {
        expiredQty += lot.remainingQtyConsumption;
        expiredLotsCount += 1;
        alerts.push({
          id: `exp-${lot.id}`,
          severity: 'danger',
          kind: 'vencido',
          supplyItemId: sup.id,
          supplyName: sup.name,
          lotId: lot.id,
          lotNumber: lot.lotNumber,
          expiryDate: lot.expiryDate,
          message: `Lote ${lot.lotNumber || 'S/N'} de ${sup.name} venceu em ${lot.expiryDate} (${roundQty(lot.remainingQtyConsumption)} ${sup.consumptionUnit}).`,
        });
      } else {
        onHandQty += lot.remainingQtyConsumption;
        itemValuationCents += lotCostForConsumptionQty(
          lot.remainingQtyConsumption,
          sup.conversionFactor,
          lot.unitCostCents || sup.purchaseCostCents,
        );
        if (lot.expiryDate && (!nextExpiryDate || lot.expiryDate < nextExpiryDate)) {
          nextExpiryDate = lot.expiryDate;
        }
        if (expStatus === 'vencendo') {
          expiringSoonLotsCount += 1;
          alerts.push({
            id: `soon-${lot.id}`,
            severity: 'warning',
            kind: 'vencendo',
            supplyItemId: sup.id,
            supplyName: sup.name,
            lotId: lot.id,
            lotNumber: lot.lotNumber,
            expiryDate: lot.expiryDate,
            message: `Lote ${lot.lotNumber || 'S/N'} de ${sup.name} vence em ${lot.expiryDate} (${roundQty(lot.remainingQtyConsumption)} ${sup.consumptionUnit}).`,
          });
        }
      }
    }

    onHandQty = roundQty(onHandQty);
    expiredQty = roundQty(expiredQty);
    reservedQty = roundQty(reservedQty);
    const freeAvailableQty = roundQty(Math.max(0, onHandQty - reservedQty));
    const isBelowMin = sup.minStockConsumption > 0 && freeAvailableQty < sup.minStockConsumption;
    if (isBelowMin) {
      belowMinCount += 1;
      alerts.push({
        id: `min-${sup.id}`,
        severity: freeAvailableQty <= 0 ? 'danger' : 'warning',
        kind: freeAvailableQty <= 0 ? 'sem_estoque' : 'estoque_minimo',
        supplyItemId: sup.id,
        supplyName: sup.name,
        message: `${sup.name} está com ${freeAvailableQty} ${sup.consumptionUnit} disponíveis (mínimo: ${sup.minStockConsumption} ${sup.consumptionUnit}).`,
      });
    }
    totalStockValueCents += itemValuationCents;

    return {
      supplyItemId: sup.id,
      code: sup.code,
      name: sup.name,
      supplyGroup: sup.supplyGroup,
      categoryLabel: sup.categoryLabel,
      purchaseUnit: sup.purchaseUnit,
      consumptionUnit: sup.consumptionUnit,
      conversionFactor: sup.conversionFactor,
      purchaseCostCents: sup.purchaseCostCents,
      minStockConsumption: sup.minStockConsumption,
      storageLocation: sup.storageLocation,
      supplierName: sup.supplierName,
      barcode: sup.barcode,
      onHandQty,
      expiredQty,
      reservedQty,
      freeAvailableQty,
      valuationCents: itemValuationCents,
      nextExpiryDate,
      isBelowMin,
      lotsCount: itemLots.length,
    };
  });

  const enrichedLots = lots.map((lot) => {
    const sup = supplies.find((s) => s.id === lot.supplyItemId);
    const expiryStatus = evaluateLotExpiryStatus(lot.expiryDate, today, 15);
    return {
      id: lot.id,
      supplyItemId: lot.supplyItemId,
      supplyCode: sup?.code ?? '',
      supplyName: sup?.name ?? 'Insumo',
      consumptionUnit: sup?.consumptionUnit ?? 'un',
      purchaseUnit: sup?.purchaseUnit ?? 'un',
      conversionFactor: sup?.conversionFactor ?? 1,
      lotNumber: lot.lotNumber,
      manufactureDate: lot.manufactureDate,
      expiryDate: lot.expiryDate,
      expiryStatus,
      storageLocation: lot.storageLocation,
      conservationCondition: lot.conservationCondition,
      supplierId: lot.supplierId,
      supplierName: lot.supplierName,
      unitCostCents: lot.unitCostCents,
      initialQtyConsumption: lot.initialQtyConsumption,
      remainingQtyConsumption: lot.remainingQtyConsumption,
      reservedQtyConsumption: lot.reservedQtyConsumption,
      freeAvailableQtyConsumption: roundQty(
        Math.max(0, lot.remainingQtyConsumption - lot.reservedQtyConsumption),
      ),
      status: lot.status,
      notes: lot.notes,
      createdAt: lot.createdAt.toISOString(),
    };
  });

  return {
    referenceDate: today,
    summary: {
      totalSuppliesCount: supplies.length,
      totalStockValueCents,
      belowMinCount,
      expiringSoonLotsCount,
      expiredLotsCount,
      assetsCount,
      openRequisitionsCount,
      openOrdersCount,
    },
    positions,
    lots: enrichedLots,
    alerts: alerts.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'danger' ? -1 : 1)),
    movements: movements.map((m) => ({
      id: m.id,
      code: m.code,
      supplyItemId: m.supplyItemId,
      supplyCode: m.supplyItem.code,
      supplyName: m.supplyItem.name,
      consumptionUnit: m.supplyItem.consumptionUnit,
      lotId: m.lotId,
      lotNumber: m.lot?.lotNumber ?? '',
      expiryDate: m.lot?.expiryDate ?? '',
      movementType: m.movementType,
      storageLocation: m.storageLocation,
      targetLocation: m.targetLocation,
      quantityConsumption: m.quantityConsumption,
      unitCostCents: m.unitCostCents,
      totalCostCents: m.totalCostCents,
      reason: m.reason,
      documentRef: m.documentRef,
      supplierName: m.supplierName,
      eventRequisitionId: m.eventRequisitionId,
      eventTitle: m.eventTitle,
      inventorySessionId: m.inventorySessionId,
      purchaseOrderId: m.purchaseOrderId,
      actorName: m.actorName,
      createdAt: m.createdAt.toISOString(),
    })),
    priceHistory: priceHistory.map((p) => ({
      id: p.id,
      supplyItemId: p.supplyItemId,
      supplyCode: p.supplyItem.code,
      supplyName: p.supplyItem.name,
      purchaseUnit: p.purchaseUnit || p.supplyItem.purchaseUnit,
      supplierId: p.supplierId,
      supplierName: p.supplierName,
      purchaseOrderId: p.purchaseOrderId,
      unitPurchaseCostCents: p.unitPurchaseCostCents,
      recordedDate: p.recordedDate,
      notes: p.notes,
    })),
  };
}

export async function registerSupplyLotEntryTx(
  db: PrismaDbClient,
  payload: SupplyLotEntryPayload,
  actor: FinanceActor,
  options?: { purchaseOrderId?: string; recordedDate?: string },
) {
  const supply = await db.supplyItem.findFirst({
    where: { id: payload.supplyItemId, companyId: 'singleton', deletedAt: null },
  });
  if (!supply) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Insumo não encontrado.', 404);
  }

  const factor = Math.max(0.0001, supply.conversionFactor || 1);
  const qtyConsumption = roundQty(payload.quantityInPurchaseUnits * factor);
  const unitCostCents =
    payload.unitPurchaseCostCents > 0 ? payload.unitPurchaseCostCents : supply.purchaseCostCents;
  const totalCostCents = Math.round(payload.quantityInPurchaseUnits * unitCostCents);

  let resolvedSupplierName = payload.supplierName.trim();
  if (payload.supplierId) {
    const supplier = await db.supplier.findFirst({
      where: { id: payload.supplierId, companyId: 'singleton', deletedAt: null },
      select: { tradeName: true, companyName: true },
    });
    if (!supplier) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Fornecedor informado não encontrado.', 404);
    }
    if (!resolvedSupplierName) {
      resolvedSupplierName = supplier.tradeName || supplier.companyName;
    }
  }

  const movCode = await nextDocumentCode(db, 'STOCK_MOV', 'MOV-');
  const lotNumber =
    payload.lotNumber.trim() || `LOT-${movCode.replace('MOV-', '')}`;

  const lot = await db.supplyLot.create({
    data: {
      companyId: 'singleton',
      supplyItemId: supply.id,
      lotNumber,
      manufactureDate: payload.manufactureDate ?? '',
      expiryDate: payload.expiryDate ?? '',
      storageLocation: payload.storageLocation,
      conservationCondition: payload.conservationCondition ?? '',
      supplierId: payload.supplierId ?? null,
      supplierName: resolvedSupplierName || supply.supplierName,
      unitCostCents,
      initialQtyConsumption: qtyConsumption,
      remainingQtyConsumption: qtyConsumption,
      reservedQtyConsumption: 0,
      status: 'ativo',
      notes: payload.reason,
    },
  });

  const movement = await db.stockMovement.create({
    data: {
      companyId: 'singleton',
      code: movCode,
      supplyItemId: supply.id,
      lotId: lot.id,
      movementType: payload.isInitialBalance ? 'saldo_inicial' : 'entrada',
      storageLocation: payload.storageLocation,
      quantityConsumption: qtyConsumption,
      unitCostCents,
      totalCostCents,
      reason: payload.reason,
      documentRef: payload.documentRef ?? '',
      supplierName: resolvedSupplierName || supply.supplierName,
      purchaseOrderId: options?.purchaseOrderId ?? null,
      actorUserId: actor.userId ?? null,
      actorName: actor.name ?? '',
    },
  });

  if (!payload.isInitialBalance && unitCostCents > 0) {
    await db.supplyPriceHistory.create({
      data: {
        companyId: 'singleton',
        supplyItemId: supply.id,
        supplierId: payload.supplierId ?? null,
        supplierName: resolvedSupplierName || supply.supplierName,
        purchaseOrderId: options?.purchaseOrderId ?? null,
        unitPurchaseCostCents: unitCostCents,
        purchaseUnit: supply.purchaseUnit,
        recordedDate: options?.recordedDate || getSaoPauloDateKey(),
        notes: payload.documentRef || payload.reason,
      },
    });

    if (unitCostCents !== supply.purchaseCostCents) {
      await db.supplyItem.update({
        where: { id: supply.id },
        data: { purchaseCostCents: unitCostCents },
      });
      await recalculateRecipesForSupplies(db, [supply.id]);
    }
  }

  return { lot, movement, supply };
}

export async function executeStockMovementTx(
  db: PrismaDbClient,
  payload: StockMovementActionPayload,
  actor: FinanceActor,
) {
  const supply = await db.supplyItem.findFirst({
    where: { id: payload.supplyItemId, companyId: 'singleton', deletedAt: null },
  });
  if (!supply) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Insumo não encontrado.', 404);
  }

  if (payload.movementType === 'transferencia') {
    if (!payload.targetLocation || payload.targetLocation === payload.storageLocation) {
      throw new AppError(
        ErrorCode.VALIDATION_ERROR,
        'Selecione um local de destino diferente do local de origem.',
        400,
      );
    }
  }

  // Ajuste positivo direto com ou sem lote específico
  if (payload.movementType === 'ajuste' && payload.reason.startsWith('[+]')) {
    const movCode = await nextDocumentCode(db, 'STOCK_MOV', 'MOV-');
    let lotId = payload.lotId ?? null;
    if (lotId) {
      const lot = await db.supplyLot.findFirst({
        where: { id: lotId, supplyItemId: supply.id, companyId: 'singleton' },
      });
      if (!lot) throw new AppError(ErrorCode.NOT_FOUND, 'Lote informado não encontrado.', 404);
      await db.supplyLot.update({
        where: { id: lot.id },
        data: {
          remainingQtyConsumption: roundQty(lot.remainingQtyConsumption + payload.quantityConsumption),
          status: 'ativo',
        },
      });
    } else {
      const createdLot = await db.supplyLot.create({
        data: {
          companyId: 'singleton',
          supplyItemId: supply.id,
          lotNumber: `AJU-${movCode.replace('MOV-', '')}`,
          storageLocation: payload.storageLocation,
          unitCostCents: supply.purchaseCostCents,
          initialQtyConsumption: payload.quantityConsumption,
          remainingQtyConsumption: payload.quantityConsumption,
          status: 'ativo',
          notes: payload.reason,
        },
      });
      lotId = createdLot.id;
    }
    const mov = await db.stockMovement.create({
      data: {
        companyId: 'singleton',
        code: movCode,
        supplyItemId: supply.id,
        lotId,
        movementType: 'ajuste',
        storageLocation: payload.storageLocation,
        quantityConsumption: payload.quantityConsumption,
        unitCostCents: supply.purchaseCostCents,
        totalCostCents: lotCostForConsumptionQty(
          payload.quantityConsumption,
          supply.conversionFactor,
          supply.purchaseCostCents,
        ),
        reason: payload.reason,
        documentRef: payload.documentRef ?? '',
        actorUserId: actor.userId ?? null,
        actorName: actor.name ?? '',
      },
    });
    return { movements: [mov] };
  }

  const candidateWhere: Prisma.SupplyLotWhereInput = {
    companyId: 'singleton',
    supplyItemId: supply.id,
    remainingQtyConsumption: { gt: 0 },
  };
  if (payload.lotId) {
    candidateWhere.id = payload.lotId;
  } else if (payload.movementType === 'transferencia') {
    candidateWhere.storageLocation = payload.storageLocation;
  }

  const candidateLots = await db.supplyLot.findMany({ where: candidateWhere });
  const useAvailableOnly = payload.movementType !== 'vencimento';

  const allocation = allocateLotsFefo({
    lots: candidateLots.map((l) => ({
      id: l.id,
      lotNumber: l.lotNumber,
      expiryDate: l.expiryDate,
      storageLocation: l.storageLocation,
      remainingQtyConsumption: l.remainingQtyConsumption,
      reservedQtyConsumption: l.reservedQtyConsumption,
      unitCostCents: l.unitCostCents,
      createdAt: l.createdAt,
    })),
    quantityNeeded: payload.quantityConsumption,
    useAvailableOnly,
    preferredLotId: payload.lotId,
  });

  if (allocation.shortfallQty > 0.0001) {
    throw new AppError(
      ErrorCode.CONFLICT,
      `Estoque disponível insuficiente para "${supply.name}". Solicitado: ${payload.quantityConsumption} ${supply.consumptionUnit}; disponível livre: ${allocation.allocatedTotalQty} ${supply.consumptionUnit}.`,
      409,
    );
  }

  const createdMovements = [];
  for (const slice of allocation.slices) {
    const sourceLot = candidateLots.find((l) => l.id === slice.lotId)!;
    const newRemaining = roundQty(Math.max(0, sourceLot.remainingQtyConsumption - slice.allocatedQty));
    const newReserved = useAvailableOnly
      ? sourceLot.reservedQtyConsumption
      : Math.min(newRemaining, sourceLot.reservedQtyConsumption);
    const nextStatus =
      newRemaining <= 0.0001
        ? payload.movementType === 'vencimento'
          ? 'vencido'
          : 'esgotado'
        : sourceLot.status;

    await db.supplyLot.update({
      where: { id: sourceLot.id },
      data: {
        remainingQtyConsumption: newRemaining,
        reservedQtyConsumption: newReserved,
        status: nextStatus,
      },
    });

    if (payload.movementType === 'transferencia' && payload.targetLocation) {
      const existingDest = await db.supplyLot.findFirst({
        where: {
          companyId: 'singleton',
          supplyItemId: supply.id,
          lotNumber: sourceLot.lotNumber,
          expiryDate: sourceLot.expiryDate,
          storageLocation: payload.targetLocation,
          status: 'ativo',
        },
      });
      if (existingDest) {
        await db.supplyLot.update({
          where: { id: existingDest.id },
          data: {
            remainingQtyConsumption: roundQty(existingDest.remainingQtyConsumption + slice.allocatedQty),
          },
        });
      } else {
        await db.supplyLot.create({
          data: {
            companyId: 'singleton',
            supplyItemId: supply.id,
            lotNumber: sourceLot.lotNumber,
            manufactureDate: sourceLot.manufactureDate,
            expiryDate: sourceLot.expiryDate,
            storageLocation: payload.targetLocation,
            conservationCondition: sourceLot.conservationCondition,
            supplierId: sourceLot.supplierId,
            supplierName: sourceLot.supplierName,
            unitCostCents: sourceLot.unitCostCents,
            initialQtyConsumption: slice.allocatedQty,
            remainingQtyConsumption: slice.allocatedQty,
            status: 'ativo',
            notes: `Transferido de ${sourceLot.storageLocation}`,
          },
        });
      }
    }

    const movCode = await nextDocumentCode(db, 'STOCK_MOV', 'MOV-');
    const unitCost = slice.unitCostCents || supply.purchaseCostCents;
    const mov = await db.stockMovement.create({
      data: {
        companyId: 'singleton',
        code: movCode,
        supplyItemId: supply.id,
        lotId: sourceLot.id,
        movementType: payload.movementType,
        storageLocation: sourceLot.storageLocation,
        targetLocation: payload.movementType === 'transferencia' ? payload.targetLocation : null,
        quantityConsumption: slice.allocatedQty,
        unitCostCents: unitCost,
        totalCostCents: lotCostForConsumptionQty(slice.allocatedQty, supply.conversionFactor, unitCost),
        reason: payload.reason,
        documentRef: payload.documentRef ?? '',
        eventTitle: payload.eventTitle ?? '',
        actorUserId: actor.userId ?? null,
        actorName: actor.name ?? '',
      },
    });
    createdMovements.push(mov);
  }

  return { movements: createdMovements, allocation };
}

export async function createOperationalAssetTx(
  db: PrismaDbClient,
  payload: OperationalAssetPayload,
  actor: FinanceActor,
) {
  const code = payload.code.trim() || (await nextDocumentCode(db, 'ASSET', 'PAT-'));
  const barcodeOrQr = payload.barcodeOrQr.trim() || `ZINC-${code}`;
  const quantity = payload.controlMode === 'individual' ? 1 : payload.quantity;

  const created = await db.operationalAsset.create({
    data: {
      companyId: 'singleton',
      code,
      name: payload.name,
      category: payload.category,
      controlMode: payload.controlMode,
      serialNumber: payload.serialNumber,
      barcodeOrQr,
      quantity,
      location: payload.location,
      condition: payload.condition,
      responsibleName: payload.responsibleName,
      acquisitionDate: payload.acquisitionDate || getSaoPauloDateKey(),
      acquisitionCostCents: payload.acquisitionCostCents,
      isPatrimonial: payload.isPatrimonial,
      annualDepreciationRateBps: payload.annualDepreciationRateBps,
      residualValueCents: payload.residualValueCents,
      usefulLifeMonths: payload.usefulLifeMonths,
      notes: payload.notes,
      active: payload.active,
    },
  });

  if (quantity > 0) {
    await db.assetMovement.create({
      data: {
        companyId: 'singleton',
        assetId: created.id,
        movementType: 'aquisicao',
        toLocation: created.location,
        quantity,
        conditionAfter: created.condition,
        reason: 'Cadastro inicial do utensílio/equipamento no ZiNC Buffet.',
        responsibleName: created.responsibleName,
        actorUserId: actor.userId ?? null,
        actorName: actor.name ?? '',
      },
    });
  }

  return created;
}

export async function recordAssetMovementTx(
  db: PrismaDbClient,
  assetId: string,
  payload: AssetMovementPayload,
  actor: FinanceActor,
) {
  const asset = await db.operationalAsset.findFirst({
    where: { id: assetId, companyId: 'singleton', deletedAt: null },
  });
  if (!asset) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Equipamento ou utensílio não encontrado.', 404);
  }

  const fromLocation = asset.location;
  const toLocation = payload.toLocation ?? asset.location;
  let nextCondition = payload.conditionAfter ?? asset.condition;
  let nextQuantity = asset.quantity;

  if (payload.movementType === 'envio_manutencao') nextCondition = 'manutencao';
  else if (payload.movementType === 'retorno_manutencao' && !payload.conditionAfter) nextCondition = 'bom';
  else if (payload.movementType === 'avaria') nextCondition = 'avariado';
  else if (payload.movementType === 'perda') {
    nextQuantity = Math.max(0, asset.quantity - payload.quantity);
    if (nextQuantity === 0) nextCondition = 'baixado';
  }

  const updated = await db.operationalAsset.update({
    where: { id: asset.id },
    data: {
      location: toLocation,
      condition: nextCondition,
      quantity: nextQuantity,
      responsibleName: payload.responsibleName || asset.responsibleName,
    },
  });

  const movement = await db.assetMovement.create({
    data: {
      companyId: 'singleton',
      assetId: asset.id,
      movementType: payload.movementType,
      fromLocation,
      toLocation,
      quantity: payload.quantity,
      conditionAfter: nextCondition,
      reason: payload.reason,
      documentRef: payload.documentRef ?? '',
      eventTitle: payload.eventTitle ?? '',
      responsibleName: payload.responsibleName || asset.responsibleName,
      actorUserId: actor.userId ?? null,
      actorName: actor.name ?? '',
    },
  });

  return { asset: updated, movement };
}

export async function createInventorySessionTx(
  db: PrismaDbClient,
  payload: InventorySessionCreatePayload,
  actor: FinanceActor,
) {
  const code = await nextDocumentCode(db, 'INVENTORY', 'INV-');

  const countRows: Array<{
    supplyItemId?: string | null;
    lotId?: string | null;
    assetId?: string | null;
    itemCode: string;
    itemName: string;
    unitLabel: string;
    lotNumber: string;
    expiryDate: string;
    systemQty: number;
  }> = [];

  if (payload.scope === 'insumos') {
    const supplies = await db.supplyItem.findMany({
      where: { companyId: 'singleton', deletedAt: null, active: true },
      orderBy: [{ name: 'asc' }],
    });
    const lotsWhere: Prisma.SupplyLotWhereInput = {
      companyId: 'singleton',
      remainingQtyConsumption: { gt: 0 },
    };
    if (payload.location !== 'geral') {
      lotsWhere.storageLocation = payload.location;
    }
    const lots = await db.supplyLot.findMany({
      where: lotsWhere,
      orderBy: [{ expiryDate: 'asc' }],
    });

    const supplyById = new Map(supplies.map((s) => [s.id, s]));
    const suppliesWithLots = new Set<string>();

    for (const lot of lots) {
      const sup = supplyById.get(lot.supplyItemId);
      if (!sup) continue;
      suppliesWithLots.add(sup.id);
      countRows.push({
        supplyItemId: sup.id,
        lotId: lot.id,
        itemCode: sup.code,
        itemName: sup.name,
        unitLabel: sup.consumptionUnit,
        lotNumber: lot.lotNumber,
        expiryDate: lot.expiryDate,
        systemQty: lot.remainingQtyConsumption,
      });
    }

    // Inclui insumos sem lote ativo no local (útil para saldo inicial ou encontrar itens não lançados)
    for (const sup of supplies) {
      if (
        !suppliesWithLots.has(sup.id) &&
        (payload.isInitialBalance || payload.location === 'geral' || sup.storageLocation === payload.location)
      ) {
        countRows.push({
          supplyItemId: sup.id,
          lotId: null,
          itemCode: sup.code,
          itemName: sup.name,
          unitLabel: sup.consumptionUnit,
          lotNumber: '',
          expiryDate: '',
          systemQty: 0,
        });
      }
    }
  } else {
    const assetWhere: Prisma.OperationalAssetWhereInput = {
      companyId: 'singleton',
      deletedAt: null,
      active: true,
    };
    if (payload.location !== 'geral') {
      assetWhere.location = payload.location;
    }
    const assets = await db.operationalAsset.findMany({
      where: assetWhere,
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
    for (const asset of assets) {
      countRows.push({
        assetId: asset.id,
        itemCode: asset.code,
        itemName: asset.name,
        unitLabel: asset.controlMode === 'individual' ? 'un (individual)' : 'un',
        lotNumber: asset.barcodeOrQr || asset.serialNumber,
        expiryDate: '',
        systemQty: asset.quantity,
      });
    }
  }

  return db.inventorySession.create({
    data: {
      companyId: 'singleton',
      code,
      scope: payload.scope,
      location: payload.location,
      title: payload.title,
      isInitialBalance: payload.isInitialBalance,
      status: 'em_andamento',
      createdByUserId: actor.userId ?? null,
      createdByName: actor.name ?? '',
      notes: payload.notes,
      counts: {
        create: countRows.map((row) => ({
          supplyItemId: row.supplyItemId ?? null,
          lotId: row.lotId ?? null,
          assetId: row.assetId ?? null,
          itemCode: row.itemCode,
          itemName: row.itemName,
          unitLabel: row.unitLabel,
          lotNumber: row.lotNumber,
          expiryDate: row.expiryDate,
          systemQty: row.systemQty,
          differenceQty: 0,
          approvalStatus: 'pendente',
        })),
      },
    },
    include: { counts: true },
  });
}

export async function submitInventoryCountTx(
  db: PrismaDbClient,
  sessionId: string,
  payload: InventoryCountRowSubmitPayload,
  actor: FinanceActor,
) {
  const session = await db.inventorySession.findFirst({
    where: { id: sessionId, companyId: 'singleton' },
  });
  if (!session) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Sessão de inventário não encontrada.', 404);
  }
  if (session.status !== 'em_andamento') {
    throw new AppError(ErrorCode.CONFLICT, 'Esta sessão de inventário já foi encerrada.', 409);
  }

  const row = await db.inventoryItemCount.findFirst({
    where: { id: payload.countId, sessionId },
  });
  if (!row) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Item de contagem não encontrado nesta sessão.', 404);
  }

  const diff = roundQty(payload.countedQty - row.systemQty);
  return db.inventoryItemCount.update({
    where: { id: row.id },
    data: {
      countedQty: payload.recount && row.countedQty !== null ? row.countedQty : payload.countedQty,
      recountedQty: payload.recount ? payload.countedQty : row.recountedQty,
      differenceQty: diff,
      assetFinding: payload.assetFinding ?? row.assetFinding,
      justification: payload.justification,
      countedByName: actor.name ?? '',
      countedAt: new Date(),
    },
  });
}

export async function approveInventorySessionTx(
  db: PrismaDbClient,
  sessionId: string,
  decision: 'aprovar' | 'rejeitar',
  notes: string,
  actor: FinanceActor,
) {
  const session = await db.inventorySession.findFirst({
    where: { id: sessionId, companyId: 'singleton' },
    include: { counts: true },
  });
  if (!session) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Sessão de inventário não encontrada.', 404);
  }
  if (session.status !== 'em_andamento') {
    throw new AppError(ErrorCode.CONFLICT, 'Esta sessão de inventário já foi finalizada.', 409);
  }

  if (decision === 'rejeitar') {
    await db.inventoryItemCount.updateMany({
      where: { sessionId },
      data: { approvalStatus: 'rejeitado' },
    });
    return db.inventorySession.update({
      where: { id: sessionId },
      data: {
        status: 'cancelada',
        approvedByUserId: actor.userId ?? null,
        approvedByName: actor.name ?? '',
        approvedAt: new Date(),
        notes: notes ? `${session.notes ? `${session.notes}\n` : ''}Rejeitado: ${notes}` : session.notes,
      },
      include: { counts: true },
    });
  }

  const defaultLocation =
    session.location !== 'geral' ? session.location : session.scope === 'insumos' ? 'despensa_seca' : 'cozinha';

  for (const row of session.counts) {
    const finalCount = row.recountedQty ?? row.countedQty;
    if (finalCount === null || finalCount === undefined) {
      continue;
    }

    const diff = roundQty(finalCount - row.systemQty);

    if (session.scope === 'insumos' && row.supplyItemId && Math.abs(diff) > 0.0001) {
      const supply = await db.supplyItem.findUnique({ where: { id: row.supplyItemId } });
      if (!supply) continue;

      const movCode = await nextDocumentCode(db, 'STOCK_MOV', 'MOV-');
      let targetLotId = row.lotId;

      if (targetLotId) {
        const lot = await db.supplyLot.findUnique({ where: { id: targetLotId } });
        if (lot) {
          const nextRemaining = roundQty(Math.max(0, finalCount));
          await db.supplyLot.update({
            where: { id: lot.id },
            data: {
              remainingQtyConsumption: nextRemaining,
              reservedQtyConsumption: Math.min(nextRemaining, lot.reservedQtyConsumption),
              status: nextRemaining <= 0.0001 ? 'esgotado' : 'ativo',
            },
          });
        }
      } else if (finalCount > 0) {
        const createdLot = await db.supplyLot.create({
          data: {
            companyId: 'singleton',
            supplyItemId: supply.id,
            lotNumber: session.isInitialBalance
              ? `IMP-${session.code}`
              : `INV-${movCode.replace('MOV-', '')}`,
            storageLocation: supply.storageLocation || defaultLocation,
            unitCostCents: supply.purchaseCostCents,
            initialQtyConsumption: finalCount,
            remainingQtyConsumption: finalCount,
            status: 'ativo',
            notes: session.isInitialBalance ? 'Saldo inicial de implantação' : `Ajuste ${session.code}`,
          },
        });
        targetLotId = createdLot.id;
      }

      await db.stockMovement.create({
        data: {
          companyId: 'singleton',
          code: movCode,
          supplyItemId: supply.id,
          lotId: targetLotId,
          movementType: session.isInitialBalance ? 'saldo_inicial' : 'ajuste',
          storageLocation: supply.storageLocation || defaultLocation,
          quantityConsumption: Math.abs(diff),
          unitCostCents: supply.purchaseCostCents,
          totalCostCents: lotCostForConsumptionQty(
            Math.abs(diff),
            supply.conversionFactor,
            supply.purchaseCostCents,
          ),
          reason:
            row.justification ||
            `${session.isInitialBalance ? 'Saldo inicial' : 'Ajuste de inventário'} ${session.code} (Sistema: ${row.systemQty} → Contado: ${finalCount}, Dif: ${diff > 0 ? '+' : ''}${diff})`,
          documentRef: session.code,
          inventorySessionId: session.id,
          actorUserId: actor.userId ?? null,
          actorName: actor.name ?? '',
        },
      });
    } else if (session.scope === 'patrimonio' && row.assetId) {
      const asset = await db.operationalAsset.findUnique({ where: { id: row.assetId } });
      if (asset) {
        let nextCondition = asset.condition;
        if (row.assetFinding === 'avariado') nextCondition = 'avariado';
        else if (row.assetFinding === 'em_manutencao') nextCondition = 'manutencao';
        else if (row.assetFinding === 'nao_localizado' && finalCount === 0) nextCondition = 'baixado';
        else if (row.assetFinding === 'encontrado' && asset.condition === 'baixado' && finalCount > 0) {
          nextCondition = 'bom';
        }

        if (Math.abs(diff) > 0.0001 || nextCondition !== asset.condition) {
          await db.operationalAsset.update({
            where: { id: asset.id },
            data: {
              quantity: Math.max(0, Math.round(finalCount)),
              condition: nextCondition,
            },
          });

          await db.assetMovement.create({
            data: {
              companyId: 'singleton',
              assetId: asset.id,
              movementType: 'ajuste_inventario',
              fromLocation: asset.location,
              toLocation: asset.location,
              quantity: Math.max(1, Math.abs(Math.round(diff)) || Math.round(finalCount)),
              conditionAfter: nextCondition,
              reason:
                row.justification ||
                `Conferência ${session.code}: ${row.assetFinding ?? 'conferido'} (Sistema ${row.systemQty} → Contado ${finalCount})`,
              documentRef: session.code,
              actorUserId: actor.userId ?? null,
              actorName: actor.name ?? '',
            },
          });
        }
      }
    }

    await db.inventoryItemCount.update({
      where: { id: row.id },
      data: { approvalStatus: 'aprovado' },
    });
  }

  return db.inventorySession.update({
    where: { id: sessionId },
    data: {
      status: 'aprovada',
      approvedByUserId: actor.userId ?? null,
      approvedByName: actor.name ?? '',
      approvedAt: new Date(),
      notes: notes ? `${session.notes ? `${session.notes}\n` : ''}Aprovação: ${notes}` : session.notes,
    },
    include: { counts: true },
  });
}

export async function calculateMenuSupplyNeeds(
  prisma: PrismaClient,
  params: {
    recipeId?: string | null;
    packageId?: string | null;
    adultsCount: number;
    childrenCount: number;
  },
) {
  const needsMap = new Map<
    string,
    {
      supplyItemId: string;
      supplyCode: string;
      supplyName: string;
      consumptionUnit: string;
      requestedQtyConsumption: number;
      sources: string[];
    }
  >();

  const accumulateRecipe = (
    recipe: {
      name: string;
      yieldPortions: number;
      adultAvgConsumption: number;
      childAvgConsumption: number;
      ingredients: Array<{
        grossQuantity: number;
        supplyItem: { id: string; code: string; name: string; consumptionUnit: string };
      }>;
    },
    servingsMultiplier: number,
  ) => {
    const equivalentPortions =
      (params.adultsCount * recipe.adultAvgConsumption +
        params.childrenCount * recipe.childAvgConsumption) *
      servingsMultiplier;
    const scale = recipe.yieldPortions > 0 ? equivalentPortions / recipe.yieldPortions : 1;

    for (const ing of recipe.ingredients) {
      const qty = roundQty(ing.grossQuantity * scale);
      if (qty <= 0) continue;
      const prev = needsMap.get(ing.supplyItem.id);
      if (prev) {
        prev.requestedQtyConsumption = roundQty(prev.requestedQtyConsumption + qty);
        if (!prev.sources.includes(recipe.name)) prev.sources.push(recipe.name);
      } else {
        needsMap.set(ing.supplyItem.id, {
          supplyItemId: ing.supplyItem.id,
          supplyCode: ing.supplyItem.code,
          supplyName: ing.supplyItem.name,
          consumptionUnit: ing.supplyItem.consumptionUnit,
          requestedQtyConsumption: qty,
          sources: [recipe.name],
        });
      }
    }
  };

  if (params.packageId) {
    const pkg = await prisma.buffetPackage.findFirst({
      where: { id: params.packageId, companyId: 'singleton', deletedAt: null },
      include: {
        items: {
          include: {
            recipe: {
              include: {
                ingredients: {
                  include: {
                    supplyItem: { select: { id: true, code: true, name: true, consumptionUnit: true } },
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!pkg) throw new AppError(ErrorCode.NOT_FOUND, 'Pacote de buffet não encontrado.', 404);
    for (const item of pkg.items) {
      accumulateRecipe(item.recipe, item.servingsMultiplier);
    }
  } else if (params.recipeId) {
    const recipe = await prisma.recipe.findFirst({
      where: { id: params.recipeId, companyId: 'singleton', deletedAt: null },
      include: {
        ingredients: {
          include: {
            supplyItem: { select: { id: true, code: true, name: true, consumptionUnit: true } },
          },
        },
      },
    });
    if (!recipe) throw new AppError(ErrorCode.NOT_FOUND, 'Ficha técnica não encontrada.', 404);
    accumulateRecipe(recipe, 1);
  }

  return Array.from(needsMap.values()).map((row) => ({
    supplyItemId: row.supplyItemId,
    supplyCode: row.supplyCode,
    supplyName: row.supplyName,
    consumptionUnit: row.consumptionUnit,
    requestedQtyConsumption: row.requestedQtyConsumption,
    notes: `Calculado de: ${row.sources.join(', ')}`,
  }));
}

export async function createEventRequisitionTx(
  db: PrismaDbClient,
  payload: EventRequisitionCreatePayload,
  actor: FinanceActor,
) {
  const code = await nextDocumentCode(db, 'REQUISITION', 'REQ-');
  const supplyIds = Array.from(new Set(payload.items.map((i) => i.supplyItemId)));
  const supplies = await db.supplyItem.findMany({
    where: { id: { in: supplyIds }, companyId: 'singleton', deletedAt: null },
  });
  const supplyById = new Map(supplies.map((s) => [s.id, s]));

  for (const item of payload.items) {
    if (!supplyById.has(item.supplyItemId)) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Um dos insumos informados não foi encontrado.', 404);
    }
  }

  const created = await db.eventStockRequisition.create({
    data: {
      companyId: 'singleton',
      code,
      clientEventRecordId: payload.clientEventRecordId ?? null,
      eventTitle: payload.eventTitle,
      eventDate: payload.eventDate,
      guestCount: payload.guestCount,
      adultsCount: payload.adultsCount,
      childrenCount: payload.childrenCount,
      recipeId: payload.recipeId ?? null,
      packageId: payload.packageId ?? null,
      status: 'aberta',
      responsibleName: payload.responsibleName || actor.name || '',
      notes: payload.notes,
      createdByUserId: actor.userId ?? null,
      createdByName: actor.name ?? '',
      items: {
        create: payload.items.map((it) => {
          const sup = supplyById.get(it.supplyItemId)!;
          return {
            supplyItemId: it.supplyItemId,
            preferredLotId: it.preferredLotId ?? null,
            requestedQtyConsumption: roundQty(it.requestedQtyConsumption),
            unit: sup.consumptionUnit,
            notes: it.notes,
          };
        }),
      },
    },
    include: {
      items: {
        include: {
          supplyItem: { select: { id: true, code: true, name: true, consumptionUnit: true } },
        },
      },
    },
  });

  if (payload.reserveImmediately) {
    return reserveEventRequisitionTx(db, created.id, actor);
  }
  return created;
}

export async function reserveEventRequisitionTx(
  db: PrismaDbClient,
  requisitionId: string,
  actor: FinanceActor,
) {
  const req = await db.eventStockRequisition.findFirst({
    where: { id: requisitionId, companyId: 'singleton' },
    include: {
      items: {
        include: {
          supplyItem: { select: { id: true, code: true, name: true, consumptionUnit: true, conversionFactor: true, purchaseCostCents: true } },
        },
      },
    },
  });
  if (!req) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Requisição de evento não encontrada.', 404);
  }
  if (req.status === 'reservada') return req;
  if (req.status !== 'aberta') {
    throw new AppError(
      ErrorCode.CONFLICT,
      `Não é possível reservar uma requisição com status "${req.status}".`,
      409,
    );
  }

  const today = getSaoPauloDateKey();
  for (const item of req.items) {
    const activeLots = await db.supplyLot.findMany({
      where: {
        companyId: 'singleton',
        supplyItemId: item.supplyItemId,
        status: 'ativo',
        remainingQtyConsumption: { gt: 0 },
      },
    });

    const validLots = activeLots.filter((l) => !l.expiryDate || l.expiryDate >= today);
    const allocation = allocateLotsFefo({
      lots: validLots.map((l) => ({
        id: l.id,
        lotNumber: l.lotNumber,
        expiryDate: l.expiryDate,
        storageLocation: l.storageLocation,
        remainingQtyConsumption: l.remainingQtyConsumption,
        reservedQtyConsumption: l.reservedQtyConsumption,
        unitCostCents: l.unitCostCents,
        createdAt: l.createdAt,
      })),
      quantityNeeded: item.requestedQtyConsumption,
      useAvailableOnly: true,
      preferredLotId: item.preferredLotId,
    });

    if (allocation.shortfallQty > 0.0001) {
      throw new AppError(
        ErrorCode.CONFLICT,
        `Reserva bloqueada para evitar conflito entre eventos: "${item.supplyItem.name}" exige ${item.requestedQtyConsumption} ${item.unit}, mas há apenas ${allocation.allocatedTotalQty} ${item.unit} livres (descontando reservas de outras festas).`,
        409,
      );
    }

    for (const slice of allocation.slices) {
      const lot = validLots.find((l) => l.id === slice.lotId)!;
      await db.supplyLot.update({
        where: { id: lot.id },
        data: {
          reservedQtyConsumption: roundQty(lot.reservedQtyConsumption + slice.allocatedQty),
        },
      });
      const movCode = await nextDocumentCode(db, 'STOCK_MOV', 'MOV-');
      const unitCost = slice.unitCostCents || item.supplyItem.purchaseCostCents;
      await db.stockMovement.create({
        data: {
          companyId: 'singleton',
          code: movCode,
          supplyItemId: item.supplyItemId,
          lotId: lot.id,
          movementType: 'reserva',
          storageLocation: lot.storageLocation,
          quantityConsumption: slice.allocatedQty,
          unitCostCents: unitCost,
          totalCostCents: lotCostForConsumptionQty(
            slice.allocatedQty,
            item.supplyItem.conversionFactor,
            unitCost,
          ),
          reason: `Reserva de estoque para evento "${req.eventTitle}" (${req.eventDate}).`,
          documentRef: req.code,
          eventRequisitionId: req.id,
          eventTitle: req.eventTitle,
          actorUserId: actor.userId ?? null,
          actorName: actor.name ?? '',
        },
      });
    }

    await db.eventStockRequisitionItem.update({
      where: { id: item.id },
      data: {
        reservedQtyConsumption: allocation.allocatedTotalQty,
        reservedSlicesJson: JSON.stringify(allocation.slices),
      },
    });
  }

  return db.eventStockRequisition.update({
    where: { id: req.id },
    data: { status: 'reservada' },
    include: {
      items: {
        include: {
          supplyItem: { select: { id: true, code: true, name: true, consumptionUnit: true } },
        },
      },
    },
  });
}

export async function withdrawEventRequisitionTx(
  db: PrismaDbClient,
  requisitionId: string,
  actor: FinanceActor,
) {
  const req = await db.eventStockRequisition.findFirst({
    where: { id: requisitionId, companyId: 'singleton' },
    include: {
      items: {
        include: {
          supplyItem: {
            select: {
              id: true,
              code: true,
              name: true,
              consumptionUnit: true,
              conversionFactor: true,
              purchaseCostCents: true,
            },
          },
        },
      },
    },
  });
  if (!req) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Requisição de evento não encontrada.', 404);
  }
  if (req.status !== 'aberta' && req.status !== 'reservada') {
    throw new AppError(
      ErrorCode.CONFLICT,
      `Requisição ${req.code} não está disponível para retirada (status atual: ${req.status}).`,
      409,
    );
  }

  const today = getSaoPauloDateKey();
  for (const item of req.items) {
    let slices: Array<{ lotId: string; allocatedQty: number; unitCostCents: number }> = [];
    if (req.status === 'reservada') {
      try {
        slices = JSON.parse(item.reservedSlicesJson);
      } catch {
        slices = [];
      }
    }

    if (slices.length === 0) {
      const lots = await db.supplyLot.findMany({
        where: {
          companyId: 'singleton',
          supplyItemId: item.supplyItemId,
          status: 'ativo',
          remainingQtyConsumption: { gt: 0 },
        },
      });
      const validLots = lots.filter((l) => !l.expiryDate || l.expiryDate >= today);
      const allocation = allocateLotsFefo({
        lots: validLots.map((l) => ({
          id: l.id,
          lotNumber: l.lotNumber,
          expiryDate: l.expiryDate,
          storageLocation: l.storageLocation,
          remainingQtyConsumption: l.remainingQtyConsumption,
          reservedQtyConsumption: l.reservedQtyConsumption,
          unitCostCents: l.unitCostCents,
          createdAt: l.createdAt,
        })),
        quantityNeeded: item.requestedQtyConsumption,
        useAvailableOnly: true,
        preferredLotId: item.preferredLotId,
      });

      if (allocation.shortfallQty > 0.0001) {
        throw new AppError(
          ErrorCode.CONFLICT,
          `Estoque insuficiente na retirada para produção de "${item.supplyItem.name}".`,
          409,
        );
      }
      slices = allocation.slices;
    }

    let totalWithdrawn = 0;
    for (const slice of slices) {
      const lot = await db.supplyLot.findUnique({ where: { id: slice.lotId } });
      if (!lot || lot.remainingQtyConsumption < slice.allocatedQty - 0.0001) {
        throw new AppError(
          ErrorCode.CONFLICT,
          `Lote reservado de "${item.supplyItem.name}" não possui saldo suficiente para retirada.`,
          409,
        );
      }
      const nextRemaining = roundQty(Math.max(0, lot.remainingQtyConsumption - slice.allocatedQty));
      const nextReserved =
        req.status === 'reservada'
          ? roundQty(Math.max(0, lot.reservedQtyConsumption - slice.allocatedQty))
          : Math.min(nextRemaining, lot.reservedQtyConsumption);

      await db.supplyLot.update({
        where: { id: lot.id },
        data: {
          remainingQtyConsumption: nextRemaining,
          reservedQtyConsumption: nextReserved,
          status: nextRemaining <= 0.0001 ? 'esgotado' : lot.status,
        },
      });

      const movCode = await nextDocumentCode(db, 'STOCK_MOV', 'MOV-');
      const unitCost = slice.unitCostCents || lot.unitCostCents || item.supplyItem.purchaseCostCents;
      await db.stockMovement.create({
        data: {
          companyId: 'singleton',
          code: movCode,
          supplyItemId: item.supplyItemId,
          lotId: lot.id,
          movementType: 'saida',
          storageLocation: lot.storageLocation,
          quantityConsumption: slice.allocatedQty,
          unitCostCents: unitCost,
          totalCostCents: lotCostForConsumptionQty(
            slice.allocatedQty,
            item.supplyItem.conversionFactor,
            unitCost,
          ),
          reason: `Baixa para produção do evento "${req.eventTitle}" (Resp.: ${req.responsibleName || actor.name || 'Cozinha'}).`,
          documentRef: req.code,
          eventRequisitionId: req.id,
          eventTitle: req.eventTitle,
          actorUserId: actor.userId ?? null,
          actorName: actor.name ?? '',
        },
      });
      totalWithdrawn = roundQty(totalWithdrawn + slice.allocatedQty);
    }

    await db.eventStockRequisitionItem.update({
      where: { id: item.id },
      data: {
        withdrawnQtyConsumption: totalWithdrawn,
        usedQtyConsumption: totalWithdrawn,
        reservedQtyConsumption: 0,
      },
    });
  }

  return db.eventStockRequisition.update({
    where: { id: req.id },
    data: { status: 'retirada_producao' },
    include: {
      items: {
        include: {
          supplyItem: { select: { id: true, code: true, name: true, consumptionUnit: true } },
        },
      },
    },
  });
}

export async function returnEventRequisitionTx(
  db: PrismaDbClient,
  requisitionId: string,
  payload: EventRequisitionReturnPayload,
  actor: FinanceActor,
) {
  const req = await db.eventStockRequisition.findFirst({
    where: { id: requisitionId, companyId: 'singleton' },
    include: {
      items: {
        include: {
          supplyItem: true,
        },
      },
    },
  });
  if (!req) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Requisição de evento não encontrada.', 404);
  }
  if (req.status !== 'retirada_producao') {
    throw new AppError(
      ErrorCode.CONFLICT,
      'Apenas requisições já retiradas para produção podem receber lançamento de sobras e consumo real.',
      409,
    );
  }

  const hasUsableLeftover = payload.items.some((i) => i.usableLeftoverQty > 0);
  if (hasUsableLeftover && !payload.foodSafetyAuthorized) {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      'O retorno de sobra aproveitável ao estoque exige confirmação de segurança alimentar autorizada.',
      400,
    );
  }

  for (const inputItem of payload.items) {
    const reqItem = req.items.find((ri) => ri.id === inputItem.itemId);
    if (!reqItem) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Item da requisição não encontrado.', 404);
    }

    if (inputItem.usableLeftoverQty > reqItem.withdrawnQtyConsumption + 0.0001) {
      throw new AppError(
        ErrorCode.VALIDATION_ERROR,
        `A sobra aproveitável de "${reqItem.supplyItem.name}" não pode exceder a quantidade retirada (${reqItem.withdrawnQtyConsumption} ${reqItem.unit}).`,
        400,
      );
    }

    if (inputItem.usableLeftoverQty > 0) {
      let slices: Array<{ lotId: string; unitCostCents: number }>;
      try {
        slices = JSON.parse(reqItem.reservedSlicesJson);
      } catch {
        slices = [];
      }
      let targetLotId: string | null = slices[0]?.lotId ?? reqItem.preferredLotId ?? null;
      let lotUnitCost = reqItem.supplyItem.purchaseCostCents;

      if (targetLotId) {
        const originalLot = await db.supplyLot.findUnique({ where: { id: targetLotId } });
        if (originalLot && originalLot.storageLocation === inputItem.returnStorageLocation) {
          lotUnitCost = originalLot.unitCostCents || lotUnitCost;
          await db.supplyLot.update({
            where: { id: originalLot.id },
            data: {
              remainingQtyConsumption: roundQty(
                originalLot.remainingQtyConsumption + inputItem.usableLeftoverQty,
              ),
              status: 'ativo',
            },
          });
        } else {
          const retLot = await db.supplyLot.create({
            data: {
              companyId: 'singleton',
              supplyItemId: reqItem.supplyItemId,
              lotNumber: `RET-${req.code}`,
              expiryDate: originalLot?.expiryDate ?? '',
              storageLocation: inputItem.returnStorageLocation,
              unitCostCents: originalLot?.unitCostCents ?? lotUnitCost,
              initialQtyConsumption: inputItem.usableLeftoverQty,
              remainingQtyConsumption: inputItem.usableLeftoverQty,
              status: 'ativo',
              notes: `Retorno de sobra aproveitável (${req.eventTitle})`,
            },
          });
          targetLotId = retLot.id;
        }
      } else {
        const retLot = await db.supplyLot.create({
          data: {
            companyId: 'singleton',
            supplyItemId: reqItem.supplyItemId,
            lotNumber: `RET-${req.code}`,
            storageLocation: inputItem.returnStorageLocation,
            unitCostCents: lotUnitCost,
            initialQtyConsumption: inputItem.usableLeftoverQty,
            remainingQtyConsumption: inputItem.usableLeftoverQty,
            status: 'ativo',
            notes: `Retorno de sobra aproveitável (${req.eventTitle})`,
          },
        });
        targetLotId = retLot.id;
      }

      const movCode = await nextDocumentCode(db, 'STOCK_MOV', 'MOV-');
      await db.stockMovement.create({
        data: {
          companyId: 'singleton',
          code: movCode,
          supplyItemId: reqItem.supplyItemId,
          lotId: targetLotId,
          movementType: 'retorno_sobra',
          storageLocation: inputItem.returnStorageLocation,
          quantityConsumption: inputItem.usableLeftoverQty,
          unitCostCents: lotUnitCost,
          totalCostCents: lotCostForConsumptionQty(
            inputItem.usableLeftoverQty,
            reqItem.supplyItem.conversionFactor,
            lotUnitCost,
          ),
          reason: `Retorno de sobra aproveitável autorizada do evento "${req.eventTitle}".`,
          documentRef: req.code,
          eventRequisitionId: req.id,
          eventTitle: req.eventTitle,
          actorUserId: actor.userId ?? null,
          actorName: actor.name ?? '',
        },
      });
    }

    await db.eventStockRequisitionItem.update({
      where: { id: reqItem.id },
      data: {
        usedQtyConsumption: roundQty(inputItem.usedQtyConsumption),
        usableLeftoverQty: roundQty(inputItem.usableLeftoverQty),
        discardedLeftoverQty: roundQty(inputItem.discardedLeftoverQty),
        lostQty: roundQty(inputItem.lostQty),
        notes: inputItem.notes || reqItem.notes,
      },
    });
  }

  return db.eventStockRequisition.update({
    where: { id: req.id },
    data: {
      status: 'retorno_concluido',
      notes: payload.notes ? `${req.notes ? `${req.notes}\n` : ''}Retorno: ${payload.notes}` : req.notes,
    },
    include: {
      items: {
        include: {
          supplyItem: { select: { id: true, code: true, name: true, consumptionUnit: true } },
        },
      },
    },
  });
}

export async function cancelEventRequisitionTx(
  db: PrismaDbClient,
  requisitionId: string,
  actor: FinanceActor,
) {
  const req = await db.eventStockRequisition.findFirst({
    where: { id: requisitionId, companyId: 'singleton' },
    include: {
      items: {
        include: {
          supplyItem: { select: { id: true, conversionFactor: true, purchaseCostCents: true } },
        },
      },
    },
  });
  if (!req) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Requisição de evento não encontrada.', 404);
  }
  if (req.status === 'retirada_producao' || req.status === 'retorno_concluido') {
    throw new AppError(
      ErrorCode.CONFLICT,
      'Requisição já retirada para produção não pode ser cancelada; lance o retorno de sobras.',
      409,
    );
  }

  if (req.status === 'reservada') {
    for (const item of req.items) {
      let slices: Array<{ lotId: string; allocatedQty: number; unitCostCents: number }>;
      try {
        slices = JSON.parse(item.reservedSlicesJson);
      } catch {
        slices = [];
      }
      for (const slice of slices) {
        const lot = await db.supplyLot.findUnique({ where: { id: slice.lotId } });
        if (lot) {
          await db.supplyLot.update({
            where: { id: lot.id },
            data: {
              reservedQtyConsumption: roundQty(Math.max(0, lot.reservedQtyConsumption - slice.allocatedQty)),
            },
          });
          const movCode = await nextDocumentCode(db, 'STOCK_MOV', 'MOV-');
          await db.stockMovement.create({
            data: {
              companyId: 'singleton',
              code: movCode,
              supplyItemId: item.supplyItemId,
              lotId: lot.id,
              movementType: 'liberacao_reserva',
              storageLocation: lot.storageLocation,
              quantityConsumption: slice.allocatedQty,
              unitCostCents: slice.unitCostCents || item.supplyItem.purchaseCostCents,
              totalCostCents: lotCostForConsumptionQty(
                slice.allocatedQty,
                item.supplyItem.conversionFactor,
                slice.unitCostCents || item.supplyItem.purchaseCostCents,
              ),
              reason: `Liberação de reserva por cancelamento da requisição ${req.code} (${req.eventTitle}).`,
              documentRef: req.code,
              eventRequisitionId: req.id,
              eventTitle: req.eventTitle,
              actorUserId: actor.userId ?? null,
              actorName: actor.name ?? '',
            },
          });
        }
      }
      await db.eventStockRequisitionItem.update({
        where: { id: item.id },
        data: { reservedQtyConsumption: 0, reservedSlicesJson: '[]' },
      });
    }
  }

  return db.eventStockRequisition.update({
    where: { id: req.id },
    data: { status: 'cancelada' },
  });
}

export async function buildGroupedShoppingList(
  prisma: PrismaClient,
  params: { requisitionIds?: string[]; startDate?: string; endDate?: string; includeRestockOnly?: boolean },
) {
  const reqWhere: Prisma.EventStockRequisitionWhereInput = {
    companyId: 'singleton',
    status: { in: ['aberta', 'reservada'] },
  };
  if (params.requisitionIds && params.requisitionIds.length > 0) {
    reqWhere.id = { in: params.requisitionIds };
  }
  if (params.startDate || params.endDate) {
    reqWhere.eventDate = {
      ...(params.startDate ? { gte: params.startDate } : {}),
      ...(params.endDate ? { lte: params.endDate } : {}),
    };
  }

  const today = getSaoPauloDateKey();
  const [selectedReqs, allSupplies, activeLots] = await Promise.all([
    prisma.eventStockRequisition.findMany({
      where: reqWhere,
      orderBy: [{ eventDate: 'asc' }],
      include: { items: true },
    }),
    prisma.supplyItem.findMany({
      where: { companyId: 'singleton', deletedAt: null, active: true },
      orderBy: [{ name: 'asc' }],
    }),
    prisma.supplyLot.findMany({
      where: { companyId: 'singleton', status: 'ativo', remainingQtyConsumption: { gt: 0 } },
    }),
  ]);

  const validLots = activeLots.filter((l) => !l.expiryDate || l.expiryDate >= today);
  const stockBySupply = new Map<string, { onHand: number; totalReserved: number }>();
  for (const lot of validLots) {
    const prev = stockBySupply.get(lot.supplyItemId) ?? { onHand: 0, totalReserved: 0 };
    prev.onHand = roundQty(prev.onHand + lot.remainingQtyConsumption);
    prev.totalReserved = roundQty(prev.totalReserved + lot.reservedQtyConsumption);
    stockBySupply.set(lot.supplyItemId, prev);
  }

  const demandsBySupply = new Map<string, GroupedShoppingDemandInput['demands']>();
  const reservedInSelectedBySupply = new Map<string, number>();

  for (const req of selectedReqs) {
    for (const item of req.items) {
      const list = demandsBySupply.get(item.supplyItemId) ?? [];
      list.push({
        requisitionId: req.id,
        requisitionCode: req.code,
        eventTitle: req.eventTitle,
        eventDate: req.eventDate,
        neededQtyConsumption: item.requestedQtyConsumption,
        alreadyReservedForThisReqQty: item.reservedQtyConsumption,
      });
      demandsBySupply.set(item.supplyItemId, list);
      reservedInSelectedBySupply.set(
        item.supplyItemId,
        roundQty((reservedInSelectedBySupply.get(item.supplyItemId) ?? 0) + item.reservedQtyConsumption),
      );
    }
  }

  const inputs: GroupedShoppingDemandInput[] = [];
  for (const sup of allSupplies) {
    const demands = demandsBySupply.get(sup.id) ?? [];
    const stock = stockBySupply.get(sup.id) ?? { onHand: 0, totalReserved: 0 };
    const reservedForSelected = reservedInSelectedBySupply.get(sup.id) ?? 0;
    const reservedElsewhere = roundQty(Math.max(0, stock.totalReserved - reservedForSelected));

    const includeBecauseMinStock =
      params.includeRestockOnly !== false &&
      sup.minStockConsumption > 0 &&
      stock.onHand - stock.totalReserved < sup.minStockConsumption;

    if (demands.length === 0 && !includeBecauseMinStock) continue;

    inputs.push({
      supplyItemId: sup.id,
      supplyCode: sup.code,
      supplyName: sup.name,
      purchaseUnit: sup.purchaseUnit,
      consumptionUnit: sup.consumptionUnit,
      conversionFactor: sup.conversionFactor,
      purchaseCostCents: sup.purchaseCostCents,
      minStockConsumption: sup.minStockConsumption,
      onHandQty: stock.onHand,
      alreadyReservedElsewhereQty: reservedElsewhere,
      demands,
    });
  }

  const rows = computeGroupedShoppingList(inputs);
  return {
    selectedRequisitions: selectedReqs.map((r) => ({
      id: r.id,
      code: r.code,
      eventTitle: r.eventTitle,
      eventDate: r.eventDate,
      guestCount: r.guestCount,
      status: r.status,
    })),
    items: rows,
    totalEstimatedCostCents: rows.reduce((acc, r) => acc + r.estimatedPurchaseCostCents, 0),
  };
}

export async function createPurchaseOrderTx(
  db: PrismaDbClient,
  payload: PurchaseOrderCreatePayload,
  actor: FinanceActor,
) {
  const code = await nextDocumentCode(db, 'PURCHASE', 'CMP-');
  let resolvedSupplierName = payload.supplierName.trim();
  if (payload.supplierId) {
    const sup = await db.supplier.findFirst({
      where: { id: payload.supplierId, companyId: 'singleton', deletedAt: null },
      select: { tradeName: true, companyName: true },
    });
    if (!sup) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Fornecedor selecionado não encontrado.', 404);
    }
    resolvedSupplierName = sup.tradeName || sup.companyName;
  }

  const totalCents = payload.items.reduce(
    (acc, item) => acc + Math.round(item.quantityOrdered * item.unitCostCents),
    0,
  );

  return db.purchaseOrder.create({
    data: {
      companyId: 'singleton',
      code,
      supplierId: payload.supplierId ?? null,
      supplierName: resolvedSupplierName,
      classification: payload.classification,
      status: 'enviado',
      orderDate: payload.orderDate,
      expectedDate: payload.expectedDate ?? '',
      paymentTerms: payload.paymentTerms ?? 'À vista no Pix',
      paymentMethod: payload.paymentMethod,
      installmentsCount: payload.installmentsCount,
      firstDueDate: payload.firstDueDate || payload.orderDate,
      totalCents,
      nfeNumber: payload.nfeNumber ?? '',
      nfeKey: payload.nfeKey ?? '',
      notes: payload.notes ?? '',
      createdByUserId: actor.userId ?? null,
      createdByName: actor.name ?? '',
      items: {
        create: payload.items.map((item) => ({
          supplyItemId: item.supplyItemId ?? null,
          itemName: item.itemName,
          classification: item.classification,
          purchaseUnit: item.purchaseUnit,
          conversionFactor: item.conversionFactor,
          quantityOrdered: item.quantityOrdered,
          quantityReceived: 0,
          unitCostCents: item.unitCostCents,
          totalCostCents: Math.round(item.quantityOrdered * item.unitCostCents),
          storageLocation: item.storageLocation,
          notes: item.notes ?? '',
        })),
      },
    },
    include: { items: true },
  });
}

export async function receivePurchaseOrderTx(
  db: PrismaDbClient,
  purchaseOrderId: string,
  payload: PurchaseOrderReceivePayload,
  actor: FinanceActor,
) {
  const po = await db.purchaseOrder.findFirst({
    where: { id: purchaseOrderId, companyId: 'singleton', deletedAt: null },
    include: { items: true },
  });
  if (!po) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Pedido de compra não encontrado.', 404);
  }
  if (po.status === 'cancelado' || po.status === 'recebido_total') {
    throw new AppError(
      ErrorCode.CONFLICT,
      `Pedido ${po.code} já está em status "${po.status}" e não aceita novo recebimento.`,
      409,
    );
  }

  let receivedBatchCents = 0;
  let anyProcessed = false;

  for (const input of payload.items) {
    if (input.quantityReceived <= 0) continue;
    const poItem = po.items.find((i) => i.id === input.purchaseItemId);
    if (!poItem) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Item do pedido de compra não encontrado.', 404);
    }
    const remainingToReceive = roundQty(poItem.quantityOrdered - poItem.quantityReceived);
    if (input.quantityReceived > remainingToReceive + 0.0001) {
      throw new AppError(
        ErrorCode.VALIDATION_ERROR,
        `Quantidade recebida de "${poItem.itemName}" (${input.quantityReceived}) excede o saldo pendente do pedido (${remainingToReceive}).`,
        400,
      );
    }

    anyProcessed = true;
    const effectiveUnitCost = input.unitCostCents ?? poItem.unitCostCents;
    const batchCents = Math.round(input.quantityReceived * effectiveUnitCost);
    receivedBatchCents += batchCents;

    await db.purchaseOrderItem.update({
      where: { id: poItem.id },
      data: {
        quantityReceived: roundQty(poItem.quantityReceived + input.quantityReceived),
        unitCostCents: effectiveUnitCost,
      },
    });

    if (poItem.classification === 'equipamento_patrimonio') {
      await createOperationalAssetTx(
        db,
        {
          code: '',
          name: poItem.itemName,
          category: 'equipamento_cozinha',
          controlMode: 'lote_quantidade',
          serialNumber: '',
          barcodeOrQr: '',
          quantity: Math.max(1, Math.round(input.quantityReceived)),
          location: input.storageLocation,
          condition: 'otimo',
          responsibleName: actor.name ?? '',
          acquisitionDate: payload.receivedDate,
          acquisitionCostCents: batchCents,
          isPatrimonial: true,
          annualDepreciationRateBps: 1000,
          residualValueCents: 0,
          usefulLifeMonths: 60,
          notes: `Recebido pelo pedido ${po.code} (${po.supplierName})`,
          active: true,
        },
        actor,
      );
    } else if (poItem.supplyItemId) {
      await registerSupplyLotEntryTx(
        db,
        {
          supplyItemId: poItem.supplyItemId,
          lotNumber: input.lotNumber || `CMP-${po.code.replace('CMP-', '')}`,
          manufactureDate: input.manufactureDate ?? '',
          expiryDate: input.expiryDate ?? '',
          storageLocation: input.storageLocation,
          conservationCondition: '',
          supplierId: po.supplierId,
          supplierName: po.supplierName,
          quantityInPurchaseUnits: input.quantityReceived,
          unitPurchaseCostCents: effectiveUnitCost,
          isInitialBalance: false,
          documentRef: po.nfeNumber ? `NF-e ${po.nfeNumber}` : po.code,
          reason: `Recebimento do pedido ${po.code} (${po.supplierName})`,
        },
        actor,
        { purchaseOrderId: po.id, recordedDate: payload.receivedDate },
      );
    }
  }

  if (!anyProcessed) {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      'Informe ao menos um item com quantidade recebida maior que zero.',
      400,
    );
  }

  const refreshedItems = await db.purchaseOrderItem.findMany({ where: { purchaseOrderId: po.id } });
  const allDone = refreshedItems.every((it) => it.quantityReceived >= it.quantityOrdered - 0.0001);
  const nextStatus = allDone ? 'recebido_total' : 'recebido_parcial';

  let financeEntryId = po.financeEntryId;
  if (payload.generatePayable && receivedBatchCents > 0) {
    let chartAccountId = payload.chartAccountId;
    if (!chartAccountId) {
      const expenseAccounts = await db.chartAccount.findMany({
        where: { companyId: 'singleton', type: 'despesa', deletedAt: null, active: true },
        orderBy: [{ code: 'asc' }],
      });
      const keyword = defaultChartAccountKeywordForPurchase(
        po.classification as PurchaseClassification,
      );
      const matched =
        expenseAccounts.find((a) => a.name.toLowerCase().includes(keyword)) ?? expenseAccounts[0];
      chartAccountId = matched?.id ?? null;
    }

    if (chartAccountId) {
      const finEntry = await createFinanceEntryTx(
        db,
        {
          entryType: 'pagar',
          origin: 'compra_insumos',
          title: `Compra ${po.code} — ${po.supplierName}`,
          description: `Recebimento ${allDone ? 'total' : 'parcial'} do pedido ${po.code}${po.nfeNumber ? ` (NF-e ${po.nfeNumber})` : ''}.`,
          counterpartyType: 'fornecedor',
          counterpartyName: po.supplierName,
          clientId: null,
          supplierId: po.supplierId,
          employeeId: null,
          clientEventRecordId: null,
          chartAccountId,
          costCenterId: null,
          defaultPaymentMethod: payload.paymentMethod,
          issueDate: payload.receivedDate,
          firstDueDate: payload.firstDueDate || payload.receivedDate,
          totalAmountCents: receivedBatchCents,
          installmentsCount: payload.installmentsCount,
          installmentInterval: payload.installmentsCount > 1 ? 'mensal' : 'unico',
          finePercentBps: 200,
          dailyInterestPercentBps: 33,
          isOpeningBalance: false,
          notes: payload.notes || `Gerado automaticamente pelo recebimento de ${po.code}.`,
          confirmImmediateSettlement: false,
          immediateBankAccountId: null,
        },
        actor,
      );
      financeEntryId = finEntry.id;
    }
  }

  return db.purchaseOrder.update({
    where: { id: po.id },
    data: {
      status: nextStatus,
      financeEntryId,
      notes: payload.notes ? `${po.notes ? `${po.notes}\n` : ''}Recebimento: ${payload.notes}` : po.notes,
    },
    include: { items: true },
  });
}

export async function buildInventoryReports(
  prisma: PrismaClient,
  params: { startDate?: string; endDate?: string; referenceDate?: string },
) {
  const today = params.referenceDate && /^\d{4}-\d{2}-\d{2}$/.test(params.referenceDate)
    ? params.referenceDate
    : getSaoPauloDateKey();
  const overview = await buildInventoryOverview(prisma, today);

  const movWhere: Prisma.StockMovementWhereInput = { companyId: 'singleton' };
  if (params.startDate || params.endDate) {
    movWhere.createdAt = {
      ...(params.startDate ? { gte: new Date(`${params.startDate}T00:00:00.000Z`) } : {}),
      ...(params.endDate ? { lte: new Date(`${params.endDate}T23:59:59.999Z`) } : {}),
    };
  }

  const [movements, reqItems] = await Promise.all([
    prisma.stockMovement.findMany({
      where: movWhere,
      include: { supplyItem: { select: { id: true, code: true, name: true, consumptionUnit: true } } },
    }),
    prisma.eventStockRequisitionItem.findMany({
      where: {
        requisition: { companyId: 'singleton', status: 'retorno_concluido' },
      },
      include: { supplyItem: { select: { id: true, code: true, name: true, consumptionUnit: true } } },
    }),
  ]);

  // Curva ABC baseada no valor de saídas/consumo (ou valor em estoque caso não haja saídas ainda)
  const consumptionValueBySupply = new Map<string, { id: string; name: string; valueCents: number }>();
  const turnoverBySupply = new Map<
    string,
    {
      supplyItemId: string;
      code: string;
      name: string;
      unit: string;
      entriesQty: number;
      exitsQty: number;
      lossesQty: number;
      lossesValueCents: number;
    }
  >();

  for (const pos of overview.positions) {
    consumptionValueBySupply.set(pos.supplyItemId, {
      id: pos.supplyItemId,
      name: pos.name,
      valueCents: 0,
    });
    turnoverBySupply.set(pos.supplyItemId, {
      supplyItemId: pos.supplyItemId,
      code: pos.code,
      name: pos.name,
      unit: pos.consumptionUnit,
      entriesQty: 0,
      exitsQty: 0,
      lossesQty: 0,
      lossesValueCents: 0,
    });
  }

  for (const m of movements) {
    const row = turnoverBySupply.get(m.supplyItemId);
    if (!row) continue;
    if (m.movementType === 'entrada' || m.movementType === 'saldo_inicial' || m.movementType === 'retorno_sobra') {
      row.entriesQty = roundQty(row.entriesQty + m.quantityConsumption);
    } else if (m.movementType === 'saida') {
      row.exitsQty = roundQty(row.exitsQty + m.quantityConsumption);
      const abcEntry = consumptionValueBySupply.get(m.supplyItemId);
      if (abcEntry) abcEntry.valueCents += m.totalCostCents;
    } else if (
      m.movementType === 'perda' ||
      m.movementType === 'desperdicio' ||
      m.movementType === 'vencimento' ||
      m.movementType === 'avaria'
    ) {
      row.lossesQty = roundQty(row.lossesQty + m.quantityConsumption);
      row.lossesValueCents += m.totalCostCents;
    }
  }

  for (const ri of reqItems) {
    const row = turnoverBySupply.get(ri.supplyItemId);
    if (row && (ri.discardedLeftoverQty > 0 || ri.lostQty > 0)) {
      row.lossesQty = roundQty(row.lossesQty + ri.discardedLeftoverQty + ri.lostQty);
    }
  }

  const hasExitValues = Array.from(consumptionValueBySupply.values()).some((v) => v.valueCents > 0);
  const abcInput = overview.positions.map((pos) => ({
    id: pos.supplyItemId,
    name: `${pos.code ? `${pos.code} · ` : ''}${pos.name}`,
    valueCents: hasExitValues
      ? consumptionValueBySupply.get(pos.supplyItemId)?.valueCents ?? 0
      : pos.valuationCents,
  }));

  const abcCurve = computeAbcClassification(abcInput);
  const expiringOrExpiredLots = overview.lots.filter(
    (l) => l.expiryStatus === 'vencido' || l.expiryStatus === 'vencendo',
  );

  return {
    referenceDate: today,
    abcBasis: hasExitValues ? 'consumo_saidas' : 'valor_em_estoque',
    abcCurve,
    turnover: Array.from(turnoverBySupply.values()).filter(
      (t) => t.entriesQty > 0 || t.exitsQty > 0 || t.lossesQty > 0,
    ),
    expiringOrExpiredLots,
    totalLossesValueCents: Array.from(turnoverBySupply.values()).reduce(
      (acc, t) => acc + t.lossesValueCents,
      0,
    ),
  };
}

export async function buildAccountantAssetExport(prisma: PrismaClient, referenceDate?: string) {
  const today = referenceDate && /^\d{4}-\d{2}-\d{2}$/.test(referenceDate)
    ? referenceDate
    : getSaoPauloDateKey();
  const assets = await prisma.operationalAsset.findMany({
    where: { companyId: 'singleton', deletedAt: null },
    orderBy: [{ isPatrimonial: 'desc' }, { code: 'asc' }],
  });

  return assets.map((asset) => {
    const dep = calculateAssetDepreciation({
      acquisitionCostCents: asset.acquisitionCostCents,
      acquisitionDate: asset.acquisitionDate,
      annualDepreciationRateBps: asset.annualDepreciationRateBps,
      residualValueCents: asset.residualValueCents,
      referenceDate: today,
    });
    return {
      id: asset.id,
      code: asset.code,
      name: asset.name,
      category: asset.category,
      controlMode: asset.controlMode,
      serialNumber: asset.serialNumber,
      barcodeOrQr: asset.barcodeOrQr,
      quantity: asset.quantity,
      location: asset.location,
      condition: asset.condition,
      responsibleName: asset.responsibleName,
      acquisitionDate: asset.acquisitionDate,
      acquisitionCostCents: asset.acquisitionCostCents,
      isPatrimonial: asset.isPatrimonial,
      annualDepreciationRateBps: asset.annualDepreciationRateBps,
      residualValueCents: asset.residualValueCents,
      usefulLifeMonths: asset.usefulLifeMonths,
      elapsedDays: dep.elapsedDays,
      depreciatedCents: dep.depreciatedCents,
      bookValueCents: dep.bookValueCents,
    };
  });
}

export { recordAudit };
