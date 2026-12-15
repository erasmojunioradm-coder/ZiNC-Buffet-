-- Etapa 12: Producao, Ficha Operacional da Cozinha e Cronograma D-7/D-1/Dia D

CREATE TABLE "ProductionOrder" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "code" TEXT NOT NULL DEFAULT '',
    "title" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'planejada',
    "buffetEventId" TEXT NOT NULL,
    "contractId" TEXT,
    "packageId" TEXT,
    "requisitionId" TEXT,
    "eventTitle" TEXT NOT NULL,
    "eventDate" TEXT NOT NULL,
    "startTime" TEXT NOT NULL DEFAULT '19:00',
    "endTime" TEXT NOT NULL DEFAULT '23:30',
    "venueName" TEXT NOT NULL DEFAULT 'Salão Principal ZiNC Buffet',
    "clientName" TEXT NOT NULL DEFAULT '',
    "adultsCount" INTEGER NOT NULL DEFAULT 80,
    "childrenCount" INTEGER NOT NULL DEFAULT 20,
    "guestCount" INTEGER NOT NULL DEFAULT 100,
    "responsibleName" TEXT NOT NULL DEFAULT '',
    "dietarySummary" TEXT NOT NULL DEFAULT '',
    "kitchenNotes" TEXT NOT NULL DEFAULT '',
    "timelineSummaryJson" TEXT NOT NULL DEFAULT '[]',
    "createdByUserId" TEXT,
    "createdByName" TEXT NOT NULL DEFAULT '',
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ProductionOrder_buffetEventId_fkey" FOREIGN KEY ("buffetEventId") REFERENCES "BuffetEvent" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ProductionOrder_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "EventContract" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ProductionOrder_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "BuffetPackage" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ProductionOrder_requisitionId_fkey" FOREIGN KEY ("requisitionId") REFERENCES "EventStockRequisition" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "ProductionOrderDish" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "productionOrderId" TEXT NOT NULL,
    "recipeId" TEXT,
    "recipeCode" TEXT NOT NULL DEFAULT '',
    "recipeName" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'pratos_principais',
    "station" TEXT NOT NULL DEFAULT 'cozinha_quente',
    "servingsMultiplier" REAL NOT NULL DEFAULT 1,
    "yieldPortions" REAL NOT NULL DEFAULT 10,
    "yieldUnit" TEXT NOT NULL DEFAULT 'porções',
    "scaleFactor" REAL NOT NULL DEFAULT 1,
    "plannedPortions" REAL NOT NULL DEFAULT 100,
    "preparedPortions" REAL NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'pendente',
    "prepSummary" TEXT NOT NULL DEFAULT '',
    "cakeDetails" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "ProductionOrderDish_productionOrderId_fkey" FOREIGN KEY ("productionOrderId") REFERENCES "ProductionOrder" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "ProductionOrderIngredient" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "productionOrderId" TEXT NOT NULL,
    "supplyItemId" TEXT NOT NULL,
    "supplyCode" TEXT NOT NULL DEFAULT '',
    "supplyName" TEXT NOT NULL,
    "consumptionUnit" TEXT NOT NULL DEFAULT 'g',
    "purchaseUnit" TEXT NOT NULL DEFAULT 'kg',
    "conversionFactor" REAL NOT NULL DEFAULT 1000,
    "storageLocation" TEXT NOT NULL DEFAULT 'despensa_seca',
    "grossRequiredQty" REAL NOT NULL DEFAULT 0,
    "netRequiredQty" REAL NOT NULL DEFAULT 0,
    "sourceRecipesJson" TEXT NOT NULL DEFAULT '[]',
    "notes" TEXT NOT NULL DEFAULT '',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "ProductionOrderIngredient_productionOrderId_fkey" FOREIGN KEY ("productionOrderId") REFERENCES "ProductionOrder" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "ProductionOrderTask" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "productionOrderId" TEXT NOT NULL,
    "phase" TEXT NOT NULL DEFAULT 'D-1',
    "station" TEXT NOT NULL DEFAULT 'cozinha_quente',
    "title" TEXT NOT NULL,
    "dueDate" TEXT NOT NULL DEFAULT '',
    "scheduledTime" TEXT NOT NULL DEFAULT '',
    "responsibleName" TEXT NOT NULL DEFAULT '',
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "completedAt" DATETIME,
    "completedByName" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "ProductionOrderTask_productionOrderId_fkey" FOREIGN KEY ("productionOrderId") REFERENCES "ProductionOrder" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "ProductionOrder_companyId_eventDate_idx" ON "ProductionOrder"("companyId", "eventDate");
CREATE INDEX "ProductionOrder_status_idx" ON "ProductionOrder"("status");
CREATE INDEX "ProductionOrder_buffetEventId_idx" ON "ProductionOrder"("buffetEventId");
CREATE INDEX "ProductionOrder_contractId_idx" ON "ProductionOrder"("contractId");
CREATE INDEX "ProductionOrder_code_idx" ON "ProductionOrder"("code");
CREATE INDEX "ProductionOrderDish_productionOrderId_idx" ON "ProductionOrderDish"("productionOrderId");
CREATE INDEX "ProductionOrderDish_station_idx" ON "ProductionOrderDish"("station");
CREATE INDEX "ProductionOrderIngredient_productionOrderId_idx" ON "ProductionOrderIngredient"("productionOrderId");
CREATE INDEX "ProductionOrderIngredient_supplyItemId_idx" ON "ProductionOrderIngredient"("supplyItemId");
CREATE INDEX "ProductionOrderTask_productionOrderId_idx" ON "ProductionOrderTask"("productionOrderId");
CREATE INDEX "ProductionOrderTask_phase_idx" ON "ProductionOrderTask"("phase");
CREATE INDEX "ProductionOrderTask_completed_idx" ON "ProductionOrderTask"("completed");

UPDATE "SystemMetadata" SET "schemaVersion" = '11' WHERE "id" = 'singleton';
