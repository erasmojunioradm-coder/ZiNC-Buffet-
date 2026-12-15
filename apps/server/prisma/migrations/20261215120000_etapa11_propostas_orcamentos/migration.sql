-- Etapa 11: Propostas e Orcamentos com PDF e Conversao em Contrato

CREATE TABLE "Proposal" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "code" TEXT NOT NULL DEFAULT '',
    "title" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'rascunho',
    "version" INTEGER NOT NULL DEFAULT 1,
    "clientId" TEXT NOT NULL,
    "buffetEventId" TEXT,
    "packageId" TEXT,
    "venueId" TEXT,
    "consultantId" TEXT,
    "convertedContractId" TEXT,
    "clientEventRecordId" TEXT,
    "eventType" TEXT NOT NULL DEFAULT 'Aniversário Infantil',
    "eventDate" TEXT NOT NULL DEFAULT '',
    "startTime" TEXT NOT NULL DEFAULT '19:00',
    "endTime" TEXT NOT NULL DEFAULT '23:30',
    "durationHours" REAL NOT NULL DEFAULT 4.5,
    "venueMode" TEXT NOT NULL DEFAULT 'salao_proprio',
    "venueName" TEXT NOT NULL DEFAULT 'Salão Principal ZiNC Buffet',
    "adultsCount" INTEGER NOT NULL DEFAULT 80,
    "childrenCount" INTEGER NOT NULL DEFAULT 20,
    "guestCount" INTEGER NOT NULL DEFAULT 100,
    "issueDate" TEXT NOT NULL,
    "validUntilDate" TEXT NOT NULL,
    "subtotalCents" INTEGER NOT NULL DEFAULT 0,
    "discountPercentBps" INTEGER NOT NULL DEFAULT 0,
    "discountCents" INTEGER NOT NULL DEFAULT 0,
    "totalDiscountCents" INTEGER NOT NULL DEFAULT 0,
    "finalAmountCents" INTEGER NOT NULL DEFAULT 0,
    "estimatedCostCents" INTEGER NOT NULL DEFAULT 0,
    "estimatedMarginCents" INTEGER NOT NULL DEFAULT 0,
    "paymentTerms" TEXT NOT NULL DEFAULT '',
    "inclusionsText" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "internalNotes" TEXT NOT NULL DEFAULT '',
    "rejectionReason" TEXT NOT NULL DEFAULT '',
    "sentAt" DATETIME,
    "approvedAt" DATETIME,
    "rejectedAt" DATETIME,
    "convertedAt" DATETIME,
    "approvedByName" TEXT NOT NULL DEFAULT '',
    "createdByUserId" TEXT,
    "createdByName" TEXT NOT NULL DEFAULT '',
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Proposal_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Proposal_buffetEventId_fkey" FOREIGN KEY ("buffetEventId") REFERENCES "BuffetEvent" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Proposal_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "BuffetPackage" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Proposal_venueId_fkey" FOREIGN KEY ("venueId") REFERENCES "EventVenue" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Proposal_consultantId_fkey" FOREIGN KEY ("consultantId") REFERENCES "CommercialConsultant" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Proposal_convertedContractId_fkey" FOREIGN KEY ("convertedContractId") REFERENCES "EventContract" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "ProposalItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "proposalId" TEXT NOT NULL,
    "itemType" TEXT NOT NULL DEFAULT 'item_personalizado',
    "billingBasis" TEXT NOT NULL DEFAULT 'fixo',
    "referenceId" TEXT,
    "code" TEXT NOT NULL DEFAULT '',
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "quantity" REAL NOT NULL DEFAULT 1,
    "unitPriceCents" INTEGER NOT NULL DEFAULT 0,
    "unitCostCents" INTEGER NOT NULL DEFAULT 0,
    "totalCents" INTEGER NOT NULL DEFAULT 0,
    "estimatedCostTotalCents" INTEGER NOT NULL DEFAULT 0,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "ProposalItem_proposalId_fkey" FOREIGN KEY ("proposalId") REFERENCES "Proposal" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "ProposalVersion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "proposalId" TEXT NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "changeSummary" TEXT NOT NULL DEFAULT '',
    "snapshotJson" TEXT NOT NULL DEFAULT '{}',
    "adultsCount" INTEGER NOT NULL DEFAULT 0,
    "childrenCount" INTEGER NOT NULL DEFAULT 0,
    "guestCount" INTEGER NOT NULL DEFAULT 0,
    "finalAmountCents" INTEGER NOT NULL DEFAULT 0,
    "createdByUserId" TEXT,
    "createdByName" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProposalVersion_proposalId_fkey" FOREIGN KEY ("proposalId") REFERENCES "Proposal" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "Proposal_companyId_status_idx" ON "Proposal"("companyId", "status");
CREATE INDEX "Proposal_clientId_idx" ON "Proposal"("clientId");
CREATE INDEX "Proposal_buffetEventId_idx" ON "Proposal"("buffetEventId");
CREATE INDEX "Proposal_validUntilDate_idx" ON "Proposal"("validUntilDate");
CREATE INDEX "Proposal_code_idx" ON "Proposal"("code");
CREATE INDEX "ProposalItem_proposalId_idx" ON "ProposalItem"("proposalId");
CREATE INDEX "ProposalVersion_proposalId_versionNumber_idx" ON "ProposalVersion"("proposalId", "versionNumber");

UPDATE "SystemMetadata" SET "schemaVersion" = '10' WHERE "id" = 'singleton';
