-- Etapa 13 — Pix e Maquininhas (ZiNC Buffet)
UPDATE "SystemMetadata" SET "schemaVersion" = '12', "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = 'singleton';

CREATE TABLE "CardTerminal" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "name" TEXT NOT NULL,
    "brand" TEXT NOT NULL DEFAULT 'SumUp',
    "model" TEXT NOT NULL DEFAULT 'Solo',
    "serialNumber" TEXT NOT NULL DEFAULT '',
    "connectionMode" TEXT NOT NULL DEFAULT 'sumup_solo',
    "defaultBankAccountId" TEXT,
    "debitFeeBps" INTEGER NOT NULL DEFAULT 135,
    "creditCashFeeBps" INTEGER NOT NULL DEFAULT 310,
    "creditInstallment2To6FeeBps" INTEGER NOT NULL DEFAULT 490,
    "creditInstallment7To12FeeBps" INTEGER NOT NULL DEFAULT 690,
    "pixMachineFeeBps" INTEGER NOT NULL DEFAULT 0,
    "anticipationFeeBps" INTEGER NOT NULL DEFAULT 0,
    "settlementDaysDebit" INTEGER NOT NULL DEFAULT 1,
    "settlementDaysCredit" INTEGER NOT NULL DEFAULT 1,
    "settlementDaysPix" INTEGER NOT NULL DEFAULT 0,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT NOT NULL DEFAULT '',
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "CardTerminal_defaultBankAccountId_fkey" FOREIGN KEY ("defaultBankAccountId") REFERENCES "BankAccount" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "PaymentTransaction" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "code" TEXT NOT NULL DEFAULT '',
    "title" TEXT NOT NULL,
    "channel" TEXT NOT NULL DEFAULT 'pix_estatico_copia_cola',
    "status" TEXT NOT NULL DEFAULT 'pendente',
    "terminalId" TEXT,
    "clientId" TEXT,
    "buffetEventId" TEXT,
    "contractId" TEXT,
    "financeInstallmentId" TEXT,
    "financeSettlementId" TEXT,
    "bankAccountId" TEXT,
    "grossAmountCents" INTEGER NOT NULL DEFAULT 0,
    "feeBps" INTEGER NOT NULL DEFAULT 0,
    "feeAmountCents" INTEGER NOT NULL DEFAULT 0,
    "netAmountCents" INTEGER NOT NULL DEFAULT 0,
    "refundedAmountCents" INTEGER NOT NULL DEFAULT 0,
    "installmentsCount" INTEGER NOT NULL DEFAULT 1,
    "installmentAmountCents" INTEGER NOT NULL DEFAULT 0,
    "issueDate" TEXT NOT NULL,
    "dueDate" TEXT NOT NULL DEFAULT '',
    "expectedSettlementDate" TEXT NOT NULL DEFAULT '',
    "settledDate" TEXT NOT NULL DEFAULT '',
    "paidAt" DATETIME,
    "pixTxid" TEXT NOT NULL DEFAULT '',
    "pixKeyUsed" TEXT NOT NULL DEFAULT '',
    "pixPayload" TEXT NOT NULL DEFAULT '',
    "paymentLinkUrl" TEXT NOT NULL DEFAULT '',
    "cardBrandLabel" TEXT NOT NULL DEFAULT '',
    "cardLast4" TEXT NOT NULL DEFAULT '',
    "nsuOrAuthCode" TEXT NOT NULL DEFAULT '',
    "endToEndId" TEXT NOT NULL DEFAULT '',
    "reconciled" BOOLEAN NOT NULL DEFAULT false,
    "reconciledAt" DATETIME,
    "reconciledByName" TEXT NOT NULL DEFAULT '',
    "reconciledNote" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "createdByUserId" TEXT,
    "createdByName" TEXT NOT NULL DEFAULT '',
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "PaymentTransaction_terminalId_fkey" FOREIGN KEY ("terminalId") REFERENCES "CardTerminal" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "PaymentTransaction_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "PaymentTransaction_buffetEventId_fkey" FOREIGN KEY ("buffetEventId") REFERENCES "BuffetEvent" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "PaymentTransaction_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "EventContract" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "PaymentTransaction_financeInstallmentId_fkey" FOREIGN KEY ("financeInstallmentId") REFERENCES "FinanceInstallment" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "PaymentTransaction_bankAccountId_fkey" FOREIGN KEY ("bankAccountId") REFERENCES "BankAccount" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "PaymentRefund" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "transactionId" TEXT NOT NULL,
    "refundCode" TEXT NOT NULL DEFAULT '',
    "amountCents" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "financeReversed" BOOLEAN NOT NULL DEFAULT false,
    "createdByUserId" TEXT,
    "createdByName" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PaymentRefund_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "PaymentTransaction" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "CardTerminal_companyId_active_idx" ON "CardTerminal"("companyId", "active");
CREATE INDEX "CardTerminal_brand_idx" ON "CardTerminal"("brand");
CREATE INDEX "PaymentTransaction_companyId_status_idx" ON "PaymentTransaction"("companyId", "status");
CREATE INDEX "PaymentTransaction_channel_idx" ON "PaymentTransaction"("channel");
CREATE INDEX "PaymentTransaction_issueDate_idx" ON "PaymentTransaction"("issueDate");
CREATE INDEX "PaymentTransaction_terminalId_idx" ON "PaymentTransaction"("terminalId");
CREATE INDEX "PaymentTransaction_clientId_idx" ON "PaymentTransaction"("clientId");
CREATE INDEX "PaymentTransaction_buffetEventId_idx" ON "PaymentTransaction"("buffetEventId");
CREATE INDEX "PaymentTransaction_financeInstallmentId_idx" ON "PaymentTransaction"("financeInstallmentId");
CREATE INDEX "PaymentTransaction_code_idx" ON "PaymentTransaction"("code");
CREATE INDEX "PaymentRefund_transactionId_idx" ON "PaymentRefund"("transactionId");
CREATE INDEX "PaymentRefund_companyId_idx" ON "PaymentRefund"("companyId");
