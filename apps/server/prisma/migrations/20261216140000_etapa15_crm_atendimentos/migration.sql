-- ETAPA 15: CRM e Atendimentos (ZiNC Buffet)

CREATE TABLE "CrmLead" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "code" TEXT NOT NULL DEFAULT '',
    "title" TEXT NOT NULL,
    "contactName" TEXT NOT NULL,
    "phone" TEXT NOT NULL DEFAULT '',
    "whatsapp" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL DEFAULT '',
    "origin" TEXT NOT NULL DEFAULT 'WhatsApp',
    "eventType" TEXT NOT NULL DEFAULT 'Aniversário Infantil',
    "preferredDate" TEXT NOT NULL DEFAULT '',
    "preferredStartTime" TEXT NOT NULL DEFAULT '19:00',
    "preferredEndTime" TEXT NOT NULL DEFAULT '23:30',
    "adultsCount" INTEGER NOT NULL DEFAULT 80,
    "childrenCount" INTEGER NOT NULL DEFAULT 20,
    "guestCount" INTEGER NOT NULL DEFAULT 100,
    "estimatedBudgetCents" INTEGER NOT NULL DEFAULT 0,
    "temperature" TEXT NOT NULL DEFAULT 'morno',
    "stage" TEXT NOT NULL DEFAULT 'novo_contato',
    "lossReason" TEXT NOT NULL DEFAULT '',
    "venueMode" TEXT NOT NULL DEFAULT 'salao_proprio',
    "venueId" TEXT,
    "venueName" TEXT NOT NULL DEFAULT '',
    "packageId" TEXT,
    "consultantId" TEXT,
    "clientId" TEXT,
    "convertedEventId" TEXT,
    "convertedProposalId" TEXT,
    "nextFollowUpDate" TEXT NOT NULL DEFAULT '',
    "nextFollowUpNote" TEXT NOT NULL DEFAULT '',
    "lastContactAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "tastingDate" TEXT NOT NULL DEFAULT '',
    "tastingTime" TEXT NOT NULL DEFAULT '',
    "tastingLocation" TEXT NOT NULL DEFAULT '',
    "tastingStatus" TEXT NOT NULL DEFAULT 'nenhuma',
    "tastingMenuNotes" TEXT NOT NULL DEFAULT '',
    "tastingGuestsCount" INTEGER NOT NULL DEFAULT 2,
    "notes" TEXT NOT NULL DEFAULT '',
    "internalNotes" TEXT NOT NULL DEFAULT '',
    "wonAt" DATETIME,
    "lostAt" DATETIME,
    "createdByUserId" TEXT,
    "createdByName" TEXT NOT NULL DEFAULT '',
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "CrmLead_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "CrmLead_consultantId_fkey" FOREIGN KEY ("consultantId") REFERENCES "CommercialConsultant" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "CrmLead_venueId_fkey" FOREIGN KEY ("venueId") REFERENCES "EventVenue" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "CrmLead_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "BuffetPackage" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "CrmLead_convertedEventId_fkey" FOREIGN KEY ("convertedEventId") REFERENCES "BuffetEvent" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "CrmLead_convertedProposalId_fkey" FOREIGN KEY ("convertedProposalId") REFERENCES "Proposal" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "CrmInteraction" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "leadId" TEXT NOT NULL,
    "interactionType" TEXT NOT NULL DEFAULT 'whatsapp',
    "subject" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "occurredDate" TEXT NOT NULL DEFAULT '',
    "occurredTime" TEXT NOT NULL DEFAULT '',
    "createdByUserId" TEXT,
    "createdByName" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CrmInteraction_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "CrmLead" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "CrmLead_companyId_stage_idx" ON "CrmLead"("companyId", "stage");
CREATE INDEX "CrmLead_temperature_idx" ON "CrmLead"("temperature");
CREATE INDEX "CrmLead_nextFollowUpDate_idx" ON "CrmLead"("nextFollowUpDate");
CREATE INDEX "CrmLead_tastingDate_idx" ON "CrmLead"("tastingDate");
CREATE INDEX "CrmLead_consultantId_idx" ON "CrmLead"("consultantId");
CREATE INDEX "CrmLead_clientId_idx" ON "CrmLead"("clientId");
CREATE INDEX "CrmLead_code_idx" ON "CrmLead"("code");

CREATE INDEX "CrmInteraction_leadId_idx" ON "CrmInteraction"("leadId");
CREATE INDEX "CrmInteraction_occurredDate_idx" ON "CrmInteraction"("occurredDate");
CREATE INDEX "CrmInteraction_interactionType_idx" ON "CrmInteraction"("interactionType");

UPDATE "SystemMetadata" SET "schemaVersion" = '14' WHERE "id" = 'singleton';
