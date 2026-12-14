-- CreateTable
CREATE TABLE "SupplyLot" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "supplyItemId" TEXT NOT NULL,
    "lotNumber" TEXT NOT NULL DEFAULT '',
    "manufactureDate" TEXT NOT NULL DEFAULT '',
    "expiryDate" TEXT NOT NULL DEFAULT '',
    "storageLocation" TEXT NOT NULL DEFAULT 'despensa_seca',
    "conservationCondition" TEXT NOT NULL DEFAULT '',
    "supplierId" TEXT,
    "supplierName" TEXT NOT NULL DEFAULT '',
    "unitCostCents" INTEGER NOT NULL DEFAULT 0,
    "initialQtyConsumption" REAL NOT NULL DEFAULT 0,
    "remainingQtyConsumption" REAL NOT NULL DEFAULT 0,
    "reservedQtyConsumption" REAL NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'ativo',
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SupplyLot_supplyItemId_fkey" FOREIGN KEY ("supplyItemId") REFERENCES "SupplyItem" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "StockMovement" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "code" TEXT NOT NULL DEFAULT '',
    "supplyItemId" TEXT NOT NULL,
    "lotId" TEXT,
    "movementType" TEXT NOT NULL,
    "storageLocation" TEXT NOT NULL DEFAULT 'despensa_seca',
    "targetLocation" TEXT,
    "quantityConsumption" REAL NOT NULL,
    "unitCostCents" INTEGER NOT NULL DEFAULT 0,
    "totalCostCents" INTEGER NOT NULL DEFAULT 0,
    "reason" TEXT NOT NULL DEFAULT '',
    "documentRef" TEXT NOT NULL DEFAULT '',
    "supplierName" TEXT NOT NULL DEFAULT '',
    "eventRequisitionId" TEXT,
    "eventTitle" TEXT NOT NULL DEFAULT '',
    "inventorySessionId" TEXT,
    "purchaseOrderId" TEXT,
    "actorUserId" TEXT,
    "actorName" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StockMovement_supplyItemId_fkey" FOREIGN KEY ("supplyItemId") REFERENCES "SupplyItem" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "StockMovement_lotId_fkey" FOREIGN KEY ("lotId") REFERENCES "SupplyLot" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SupplyPriceHistory" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "supplyItemId" TEXT NOT NULL,
    "supplierId" TEXT,
    "supplierName" TEXT NOT NULL DEFAULT '',
    "purchaseOrderId" TEXT,
    "unitPurchaseCostCents" INTEGER NOT NULL DEFAULT 0,
    "purchaseUnit" TEXT NOT NULL DEFAULT 'un',
    "recordedDate" TEXT NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SupplyPriceHistory_supplyItemId_fkey" FOREIGN KEY ("supplyItemId") REFERENCES "SupplyItem" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "OperationalAsset" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "code" TEXT NOT NULL DEFAULT '',
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'panelas_rechauds',
    "controlMode" TEXT NOT NULL DEFAULT 'lote_quantidade',
    "serialNumber" TEXT NOT NULL DEFAULT '',
    "barcodeOrQr" TEXT NOT NULL DEFAULT '',
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "location" TEXT NOT NULL DEFAULT 'cozinha',
    "condition" TEXT NOT NULL DEFAULT 'bom',
    "responsibleName" TEXT NOT NULL DEFAULT '',
    "acquisitionDate" TEXT NOT NULL DEFAULT '',
    "acquisitionCostCents" INTEGER NOT NULL DEFAULT 0,
    "isPatrimonial" BOOLEAN NOT NULL DEFAULT false,
    "annualDepreciationRateBps" INTEGER NOT NULL DEFAULT 1000,
    "residualValueCents" INTEGER NOT NULL DEFAULT 0,
    "usefulLifeMonths" INTEGER NOT NULL DEFAULT 60,
    "notes" TEXT NOT NULL DEFAULT '',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "AssetMovement" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "assetId" TEXT NOT NULL,
    "movementType" TEXT NOT NULL,
    "fromLocation" TEXT NOT NULL DEFAULT '',
    "toLocation" TEXT NOT NULL DEFAULT '',
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "conditionAfter" TEXT NOT NULL DEFAULT '',
    "reason" TEXT NOT NULL DEFAULT '',
    "documentRef" TEXT NOT NULL DEFAULT '',
    "eventTitle" TEXT NOT NULL DEFAULT '',
    "responsibleName" TEXT NOT NULL DEFAULT '',
    "actorUserId" TEXT,
    "actorName" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AssetMovement_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "OperationalAsset" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "InventorySession" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "code" TEXT NOT NULL DEFAULT '',
    "scope" TEXT NOT NULL DEFAULT 'insumos',
    "location" TEXT NOT NULL DEFAULT 'geral',
    "title" TEXT NOT NULL,
    "isInitialBalance" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'em_andamento',
    "createdByUserId" TEXT,
    "createdByName" TEXT NOT NULL DEFAULT '',
    "approvedByUserId" TEXT,
    "approvedByName" TEXT NOT NULL DEFAULT '',
    "approvedAt" DATETIME,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "InventoryItemCount" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sessionId" TEXT NOT NULL,
    "supplyItemId" TEXT,
    "lotId" TEXT,
    "assetId" TEXT,
    "itemCode" TEXT NOT NULL DEFAULT '',
    "itemName" TEXT NOT NULL,
    "unitLabel" TEXT NOT NULL DEFAULT 'un',
    "lotNumber" TEXT NOT NULL DEFAULT '',
    "expiryDate" TEXT NOT NULL DEFAULT '',
    "systemQty" REAL NOT NULL DEFAULT 0,
    "countedQty" REAL,
    "recountedQty" REAL,
    "differenceQty" REAL NOT NULL DEFAULT 0,
    "assetFinding" TEXT,
    "countedByName" TEXT NOT NULL DEFAULT '',
    "countedAt" DATETIME,
    "justification" TEXT NOT NULL DEFAULT '',
    "approvalStatus" TEXT NOT NULL DEFAULT 'pendente',
    "notes" TEXT NOT NULL DEFAULT '',
    CONSTRAINT "InventoryItemCount_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "InventorySession" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "EventStockRequisition" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "code" TEXT NOT NULL DEFAULT '',
    "clientEventRecordId" TEXT,
    "eventTitle" TEXT NOT NULL,
    "eventDate" TEXT NOT NULL,
    "guestCount" INTEGER NOT NULL DEFAULT 100,
    "adultsCount" INTEGER NOT NULL DEFAULT 100,
    "childrenCount" INTEGER NOT NULL DEFAULT 0,
    "recipeId" TEXT,
    "packageId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'aberta',
    "responsibleName" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "createdByUserId" TEXT,
    "createdByName" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "EventStockRequisitionItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "requisitionId" TEXT NOT NULL,
    "supplyItemId" TEXT NOT NULL,
    "preferredLotId" TEXT,
    "requestedQtyConsumption" REAL NOT NULL DEFAULT 0,
    "reservedQtyConsumption" REAL NOT NULL DEFAULT 0,
    "withdrawnQtyConsumption" REAL NOT NULL DEFAULT 0,
    "usedQtyConsumption" REAL NOT NULL DEFAULT 0,
    "usableLeftoverQty" REAL NOT NULL DEFAULT 0,
    "discardedLeftoverQty" REAL NOT NULL DEFAULT 0,
    "lostQty" REAL NOT NULL DEFAULT 0,
    "reservedSlicesJson" TEXT NOT NULL DEFAULT '[]',
    "unit" TEXT NOT NULL DEFAULT 'g',
    "notes" TEXT NOT NULL DEFAULT '',
    CONSTRAINT "EventStockRequisitionItem_requisitionId_fkey" FOREIGN KEY ("requisitionId") REFERENCES "EventStockRequisition" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "EventStockRequisitionItem_supplyItemId_fkey" FOREIGN KEY ("supplyItemId") REFERENCES "SupplyItem" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PurchaseOrder" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "code" TEXT NOT NULL DEFAULT '',
    "supplierId" TEXT,
    "supplierName" TEXT NOT NULL,
    "classification" TEXT NOT NULL DEFAULT 'insumo_alimenticio',
    "status" TEXT NOT NULL DEFAULT 'enviado',
    "orderDate" TEXT NOT NULL,
    "expectedDate" TEXT NOT NULL DEFAULT '',
    "paymentTerms" TEXT NOT NULL DEFAULT 'À vista no Pix',
    "paymentMethod" TEXT NOT NULL DEFAULT 'pix',
    "installmentsCount" INTEGER NOT NULL DEFAULT 1,
    "firstDueDate" TEXT NOT NULL DEFAULT '',
    "totalCents" INTEGER NOT NULL DEFAULT 0,
    "nfeNumber" TEXT NOT NULL DEFAULT '',
    "nfeKey" TEXT NOT NULL DEFAULT '',
    "financeEntryId" TEXT,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdByUserId" TEXT,
    "createdByName" TEXT NOT NULL DEFAULT '',
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "PurchaseOrder_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PurchaseOrderItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "purchaseOrderId" TEXT NOT NULL,
    "supplyItemId" TEXT,
    "itemName" TEXT NOT NULL,
    "classification" TEXT NOT NULL DEFAULT 'insumo_alimenticio',
    "purchaseUnit" TEXT NOT NULL DEFAULT 'un',
    "conversionFactor" REAL NOT NULL DEFAULT 1,
    "quantityOrdered" REAL NOT NULL,
    "quantityReceived" REAL NOT NULL DEFAULT 0,
    "unitCostCents" INTEGER NOT NULL DEFAULT 0,
    "totalCostCents" INTEGER NOT NULL DEFAULT 0,
    "storageLocation" TEXT NOT NULL DEFAULT 'despensa_seca',
    "notes" TEXT NOT NULL DEFAULT '',
    CONSTRAINT "PurchaseOrderItem_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "PurchaseOrder" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PurchaseOrderItem_supplyItemId_fkey" FOREIGN KEY ("supplyItemId") REFERENCES "SupplyItem" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "SupplyLot_companyId_supplyItemId_idx" ON "SupplyLot"("companyId", "supplyItemId");
CREATE INDEX "SupplyLot_expiryDate_idx" ON "SupplyLot"("expiryDate");
CREATE INDEX "SupplyLot_storageLocation_idx" ON "SupplyLot"("storageLocation");
CREATE INDEX "SupplyLot_status_idx" ON "SupplyLot"("status");
CREATE INDEX "StockMovement_companyId_supplyItemId_idx" ON "StockMovement"("companyId", "supplyItemId");
CREATE INDEX "StockMovement_movementType_idx" ON "StockMovement"("movementType");
CREATE INDEX "StockMovement_createdAt_idx" ON "StockMovement"("createdAt");
CREATE INDEX "StockMovement_eventRequisitionId_idx" ON "StockMovement"("eventRequisitionId");
CREATE INDEX "StockMovement_purchaseOrderId_idx" ON "StockMovement"("purchaseOrderId");
CREATE INDEX "SupplyPriceHistory_companyId_supplyItemId_idx" ON "SupplyPriceHistory"("companyId", "supplyItemId");
CREATE INDEX "SupplyPriceHistory_recordedDate_idx" ON "SupplyPriceHistory"("recordedDate");
CREATE INDEX "OperationalAsset_companyId_category_idx" ON "OperationalAsset"("companyId", "category");
CREATE INDEX "OperationalAsset_location_idx" ON "OperationalAsset"("location");
CREATE INDEX "OperationalAsset_code_idx" ON "OperationalAsset"("code");
CREATE INDEX "AssetMovement_assetId_idx" ON "AssetMovement"("assetId");
CREATE INDEX "AssetMovement_createdAt_idx" ON "AssetMovement"("createdAt");
CREATE INDEX "InventorySession_companyId_status_idx" ON "InventorySession"("companyId", "status");
CREATE INDEX "InventorySession_createdAt_idx" ON "InventorySession"("createdAt");
CREATE INDEX "InventoryItemCount_sessionId_idx" ON "InventoryItemCount"("sessionId");
CREATE INDEX "InventoryItemCount_supplyItemId_idx" ON "InventoryItemCount"("supplyItemId");
CREATE INDEX "InventoryItemCount_assetId_idx" ON "InventoryItemCount"("assetId");
CREATE INDEX "EventStockRequisition_companyId_eventDate_idx" ON "EventStockRequisition"("companyId", "eventDate");
CREATE INDEX "EventStockRequisition_status_idx" ON "EventStockRequisition"("status");
CREATE INDEX "EventStockRequisitionItem_requisitionId_idx" ON "EventStockRequisitionItem"("requisitionId");
CREATE INDEX "EventStockRequisitionItem_supplyItemId_idx" ON "EventStockRequisitionItem"("supplyItemId");
CREATE INDEX "PurchaseOrder_companyId_orderDate_idx" ON "PurchaseOrder"("companyId", "orderDate");
CREATE INDEX "PurchaseOrder_status_idx" ON "PurchaseOrder"("status");
CREATE INDEX "PurchaseOrder_supplierId_idx" ON "PurchaseOrder"("supplierId");
CREATE INDEX "PurchaseOrderItem_purchaseOrderId_idx" ON "PurchaseOrderItem"("purchaseOrderId");
CREATE INDEX "PurchaseOrderItem_supplyItemId_idx" ON "PurchaseOrderItem"("supplyItemId");
