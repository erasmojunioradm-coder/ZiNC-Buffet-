import type { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import {
  AppError,
  ErrorCode,
  applyPercentageAdjustmentCents,
  buffetPackagePayloadSchema,
  bulkPriceAdjustSchema,
  calculateLossPercent,
  calculatePackageEconomics,
  calculateRecipeTotals,
  calculateUnitConsumptionCost,
  extraServicePayloadSchema,
  recipePayloadSchema,
  supplyItemPayloadSchema,
} from '@zinc/shared';
import { requireAnyPermission, requirePermission } from '../auth/session.js';
import { recordAudit } from '../services/audit.js';
import {
  nextDocumentCode,
  recalculatePackagesForRecipes,
  recalculateRecipesForSupplies,
} from '../services/culinary-recalc.js';

function serializeSupply(item: {
  id: string;
  code: string;
  name: string;
  supplyGroup: string;
  categoryLabel: string;
  purchaseUnit: string;
  consumptionUnit: string;
  conversionFactor: number;
  yieldPercent: number;
  purchaseCostCents: number;
  defaultShelfLifeDays: number;
  minStockConsumption: number;
  storageLocation: string;
  supplierName: string;
  barcode: string;
  allergenInfo: string;
  notes: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
  _count?: { recipeIngredients: number };
}) {
  const unitCosts = calculateUnitConsumptionCost(
    item.purchaseCostCents,
    item.conversionFactor,
    item.yieldPercent,
  );
  return {
    id: item.id,
    code: item.code,
    name: item.name,
    supplyGroup: item.supplyGroup,
    categoryLabel: item.categoryLabel,
    purchaseUnit: item.purchaseUnit,
    consumptionUnit: item.consumptionUnit,
    conversionFactor: item.conversionFactor,
    yieldPercent: item.yieldPercent,
    lossPercent: unitCosts.lossPercent,
    purchaseCostCents: item.purchaseCostCents,
    grossConsumptionUnitCostCents: Math.round(unitCosts.grossCostPerConsumptionUnitCents * 100) / 100,
    netConsumptionUnitCostCents: Math.round(unitCosts.netCostPerConsumptionUnitCents * 100) / 100,
    defaultShelfLifeDays: item.defaultShelfLifeDays,
    minStockConsumption: item.minStockConsumption,
    storageLocation: item.storageLocation,
    supplierName: item.supplierName,
    barcode: item.barcode,
    allergenInfo: item.allergenInfo,
    notes: item.notes,
    active: item.active,
    recipesCount: item._count?.recipeIngredients ?? 0,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

function serializeRecipe(recipe: {
  id: string;
  code: string;
  name: string;
  category: string;
  serviceFormat: string;
  prepSummary: string;
  yieldPortions: number;
  yieldUnit: string;
  adultAvgConsumption: number;
  childAvgConsumption: number;
  cakeMass: string;
  cakeFilling: string;
  totalCostCents: number;
  costPerPortionCents: number;
  costPerAdultCents: number;
  costPerChildCents: number;
  notes: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
  ingredients: Array<{
    id: string;
    supplyItemId: string;
    grossQuantity: number;
    netQuantity: number;
    unit: string;
    notes: string;
    sortOrder: number;
    supplyItem: {
      id: string;
      code: string;
      name: string;
      purchaseUnit: string;
      consumptionUnit: string;
      conversionFactor: number;
      yieldPercent: number;
      purchaseCostCents: number;
    };
  }>;
  _count?: { packageItems: number };
}) {
  const totals = calculateRecipeTotals({
    yieldPortions: recipe.yieldPortions,
    adultAvgConsumption: recipe.adultAvgConsumption,
    childAvgConsumption: recipe.childAvgConsumption,
    ingredients: recipe.ingredients.map((ing) => ({
      grossQuantity: ing.grossQuantity,
      netQuantity: ing.netQuantity,
      purchaseCostCents: ing.supplyItem.purchaseCostCents,
      conversionFactor: ing.supplyItem.conversionFactor,
    })),
  });

  return {
    id: recipe.id,
    code: recipe.code,
    name: recipe.name,
    category: recipe.category,
    serviceFormat: recipe.serviceFormat,
    prepSummary: recipe.prepSummary,
    yieldPortions: recipe.yieldPortions,
    yieldUnit: recipe.yieldUnit,
    adultAvgConsumption: recipe.adultAvgConsumption,
    childAvgConsumption: recipe.childAvgConsumption,
    cakeMass: recipe.cakeMass,
    cakeFilling: recipe.cakeFilling,
    totalCostCents: totals.totalCostCents,
    costPerPortionCents: totals.costPerPortionCents,
    costPerAdultCents: totals.costPerAdultCents,
    costPerChildCents: totals.costPerChildCents,
    avgLossPercent: totals.avgLossPercent,
    totalGrossQuantity: totals.totalGrossQuantity,
    totalNetQuantity: totals.totalNetQuantity,
    notes: recipe.notes,
    active: recipe.active,
    packagesCount: recipe._count?.packageItems ?? 0,
    ingredients: recipe.ingredients.map((ing, idx) => ({
      id: ing.id,
      supplyItemId: ing.supplyItemId,
      supplyCode: ing.supplyItem.code,
      supplyName: ing.supplyItem.name,
      grossQuantity: ing.grossQuantity,
      netQuantity: ing.netQuantity,
      lossPercent: calculateLossPercent(ing.grossQuantity, ing.netQuantity),
      unit: ing.unit || ing.supplyItem.consumptionUnit,
      estimatedCostCents: totals.ingredientCostsCents[idx] ?? 0,
      notes: ing.notes,
      sortOrder: ing.sortOrder,
    })),
    createdAt: recipe.createdAt.toISOString(),
    updatedAt: recipe.updatedAt.toISOString(),
  };
}

function serializePackage(pkg: {
  id: string;
  code: string;
  name: string;
  eventProfile: string;
  serviceFormat: string;
  description: string;
  customizable: boolean;
  basePricePerGuestCents: number;
  childPriceCents: number;
  minGuests: number;
  estimatedCostPerGuestCents: number;
  notes: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
  items: Array<{
    id: string;
    recipeId: string;
    category: string;
    servingsMultiplier: number;
    notes: string;
    sortOrder: number;
    recipe: {
      id: string;
      code: string;
      name: string;
      category: string;
      costPerAdultCents: number;
      costPerChildCents: number;
      cakeMass: string;
      cakeFilling: string;
      deletedAt: Date | null;
    };
  }>;
}) {
  const activeItems = pkg.items.filter((it) => !it.recipe.deletedAt);
  const economics = calculatePackageEconomics({
    basePricePerGuestCents: pkg.basePricePerGuestCents,
    minGuests: pkg.minGuests,
    items: activeItems.map((it) => ({
      costPerAdultCents: it.recipe.costPerAdultCents,
      costPerChildCents: it.recipe.costPerChildCents,
      servingsMultiplier: it.servingsMultiplier,
    })),
  });

  return {
    id: pkg.id,
    code: pkg.code,
    name: pkg.name,
    eventProfile: pkg.eventProfile,
    serviceFormat: pkg.serviceFormat,
    description: pkg.description,
    customizable: pkg.customizable,
    basePricePerGuestCents: pkg.basePricePerGuestCents,
    childPriceCents: pkg.childPriceCents,
    minGuests: pkg.minGuests,
    estimatedCostPerGuestCents: economics.estimatedCostPerGuestCents,
    estimatedCostPerChildCents: economics.estimatedCostPerChildCents,
    estimatedMarginPerGuestCents: economics.estimatedMarginPerGuestCents,
    estimatedMarginPercent: economics.estimatedMarginPercent,
    estimatedMinRevenueCents: economics.estimatedMinRevenueCents,
    estimatedMinCostCents: economics.estimatedMinCostCents,
    notes: pkg.notes,
    active: pkg.active,
    items: activeItems.map((it) => ({
      id: it.id,
      recipeId: it.recipeId,
      recipeCode: it.recipe.code,
      recipeName: it.recipe.name,
      category: it.category,
      servingsMultiplier: it.servingsMultiplier,
      costPerAdultCents: Math.round(it.recipe.costPerAdultCents * it.servingsMultiplier),
      costPerChildCents: Math.round(it.recipe.costPerChildCents * it.servingsMultiplier),
      cakeMass: it.recipe.cakeMass,
      cakeFilling: it.recipe.cakeFilling,
      notes: it.notes,
      sortOrder: it.sortOrder,
    })),
    createdAt: pkg.createdAt.toISOString(),
    updatedAt: pkg.updatedAt.toISOString(),
  };
}

function serializeExtraService(srv: {
  id: string;
  code: string;
  name: string;
  category: string;
  pricingMode: string;
  salePriceCents: number;
  estimatedCostCents: number;
  minQuantity: number;
  description: string;
  notes: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}) {
  const marginCents = srv.salePriceCents - srv.estimatedCostCents;
  const marginPercent =
    srv.salePriceCents > 0
      ? Math.round((marginCents / srv.salePriceCents) * 10000) / 100
      : 0;

  return {
    id: srv.id,
    code: srv.code,
    name: srv.name,
    category: srv.category,
    pricingMode: srv.pricingMode,
    salePriceCents: srv.salePriceCents,
    estimatedCostCents: srv.estimatedCostCents,
    marginCents,
    marginPercent,
    minQuantity: srv.minQuantity,
    description: srv.description,
    notes: srv.notes,
    active: srv.active,
    createdAt: srv.createdAt.toISOString(),
    updatedAt: srv.updatedAt.toISOString(),
  };
}

export function registerCulinaryRoutes(app: FastifyInstance, prisma: PrismaClient): void {
  // =========================================================================
  // 1. INSUMOS E INGREDIENTES (/api/v1/supplies)
  // =========================================================================

  app.get('/api/v1/supplies', async (request) => {
    requireAnyPermission(request, ['menus:view', 'inventory:view', 'production:view']);
    const query = (request.query ?? {}) as { q?: string; group?: string; activeOnly?: string };
    const search = (query.q ?? '').trim().toLowerCase();

    const rows = await prisma.supplyItem.findMany({
      where: {
        companyId: 'singleton',
        deletedAt: null,
        ...(query.group ? { supplyGroup: query.group } : {}),
        ...(query.activeOnly === 'true' ? { active: true } : {}),
      },
      include: {
        _count: {
          select: { recipeIngredients: true },
        },
      },
      orderBy: [{ name: 'asc' }],
    });

    const filtered = search
      ? rows.filter(
          (r) =>
            r.name.toLowerCase().includes(search) ||
            r.code.toLowerCase().includes(search) ||
            r.categoryLabel.toLowerCase().includes(search) ||
            r.supplierName.toLowerCase().includes(search),
        )
      : rows;

    return filtered.map(serializeSupply);
  });

  app.post('/api/v1/supplies', async (request, reply) => {
    const auth = requireAnyPermission(request, ['menus:create', 'inventory:create']);
    const input = supplyItemPayloadSchema.parse(request.body);

    const created = await prisma.$transaction(async (tx) => {
      const code = input.code?.trim() || (await nextDocumentCode(tx, 'SUPPLY', 'INS-'));
      return tx.supplyItem.create({
        data: {
          companyId: 'singleton',
          code,
          name: input.name,
          supplyGroup: input.supplyGroup,
          categoryLabel: input.categoryLabel,
          purchaseUnit: input.purchaseUnit,
          consumptionUnit: input.consumptionUnit,
          conversionFactor: input.conversionFactor,
          yieldPercent: input.yieldPercent,
          purchaseCostCents: input.purchaseCostCents,
          defaultShelfLifeDays: input.defaultShelfLifeDays,
          minStockConsumption: input.minStockConsumption,
          storageLocation: input.storageLocation,
          supplierName: input.supplierName,
          barcode: input.barcode,
          allergenInfo: input.allergenInfo,
          notes: input.notes,
          active: input.active,
        },
        include: { _count: { select: { recipeIngredients: true } } },
      });
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'SUPPLY_CREATED',
      entityType: 'SupplyItem',
      entityId: created.id,
      summary: `Insumo "${created.name}" (${created.code}) cadastrado no ZiNC Buffet.`,
      after: {
        code: created.code,
        name: created.name,
        purchaseCostCents: created.purchaseCostCents,
      },
      ipAddress: request.ip,
    });

    return reply.status(201).send(serializeSupply(created));
  });

  app.put('/api/v1/supplies/:id', async (request) => {
    const auth = requireAnyPermission(request, ['menus:edit', 'inventory:edit']);
    const { id } = request.params as { id: string };
    const input = supplyItemPayloadSchema.parse(request.body);

    const existing = await prisma.supplyItem.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Insumo não encontrado.', 404);
    }

    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.supplyItem.update({
        where: { id },
        data: {
          code: input.code?.trim() || existing.code,
          name: input.name,
          supplyGroup: input.supplyGroup,
          categoryLabel: input.categoryLabel,
          purchaseUnit: input.purchaseUnit,
          consumptionUnit: input.consumptionUnit,
          conversionFactor: input.conversionFactor,
          yieldPercent: input.yieldPercent,
          purchaseCostCents: input.purchaseCostCents,
          defaultShelfLifeDays: input.defaultShelfLifeDays,
          minStockConsumption: input.minStockConsumption,
          storageLocation: input.storageLocation,
          supplierName: input.supplierName,
          barcode: input.barcode,
          allergenInfo: input.allergenInfo,
          notes: input.notes,
          active: input.active,
        },
        include: { _count: { select: { recipeIngredients: true } } },
      });

      const recalc = await recalculateRecipesForSupplies(tx, [id]);
      return { updated, recalc };
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'SUPPLY_UPDATED',
      entityType: 'SupplyItem',
      entityId: id,
      summary: `Insumo "${result.updated.name}" atualizado (${result.recalc.updatedRecipeIds.length} ficha(s) e ${result.recalc.updatedPackageIds.length} pacote(s) recalculado(s)).`,
      before: {
        purchaseCostCents: existing.purchaseCostCents,
        conversionFactor: existing.conversionFactor,
        yieldPercent: existing.yieldPercent,
      },
      after: {
        purchaseCostCents: result.updated.purchaseCostCents,
        conversionFactor: result.updated.conversionFactor,
        yieldPercent: result.updated.yieldPercent,
      },
      ipAddress: request.ip,
    });

    return serializeSupply(result.updated);
  });

  app.post('/api/v1/supplies/bulk-adjust', async (request) => {
    const auth = requireAnyPermission(request, ['menus:edit', 'inventory:edit']);
    const body = bulkPriceAdjustSchema.parse(request.body);

    const targets = await prisma.supplyItem.findMany({
      where: {
        companyId: 'singleton',
        deletedAt: null,
        active: true,
        ...(body.ids && body.ids.length > 0 ? { id: { in: body.ids } } : {}),
        ...(body.supplyGroup ? { supplyGroup: body.supplyGroup } : {}),
      },
    });

    if (targets.length === 0) {
      return { updatedCount: 0, updatedRecipeCount: 0, updatedPackageCount: 0 };
    }

    const recalcResult = await prisma.$transaction(async (tx) => {
      for (const item of targets) {
        const nextCost = applyPercentageAdjustmentCents(item.purchaseCostCents, body.percent);
        await tx.supplyItem.update({
          where: { id: item.id },
          data: { purchaseCostCents: nextCost },
        });
      }
      return recalculateRecipesForSupplies(
        tx,
        targets.map((t) => t.id),
      );
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'SUPPLY_BULK_PRICE_ADJUSTED',
      entityType: 'SupplyItem',
      summary: `Reajuste em massa de ${body.percent}% aplicado em ${targets.length} insumo(s) (${body.reason}).`,
      after: {
        percent: body.percent,
        updatedCount: targets.length,
        updatedRecipes: recalcResult.updatedRecipeIds.length,
        updatedPackages: recalcResult.updatedPackageIds.length,
      },
      ipAddress: request.ip,
    });

    return {
      updatedCount: targets.length,
      updatedRecipeCount: recalcResult.updatedRecipeIds.length,
      updatedPackageCount: recalcResult.updatedPackageIds.length,
    };
  });

  app.delete('/api/v1/supplies/:id', async (request) => {
    const auth = requireAnyPermission(request, ['menus:delete', 'inventory:delete']);
    const { id } = request.params as { id: string };

    const existing = await prisma.supplyItem.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
      include: {
        recipeIngredients: {
          where: { recipe: { deletedAt: null } },
          select: { id: true },
        },
      },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Insumo não encontrado.', 404);
    }

    if (existing.recipeIngredients.length > 0) {
      throw new AppError(
        ErrorCode.CONFLICT,
        'Este insumo está vinculado a fichas técnicas ativas. Remova ou substitua nas fichas antes de inativar.',
        409,
      );
    }

    await prisma.supplyItem.update({
      where: { id },
      data: { deletedAt: new Date(), active: false },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'SUPPLY_DELETED',
      entityType: 'SupplyItem',
      entityId: id,
      summary: `Insumo "${existing.name}" inativado.`,
      ipAddress: request.ip,
    });

    return { ok: true };
  });

  // =========================================================================
  // 2. FICHAS TÉCNICAS DE PRATOS E BEBIDAS (/api/v1/recipes)
  // =========================================================================

  app.get('/api/v1/recipes', async (request) => {
    requireAnyPermission(request, ['menus:view', 'production:view']);
    const query = (request.query ?? {}) as { q?: string; category?: string };
    const search = (query.q ?? '').trim().toLowerCase();

    const rows = await prisma.recipe.findMany({
      where: {
        companyId: 'singleton',
        deletedAt: null,
        ...(query.category ? { category: query.category } : {}),
      },
      include: {
        ingredients: {
          orderBy: { sortOrder: 'asc' },
          include: {
            supplyItem: {
              select: {
                id: true,
                code: true,
                name: true,
                purchaseUnit: true,
                consumptionUnit: true,
                conversionFactor: true,
                yieldPercent: true,
                purchaseCostCents: true,
              },
            },
          },
        },
        _count: { select: { packageItems: true } },
      },
      orderBy: [{ name: 'asc' }],
    });

    const filtered = search
      ? rows.filter(
          (r) =>
            r.name.toLowerCase().includes(search) ||
            r.code.toLowerCase().includes(search) ||
            r.cakeMass.toLowerCase().includes(search) ||
            r.cakeFilling.toLowerCase().includes(search) ||
            r.ingredients.some((i) => i.supplyItem.name.toLowerCase().includes(search)),
        )
      : rows;

    return filtered.map(serializeRecipe);
  });

  app.post('/api/v1/recipes', async (request, reply) => {
    const auth = requirePermission(request, 'menus:create');
    const input = recipePayloadSchema.parse(request.body);

    const supplyIds = Array.from(new Set(input.ingredients.map((i) => i.supplyItemId)));
    const supplies = await prisma.supplyItem.findMany({
      where: { id: { in: supplyIds }, companyId: 'singleton', deletedAt: null },
    });
    const supplyMap = new Map(supplies.map((s) => [s.id, s]));
    for (const ing of input.ingredients) {
      if (!supplyMap.has(ing.supplyItemId)) {
        throw new AppError(
          ErrorCode.VALIDATION_ERROR,
          'Um dos insumos selecionados não foi encontrado.',
          400,
        );
      }
    }

    const totals = calculateRecipeTotals({
      yieldPortions: input.yieldPortions,
      adultAvgConsumption: input.adultAvgConsumption,
      childAvgConsumption: input.childAvgConsumption,
      ingredients: input.ingredients.map((ing) => {
        const sup = supplyMap.get(ing.supplyItemId)!;
        return {
          grossQuantity: ing.grossQuantity,
          netQuantity: ing.netQuantity,
          purchaseCostCents: sup.purchaseCostCents,
          conversionFactor: sup.conversionFactor,
        };
      }),
    });

    const created = await prisma.$transaction(async (tx) => {
      const code = input.code?.trim() || (await nextDocumentCode(tx, 'RECIPE', 'FIC-'));
      return tx.recipe.create({
        data: {
          companyId: 'singleton',
          code,
          name: input.name,
          category: input.category,
          serviceFormat: input.serviceFormat,
          prepSummary: input.prepSummary,
          yieldPortions: input.yieldPortions,
          yieldUnit: input.yieldUnit,
          adultAvgConsumption: input.adultAvgConsumption,
          childAvgConsumption: input.childAvgConsumption,
          cakeMass: input.cakeMass,
          cakeFilling: input.cakeFilling,
          totalCostCents: totals.totalCostCents,
          costPerPortionCents: totals.costPerPortionCents,
          costPerAdultCents: totals.costPerAdultCents,
          costPerChildCents: totals.costPerChildCents,
          notes: input.notes,
          active: input.active,
          ingredients: {
            create: input.ingredients.map((ing, idx) => ({
              supplyItemId: ing.supplyItemId,
              grossQuantity: ing.grossQuantity,
              netQuantity: ing.netQuantity,
              unit: ing.unit,
              notes: ing.notes ?? '',
              sortOrder: idx,
            })),
          },
        },
        include: {
          ingredients: {
            orderBy: { sortOrder: 'asc' },
            include: {
              supplyItem: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  purchaseUnit: true,
                  consumptionUnit: true,
                  conversionFactor: true,
                  yieldPercent: true,
                  purchaseCostCents: true,
                },
              },
            },
          },
          _count: { select: { packageItems: true } },
        },
      });
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'RECIPE_CREATED',
      entityType: 'Recipe',
      entityId: created.id,
      summary: `Ficha técnica "${created.name}" (${created.code}) criada.`,
      after: {
        name: created.name,
        totalCostCents: created.totalCostCents,
        costPerPortionCents: created.costPerPortionCents,
        costPerAdultCents: created.costPerAdultCents,
      },
      ipAddress: request.ip,
    });

    return reply.status(201).send(serializeRecipe(created));
  });

  app.put('/api/v1/recipes/:id', async (request) => {
    const auth = requirePermission(request, 'menus:edit');
    const { id } = request.params as { id: string };
    const input = recipePayloadSchema.parse(request.body);

    const existing = await prisma.recipe.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Ficha técnica não encontrada.', 404);
    }

    const supplyIds = Array.from(new Set(input.ingredients.map((i) => i.supplyItemId)));
    const supplies = await prisma.supplyItem.findMany({
      where: { id: { in: supplyIds }, companyId: 'singleton', deletedAt: null },
    });
    const supplyMap = new Map(supplies.map((s) => [s.id, s]));
    for (const ing of input.ingredients) {
      if (!supplyMap.has(ing.supplyItemId)) {
        throw new AppError(
          ErrorCode.VALIDATION_ERROR,
          'Um dos insumos selecionados não foi encontrado.',
          400,
        );
      }
    }

    const totals = calculateRecipeTotals({
      yieldPortions: input.yieldPortions,
      adultAvgConsumption: input.adultAvgConsumption,
      childAvgConsumption: input.childAvgConsumption,
      ingredients: input.ingredients.map((ing) => {
        const sup = supplyMap.get(ing.supplyItemId)!;
        return {
          grossQuantity: ing.grossQuantity,
          netQuantity: ing.netQuantity,
          purchaseCostCents: sup.purchaseCostCents,
          conversionFactor: sup.conversionFactor,
        };
      }),
    });

    const updated = await prisma.$transaction(async (tx) => {
      await tx.recipeIngredient.deleteMany({ where: { recipeId: id } });
      const saved = await tx.recipe.update({
        where: { id },
        data: {
          code: input.code?.trim() || existing.code,
          name: input.name,
          category: input.category,
          serviceFormat: input.serviceFormat,
          prepSummary: input.prepSummary,
          yieldPortions: input.yieldPortions,
          yieldUnit: input.yieldUnit,
          adultAvgConsumption: input.adultAvgConsumption,
          childAvgConsumption: input.childAvgConsumption,
          cakeMass: input.cakeMass,
          cakeFilling: input.cakeFilling,
          totalCostCents: totals.totalCostCents,
          costPerPortionCents: totals.costPerPortionCents,
          costPerAdultCents: totals.costPerAdultCents,
          costPerChildCents: totals.costPerChildCents,
          notes: input.notes,
          active: input.active,
          ingredients: {
            create: input.ingredients.map((ing, idx) => ({
              supplyItemId: ing.supplyItemId,
              grossQuantity: ing.grossQuantity,
              netQuantity: ing.netQuantity,
              unit: ing.unit,
              notes: ing.notes ?? '',
              sortOrder: idx,
            })),
          },
        },
        include: {
          ingredients: {
            orderBy: { sortOrder: 'asc' },
            include: {
              supplyItem: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  purchaseUnit: true,
                  consumptionUnit: true,
                  conversionFactor: true,
                  yieldPercent: true,
                  purchaseCostCents: true,
                },
              },
            },
          },
          _count: { select: { packageItems: true } },
        },
      });

      await recalculatePackagesForRecipes(tx, [id]);
      return saved;
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'RECIPE_UPDATED',
      entityType: 'Recipe',
      entityId: id,
      summary: `Ficha técnica "${updated.name}" atualizada.`,
      before: {
        totalCostCents: existing.totalCostCents,
        costPerPortionCents: existing.costPerPortionCents,
      },
      after: {
        totalCostCents: updated.totalCostCents,
        costPerPortionCents: updated.costPerPortionCents,
      },
      ipAddress: request.ip,
    });

    return serializeRecipe(updated);
  });

  app.post('/api/v1/recipes/:id/duplicate', async (request, reply) => {
    const auth = requirePermission(request, 'menus:create');
    const { id } = request.params as { id: string };

    const source = await prisma.recipe.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
      include: { ingredients: { orderBy: { sortOrder: 'asc' } } },
    });
    if (!source) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Ficha técnica não encontrada.', 404);
    }

    const duplicated = await prisma.$transaction(async (tx) => {
      const code = await nextDocumentCode(tx, 'RECIPE', 'FIC-');
      return tx.recipe.create({
        data: {
          companyId: 'singleton',
          code,
          name: `${source.name} (Cópia)`,
          category: source.category,
          serviceFormat: source.serviceFormat,
          prepSummary: source.prepSummary,
          yieldPortions: source.yieldPortions,
          yieldUnit: source.yieldUnit,
          adultAvgConsumption: source.adultAvgConsumption,
          childAvgConsumption: source.childAvgConsumption,
          cakeMass: source.cakeMass,
          cakeFilling: source.cakeFilling,
          totalCostCents: source.totalCostCents,
          costPerPortionCents: source.costPerPortionCents,
          costPerAdultCents: source.costPerAdultCents,
          costPerChildCents: source.costPerChildCents,
          notes: source.notes,
          active: true,
          ingredients: {
            create: source.ingredients.map((ing) => ({
              supplyItemId: ing.supplyItemId,
              grossQuantity: ing.grossQuantity,
              netQuantity: ing.netQuantity,
              unit: ing.unit,
              notes: ing.notes,
              sortOrder: ing.sortOrder,
            })),
          },
        },
        include: {
          ingredients: {
            orderBy: { sortOrder: 'asc' },
            include: {
              supplyItem: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  purchaseUnit: true,
                  consumptionUnit: true,
                  conversionFactor: true,
                  yieldPercent: true,
                  purchaseCostCents: true,
                },
              },
            },
          },
          _count: { select: { packageItems: true } },
        },
      });
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'RECIPE_DUPLICATED',
      entityType: 'Recipe',
      entityId: duplicated.id,
      summary: `Ficha técnica "${source.name}" duplicada como "${duplicated.name}" (${duplicated.code}).`,
      ipAddress: request.ip,
    });

    return reply.status(201).send(serializeRecipe(duplicated));
  });

  app.delete('/api/v1/recipes/:id', async (request) => {
    const auth = requirePermission(request, 'menus:delete');
    const { id } = request.params as { id: string };

    const existing = await prisma.recipe.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Ficha técnica não encontrada.', 404);
    }

    await prisma.recipe.update({
      where: { id },
      data: { deletedAt: new Date(), active: false },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'RECIPE_DELETED',
      entityType: 'Recipe',
      entityId: id,
      summary: `Ficha técnica "${existing.name}" inativada.`,
      ipAddress: request.ip,
    });

    return { ok: true };
  });

  // =========================================================================
  // 3. PACOTES DE BUFFET (/api/v1/packages)
  // =========================================================================

  app.get('/api/v1/packages', async (request) => {
    requireAnyPermission(request, ['menus:view', 'proposals:view', 'events:view']);
    const query = (request.query ?? {}) as { q?: string };
    const search = (query.q ?? '').trim().toLowerCase();

    const rows = await prisma.buffetPackage.findMany({
      where: { companyId: 'singleton', deletedAt: null },
      include: {
        items: {
          orderBy: { sortOrder: 'asc' },
          include: {
            recipe: {
              select: {
                id: true,
                code: true,
                name: true,
                category: true,
                costPerAdultCents: true,
                costPerChildCents: true,
                cakeMass: true,
                cakeFilling: true,
                deletedAt: true,
              },
            },
          },
        },
      },
      orderBy: [{ name: 'asc' }],
    });

    const filtered = search
      ? rows.filter(
          (r) =>
            r.name.toLowerCase().includes(search) ||
            r.code.toLowerCase().includes(search) ||
            r.eventProfile.toLowerCase().includes(search) ||
            r.serviceFormat.toLowerCase().includes(search),
        )
      : rows;

    return filtered.map(serializePackage);
  });

  app.post('/api/v1/packages', async (request, reply) => {
    const auth = requirePermission(request, 'menus:create');
    const input = buffetPackagePayloadSchema.parse(request.body);

    const recipeIds = Array.from(new Set(input.items.map((i) => i.recipeId)));
    const recipes = await prisma.recipe.findMany({
      where: { id: { in: recipeIds }, companyId: 'singleton', deletedAt: null },
      select: { id: true, costPerAdultCents: true, costPerChildCents: true },
    });
    const recipeMap = new Map(recipes.map((r) => [r.id, r]));
    for (const item of input.items) {
      if (!recipeMap.has(item.recipeId)) {
        throw new AppError(
          ErrorCode.VALIDATION_ERROR,
          'Uma das fichas técnicas incluídas no pacote não foi encontrada.',
          400,
        );
      }
    }

    const economics = calculatePackageEconomics({
      basePricePerGuestCents: input.basePricePerGuestCents,
      minGuests: input.minGuests,
      items: input.items.map((it) => {
        const rec = recipeMap.get(it.recipeId)!;
        return {
          costPerAdultCents: rec.costPerAdultCents,
          costPerChildCents: rec.costPerChildCents,
          servingsMultiplier: it.servingsMultiplier,
        };
      }),
    });

    const created = await prisma.$transaction(async (tx) => {
      const code = input.code?.trim() || (await nextDocumentCode(tx, 'PACKAGE', 'PAC-'));
      return tx.buffetPackage.create({
        data: {
          companyId: 'singleton',
          code,
          name: input.name,
          eventProfile: input.eventProfile,
          serviceFormat: input.serviceFormat,
          description: input.description,
          customizable: input.customizable,
          basePricePerGuestCents: input.basePricePerGuestCents,
          childPriceCents: input.childPriceCents,
          minGuests: input.minGuests,
          estimatedCostPerGuestCents: economics.estimatedCostPerGuestCents,
          notes: input.notes,
          active: input.active,
          items: {
            create: input.items.map((it, idx) => ({
              recipeId: it.recipeId,
              category: it.category,
              servingsMultiplier: it.servingsMultiplier,
              notes: it.notes ?? '',
              sortOrder: idx,
            })),
          },
        },
        include: {
          items: {
            orderBy: { sortOrder: 'asc' },
            include: {
              recipe: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  category: true,
                  costPerAdultCents: true,
                  costPerChildCents: true,
                  cakeMass: true,
                  cakeFilling: true,
                  deletedAt: true,
                },
              },
            },
          },
        },
      });
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'BUFFET_PACKAGE_CREATED',
      entityType: 'BuffetPackage',
      entityId: created.id,
      summary: `Pacote "${created.name}" (${created.code}) criado.`,
      after: {
        basePricePerGuestCents: created.basePricePerGuestCents,
        estimatedCostPerGuestCents: created.estimatedCostPerGuestCents,
        minGuests: created.minGuests,
      },
      ipAddress: request.ip,
    });

    return reply.status(201).send(serializePackage(created));
  });

  app.put('/api/v1/packages/:id', async (request) => {
    const auth = requirePermission(request, 'menus:edit');
    const { id } = request.params as { id: string };
    const input = buffetPackagePayloadSchema.parse(request.body);

    const existing = await prisma.buffetPackage.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Pacote de Buffet não encontrado.', 404);
    }

    const recipeIds = Array.from(new Set(input.items.map((i) => i.recipeId)));
    const recipes = await prisma.recipe.findMany({
      where: { id: { in: recipeIds }, companyId: 'singleton', deletedAt: null },
      select: { id: true, costPerAdultCents: true, costPerChildCents: true },
    });
    const recipeMap = new Map(recipes.map((r) => [r.id, r]));
    for (const item of input.items) {
      if (!recipeMap.has(item.recipeId)) {
        throw new AppError(
          ErrorCode.VALIDATION_ERROR,
          'Uma das fichas técnicas incluídas no pacote não foi encontrada.',
          400,
        );
      }
    }

    const economics = calculatePackageEconomics({
      basePricePerGuestCents: input.basePricePerGuestCents,
      minGuests: input.minGuests,
      items: input.items.map((it) => {
        const rec = recipeMap.get(it.recipeId)!;
        return {
          costPerAdultCents: rec.costPerAdultCents,
          costPerChildCents: rec.costPerChildCents,
          servingsMultiplier: it.servingsMultiplier,
        };
      }),
    });

    const updated = await prisma.$transaction(async (tx) => {
      await tx.buffetPackageItem.deleteMany({ where: { packageId: id } });
      return tx.buffetPackage.update({
        where: { id },
        data: {
          code: input.code?.trim() || existing.code,
          name: input.name,
          eventProfile: input.eventProfile,
          serviceFormat: input.serviceFormat,
          description: input.description,
          customizable: input.customizable,
          basePricePerGuestCents: input.basePricePerGuestCents,
          childPriceCents: input.childPriceCents,
          minGuests: input.minGuests,
          estimatedCostPerGuestCents: economics.estimatedCostPerGuestCents,
          notes: input.notes,
          active: input.active,
          items: {
            create: input.items.map((it, idx) => ({
              recipeId: it.recipeId,
              category: it.category,
              servingsMultiplier: it.servingsMultiplier,
              notes: it.notes ?? '',
              sortOrder: idx,
            })),
          },
        },
        include: {
          items: {
            orderBy: { sortOrder: 'asc' },
            include: {
              recipe: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  category: true,
                  costPerAdultCents: true,
                  costPerChildCents: true,
                  cakeMass: true,
                  cakeFilling: true,
                  deletedAt: true,
                },
              },
            },
          },
        },
      });
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'BUFFET_PACKAGE_UPDATED',
      entityType: 'BuffetPackage',
      entityId: id,
      summary: `Pacote "${updated.name}" atualizado.`,
      before: { basePricePerGuestCents: existing.basePricePerGuestCents },
      after: { basePricePerGuestCents: updated.basePricePerGuestCents },
      ipAddress: request.ip,
    });

    return serializePackage(updated);
  });

  app.post('/api/v1/packages/:id/duplicate', async (request, reply) => {
    const auth = requirePermission(request, 'menus:create');
    const { id } = request.params as { id: string };

    const source = await prisma.buffetPackage.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
      include: { items: { orderBy: { sortOrder: 'asc' } } },
    });
    if (!source) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Pacote de Buffet não encontrado.', 404);
    }

    const duplicated = await prisma.$transaction(async (tx) => {
      const code = await nextDocumentCode(tx, 'PACKAGE', 'PAC-');
      return tx.buffetPackage.create({
        data: {
          companyId: 'singleton',
          code,
          name: `${source.name} (Cópia)`,
          eventProfile: source.eventProfile,
          serviceFormat: source.serviceFormat,
          description: source.description,
          customizable: source.customizable,
          basePricePerGuestCents: source.basePricePerGuestCents,
          childPriceCents: source.childPriceCents,
          minGuests: source.minGuests,
          estimatedCostPerGuestCents: source.estimatedCostPerGuestCents,
          notes: source.notes,
          active: true,
          items: {
            create: source.items.map((it) => ({
              recipeId: it.recipeId,
              category: it.category,
              servingsMultiplier: it.servingsMultiplier,
              notes: it.notes,
              sortOrder: it.sortOrder,
            })),
          },
        },
        include: {
          items: {
            orderBy: { sortOrder: 'asc' },
            include: {
              recipe: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  category: true,
                  costPerAdultCents: true,
                  costPerChildCents: true,
                  cakeMass: true,
                  cakeFilling: true,
                  deletedAt: true,
                },
              },
            },
          },
        },
      });
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'BUFFET_PACKAGE_DUPLICATED',
      entityType: 'BuffetPackage',
      entityId: duplicated.id,
      summary: `Pacote "${source.name}" duplicado como "${duplicated.name}".`,
      ipAddress: request.ip,
    });

    return reply.status(201).send(serializePackage(duplicated));
  });

  app.post('/api/v1/packages/bulk-adjust', async (request) => {
    const auth = requirePermission(request, 'menus:edit');
    const body = bulkPriceAdjustSchema.parse(request.body);

    const targets = await prisma.buffetPackage.findMany({
      where: {
        companyId: 'singleton',
        deletedAt: null,
        active: true,
        ...(body.ids && body.ids.length > 0 ? { id: { in: body.ids } } : {}),
      },
    });

    await prisma.$transaction(async (tx) => {
      for (const pkg of targets) {
        await tx.buffetPackage.update({
          where: { id: pkg.id },
          data: {
            basePricePerGuestCents: applyPercentageAdjustmentCents(
              pkg.basePricePerGuestCents,
              body.percent,
            ),
            childPriceCents: applyPercentageAdjustmentCents(pkg.childPriceCents, body.percent),
          },
        });
      }
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'BUFFET_PACKAGES_BULK_ADJUSTED',
      entityType: 'BuffetPackage',
      summary: `Reajuste em massa de ${body.percent}% aplicado em ${targets.length} pacote(s) (${body.reason}).`,
      ipAddress: request.ip,
    });

    return { updatedCount: targets.length };
  });

  app.delete('/api/v1/packages/:id', async (request) => {
    const auth = requirePermission(request, 'menus:delete');
    const { id } = request.params as { id: string };

    const existing = await prisma.buffetPackage.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Pacote não encontrado.', 404);
    }

    await prisma.buffetPackage.update({
      where: { id },
      data: { deletedAt: new Date(), active: false },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'BUFFET_PACKAGE_DELETED',
      entityType: 'BuffetPackage',
      entityId: id,
      summary: `Pacote "${existing.name}" inativado.`,
      ipAddress: request.ip,
    });

    return { ok: true };
  });

  // =========================================================================
  // 4. CATÁLOGO DE SERVIÇOS EXTRAS (/api/v1/extra-services)
  // =========================================================================

  app.get('/api/v1/extra-services', async (request) => {
    requireAnyPermission(request, ['menus:view', 'proposals:view', 'events:view']);
    const rows = await prisma.extraService.findMany({
      where: { companyId: 'singleton', deletedAt: null },
      orderBy: [{ name: 'asc' }],
    });
    return rows.map(serializeExtraService);
  });

  app.post('/api/v1/extra-services', async (request, reply) => {
    const auth = requirePermission(request, 'menus:create');
    const input = extraServicePayloadSchema.parse(request.body);

    const created = await prisma.$transaction(async (tx) => {
      const code = input.code?.trim() || (await nextDocumentCode(tx, 'EXTRA_SERVICE', 'SRV-'));
      return tx.extraService.create({
        data: {
          companyId: 'singleton',
          code,
          name: input.name,
          category: input.category,
          pricingMode: input.pricingMode,
          salePriceCents: input.salePriceCents,
          estimatedCostCents: input.estimatedCostCents,
          minQuantity: input.minQuantity,
          description: input.description,
          notes: input.notes,
          active: input.active,
        },
      });
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'EXTRA_SERVICE_CREATED',
      entityType: 'ExtraService',
      entityId: created.id,
      summary: `Serviço extra "${created.name}" (${created.code}) cadastrado.`,
      ipAddress: request.ip,
    });

    return reply.status(201).send(serializeExtraService(created));
  });

  app.put('/api/v1/extra-services/:id', async (request) => {
    const auth = requirePermission(request, 'menus:edit');
    const { id } = request.params as { id: string };
    const input = extraServicePayloadSchema.parse(request.body);

    const existing = await prisma.extraService.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Serviço extra não encontrado.', 404);
    }

    const updated = await prisma.extraService.update({
      where: { id },
      data: {
        code: input.code?.trim() || existing.code,
        name: input.name,
        category: input.category,
        pricingMode: input.pricingMode,
        salePriceCents: input.salePriceCents,
        estimatedCostCents: input.estimatedCostCents,
        minQuantity: input.minQuantity,
        description: input.description,
        notes: input.notes,
        active: input.active,
      },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'EXTRA_SERVICE_UPDATED',
      entityType: 'ExtraService',
      entityId: id,
      summary: `Serviço extra "${updated.name}" atualizado.`,
      before: { salePriceCents: existing.salePriceCents },
      after: { salePriceCents: updated.salePriceCents },
      ipAddress: request.ip,
    });

    return serializeExtraService(updated);
  });

  app.post('/api/v1/extra-services/bulk-adjust', async (request) => {
    const auth = requirePermission(request, 'menus:edit');
    const body = bulkPriceAdjustSchema.parse(request.body);

    const targets = await prisma.extraService.findMany({
      where: {
        companyId: 'singleton',
        deletedAt: null,
        active: true,
        ...(body.ids && body.ids.length > 0 ? { id: { in: body.ids } } : {}),
      },
    });

    await prisma.$transaction(async (tx) => {
      for (const srv of targets) {
        await tx.extraService.update({
          where: { id: srv.id },
          data: {
            salePriceCents: applyPercentageAdjustmentCents(srv.salePriceCents, body.percent),
          },
        });
      }
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'EXTRA_SERVICES_BULK_ADJUSTED',
      entityType: 'ExtraService',
      summary: `Reajuste em massa de ${body.percent}% aplicado em ${targets.length} serviço(s) extra(s).`,
      ipAddress: request.ip,
    });

    return { updatedCount: targets.length };
  });

  app.delete('/api/v1/extra-services/:id', async (request) => {
    const auth = requirePermission(request, 'menus:delete');
    const { id } = request.params as { id: string };

    const existing = await prisma.extraService.findFirst({
      where: { id, companyId: 'singleton', deletedAt: null },
    });
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, 'Serviço extra não encontrado.', 404);
    }

    await prisma.extraService.update({
      where: { id },
      data: { deletedAt: new Date(), active: false },
    });

    await recordAudit(prisma, {
      actorUserId: auth.userId,
      actorName: auth.name,
      actorEmail: auth.email,
      action: 'EXTRA_SERVICE_DELETED',
      entityType: 'ExtraService',
      entityId: id,
      summary: `Serviço extra "${existing.name}" inativado.`,
      ipAddress: request.ip,
    });

    return { ok: true };
  });

  // =========================================================================
  // 5. RELATÓRIO DE CONSUMO, DESPERDÍCIO E CUSTO (/api/v1/culinary/report)
  // =========================================================================

  app.get('/api/v1/culinary/report', async (request) => {
    requireAnyPermission(request, ['menus:view', 'reports:view', 'production:view']);
    const query = (request.query ?? {}) as {
      packageId?: string;
      adults?: string;
      children?: string;
    };

    const adults = Math.max(0, Number.parseInt(query.adults ?? '100', 10) || 100);
    const children = Math.max(0, Number.parseInt(query.children ?? '15', 10) || 0);

    const [recipes, packages] = await Promise.all([
      prisma.recipe.findMany({
        where: { companyId: 'singleton', deletedAt: null, active: true },
        include: {
          ingredients: {
            include: {
              supplyItem: true,
            },
          },
        },
        orderBy: { name: 'asc' },
      }),
      prisma.buffetPackage.findMany({
        where: { companyId: 'singleton', deletedAt: null, active: true },
        include: {
          items: {
            include: {
              recipe: true,
            },
          },
        },
        orderBy: { name: 'asc' },
      }),
    ]);

    const selectedPackage = query.packageId
      ? packages.find((p) => p.id === query.packageId) ?? null
      : null;

    const simulationRecipes = selectedPackage
      ? selectedPackage.items
          .filter((it) => !it.recipe.deletedAt)
          .map((it) => ({
            recipe: recipes.find((r) => r.id === it.recipeId),
            multiplier: it.servingsMultiplier,
          }))
          .filter((x): x is { recipe: (typeof recipes)[number]; multiplier: number } => Boolean(x.recipe))
      : recipes.map((r) => ({ recipe: r, multiplier: 1 }));

    const supplyConsumptionMap = new Map<
      string,
      {
        supplyItemId: string;
        code: string;
        name: string;
        supplyGroup: string;
        consumptionUnit: string;
        purchaseUnit: string;
        conversionFactor: number;
        totalGrossQty: number;
        totalNetQty: number;
        totalCostCents: number;
      }
    >();

    const recipeWasteRows = recipes.map((recipe) => {
      const totals = calculateRecipeTotals({
        yieldPortions: recipe.yieldPortions,
        adultAvgConsumption: recipe.adultAvgConsumption,
        childAvgConsumption: recipe.childAvgConsumption,
        ingredients: recipe.ingredients.map((ing) => ({
          grossQuantity: ing.grossQuantity,
          netQuantity: ing.netQuantity,
          purchaseCostCents: ing.supplyItem.purchaseCostCents,
          conversionFactor: ing.supplyItem.conversionFactor,
        })),
      });

      return {
        recipeId: recipe.id,
        code: recipe.code,
        name: recipe.name,
        category: recipe.category,
        yieldPortions: recipe.yieldPortions,
        totalGrossQuantity: totals.totalGrossQuantity,
        totalNetQuantity: totals.totalNetQuantity,
        avgLossPercent: totals.avgLossPercent,
        totalCostCents: totals.totalCostCents,
        costPerPortionCents: totals.costPerPortionCents,
        costPerAdultCents: totals.costPerAdultCents,
        costPerChildCents: totals.costPerChildCents,
      };
    });

    for (const entry of simulationRecipes) {
      const { recipe, multiplier } = entry;
      const totalPortionsNeeded =
        (adults * recipe.adultAvgConsumption + children * recipe.childAvgConsumption) * multiplier;
      const scale = totalPortionsNeeded / Math.max(0.01, recipe.yieldPortions);

      for (const ing of recipe.ingredients) {
        const grossNeeded = ing.grossQuantity * scale;
        const netNeeded = ing.netQuantity * scale;
        const unitCost =
          ing.supplyItem.purchaseCostCents / Math.max(0.0001, ing.supplyItem.conversionFactor);
        const costCents = Math.round(grossNeeded * unitCost);

        const existing = supplyConsumptionMap.get(ing.supplyItemId);
        if (existing) {
          existing.totalGrossQty += grossNeeded;
          existing.totalNetQty += netNeeded;
          existing.totalCostCents += costCents;
        } else {
          supplyConsumptionMap.set(ing.supplyItemId, {
            supplyItemId: ing.supplyItemId,
            code: ing.supplyItem.code,
            name: ing.supplyItem.name,
            supplyGroup: ing.supplyItem.supplyGroup,
            consumptionUnit: ing.supplyItem.consumptionUnit,
            purchaseUnit: ing.supplyItem.purchaseUnit,
            conversionFactor: ing.supplyItem.conversionFactor,
            totalGrossQty: grossNeeded,
            totalNetQty: netNeeded,
            totalCostCents: costCents,
          });
        }
      }
    }

    const supplyConsumption = Array.from(supplyConsumptionMap.values())
      .map((s) => {
        const gross = Math.round(s.totalGrossQty * 100) / 100;
        const net = Math.round(s.totalNetQty * 100) / 100;
        const purchaseUnitsNeeded =
          Math.round((s.totalGrossQty / Math.max(0.0001, s.conversionFactor)) * 100) / 100;
        return {
          ...s,
          totalGrossQty: gross,
          totalNetQty: net,
          purchaseUnitsNeeded,
          wasteQty: Math.round((gross - net) * 100) / 100,
          lossPercent: calculateLossPercent(gross, net),
        };
      })
      .sort((a, b) => b.totalCostCents - a.totalCostCents);

    const packageSummaries = packages.map((pkg) => {
      const econ = calculatePackageEconomics({
        basePricePerGuestCents: pkg.basePricePerGuestCents,
        minGuests: pkg.minGuests,
        items: pkg.items
          .filter((it) => !it.recipe.deletedAt)
          .map((it) => ({
            costPerAdultCents: it.recipe.costPerAdultCents,
            costPerChildCents: it.recipe.costPerChildCents,
            servingsMultiplier: it.servingsMultiplier,
          })),
      });
      return {
        id: pkg.id,
        code: pkg.code,
        name: pkg.name,
        basePricePerGuestCents: pkg.basePricePerGuestCents,
        estimatedCostPerGuestCents: econ.estimatedCostPerGuestCents,
        estimatedMarginPerGuestCents: econ.estimatedMarginPerGuestCents,
        estimatedMarginPercent: econ.estimatedMarginPercent,
      };
    });

    return {
      simulation: {
        adults,
        children,
        packageId: selectedPackage?.id ?? null,
        packageName: selectedPackage?.name ?? 'Todas as fichas técnicas ativas',
        totalEstimatedCostCents: supplyConsumption.reduce((s, r) => s + r.totalCostCents, 0),
      },
      supplyConsumption,
      recipeWasteRows,
      packageSummaries,
    };
  });
}
