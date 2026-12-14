import type { Prisma, PrismaClient } from '@prisma/client';
import { calculatePackageEconomics, calculateRecipeTotals } from '@zinc/shared';

type PrismaDbClient = PrismaClient | Prisma.TransactionClient;

export async function nextDocumentCode(
  db: PrismaDbClient,
  documentType: string,
  defaultPrefix: string,
): Promise<string> {
  const existing = await db.documentSequence.findUnique({
    where: { documentType },
  });

  if (!existing) {
    const created = await db.documentSequence.create({
      data: {
        companyId: 'singleton',
        documentType,
        prefix: defaultPrefix,
        currentValue: 1,
        padding: 4,
      },
    });
    return `${created.prefix}${String(created.currentValue).padStart(created.padding, '0')}`;
  }

  const updated = await db.documentSequence.update({
    where: { id: existing.id },
    data: { currentValue: { increment: 1 } },
  });

  return `${updated.prefix}${String(updated.currentValue).padStart(updated.padding, '0')}`;
}

export async function recalculatePackagesForRecipes(
  db: PrismaDbClient,
  recipeIds: string[],
): Promise<string[]> {
  if (recipeIds.length === 0) return [];

  const affectedPackages = await db.buffetPackage.findMany({
    where: {
      companyId: 'singleton',
      deletedAt: null,
      items: { some: { recipeId: { in: recipeIds } } },
    },
    include: {
      items: {
        include: {
          recipe: {
            select: {
              id: true,
              costPerAdultCents: true,
              costPerChildCents: true,
              deletedAt: true,
            },
          },
        },
      },
    },
  });

  const updatedPackageIds: string[] = [];
  for (const pkg of affectedPackages) {
    const economics = calculatePackageEconomics({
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

    await db.buffetPackage.update({
      where: { id: pkg.id },
      data: {
        estimatedCostPerGuestCents: economics.estimatedCostPerGuestCents,
      },
    });
    updatedPackageIds.push(pkg.id);
  }

  return updatedPackageIds;
}

export async function recalculateRecipesByIds(
  db: PrismaDbClient,
  recipeIds: string[],
): Promise<{ updatedRecipeIds: string[]; updatedPackageIds: string[] }> {
  const uniqueIds = Array.from(new Set(recipeIds));
  if (uniqueIds.length === 0) {
    return { updatedRecipeIds: [], updatedPackageIds: [] };
  }

  const recipes = await db.recipe.findMany({
    where: {
      id: { in: uniqueIds },
      companyId: 'singleton',
      deletedAt: null,
    },
    include: {
      ingredients: {
        orderBy: { sortOrder: 'asc' },
        include: {
          supplyItem: {
            select: {
              id: true,
              purchaseCostCents: true,
              conversionFactor: true,
            },
          },
        },
      },
    },
  });

  const updatedRecipeIds: string[] = [];
  for (const recipe of recipes) {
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

    await db.recipe.update({
      where: { id: recipe.id },
      data: {
        totalCostCents: totals.totalCostCents,
        costPerPortionCents: totals.costPerPortionCents,
        costPerAdultCents: totals.costPerAdultCents,
        costPerChildCents: totals.costPerChildCents,
      },
    });
    updatedRecipeIds.push(recipe.id);
  }

  const updatedPackageIds = await recalculatePackagesForRecipes(db, updatedRecipeIds);
  return { updatedRecipeIds, updatedPackageIds };
}

export async function recalculateRecipesForSupplies(
  db: PrismaDbClient,
  supplyItemIds: string[],
): Promise<{ updatedRecipeIds: string[]; updatedPackageIds: string[] }> {
  const uniqueSupplyIds = Array.from(new Set(supplyItemIds));
  if (uniqueSupplyIds.length === 0) {
    return { updatedRecipeIds: [], updatedPackageIds: [] };
  }

  const linkedRows = await db.recipeIngredient.findMany({
    where: { supplyItemId: { in: uniqueSupplyIds } },
    select: { recipeId: true },
  });

  const recipeIds = Array.from(new Set(linkedRows.map((r) => r.recipeId)));
  return recalculateRecipesByIds(db, recipeIds);
}
