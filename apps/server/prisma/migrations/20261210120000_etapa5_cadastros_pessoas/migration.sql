-- ETAPA 5: Cadastros de pessoas, fornecedores, equipe, consultores e anexos genéricos (ZiNC Buffet)

ALTER TABLE "Employee" ADD COLUMN "staffRole" TEXT NOT NULL DEFAULT 'garcom';
ALTER TABLE "Employee" ADD COLUMN "employmentType" TEXT NOT NULL DEFAULT 'diarista_freelancer';
ALTER TABLE "Employee" ADD COLUMN "dailyRateCents" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Employee" ADD COLUMN "pixKey" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Employee" ADD COLUMN "availabilityJson" TEXT NOT NULL DEFAULT '{"weekdays":[0,1,2,3,4,5,6],"blockedDates":[],"availableDates":[]}';
ALTER TABLE "Employee" ADD COLUMN "documentsNotes" TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS "Client" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "personType" TEXT NOT NULL DEFAULT 'PF',
    "fullName" TEXT NOT NULL,
    "tradeName" TEXT NOT NULL DEFAULT '',
    "document" TEXT NOT NULL DEFAULT '',
    "rgIe" TEXT NOT NULL DEFAULT '',
    "birthDate" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL DEFAULT '',
    "additionalEmailsJson" TEXT NOT NULL DEFAULT '[]',
    "origin" TEXT NOT NULL DEFAULT 'Indicação',
    "tagsJson" TEXT NOT NULL DEFAULT '[]',
    "creditLimitCents" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'ativo',
    "notes" TEXT NOT NULL DEFAULT '',
    "anonymizedAt" DATETIME,
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "Client_companyId_fullName_idx" ON "Client"("companyId", "fullName");
CREATE INDEX IF NOT EXISTS "Client_companyId_document_idx" ON "Client"("companyId", "document");
CREATE INDEX IF NOT EXISTS "Client_status_idx" ON "Client"("status");

CREATE TABLE IF NOT EXISTS "ClientPhone" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clientId" TEXT NOT NULL,
    "label" TEXT NOT NULL DEFAULT 'Principal',
    "number" TEXT NOT NULL,
    "digits" TEXT NOT NULL,
    "isWhatsapp" BOOLEAN NOT NULL DEFAULT true,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "ClientPhone_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "ClientPhone_clientId_idx" ON "ClientPhone"("clientId");
CREATE INDEX IF NOT EXISTS "ClientPhone_digits_idx" ON "ClientPhone"("digits");

CREATE TABLE IF NOT EXISTS "ClientAddress" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clientId" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'residencial',
    "label" TEXT NOT NULL DEFAULT '',
    "zipCode" TEXT NOT NULL DEFAULT '',
    "street" TEXT NOT NULL DEFAULT '',
    "number" TEXT NOT NULL DEFAULT '',
    "complement" TEXT NOT NULL DEFAULT '',
    "neighborhood" TEXT NOT NULL DEFAULT '',
    "city" TEXT NOT NULL DEFAULT '',
    "state" TEXT NOT NULL DEFAULT '',
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "ClientAddress_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "ClientAddress_clientId_idx" ON "ClientAddress"("clientId");

CREATE TABLE IF NOT EXISTS "ClientEventRecord" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "clientId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "eventType" TEXT NOT NULL DEFAULT 'Aniversário',
    "eventDate" TEXT NOT NULL DEFAULT '',
    "guestCount" INTEGER NOT NULL DEFAULT 0,
    "venueName" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'orcamento',
    "proposalCode" TEXT NOT NULL DEFAULT '',
    "contractCode" TEXT NOT NULL DEFAULT '',
    "contractedAmountCents" INTEGER NOT NULL DEFAULT 0,
    "paidAmountCents" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT NOT NULL DEFAULT '',
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ClientEventRecord_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "ClientEventRecord_clientId_idx" ON "ClientEventRecord"("clientId");
CREATE INDEX IF NOT EXISTS "ClientEventRecord_eventDate_idx" ON "ClientEventRecord"("eventDate");

CREATE TABLE IF NOT EXISTS "Supplier" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "personType" TEXT NOT NULL DEFAULT 'PJ',
    "companyName" TEXT NOT NULL,
    "tradeName" TEXT NOT NULL DEFAULT '',
    "document" TEXT NOT NULL DEFAULT '',
    "stateRegistration" TEXT NOT NULL DEFAULT '',
    "contactName" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL DEFAULT '',
    "phone" TEXT NOT NULL DEFAULT '',
    "whatsapp" TEXT NOT NULL DEFAULT '',
    "zipCode" TEXT NOT NULL DEFAULT '',
    "street" TEXT NOT NULL DEFAULT '',
    "number" TEXT NOT NULL DEFAULT '',
    "complement" TEXT NOT NULL DEFAULT '',
    "neighborhood" TEXT NOT NULL DEFAULT '',
    "city" TEXT NOT NULL DEFAULT '',
    "state" TEXT NOT NULL DEFAULT '',
    "categoriesJson" TEXT NOT NULL DEFAULT '[]',
    "paymentTerms" TEXT NOT NULL DEFAULT 'À vista no Pix',
    "rating" INTEGER NOT NULL DEFAULT 5,
    "suppliedItemsJson" TEXT NOT NULL DEFAULT '[]',
    "notes" TEXT NOT NULL DEFAULT '',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "Supplier_companyId_companyName_idx" ON "Supplier"("companyId", "companyName");
CREATE INDEX IF NOT EXISTS "Supplier_companyId_document_idx" ON "Supplier"("companyId", "document");

CREATE TABLE IF NOT EXISTS "CommercialConsultant" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "name" TEXT NOT NULL,
    "cpf" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL DEFAULT '',
    "phone" TEXT NOT NULL DEFAULT '',
    "commissionPercentBps" INTEGER NOT NULL DEFAULT 300,
    "employeeId" TEXT,
    "userId" TEXT,
    "notes" TEXT NOT NULL DEFAULT '',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CommercialConsultant_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "CommercialConsultant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "ConsultantCommission" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "consultantId" TEXT NOT NULL,
    "clientId" TEXT,
    "eventTitle" TEXT NOT NULL,
    "eventDate" TEXT NOT NULL DEFAULT '',
    "proposalCode" TEXT NOT NULL DEFAULT '',
    "contractCode" TEXT NOT NULL DEFAULT '',
    "baseAmountCents" INTEGER NOT NULL DEFAULT 0,
    "commissionPercentBps" INTEGER NOT NULL DEFAULT 300,
    "commissionAmountCents" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'prevista',
    "closedAt" DATETIME,
    "paidAt" DATETIME,
    "paymentMethod" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ConsultantCommission_consultantId_fkey" FOREIGN KEY ("consultantId") REFERENCES "CommercialConsultant" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ConsultantCommission_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "ConsultantCommission_consultantId_idx" ON "ConsultantCommission"("consultantId");
CREATE INDEX IF NOT EXISTS "ConsultantCommission_status_idx" ON "ConsultantCommission"("status");

CREATE TABLE IF NOT EXISTS "Attachment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'documento',
    "title" TEXT NOT NULL DEFAULT '',
    "fileName" TEXT NOT NULL,
    "storedRelPath" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "uploadedByUserId" TEXT,
    "uploadedByName" TEXT NOT NULL DEFAULT '',
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "Attachment_entityType_entityId_idx" ON "Attachment"("entityType", "entityId");
CREATE INDEX IF NOT EXISTS "Attachment_createdAt_idx" ON "Attachment"("createdAt");
