-- CreateTable
CREATE TABLE "ContractTemplate" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "code" TEXT NOT NULL DEFAULT '',
    "name" TEXT NOT NULL,
    "eventProfile" TEXT NOT NULL DEFAULT 'Geral',
    "description" TEXT NOT NULL DEFAULT '',
    "bodyText" TEXT NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "EventContract" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "code" TEXT NOT NULL DEFAULT '',
    "title" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'rascunho',
    "version" INTEGER NOT NULL DEFAULT 1,
    "clientId" TEXT NOT NULL,
    "buffetEventId" TEXT,
    "templateId" TEXT,
    "consultantId" TEXT,
    "contractDate" TEXT NOT NULL,
    "eventDate" TEXT NOT NULL DEFAULT '',
    "startTime" TEXT NOT NULL DEFAULT '19:00',
    "endTime" TEXT NOT NULL DEFAULT '23:30',
    "venueName" TEXT NOT NULL DEFAULT 'Salão Principal ZiNC Buffet',
    "adultsCount" INTEGER NOT NULL DEFAULT 80,
    "childrenCount" INTEGER NOT NULL DEFAULT 20,
    "guestCount" INTEGER NOT NULL DEFAULT 100,
    "baseAmountCents" INTEGER NOT NULL DEFAULT 0,
    "discountCents" INTEGER NOT NULL DEFAULT 0,
    "addendumsTotalCents" INTEGER NOT NULL DEFAULT 0,
    "finalAmountCents" INTEGER NOT NULL DEFAULT 0,
    "paymentTerms" TEXT NOT NULL DEFAULT '',
    "bodyText" TEXT NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "internalNotes" TEXT NOT NULL DEFAULT '',
    "sentForSignatureAt" DATETIME,
    "signedAt" DATETIME,
    "signedByName" TEXT NOT NULL DEFAULT '',
    "signedByDocument" TEXT NOT NULL DEFAULT '',
    "signedByEmail" TEXT NOT NULL DEFAULT '',
    "signatureMode" TEXT NOT NULL DEFAULT 'assinatura_eletronica_interna',
    "signatureHash" TEXT NOT NULL DEFAULT '',
    "signatureDataUrl" TEXT NOT NULL DEFAULT '',
    "cancelledAt" DATETIME,
    "cancelReason" TEXT NOT NULL DEFAULT '',
    "approvedByName" TEXT NOT NULL DEFAULT '',
    "createdByUserId" TEXT,
    "createdByName" TEXT NOT NULL DEFAULT '',
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "EventContract_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "EventContract_buffetEventId_fkey" FOREIGN KEY ("buffetEventId") REFERENCES "BuffetEvent" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "EventContract_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "ContractTemplate" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "EventContract_consultantId_fkey" FOREIGN KEY ("consultantId") REFERENCES "CommercialConsultant" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ContractVersion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "contractId" TEXT NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "changeSummary" TEXT NOT NULL DEFAULT '',
    "bodyText" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL DEFAULT 0,
    "guestCount" INTEGER NOT NULL DEFAULT 0,
    "createdByUserId" TEXT,
    "createdByName" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ContractVersion_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "EventContract" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ContractAddendum" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "contractId" TEXT NOT NULL,
    "code" TEXT NOT NULL DEFAULT '',
    "addendumType" TEXT NOT NULL DEFAULT 'acrescimo_convidados',
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "guestDelta" INTEGER NOT NULL DEFAULT 0,
    "amountDeltaCents" INTEGER NOT NULL DEFAULT 0,
    "effectiveDate" TEXT NOT NULL,
    "bodyText" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'rascunho',
    "approvedAt" DATETIME,
    "approvedByName" TEXT NOT NULL DEFAULT '',
    "createdByUserId" TEXT,
    "createdByName" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ContractAddendum_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "EventContract" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "ContractTemplate_companyId_name_idx" ON "ContractTemplate"("companyId", "name");

-- CreateIndex
CREATE INDEX "ContractTemplate_active_idx" ON "ContractTemplate"("active");

-- CreateIndex
CREATE INDEX "EventContract_companyId_status_idx" ON "EventContract"("companyId", "status");

-- CreateIndex
CREATE INDEX "EventContract_clientId_idx" ON "EventContract"("clientId");

-- CreateIndex
CREATE INDEX "EventContract_buffetEventId_idx" ON "EventContract"("buffetEventId");

-- CreateIndex
CREATE INDEX "EventContract_eventDate_idx" ON "EventContract"("eventDate");

-- CreateIndex
CREATE INDEX "EventContract_code_idx" ON "EventContract"("code");

-- CreateIndex
CREATE INDEX "ContractVersion_contractId_versionNumber_idx" ON "ContractVersion"("contractId", "versionNumber");

-- CreateIndex
CREATE INDEX "ContractAddendum_contractId_idx" ON "ContractAddendum"("contractId");

-- CreateIndex
CREATE INDEX "ContractAddendum_status_idx" ON "ContractAddendum"("status");
