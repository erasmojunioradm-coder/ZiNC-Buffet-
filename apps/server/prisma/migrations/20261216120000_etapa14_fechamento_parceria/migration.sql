-- Etapa 14 — Fechamento e Parceria (ZiNC Buffet)
UPDATE "SystemMetadata" SET "schemaVersion" = '13', "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = 'singleton';

CREATE TABLE "EventClosing" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "code" TEXT NOT NULL DEFAULT '',
    "buffetEventId" TEXT NOT NULL,
    "costCenterId" TEXT,
    "title" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'rascunho',
    "eventDate" TEXT NOT NULL DEFAULT '',
    "clientName" TEXT NOT NULL DEFAULT '',
    "venueName" TEXT NOT NULL DEFAULT '',
    "guestCount" INTEGER NOT NULL DEFAULT 0,
    "partnerName" TEXT NOT NULL DEFAULT 'Parceria Comercial',
    "contractRevenueCents" INTEGER NOT NULL DEFAULT 0,
    "receivedAmountCents" INTEGER NOT NULL DEFAULT 0,
    "extraRevenueCents" INTEGER NOT NULL DEFAULT 0,
    "discountsCents" INTEGER NOT NULL DEFAULT 0,
    "grossRevenueCents" INTEGER NOT NULL DEFAULT 0,
    "paymentFeesCents" INTEGER NOT NULL DEFAULT 0,
    "taxPercentBps" INTEGER NOT NULL DEFAULT 0,
    "taxDeductionCents" INTEGER NOT NULL DEFAULT 0,
    "netRevenueCents" INTEGER NOT NULL DEFAULT 0,
    "structureFeeBps" INTEGER NOT NULL DEFAULT 3000,
    "structureBase" TEXT NOT NULL DEFAULT 'receita_bruta',
    "structureFeeOverrideCents" INTEGER,
    "structureFeeCents" INTEGER NOT NULL DEFAULT 0,
    "autoSuppliesCostCents" INTEGER NOT NULL DEFAULT 0,
    "autoFinanceExpensesCents" INTEGER NOT NULL DEFAULT 0,
    "autoCommissionsCents" INTEGER NOT NULL DEFAULT 0,
    "pixPurchasesCents" INTEGER NOT NULL DEFAULT 0,
    "manualStaffCostsCents" INTEGER NOT NULL DEFAULT 0,
    "manualOtherCostsCents" INTEGER NOT NULL DEFAULT 0,
    "totalDirectCostsCents" INTEGER NOT NULL DEFAULT 0,
    "distributableProfitCents" INTEGER NOT NULL DEFAULT 0,
    "marginPercentBps" INTEGER NOT NULL DEFAULT 0,
    "zincShareBps" INTEGER NOT NULL DEFAULT 5000,
    "partnerShareBps" INTEGER NOT NULL DEFAULT 5000,
    "zincProfitShareCents" INTEGER NOT NULL DEFAULT 0,
    "partnerProfitShareCents" INTEGER NOT NULL DEFAULT 0,
    "zincReimbursementCents" INTEGER NOT NULL DEFAULT 0,
    "partnerReimbursementCents" INTEGER NOT NULL DEFAULT 0,
    "zincTotalRetentionCents" INTEGER NOT NULL DEFAULT 0,
    "partnerNetTransferCents" INTEGER NOT NULL DEFAULT 0,
    "partnerFinanceEntryId" TEXT,
    "sourceSnapshotJson" TEXT NOT NULL DEFAULT '{}',
    "lastSyncedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "concludedAt" DATETIME,
    "concludedByName" TEXT NOT NULL DEFAULT '',
    "reopenedAt" DATETIME,
    "reopenReason" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "partnerNotes" TEXT NOT NULL DEFAULT '',
    "createdByUserId" TEXT,
    "createdByName" TEXT NOT NULL DEFAULT '',
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "EventClosing_buffetEventId_fkey" FOREIGN KEY ("buffetEventId") REFERENCES "BuffetEvent" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "EventClosingItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "closingId" TEXT NOT NULL,
    "itemType" TEXT NOT NULL,
    "categoryLabel" TEXT NOT NULL DEFAULT '',
    "description" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "occurredDate" TEXT NOT NULL DEFAULT '',
    "paidBy" TEXT NOT NULL DEFAULT 'caixa_evento',
    "pixKey" TEXT NOT NULL DEFAULT '',
    "pixTxidOrReceipt" TEXT NOT NULL DEFAULT '',
    "payeeName" TEXT NOT NULL DEFAULT '',
    "reimbursed" BOOLEAN NOT NULL DEFAULT false,
    "financeEntryId" TEXT,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdByUserId" TEXT,
    "createdByName" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "EventClosingItem_closingId_fkey" FOREIGN KEY ("closingId") REFERENCES "EventClosing" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "EventClosing_companyId_status_idx" ON "EventClosing"("companyId", "status");
CREATE INDEX "EventClosing_buffetEventId_idx" ON "EventClosing"("buffetEventId");
CREATE INDEX "EventClosing_eventDate_idx" ON "EventClosing"("eventDate");
CREATE INDEX "EventClosing_code_idx" ON "EventClosing"("code");
CREATE INDEX "EventClosingItem_closingId_idx" ON "EventClosingItem"("closingId");
CREATE INDEX "EventClosingItem_itemType_idx" ON "EventClosingItem"("itemType");
CREATE INDEX "EventClosingItem_paidBy_idx" ON "EventClosingItem"("paidBy");
