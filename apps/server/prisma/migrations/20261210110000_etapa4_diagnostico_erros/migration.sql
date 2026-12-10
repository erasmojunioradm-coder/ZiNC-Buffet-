-- ETAPA 4: Tabela de registro de erros técnicos e diagnóstico

CREATE TABLE IF NOT EXISTS "DiagnosticError" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "requestId" TEXT NOT NULL DEFAULT '',
    "source" TEXT NOT NULL DEFAULT 'server',
    "severity" TEXT NOT NULL DEFAULT 'error',
    "code" TEXT NOT NULL DEFAULT 'INTERNAL_ERROR',
    "message" TEXT NOT NULL,
    "stack" TEXT NOT NULL DEFAULT '',
    "method" TEXT NOT NULL DEFAULT '',
    "path" TEXT NOT NULL DEFAULT '',
    "statusCode" INTEGER,
    "route" TEXT NOT NULL DEFAULT '',
    "userAction" TEXT NOT NULL DEFAULT '',
    "userId" TEXT,
    "userName" TEXT NOT NULL DEFAULT '',
    "requestBodyJson" TEXT NOT NULL DEFAULT '',
    "contextJson" TEXT NOT NULL DEFAULT '',
    "resolved" BOOLEAN NOT NULL DEFAULT false,
    "resolvedAt" DATETIME,
    "resolvedByUserId" TEXT,
    "resolvedByName" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "DiagnosticError_createdAt_idx" ON "DiagnosticError"("createdAt");
CREATE INDEX IF NOT EXISTS "DiagnosticError_requestId_idx" ON "DiagnosticError"("requestId");
CREATE INDEX IF NOT EXISTS "DiagnosticError_resolved_idx" ON "DiagnosticError"("resolved");
CREATE INDEX IF NOT EXISTS "DiagnosticError_source_idx" ON "DiagnosticError"("source");
