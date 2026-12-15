# ETAPA 10 — Contratos de Eventos

**Status:** Concluída  
**Escopo:** ZiNC Buffet (empresa única) — Gestão completa de contratos jurídicos de festas e eventos: biblioteca de modelos reutilizáveis com preenchimento automático por variáveis (`{{CLIENTE_NOME}}`, `{{EVENTO_DATA}}`, `{{VALOR_TOTAL}}`, etc.), emissão de minutas vinculadas ao Cliente e à Agenda de Festas (`BuffetEvent`), envio para assinatura, assinatura eletrônica/presencial com rubrica manuscrita em `<canvas>` e lacre SHA-256, histórico imutável de versões (`v1`, `v2`, ...), aditivos contratuais com recálculo financeiro e de convidados mediante alçada (`contracts:approve`), distrato formal, gerador de PDF 1.4 100% offline com arquivamento em `Attachment` e atualização automática do contador lateral (`pendingContracts`).

## O que foi construído

### 1. Pacote Compartilhado (`packages/shared`)
- `packages/shared/src/contracts.ts`:
  - Domínio completo de contratos: situações (`rascunho`, `aguardando_assinatura`, `assinado`, `distratado`), modalidades de assinatura (`assinatura_eletronica_interna`, `assinatura_presencial`), 6 tipos de aditivos contratuais (`acrescimo_convidados`, `reducao_convidados`, `servico_extra`, `alteracao_data_local`, `desconto_ou_ajuste`, `outro`) e catálogo de 20 variáveis dinâmicas (`CONTRACT_TEMPLATE_PLACEHOLDERS`).
  - 3 modelos padrão prontos para buffet (`MOD-PADRAO`, `MOD-CASAMENTO`, `MOD-CORP`).
  - Funções puras testadas (`packages/shared/src/__tests__/contracts.test.ts`): `renderContractTemplate` e `calculateContractFinancialSummary`.
  - Esquemas Zod para modelos, contratos, assinatura com PNG válido, aditivos e distrato.
- `APP_INFO.schemaVersion` atualizado para `'9'`.

### 2. Banco de Dados (`apps/server/prisma`)
- Novos modelos em `schema.prisma` e migração `20261215100000_etapa10_contratos_eventos`:
  - `ContractTemplate` (`MOD-xxxx` — modelos reutilizáveis com texto padrão e marcador de modelo padrão)
  - `EventContract` (`CONT-xxxx` — minuta vinculada a `Client`, `BuffetEvent`, `ContractTemplate` e `CommercialConsultant`, com totais em centavos, assinatura e hash SHA-256)
  - `ContractVersion` (snapshots imutáveis de cada revisão `v1`, `v2`, ...)
  - `ContractAddendum` (`ADT-01`, `ADT-02` — termos aditivos com aprovação gerencial)
- `apps/server/src/services/bootstrap.ts`: semeia os 3 modelos padrão iniciais caso não exista nenhum modelo cadastrado.

### 3. APIs, Gerador de PDF Offline e Serviços (`apps/server`)
- `apps/server/src/services/pdf-contract.ts`:
  - Gerador de PDF 1.4 puro em Node.js (sem dependências externas), com codificação WinAnsi para acentuação portuguesa, quebra automática de páginas, resumo financeiro, histórico de aditivos e certificado de assinatura/SHA-256.
- `apps/server/src/services/contracts.ts` e `apps/server/src/routes/contracts.ts`:
  - `GET /api/v1/contracts/overview` e `GET/POST/PUT/DELETE /api/v1/contracts/templates`: catálogo e modelos de minuta.
  - `GET/POST/PUT/DELETE /api/v1/contracts` e `GET /api/v1/contracts/:id`: emissão e edição com versionamento automático e sincronia bidirecional em `BuffetEvent.contractedAmountCents` e `ClientEventRecord.contractCode`.
  - `POST /api/v1/contracts/:id/send`, `POST /api/v1/contracts/:id/sign` (com cálculo SHA-256), `POST /api/v1/contracts/:id/cancel` (distrato).
  - `POST /api/v1/contracts/:id/addendums` e `POST /api/v1/contracts/:id/addendums/:addendumId/approve` (restrito a `contracts:approve`).
  - `GET /api/v1/contracts/:id/pdf` (visualização inline ou download) e `POST /api/v1/contracts/:id/archive-pdf` (gravação no módulo de Anexos com `entityType: 'Contract'`).
- `apps/server/src/services/events.ts`: `buildSidebarBadgeCounts` passa a refletir contratos pendentes reais (`rascunho` + `aguardando_assinatura`) e `getBuffetEventDetail` retorna `linkedContracts`.

### 4. Interface Web (`apps/web`)
- Módulo ativado em **Clientes e Contratos → Contratos de Eventos** (`ContractsHub.tsx`):
  1. **Lista de Contratos**: KPIs de vigência/pendência, filtro por situação e pesquisa rápida, ações de visualizar/editar, baixar PDF e emitir novo contrato.
  2. **Modelos de Minuta** (`TemplatesPanel.tsx`): edição de cláusulas com inserção em 1 clique das variáveis disponíveis.
  3. **Editor de Minuta** (`ContractFormModal.tsx`): pré-preenchimento automático a partir do cliente, festa da agenda e modelo escolhido, com atualização dinâmica de variáveis.
  4. **Assinatura Eletrônica / Presencial** (`ContractSignModal.tsx`): canvas interativo para desenho da assinatura com mouse/toque, dados do signatário e registro do selo SHA-256.
  5. **Ficha Completa do Contrato** (`ContractDetailModal.tsx`): 4 abas (Minuta & Assinatura, Aditivos Contratuais, Versões Imutáveis e Anexos & PDF Arquivados) além de visualização rápida em `Vínculos & Anexos` dentro da Agenda de Festas (`EventDetailModal.tsx`).
