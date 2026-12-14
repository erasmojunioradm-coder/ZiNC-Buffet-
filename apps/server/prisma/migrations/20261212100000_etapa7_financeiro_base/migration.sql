-- ETAPA 7: Financeiro base (ZiNC Buffet)

CREATE TABLE IF NOT EXISTS "ChartAccount" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "code" TEXT NOT NULL DEFAULT '',
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'despesa',
    "parentGroup" TEXT NOT NULL DEFAULT 'Operacional',
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "ChartAccount_companyId_type_idx" ON "ChartAccount"("companyId", "type");
CREATE INDEX IF NOT EXISTS "ChartAccount_code_idx" ON "ChartAccount"("code");

CREATE TABLE IF NOT EXISTS "CostCenter" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "code" TEXT NOT NULL DEFAULT '',
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'administrativo',
    "clientEventRecordId" TEXT,
    "eventDate" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "CostCenter_companyId_type_idx" ON "CostCenter"("companyId", "type");
CREATE INDEX IF NOT EXISTS "CostCenter_clientEventRecordId_idx" ON "CostCenter"("clientEventRecordId");

CREATE TABLE IF NOT EXISTS "BankAccount" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "name" TEXT NOT NULL,
    "accountType" TEXT NOT NULL DEFAULT 'conta_corrente',
    "bankName" TEXT NOT NULL DEFAULT '',
    "branch" TEXT NOT NULL DEFAULT '',
    "accountNumber" TEXT NOT NULL DEFAULT '',
    "initialBalanceCents" INTEGER NOT NULL DEFAULT 0,
    "initialBalanceDate" TEXT NOT NULL DEFAULT '',
    "currentBalanceCents" INTEGER NOT NULL DEFAULT 0,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "BankAccount_companyId_active_idx" ON "BankAccount"("companyId", "active");

CREATE TABLE IF NOT EXISTS "BankTransfer" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "code" TEXT NOT NULL DEFAULT '',
    "sourceAccountId" TEXT NOT NULL,
    "targetAccountId" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "transferDate" TEXT NOT NULL,
    "paymentMethod" TEXT NOT NULL DEFAULT 'transferencia',
    "description" TEXT NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdByUserId" TEXT,
    "createdByName" TEXT NOT NULL DEFAULT '',
    "reversedAt" DATETIME,
    "reversedByUserId" TEXT,
    "reversedByName" TEXT NOT NULL DEFAULT '',
    "reverseReason" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BankTransfer_sourceAccountId_fkey" FOREIGN KEY ("sourceAccountId") REFERENCES "BankAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "BankTransfer_targetAccountId_fkey" FOREIGN KEY ("targetAccountId") REFERENCES "BankAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "BankTransfer_companyId_transferDate_idx" ON "BankTransfer"("companyId", "transferDate");
CREATE INDEX IF NOT EXISTS "BankTransfer_sourceAccountId_idx" ON "BankTransfer"("sourceAccountId");
CREATE INDEX IF NOT EXISTS "BankTransfer_targetAccountId_idx" ON "BankTransfer"("targetAccountId");

CREATE TABLE IF NOT EXISTS "FinanceEntry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "code" TEXT NOT NULL DEFAULT '',
    "entryType" TEXT NOT NULL,
    "origin" TEXT NOT NULL DEFAULT 'manual',
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "counterpartyType" TEXT NOT NULL DEFAULT 'outro',
    "counterpartyName" TEXT NOT NULL DEFAULT '',
    "clientId" TEXT,
    "supplierId" TEXT,
    "employeeId" TEXT,
    "clientEventRecordId" TEXT,
    "chartAccountId" TEXT NOT NULL,
    "costCenterId" TEXT,
    "defaultPaymentMethod" TEXT NOT NULL DEFAULT 'pix',
    "issueDate" TEXT NOT NULL,
    "totalAmountCents" INTEGER NOT NULL,
    "installmentsCount" INTEGER NOT NULL DEFAULT 1,
    "installmentInterval" TEXT NOT NULL DEFAULT 'unico',
    "finePercentBps" INTEGER NOT NULL DEFAULT 200,
    "dailyInterestPercentBps" INTEGER NOT NULL DEFAULT 33,
    "isOpeningBalance" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdByUserId" TEXT,
    "createdByName" TEXT NOT NULL DEFAULT '',
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FinanceEntry_chartAccountId_fkey" FOREIGN KEY ("chartAccountId") REFERENCES "ChartAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "FinanceEntry_costCenterId_fkey" FOREIGN KEY ("costCenterId") REFERENCES "CostCenter" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "FinanceEntry_companyId_entryType_idx" ON "FinanceEntry"("companyId", "entryType");
CREATE INDEX IF NOT EXISTS "FinanceEntry_origin_idx" ON "FinanceEntry"("origin");
CREATE INDEX IF NOT EXISTS "FinanceEntry_chartAccountId_idx" ON "FinanceEntry"("chartAccountId");
CREATE INDEX IF NOT EXISTS "FinanceEntry_costCenterId_idx" ON "FinanceEntry"("costCenterId");
CREATE INDEX IF NOT EXISTS "FinanceEntry_clientId_idx" ON "FinanceEntry"("clientId");
CREATE INDEX IF NOT EXISTS "FinanceEntry_supplierId_idx" ON "FinanceEntry"("supplierId");

CREATE TABLE IF NOT EXISTS "FinanceInstallment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "entryId" TEXT NOT NULL,
    "installmentNumber" INTEGER NOT NULL DEFAULT 1,
    "totalInstallments" INTEGER NOT NULL DEFAULT 1,
    "dueDate" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "paidAmountCents" INTEGER NOT NULL DEFAULT 0,
    "finePaidCents" INTEGER NOT NULL DEFAULT 0,
    "interestPaidCents" INTEGER NOT NULL DEFAULT 0,
    "discountCents" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'aberta',
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FinanceInstallment_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "FinanceEntry" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "FinanceInstallment_companyId_dueDate_idx" ON "FinanceInstallment"("companyId", "dueDate");
CREATE INDEX IF NOT EXISTS "FinanceInstallment_entryId_idx" ON "FinanceInstallment"("entryId");
CREATE INDEX IF NOT EXISTS "FinanceInstallment_status_idx" ON "FinanceInstallment"("status");

CREATE TABLE IF NOT EXISTS "FinanceSettlement" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "installmentId" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "bankAccountId" TEXT NOT NULL,
    "settledDate" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "principalCents" INTEGER NOT NULL,
    "fineCents" INTEGER NOT NULL DEFAULT 0,
    "interestCents" INTEGER NOT NULL DEFAULT 0,
    "discountCents" INTEGER NOT NULL DEFAULT 0,
    "paymentMethod" TEXT NOT NULL DEFAULT 'pix',
    "notes" TEXT NOT NULL DEFAULT '',
    "createdByUserId" TEXT,
    "createdByName" TEXT NOT NULL DEFAULT '',
    "reversedAt" DATETIME,
    "reversedByUserId" TEXT,
    "reversedByName" TEXT NOT NULL DEFAULT '',
    "reverseReason" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FinanceSettlement_installmentId_fkey" FOREIGN KEY ("installmentId") REFERENCES "FinanceInstallment" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "FinanceSettlement_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "FinanceEntry" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "FinanceSettlement_bankAccountId_fkey" FOREIGN KEY ("bankAccountId") REFERENCES "BankAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "FinanceSettlement_companyId_settledDate_idx" ON "FinanceSettlement"("companyId", "settledDate");
CREATE INDEX IF NOT EXISTS "FinanceSettlement_installmentId_idx" ON "FinanceSettlement"("installmentId");
CREATE INDEX IF NOT EXISTS "FinanceSettlement_entryId_idx" ON "FinanceSettlement"("entryId");
CREATE INDEX IF NOT EXISTS "FinanceSettlement_bankAccountId_idx" ON "FinanceSettlement"("bankAccountId");
