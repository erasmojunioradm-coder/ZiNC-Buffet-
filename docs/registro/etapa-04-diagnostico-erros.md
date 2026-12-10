# Registro Técnico — ETAPA 4: Diagnóstico de erros com "Copiar para a IA"

## Resumo da entrega

Sistema completo de captura, registro rotativo e geração de relatório técnico pronto para colar na IA, pensado para usuários não programadores, além do botão **"Preencher dados de teste (1 clique)"** no assistente inicial em ambiente de desenvolvimento/pré-visualização.

## Itens entregues

1. **`@zinc/shared` (`errors.ts`, `diagnostics.ts`)**:
   - Catálogo completo `ERROR_CATALOG` com títulos, mensagens humanas e categorias.
   - Sanitização obrigatória (`sanitizeDiagnosticText`, `sanitizeDiagnosticObject`, `sanitizeRequestBody`) que mascara CPF, CNPJ, e-mail, telefone, senha, token, cookie, cabeçalho `Authorization` e número de cartão, além de filtrar corpos de requisição para apenas campos permitidos (`ALLOWED_DIAGNOSTIC_BODY_FIELDS`) com truncamento.
   - Formatação Markdown exata (`formatAiErrorReport`, `formatGeneralDiagnosticReport`) iniciando com `"Corrija este erro no ERP ZINC Buffet. Altere só o necessário e me diga quais arquivos mudou."` e omitindo pilha para quem não possui `diagnostics:view`.

2. **Servidor (`apps/server`)**:
   - Modelo Prisma `DiagnosticError` e migração idempotente `20261210110000_etapa4_diagnostico_erros` (`schemaVersion = "3"`).
   - `RotatingJsonlLogger` (`apps/server/src/services/diagnostics-logger.ts`) gravando uma linha JSON sanitizada por requisição/erro em `logsDir/zinc-server.log.jsonl` com rotação automática.
   - `requestId` em toda resposta (`x-request-id` e `{ error: { code, message, requestId } }`).
   - Rotas em `apps/server/src/routes/diagnostics.ts`: `GET /api/v1/diagnostics/errors`, `GET /api/v1/diagnostics/errors/:id` (exige `diagnostics:view`), `POST /api/v1/diagnostics/errors/:id/resolve`, `POST /api/v1/diagnostics/client-errors`, `GET /api/v1/diagnostics/summary`, `GET /api/v1/diagnostics/logs/export` e `POST /api/v1/diagnostics/test-error`.

3. **Interface Web (`apps/web`)**:
   - Registro circular dos últimos 50 eventos (`navigation`, `action`, `api`, `error`), captura global (`error` e `unhandledrejection`) e interceptador de API em `src/lib/api.ts` + `src/lib/diagnostics.ts`.
   - `ErrorBoundary` no app e por rota (`src/components/diagnostics/ErrorBoundary.tsx`).
   - Tela amigável `"Algo deu errado"` e tela própria `"Servidor do ZiNC Buffet inacessível no momento"` (`ErrorFallbackScreen.tsx`) + barra `DiagnosticAlertBar.tsx`.
   - Aba **Diagnóstico e Backup** em *Administração* (`DiagnosticsTab.tsx`) com filtros, últimos 100 erros, marcar como resolvido, **Copiar relatório geral** e **Exportar logs**.
   - Botão **Preencher dados de teste (1 clique)** em `FirstSetupWizardPage.tsx` exclusivo para desenvolvimento/pré-visualização.

4. **Desktop (`apps/desktop`)**:
   - Log JSONL rotativo (`zinc-desktop.log.jsonl`) do processo principal, captura de `uncaughtException` / `unhandledRejection` / `render-process-gone` / `did-fail-load` e canal IPC `desktop:get-diagnostics-info`.
