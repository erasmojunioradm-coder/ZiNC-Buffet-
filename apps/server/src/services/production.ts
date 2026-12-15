import type { Prisma, PrismaClient } from '@prisma/client';
import {
  AppError,
  DEFAULT_KITCHEN_PRODUCTION_TASKS,
  ErrorCode,
  PRODUCTION_TASK_PHASE_DAYS_BEFORE,
  calculateIngredientStockBalance,
  calculateRecipeBatchScaling,
  getSaoPauloDateKey,
  inferStationFromMenuCategory,
  shiftIsoDate,
  summarizeProductionProgress,
  type ProductionDishProgressPayload,
  type ProductionOrderCreatePayload,
  type ProductionOrderStatusPayload,
  type ProductionOrderUpdatePayload,
  type ProductionTaskCreatePayload,
  type ProductionTaskPhase,
  type ProductionTaskTogglePayload,
} from '@zinc/shared';
import type { DataPaths } from '../paths.js';
import { createAttachmentRecord } from './attachments.js';
import { nextDocumentCode } from './culinary-recalc.js';
import type { FinanceActor } from './finance.js';
import { createEventRequisitionTx } from './inventory.js';
import { buildProductionOrderPdfBuffer } from './pdf-production.js';

type PrismaDbClient = PrismaClient | Prisma.TransactionClient;

function round3(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 1000) / 1000;
}

async function computeLiveStockMap(db: PrismaDbClient, supplyItemIds: string[]) {
  const uniqueIds = Array.from(new Set(supplyItemIds));
  if (uniqueIds.length === 0) {
    return new Map<string, { onHandQty: number; freeAvailableQty: number }>();
  }

  const today = getSaoPauloDateKey();
  const lots = await db.supplyLot.findMany({
    where: {
      companyId: 'singleton',
      supplyItemId: { in: uniqueIds },
      status: 'ativo',
      remainingQtyConsumption: { gt: 0 },
    },
  });

  const map = new Map<string, { onHandQty: number; freeAvailableQty: number }>();
  for (const lot of lots) {
    if (lot.expiryDate && lot.expiryDate < today) continue;
    const prev = map.get(lot.supplyItemId) ?? { onHandQty: 0, freeAvailableQty: 0 };
    const free = Math.max(0, lot.remainingQtyConsumption - lot.reservedQtyConsumption);
    map.set(lot.supplyItemId, {
      onHandQty: round3(prev.onHandQty + lot.remainingQtyConsumption),
      freeAvailableQty: round3(prev.freeAvailableQty + free),
    });
  }
  return map;
}

interface BuiltDishRow {
  recipeId: string;
  recipeCode: string;
  recipeName: string;
  category: string;
  station: string;
  servingsMultiplier: number;
  yieldPortions: number;
  yieldUnit: string;
  scaleFactor: number;
  plannedPortions: number;
  preparedPortions: number;
  status: string;
  prepSummary: string;
  cakeDetails: string;
  notes: string;
  sortOrder: number;
}

interface BuiltIngredientRow {
  supplyItemId: string;
  supplyCode: string;
  supplyName: string;
  consumptionUnit: string;
  purchaseUnit: string;
  conversionFactor: number;
  storageLocation: string;
  grossRequiredQty: number;
  netRequiredQty: number;
  sourceRecipes: string[];
  notes: string;
  sortOrder: number;
}

async function computeProductionMenuBreakdown(
  db: PrismaDbClient,
  params: {
    packageId?: string | null;
    customRecipeIds?: string[];
    adultsCount: number;
    childrenCount: number;
  },
): Promise<{ dishes: BuiltDishRow[]; ingredients: BuiltIngredientRow[] }> {
  const recipeEntries: Array<{
    recipe: {
      id: string;
      code: string;
      name: string;
      category: string;
      prepSummary: string;
      yieldPortions: number;
      yieldUnit: string;
      adultAvgConsumption: number;
      childAvgConsumption: number;
      cakeMass: string;
      cakeFilling: string;
      ingredients: Array<{
        grossQuantity: number;
        netQuantity: number;
        supplyItem: {
          id: string;
          code: string;
          name: string;
          consumptionUnit: string;
          purchaseUnit: string;
          conversionFactor: number;
          storageLocation: string;
        };
      }>;
    };
    servingsMultiplier: number;
    notes: string;
  }> = [];

  const seenRecipeIds = new Set<string>();

  if (params.packageId) {
    const pkg = await db.buffetPackage.findFirst({
      where: { id: params.packageId, companyId: 'singleton', deletedAt: null },
      include: {
        items: {
          orderBy: { sortOrder: 'asc' },
          include: {
            recipe: {
              include: {
                ingredients: {
                  orderBy: { sortOrder: 'asc' },
                  include: {
                    supplyItem: {
                      select: {
                        id: true,
                        code: true,
                        name: true,
                        consumptionUnit: true,
                        purchaseUnit: true,
                        conversionFactor: true,
                        storageLocation: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!pkg) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Pacote de cardápio não encontrado.', 404);
    }

    for (const item of pkg.items) {
      if (item.recipe.deletedAt) continue;
      seenRecipeIds.add(item.recipe.id);
      recipeEntries.push({
        recipe: item.recipe,
        servingsMultiplier: item.servingsMultiplier,
        notes: item.notes,
      });
    }
  }

  const extraIds = (params.customRecipeIds ?? []).filter((id) => !seenRecipeIds.has(id));
  if (extraIds.length > 0) {
    const extraRecipes = await db.recipe.findMany({
      where: { id: { in: extraIds }, companyId: 'singleton', deletedAt: null },
      include: {
        ingredients: {
          orderBy: { sortOrder: 'asc' },
          include: {
            supplyItem: {
              select: {
                id: true,
                code: true,
                name: true,
                consumptionUnit: true,
                purchaseUnit: true,
                conversionFactor: true,
                storageLocation: true,
              },
            },
          },
        },
      },
    });
    for (const r of extraRecipes) {
      recipeEntries.push({
        recipe: r,
        servingsMultiplier: 1,
        notes: 'Prato avulso incluído na ordem',
      });
    }
  }

  const dishes: BuiltDishRow[] = [];
  const ingMap = new Map<string, BuiltIngredientRow>();

  for (let i = 0; i < recipeEntries.length; i++) {
    const entry = recipeEntries[i]!;
    const r = entry.recipe;
    const scaling = calculateRecipeBatchScaling({
      adultsCount: params.adultsCount,
      childrenCount: params.childrenCount,
      adultAvgConsumption: r.adultAvgConsumption,
      childAvgConsumption: r.childAvgConsumption,
      servingsMultiplier: entry.servingsMultiplier,
      yieldPortions: r.yieldPortions,
    });

    const cakeDetails = [r.cakeMass, r.cakeFilling].filter(Boolean).join(' / ');
    dishes.push({
      recipeId: r.id,
      recipeCode: r.code,
      recipeName: r.name,
      category: r.category,
      station: inferStationFromMenuCategory(r.category),
      servingsMultiplier: entry.servingsMultiplier,
      yieldPortions: r.yieldPortions,
      yieldUnit: r.yieldUnit || 'porções',
      scaleFactor: scaling.scaleFactor,
      plannedPortions: scaling.plannedPortions,
      preparedPortions: 0,
      status: 'pendente',
      prepSummary: r.prepSummary,
      cakeDetails,
      notes: entry.notes,
      sortOrder: i,
    });

    for (const ing of r.ingredients) {
      const grossNeed = round3(ing.grossQuantity * scaling.scaleFactor);
      const netNeed = round3(ing.netQuantity * scaling.scaleFactor);
      if (grossNeed <= 0 && netNeed <= 0) continue;

      const existing = ingMap.get(ing.supplyItem.id);
      if (existing) {
        existing.grossRequiredQty = round3(existing.grossRequiredQty + grossNeed);
        existing.netRequiredQty = round3(existing.netRequiredQty + netNeed);
        if (!existing.sourceRecipes.includes(r.name)) {
          existing.sourceRecipes.push(r.name);
        }
      } else {
        ingMap.set(ing.supplyItem.id, {
          supplyItemId: ing.supplyItem.id,
          supplyCode: ing.supplyItem.code,
          supplyName: ing.supplyItem.name,
          consumptionUnit: ing.supplyItem.consumptionUnit,
          purchaseUnit: ing.supplyItem.purchaseUnit,
          conversionFactor: ing.supplyItem.conversionFactor,
          storageLocation: ing.supplyItem.storageLocation,
          grossRequiredQty: grossNeed,
          netRequiredQty: netNeed,
          sourceRecipes: [r.name],
          notes: '',
          sortOrder: ingMap.size,
        });
      }
    }
  }

  return {
    dishes,
    ingredients: Array.from(ingMap.values()),
  };
}

export async function buildProductionOverview(prisma: PrismaClient) {
  const [orders, events, packages, recipes] = await Promise.all([
    prisma.productionOrder.findMany({
      where: { companyId: 'singleton', deletedAt: null },
      orderBy: [{ eventDate: 'asc' }, { createdAt: 'desc' }],
      include: {
        buffetEvent: {
          select: { id: true, code: true, title: true, status: true, packageId: true },
        },
        contract: { select: { id: true, code: true, status: true } },
        buffetPackage: { select: { id: true, code: true, name: true } },
        requisition: { select: { id: true, code: true, status: true } },
        dishes: { select: { id: true, status: true } },
        ingredients: { select: { supplyItemId: true, grossRequiredQty: true, conversionFactor: true } },
        tasks: { select: { id: true, phase: true, completed: true, dueDate: true } },
      },
    }),
    prisma.buffetEvent.findMany({
      where: {
        companyId: 'singleton',
        deletedAt: null,
        status: { in: ['pre_reserva', 'confirmado', 'em_execucao'] },
      },
      orderBy: [{ eventDate: 'asc' }],
      include: {
        client: { select: { fullName: true } },
        buffetPackage: { select: { id: true, code: true, name: true } },
        eventContracts: {
          where: { deletedAt: null, status: { not: 'cancelado' } },
          orderBy: [{ createdAt: 'desc' }],
          take: 1,
          select: { id: true, code: true, status: true },
        },
      },
    }),
    prisma.buffetPackage.findMany({
      where: { companyId: 'singleton', deletedAt: null, active: true },
      orderBy: [{ name: 'asc' }],
      select: { id: true, code: true, name: true, eventProfile: true },
    }),
    prisma.recipe.findMany({
      where: { companyId: 'singleton', deletedAt: null, active: true },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
      select: { id: true, code: true, name: true, category: true, yieldPortions: true, yieldUnit: true },
    }),
  ]);

  const allSupplyIds = orders.flatMap((o) => o.ingredients.map((i) => i.supplyItemId));
  const stockMap = await computeLiveStockMap(prisma, allSupplyIds);

  const eventIdsWithOrders = new Set(
    orders.filter((o) => o.status !== 'cancelada').map((o) => o.buffetEventId),
  );

  const mappedOrders = orders.map((order) => {
    const progress = summarizeProductionProgress(order.tasks);
    const dishesReady = order.dishes.filter(
      (d) => d.status === 'pronto' || d.status === 'servido',
    ).length;

    let shortagesCount = 0;
    for (const ing of order.ingredients) {
      const stock = stockMap.get(ing.supplyItemId) ?? { onHandQty: 0, freeAvailableQty: 0 };
      const balance = calculateIngredientStockBalance({
        grossRequiredQty: ing.grossRequiredQty,
        conversionFactor: ing.conversionFactor,
        onHandQty: stock.onHandQty,
        freeAvailableQty: stock.freeAvailableQty,
      });
      if (balance.shortageQty > 0.0001) shortagesCount += 1;
    }

    return {
      id: order.id,
      code: order.code,
      title: order.title,
      status: order.status,
      buffetEventId: order.buffetEventId,
      eventCode: order.buffetEvent.code,
      eventTitle: order.eventTitle,
      eventDate: order.eventDate,
      startTime: order.startTime,
      endTime: order.endTime,
      venueName: order.venueName,
      clientName: order.clientName,
      contractId: order.contractId,
      contractCode: order.contract?.code ?? '',
      packageId: order.packageId,
      packageName: order.buffetPackage?.name ?? '',
      requisitionId: order.requisitionId,
      requisitionCode: order.requisition?.code ?? '',
      requisitionStatus: order.requisition?.status ?? '',
      adultsCount: order.adultsCount,
      childrenCount: order.childrenCount,
      guestCount: order.guestCount,
      responsibleName: order.responsibleName,
      hasDietaryAlerts: order.dietarySummary.trim().length > 0,
      dishesCount: order.dishes.length,
      dishesReadyCount: dishesReady,
      ingredientsCount: order.ingredients.length,
      shortagesCount,
      progress,
      createdAt: order.createdAt.toISOString(),
      updatedAt: order.updatedAt.toISOString(),
    };
  });

  const activeOrders = mappedOrders.filter((o) => o.status !== 'cancelada');
  const kpis = {
    totalOrders: mappedOrders.length,
    inKitchenCount: activeOrders.filter(
      (o) => o.status === 'planejada' || o.status === 'em_preparo',
    ).length,
    readyForDayDCount: activeOrders.filter((o) => o.status === 'pronta_dia_d').length,
    pendingTasksCount: activeOrders
      .filter((o) => o.status !== 'concluida')
      .reduce((acc, o) => acc + o.progress.pendingCount, 0),
    shortageOrdersCount: activeOrders.filter((o) => o.shortagesCount > 0 && !o.requisitionId).length,
    upcomingEventsWithoutOrder: events.filter((ev) => !eventIdsWithOrders.has(ev.id)).length,
  };

  return {
    kpis,
    orders: mappedOrders,
    events: events.map((ev) => ({
      id: ev.id,
      code: ev.code,
      title: ev.title,
      eventType: ev.eventType,
      eventDate: ev.eventDate,
      startTime: ev.startTime,
      endTime: ev.endTime,
      venueName: ev.venueName,
      clientName: ev.client.fullName,
      adultsCount: ev.adultsCount,
      childrenCount: ev.childrenCount,
      guestCount: ev.guestCount,
      packageId: ev.packageId,
      packageName: ev.buffetPackage?.name ?? '',
      contractId: ev.eventContracts[0]?.id ?? null,
      contractCode: ev.eventContracts[0]?.code ?? '',
      hasProductionOrder: eventIdsWithOrders.has(ev.id),
    })),
    packages,
    recipes,
  };
}

export async function getProductionOrderDetail(prisma: PrismaClient, id: string) {
  const order = await prisma.productionOrder.findFirst({
    where: { id, companyId: 'singleton', deletedAt: null },
    include: {
      buffetEvent: {
        include: {
          client: { select: { id: true, fullName: true, phones: true } },
          timelineItems: { orderBy: [{ time: 'asc' }, { sortOrder: 'asc' }] },
          guests: {
            where: { dietaryNotes: { not: '' } },
            select: { id: true, name: true, ageGroup: true, dietaryNotes: true },
          },
        },
      },
      contract: { select: { id: true, code: true, title: true, status: true } },
      buffetPackage: { select: { id: true, code: true, name: true, serviceFormat: true } },
      requisition: { select: { id: true, code: true, status: true } },
      dishes: { orderBy: [{ station: 'asc' }, { sortOrder: 'asc' }] },
      ingredients: { orderBy: [{ storageLocation: 'asc' }, { sortOrder: 'asc' }] },
      tasks: { orderBy: [{ dueDate: 'asc' }, { scheduledTime: 'asc' }, { sortOrder: 'asc' }] },
    },
  });

  if (!order) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Ordem de produção não encontrada.', 404);
  }

  const stockMap = await computeLiveStockMap(
    prisma,
    order.ingredients.map((i) => i.supplyItemId),
  );

  const enrichedIngredients = order.ingredients.map((ing) => {
    const stock = stockMap.get(ing.supplyItemId) ?? { onHandQty: 0, freeAvailableQty: 0 };
    const balance = calculateIngredientStockBalance({
      grossRequiredQty: ing.grossRequiredQty,
      conversionFactor: ing.conversionFactor,
      onHandQty: stock.onHandQty,
      freeAvailableQty: stock.freeAvailableQty,
    });
    let sourceRecipes: string[];
    try {
      sourceRecipes = JSON.parse(ing.sourceRecipesJson) as string[];
    } catch {
      sourceRecipes = [];
    }
    return {
      ...ing,
      sourceRecipes,
      onHandQty: balance.onHandQty,
      freeAvailableQty: balance.freeAvailableQty,
      shortageQty: balance.shortageQty,
      purchaseUnitsToBuy: balance.purchaseUnitsToBuy,
      stockStatus: balance.stockStatus,
    };
  });

  let timelineSummary: Array<{ time: string; title: string; responsibleName: string }>;
  if (order.buffetEvent.timelineItems.length > 0) {
    timelineSummary = order.buffetEvent.timelineItems.map((t) => ({
      time: t.time,
      title: t.title,
      responsibleName: t.responsibleName,
    }));
  } else {
    try {
      timelineSummary = JSON.parse(order.timelineSummaryJson) as Array<{
        time: string;
        title: string;
        responsibleName: string;
      }>;
    } catch {
      timelineSummary = [];
    }
  }

  const progress = summarizeProductionProgress(order.tasks);

  return {
    item: {
      ...order,
      ingredients: enrichedIngredients,
      timelineSummary,
      progress,
      guestDietaryList: order.buffetEvent.guests,
    },
  };
}

export async function createProductionOrderTx(
  db: PrismaDbClient,
  payload: ProductionOrderCreatePayload,
  actor: FinanceActor,
) {
  const event = await db.buffetEvent.findFirst({
    where: { id: payload.buffetEventId, companyId: 'singleton', deletedAt: null },
    include: {
      client: { select: { fullName: true } },
      timelineItems: { orderBy: [{ time: 'asc' }, { sortOrder: 'asc' }] },
      guests: {
        where: { dietaryNotes: { not: '' } },
        select: { name: true, dietaryNotes: true },
      },
      eventContracts: {
        where: { deletedAt: null, status: { not: 'cancelado' } },
        orderBy: [{ createdAt: 'desc' }],
        take: 1,
        select: { id: true, code: true },
      },
    },
  });

  if (!event) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Evento da agenda não encontrado.', 404);
  }

  const resolvedPackageId = payload.packageId ?? event.packageId ?? null;
  const resolvedContractId = payload.contractId ?? event.eventContracts[0]?.id ?? null;
  const adultsCount = payload.adultsCount ?? event.adultsCount;
  const childrenCount = payload.childrenCount ?? event.childrenCount;
  const guestCount = Math.max(0, adultsCount + childrenCount);

  const guestRestrictions = event.guests
    .filter((g) => g.dietaryNotes.trim().length > 0)
    .map((g) => `${g.name}: ${g.dietaryNotes.trim()}`);
  const combinedDietary = [payload.dietarySummary.trim(), ...guestRestrictions]
    .filter(Boolean)
    .join('\n');

  const breakdown = await computeProductionMenuBreakdown(db, {
    packageId: resolvedPackageId,
    customRecipeIds: payload.customRecipeIds,
    adultsCount,
    childrenCount,
  });

  const code = await nextDocumentCode(db, 'PRODUCTION_ORDER', 'PROD-');
  const title = payload.title.trim() || `Produção ${event.title}`;

  let requisitionId: string | null = null;
  if (payload.reserveStockImmediately && breakdown.ingredients.length > 0) {
    const req = await createEventRequisitionTx(
      db,
      {
        clientEventRecordId: event.clientEventRecordId ?? null,
        eventTitle: event.title,
        eventDate: event.eventDate,
        guestCount,
        adultsCount,
        childrenCount,
        recipeId: null,
        packageId: resolvedPackageId,
        responsibleName: payload.responsibleName || actor.name || 'Cozinha ZiNC Buffet',
        notes: `Gerada automaticamente pela ficha de produção ${code}.`,
        reserveImmediately: true,
        items: breakdown.ingredients.map((ing) => ({
          supplyItemId: ing.supplyItemId,
          preferredLotId: null,
          requestedQtyConsumption: ing.grossRequiredQty,
          notes: `Pratos: ${ing.sourceRecipes.join(', ')}`,
        })),
      },
      actor,
    );
    requisitionId = req.id;
  }

  const timelineSnapshot = event.timelineItems.map((t) => ({
    time: t.time,
    title: t.title,
    responsibleName: t.responsibleName,
  }));

  const created = await db.productionOrder.create({
    data: {
      companyId: 'singleton',
      code,
      title,
      status: 'planejada',
      buffetEventId: event.id,
      contractId: resolvedContractId,
      packageId: resolvedPackageId,
      requisitionId,
      eventTitle: event.title,
      eventDate: event.eventDate,
      startTime: event.startTime,
      endTime: event.endTime,
      venueName: event.venueName,
      clientName: event.client.fullName,
      adultsCount,
      childrenCount,
      guestCount,
      responsibleName: payload.responsibleName || actor.name || '',
      dietarySummary: combinedDietary,
      kitchenNotes: [payload.kitchenNotes, event.menuNotes].filter(Boolean).join('\n'),
      timelineSummaryJson: JSON.stringify(timelineSnapshot),
      createdByUserId: actor.userId ?? null,
      createdByName: actor.name ?? '',
      dishes: {
        create: breakdown.dishes,
      },
      ingredients: {
        create: breakdown.ingredients.map((ing) => ({
          supplyItemId: ing.supplyItemId,
          supplyCode: ing.supplyCode,
          supplyName: ing.supplyName,
          consumptionUnit: ing.consumptionUnit,
          purchaseUnit: ing.purchaseUnit,
          conversionFactor: ing.conversionFactor,
          storageLocation: ing.storageLocation,
          grossRequiredQty: ing.grossRequiredQty,
          netRequiredQty: ing.netRequiredQty,
          sourceRecipesJson: JSON.stringify(ing.sourceRecipes),
          notes: ing.notes,
          sortOrder: ing.sortOrder,
        })),
      },
      tasks: {
        create: DEFAULT_KITCHEN_PRODUCTION_TASKS.map((tpl, idx) => ({
          phase: tpl.phase,
          station: tpl.station,
          title: tpl.title,
          dueDate: shiftIsoDate(
            event.eventDate,
            -(PRODUCTION_TASK_PHASE_DAYS_BEFORE[tpl.phase] ?? 0),
          ),
          scheduledTime: tpl.scheduledTime,
          responsibleName: tpl.responsibleName,
          completed: false,
          notes: tpl.notes,
          sortOrder: idx,
        })),
      },
    },
    include: {
      dishes: true,
      ingredients: true,
      tasks: true,
      requisition: { select: { id: true, code: true, status: true } },
    },
  });

  return created;
}

export async function updateProductionOrderTx(
  db: PrismaDbClient,
  id: string,
  payload: ProductionOrderUpdatePayload,
) {
  const existing = await db.productionOrder.findFirst({
    where: { id, companyId: 'singleton', deletedAt: null },
    include: { dishes: true },
  });
  if (!existing) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Ordem de produção não encontrada.', 404);
  }

  const nextPackageId =
    payload.packageId !== undefined ? payload.packageId : existing.packageId;
  const guestCount = Math.max(0, payload.adultsCount + payload.childrenCount);

  if (payload.recalculateFromMenu) {
    const existingDishRecipeIds = existing.dishes
      .map((d) => d.recipeId)
      .filter((rid): rid is string => Boolean(rid));
    const breakdown = await computeProductionMenuBreakdown(db, {
      packageId: nextPackageId,
      customRecipeIds: existingDishRecipeIds,
      adultsCount: payload.adultsCount,
      childrenCount: payload.childrenCount,
    });

    await db.productionOrderDish.deleteMany({ where: { productionOrderId: id } });
    await db.productionOrderIngredient.deleteMany({ where: { productionOrderId: id } });

    if (breakdown.dishes.length > 0) {
      await db.productionOrderDish.createMany({
        data: breakdown.dishes.map((d) => ({ ...d, productionOrderId: id })),
      });
    }
    if (breakdown.ingredients.length > 0) {
      await db.productionOrderIngredient.createMany({
        data: breakdown.ingredients.map((ing) => ({
          productionOrderId: id,
          supplyItemId: ing.supplyItemId,
          supplyCode: ing.supplyCode,
          supplyName: ing.supplyName,
          consumptionUnit: ing.consumptionUnit,
          purchaseUnit: ing.purchaseUnit,
          conversionFactor: ing.conversionFactor,
          storageLocation: ing.storageLocation,
          grossRequiredQty: ing.grossRequiredQty,
          netRequiredQty: ing.netRequiredQty,
          sourceRecipesJson: JSON.stringify(ing.sourceRecipes),
          notes: ing.notes,
          sortOrder: ing.sortOrder,
        })),
      });
    }
  }

  return db.productionOrder.update({
    where: { id },
    data: {
      title: payload.title,
      packageId: nextPackageId,
      adultsCount: payload.adultsCount,
      childrenCount: payload.childrenCount,
      guestCount,
      responsibleName: payload.responsibleName,
      dietarySummary: payload.dietarySummary,
      kitchenNotes: payload.kitchenNotes,
    },
  });
}

export async function generateRequisitionFromProductionTx(
  db: PrismaDbClient,
  productionOrderId: string,
  reserveImmediately: boolean,
  actor: FinanceActor,
) {
  const order = await db.productionOrder.findFirst({
    where: { id: productionOrderId, companyId: 'singleton', deletedAt: null },
    include: {
      buffetEvent: { select: { clientEventRecordId: true } },
      ingredients: true,
    },
  });
  if (!order) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Ordem de produção não encontrada.', 404);
  }
  if (order.requisitionId) {
    throw new AppError(
      ErrorCode.CONFLICT,
      'Esta ordem de produção já possui uma requisição de estoque vinculada.',
      409,
    );
  }
  if (order.ingredients.length === 0) {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      'Não há insumos calculados nesta ficha operacional para requisitar no estoque.',
      400,
    );
  }

  const req = await createEventRequisitionTx(
    db,
    {
      clientEventRecordId: order.buffetEvent.clientEventRecordId ?? null,
      eventTitle: order.eventTitle,
      eventDate: order.eventDate,
      guestCount: order.guestCount,
      adultsCount: order.adultsCount,
      childrenCount: order.childrenCount,
      recipeId: null,
      packageId: order.packageId,
      responsibleName: order.responsibleName || actor.name || 'Cozinha ZiNC Buffet',
      notes: `Requisição gerada da ficha de produção ${order.code}.`,
      reserveImmediately,
      items: order.ingredients.map((ing) => ({
        supplyItemId: ing.supplyItemId,
        preferredLotId: null,
        requestedQtyConsumption: ing.grossRequiredQty,
        notes: `Ficha ${order.code}`,
      })),
    },
    actor,
  );

  await db.productionOrder.update({
    where: { id: order.id },
    data: { requisitionId: req.id },
  });

  return req;
}

export async function changeProductionStatusTx(
  db: PrismaDbClient,
  id: string,
  payload: ProductionOrderStatusPayload,
) {
  const existing = await db.productionOrder.findFirst({
    where: { id, companyId: 'singleton', deletedAt: null },
  });
  if (!existing) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Ordem de produção não encontrada.', 404);
  }

  return db.productionOrder.update({
    where: { id },
    data: {
      status: payload.status,
      kitchenNotes: payload.notes
        ? [existing.kitchenNotes, payload.notes].filter(Boolean).join('\n')
        : existing.kitchenNotes,
    },
  });
}

export async function updateProductionDishProgressTx(
  db: PrismaDbClient,
  orderId: string,
  dishId: string,
  payload: ProductionDishProgressPayload,
) {
  const dish = await db.productionOrderDish.findFirst({
    where: {
      id: dishId,
      productionOrderId: orderId,
      productionOrder: { companyId: 'singleton', deletedAt: null },
    },
  });
  if (!dish) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Prato da ficha operacional não encontrado.', 404);
  }

  const nextPrepared =
    payload.preparedPortions !== undefined
      ? payload.preparedPortions
      : payload.status === 'pronto' || payload.status === 'servido'
        ? dish.plannedPortions
        : dish.preparedPortions;

  return db.productionOrderDish.update({
    where: { id: dishId },
    data: {
      status: payload.status,
      preparedPortions: nextPrepared,
      notes: payload.notes !== undefined ? payload.notes : dish.notes,
    },
  });
}

export async function createProductionTaskTx(
  db: PrismaDbClient,
  orderId: string,
  payload: ProductionTaskCreatePayload,
) {
  const order = await db.productionOrder.findFirst({
    where: { id: orderId, companyId: 'singleton', deletedAt: null },
    select: { id: true, eventDate: true, _count: { select: { tasks: true } } },
  });
  if (!order) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Ordem de produção não encontrada.', 404);
  }

  const dueDate =
    payload.dueDate ||
    shiftIsoDate(
      order.eventDate,
      -(PRODUCTION_TASK_PHASE_DAYS_BEFORE[payload.phase as ProductionTaskPhase] ?? 0),
    );

  return db.productionOrderTask.create({
    data: {
      productionOrderId: orderId,
      phase: payload.phase,
      station: payload.station,
      title: payload.title,
      dueDate,
      scheduledTime: payload.scheduledTime,
      responsibleName: payload.responsibleName,
      notes: payload.notes,
      completed: false,
      sortOrder: order._count.tasks,
    },
  });
}

export async function toggleProductionTaskTx(
  db: PrismaDbClient,
  orderId: string,
  taskId: string,
  payload: ProductionTaskTogglePayload,
  actor: FinanceActor,
) {
  const task = await db.productionOrderTask.findFirst({
    where: {
      id: taskId,
      productionOrderId: orderId,
      productionOrder: { companyId: 'singleton', deletedAt: null },
    },
  });
  if (!task) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Tarefa do checklist da cozinha não encontrada.', 404);
  }

  return db.productionOrderTask.update({
    where: { id: taskId },
    data: {
      completed: payload.completed,
      completedAt: payload.completed ? new Date() : null,
      completedByName: payload.completed ? actor.name ?? '' : '',
      notes: payload.notes !== undefined ? payload.notes : task.notes,
    },
  });
}

export async function deleteProductionTaskTx(
  db: PrismaDbClient,
  orderId: string,
  taskId: string,
) {
  const task = await db.productionOrderTask.findFirst({
    where: {
      id: taskId,
      productionOrderId: orderId,
      productionOrder: { companyId: 'singleton', deletedAt: null },
    },
  });
  if (!task) {
    throw new AppError(ErrorCode.NOT_FOUND, 'Tarefa do checklist da cozinha não encontrada.', 404);
  }

  await db.productionOrderTask.delete({ where: { id: taskId } });
  return { deleted: true };
}

export async function generateProductionOrderPdfForId(prisma: PrismaClient, id: string) {
  const [detailRes, company] = await Promise.all([
    getProductionOrderDetail(prisma, id),
    prisma.company.findUnique({ where: { id: 'singleton' } }),
  ]);

  const item = detailRes.item;
  const buffer = buildProductionOrderPdfBuffer({
    code: item.code,
    title: item.title,
    status: item.status,
    eventTitle: item.eventTitle,
    eventDate: item.eventDate,
    startTime: item.startTime,
    endTime: item.endTime,
    venueName: item.venueName,
    clientName: item.clientName,
    contractCode: item.contract?.code ?? '',
    packageName: item.buffetPackage?.name ?? '',
    requisitionCode: item.requisition?.code ?? '',
    adultsCount: item.adultsCount,
    childrenCount: item.childrenCount,
    guestCount: item.guestCount,
    responsibleName: item.responsibleName,
    dietarySummary: item.dietarySummary,
    kitchenNotes: item.kitchenNotes,
    companyName: company?.tradeName ?? 'ZiNC Buffet',
    companyCnpj: company?.cnpj ?? '',
    dishes: item.dishes,
    ingredients: item.ingredients,
    tasks: item.tasks,
    timeline: item.timelineSummary,
  });

  return {
    order: item,
    buffer,
    fileName: `${item.code}-ficha-operacional.pdf`,
  };
}

export async function archiveProductionPdfAttachment(
  prisma: PrismaClient,
  dataPaths: DataPaths,
  id: string,
  actor: FinanceActor,
) {
  const { order, buffer, fileName } = await generateProductionOrderPdfForId(prisma, id);
  return createAttachmentRecord(
    prisma,
    dataPaths,
    {
      entityType: 'ProductionOrder',
      entityId: order.id,
      category: 'documento',
      title: `${order.code} — Ficha Operacional (${order.eventTitle})`,
      fileName,
      mimeType: 'application/pdf',
      dataBase64: buffer.toString('base64'),
    },
    actor,
  );
}
