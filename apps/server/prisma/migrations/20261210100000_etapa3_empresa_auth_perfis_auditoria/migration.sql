-- AlterTable Company
ALTER TABLE "Company" ADD COLUMN "stateRegistration" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Company" ADD COLUMN "municipalRegistration" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Company" ADD COLUMN "taxRegime" TEXT NOT NULL DEFAULT 'Simples Nacional';
ALTER TABLE "Company" ADD COLUMN "cnae" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Company" ADD COLUMN "zipCode" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Company" ADD COLUMN "street" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Company" ADD COLUMN "number" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Company" ADD COLUMN "complement" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Company" ADD COLUMN "neighborhood" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Company" ADD COLUMN "city" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Company" ADD COLUMN "state" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Company" ADD COLUMN "phone" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Company" ADD COLUMN "whatsapp" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Company" ADD COLUMN "email" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Company" ADD COLUMN "website" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Company" ADD COLUMN "instagram" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Company" ADD COLUMN "logoDataUrl" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Company" ADD COLUMN "legalResponsibleName" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Company" ADD COLUMN "legalResponsibleCpf" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Company" ADD COLUMN "legalResponsibleRole" TEXT NOT NULL DEFAULT 'Proprietário';
ALTER TABLE "Company" ADD COLUMN "openingHours" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Company" ADD COLUMN "pixKeyType" TEXT NOT NULL DEFAULT 'cnpj';
ALTER TABLE "Company" ADD COLUMN "pixKey" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Company" ADD COLUMN "pixReceiverName" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Company" ADD COLUMN "pixCity" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Company" ADD COLUMN "bankName" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Company" ADD COLUMN "bankBranch" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Company" ADD COLUMN "bankAccount" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Company" ADD COLUMN "bankAccountType" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Company" ADD COLUMN "defaultReceiptText" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Company" ADD COLUMN "defaultContractText" TEXT NOT NULL DEFAULT '';

-- CreateTable Permission
CREATE TABLE IF NOT EXISTS "Permission" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "module" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT ''
);

-- CreateTable Role
CREATE TABLE IF NOT EXISTS "Role" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "isAdmin" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable RolePermission
CREATE TABLE IF NOT EXISTS "RolePermission" (
    "roleId" TEXT NOT NULL,
    "permissionId" TEXT NOT NULL,
    PRIMARY KEY ("roleId", "permissionId"),
    CONSTRAINT "RolePermission_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "RolePermission_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "Permission" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable Employee
CREATE TABLE IF NOT EXISTS "Employee" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "fullName" TEXT NOT NULL,
    "cpf" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL DEFAULT '',
    "phone" TEXT NOT NULL DEFAULT '',
    "jobTitle" TEXT NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable User
CREATE TABLE IF NOT EXISTS "User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "name" TEXT NOT NULL,
    "cpf" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL DEFAULT '',
    "photoDataUrl" TEXT NOT NULL DEFAULT '',
    "passwordHash" TEXT NOT NULL,
    "mustChangePassword" BOOLEAN NOT NULL DEFAULT false,
    "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" DATETIME,
    "isOwner" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "roleId" TEXT NOT NULL,
    "employeeId" TEXT,
    "lastLoginAt" DATETIME,
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "User_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "User_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable UserPermission
CREATE TABLE IF NOT EXISTS "UserPermission" (
    "userId" TEXT NOT NULL,
    "permissionId" TEXT NOT NULL,
    "granted" BOOLEAN NOT NULL DEFAULT true,
    PRIMARY KEY ("userId", "permissionId"),
    CONSTRAINT "UserPermission_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "UserPermission_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "Permission" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable Session
CREATE TABLE IF NOT EXISTS "Session" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "ipAddress" TEXT NOT NULL DEFAULT '',
    "userAgent" TEXT NOT NULL DEFAULT '',
    "expiresAt" DATETIME NOT NULL,
    "revokedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable PasswordResetToken
CREATE TABLE IF NOT EXISTS "PasswordResetToken" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "mode" TEXT NOT NULL DEFAULT 'token',
    "createdByUserId" TEXT,
    "expiresAt" DATETIME NOT NULL,
    "usedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PasswordResetToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable AuditLog
CREATE TABLE IF NOT EXISTS "AuditLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "actorUserId" TEXT,
    "actorName" TEXT NOT NULL DEFAULT 'Sistema',
    "actorEmail" TEXT NOT NULL DEFAULT '',
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL DEFAULT '',
    "summary" TEXT NOT NULL,
    "beforeJson" TEXT,
    "afterJson" TEXT,
    "ipAddress" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable Setting
CREATE TABLE IF NOT EXISTS "Setting" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "valueJson" TEXT NOT NULL,
    "updatedByUserId" TEXT,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable DocumentSequence
CREATE TABLE IF NOT EXISTS "DocumentSequence" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "documentType" TEXT NOT NULL,
    "prefix" TEXT NOT NULL DEFAULT '',
    "currentValue" INTEGER NOT NULL DEFAULT 0,
    "padding" INTEGER NOT NULL DEFAULT 4,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "Permission_code_key" ON "Permission"("code");
CREATE UNIQUE INDEX IF NOT EXISTS "Role_slug_key" ON "Role"("slug");
CREATE UNIQUE INDEX IF NOT EXISTS "User_email_key" ON "User"("email");
CREATE UNIQUE INDEX IF NOT EXISTS "User_employeeId_key" ON "User"("employeeId");
CREATE UNIQUE INDEX IF NOT EXISTS "Session_tokenHash_key" ON "Session"("tokenHash");
CREATE INDEX IF NOT EXISTS "Session_userId_idx" ON "Session"("userId");
CREATE UNIQUE INDEX IF NOT EXISTS "PasswordResetToken_tokenHash_key" ON "PasswordResetToken"("tokenHash");
CREATE INDEX IF NOT EXISTS "PasswordResetToken_userId_idx" ON "PasswordResetToken"("userId");
CREATE INDEX IF NOT EXISTS "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");
CREATE INDEX IF NOT EXISTS "AuditLog_action_idx" ON "AuditLog"("action");
CREATE INDEX IF NOT EXISTS "AuditLog_entityType_idx" ON "AuditLog"("entityType");
CREATE UNIQUE INDEX IF NOT EXISTS "DocumentSequence_documentType_key" ON "DocumentSequence"("documentType");
