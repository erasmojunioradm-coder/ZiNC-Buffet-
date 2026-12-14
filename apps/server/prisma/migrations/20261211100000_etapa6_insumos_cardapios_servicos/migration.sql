-- ETAPA 6: Insumos, fichas técnicas, cardápios, pacotes e serviços extras do ZiNC Buffet

CREATE TABLE IF NOT EXISTS "SupplyItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "code" TEXT NOT NULL DEFAULT '',
    "name" TEXT NOT NULL,
    "supplyGroup" TEXT NOT NULL DEFAULT 'alimento',
    "categoryLabel" TEXT NOT NULL DEFAULT '',
    "purchaseUnit" TEXT NOT NULL DEFAULT 'kg',
    "consumptionUnit" TEXT NOT NULL DEFAULT 'g',
    "conversionFactor" REAL NOT NULL DEFAULT 1000,
    "yieldPercent" REAL NOT NULL DEFAULT 100,
    "purchaseCostCents" INTEGER NOT NULL DEFAULT 0,
    "defaultShelfLifeDays" INTEGER NOT NULL DEFAULT 30,
    "minStockConsumption" REAL NOT NULL DEFAULT 0,
    "storageLocation" TEXT NOT NULL DEFAULT 'despensa_seca',
    "supplierName" TEXT NOT NULL DEFAULT '',
    "barcode" TEXT NOT NULL DEFAULT '',
    "allergenInfo" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "SupplyItem_companyId_name_idx" ON "SupplyItem"("companyId", "name");
CREATE INDEX IF NOT EXISTS "SupplyItem_supplyGroup_idx" ON "SupplyItem"("supplyGroup");
CREATE INDEX IF NOT EXISTS "SupplyItem_code_idx" ON "SupplyItem"("code");

CREATE TABLE IF NOT EXISTS "Recipe" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "code" TEXT NOT NULL DEFAULT '',
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'pratos_principais',
    "serviceFormat" TEXT NOT NULL DEFAULT 'Almoço ou Jantar',
    "prepSummary" TEXT NOT NULL DEFAULT '',
    "yieldPortions" REAL NOT NULL DEFAULT 10,
    "yieldUnit" TEXT NOT NULL DEFAULT 'porções',
    "adultAvgConsumption" REAL NOT NULL DEFAULT 1,
    "childAvgConsumption" REAL NOT NULL DEFAULT 0.5,
    "cakeMass" TEXT NOT NULL DEFAULT '',
    "cakeFilling" TEXT NOT NULL DEFAULT '',
    "totalCostCents" INTEGER NOT NULL DEFAULT 0,
    "costPerPortionCents" INTEGER NOT NULL DEFAULT 0,
    "costPerAdultCents" INTEGER NOT NULL DEFAULT 0,
    "costPerChildCents" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT NOT NULL DEFAULT '',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "Recipe_companyId_name_idx" ON "Recipe"("companyId", "name");
CREATE INDEX IF NOT EXISTS "Recipe_category_idx" ON "Recipe"("category");
CREATE INDEX IF NOT EXISTS "Recipe_code_idx" ON "Recipe"("code");

CREATE TABLE IF NOT EXISTS "RecipeIngredient" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "recipeId" TEXT NOT NULL,
    "supplyItemId" TEXT NOT NULL,
    "grossQuantity" REAL NOT NULL,
    "netQuantity" REAL NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'g',
    "notes" TEXT NOT NULL DEFAULT '',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "RecipeIngredient_recipeId_fkey" FOREIGN KEY ("recipeId") REFERENCES "Recipe" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "RecipeIngredient_supplyItemId_fkey" FOREIGN KEY ("supplyItemId") REFERENCES "SupplyItem" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "RecipeIngredient_recipeId_idx" ON "RecipeIngredient"("recipeId");
CREATE INDEX IF NOT EXISTS "RecipeIngredient_supplyItemId_idx" ON "RecipeIngredient"("supplyItemId");

CREATE TABLE IF NOT EXISTS "BuffetPackage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "code" TEXT NOT NULL DEFAULT '',
    "name" TEXT NOT NULL,
    "eventProfile" TEXT NOT NULL DEFAULT 'Almoço/Jantar Completo',
    "serviceFormat" TEXT NOT NULL DEFAULT 'Almoço ou Jantar',
    "description" TEXT NOT NULL DEFAULT '',
    "customizable" BOOLEAN NOT NULL DEFAULT true,
    "basePricePerGuestCents" INTEGER NOT NULL DEFAULT 0,
    "childPriceCents" INTEGER NOT NULL DEFAULT 0,
    "minGuests" INTEGER NOT NULL DEFAULT 30,
    "estimatedCostPerGuestCents" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT NOT NULL DEFAULT '',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "BuffetPackage_companyId_name_idx" ON "BuffetPackage"("companyId", "name");
CREATE INDEX IF NOT EXISTS "BuffetPackage_code_idx" ON "BuffetPackage"("code");

CREATE TABLE IF NOT EXISTS "BuffetPackageItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "packageId" TEXT NOT NULL,
    "recipeId" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'pratos_principais',
    "servingsMultiplier" REAL NOT NULL DEFAULT 1,
    "notes" TEXT NOT NULL DEFAULT '',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "BuffetPackageItem_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "BuffetPackage" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "BuffetPackageItem_recipeId_fkey" FOREIGN KEY ("recipeId") REFERENCES "Recipe" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "BuffetPackageItem_packageId_idx" ON "BuffetPackageItem"("packageId");
CREATE INDEX IF NOT EXISTS "BuffetPackageItem_recipeId_idx" ON "BuffetPackageItem"("recipeId");

CREATE TABLE IF NOT EXISTS "ExtraService" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "code" TEXT NOT NULL DEFAULT '',
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'outros',
    "pricingMode" TEXT NOT NULL DEFAULT 'fixo',
    "salePriceCents" INTEGER NOT NULL DEFAULT 0,
    "estimatedCostCents" INTEGER NOT NULL DEFAULT 0,
    "minQuantity" INTEGER NOT NULL DEFAULT 1,
    "description" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "ExtraService_companyId_name_idx" ON "ExtraService"("companyId", "name");
CREATE INDEX IF NOT EXISTS "ExtraService_category_idx" ON "ExtraService"("category");
CREATE INDEX IF NOT EXISTS "ExtraService_code_idx" ON "ExtraService"("code");
