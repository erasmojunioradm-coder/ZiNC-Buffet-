# ETAPA 11 — Propostas e Orçamentos com PDF

**Status:** Concluída  
**Escopo:** ZiNC Buffet (empresa única) — Construtor completo de propostas comerciais e orçamentos de festas em **Clientes e Contratos → Propostas e Orçamentos**: seleção de cliente, evento pré-agendado, pacote principal do cardápio, serviços extras e itens personalizados com cálculo dinâmico por adulto, criança, convidado total, hora ou valor fixo; cálculo em tempo real de custo estimado e margem estimada; controle de alçada comercial para descontos especiais acima de 5% (`proposals:approve`); histórico imutável de versões (`v1`, `v2`, ...); duplicação rápida de cenários; geração de PDF 1.4 100% offline com arquivamento em `Attachment` (`entityType: 'Proposal'`); e conversão atômica da proposta aprovada em reserva na Agenda de Festas (`EVT-xxxx`) + Contrato Jurídico (`CONT-xxxx`).

## O que foi construído

### 1. Pacote Compartilhado (`packages/shared`)
- `packages/shared/src/proposals.ts`:
  - Situações (`rascunho`, `enviada`, `em_negociacao`, `aprovada`, `recusada`, `expirada`, `convertida`), tipos de item (`pacote_buffet`, `servico_extra`, `espaco_salao`, `item_personalizado`) e bases de cobrança (`adulto`, `crianca`, `convidado_total`, `hora`, `fixo`).
  - Funções puras testadas (`packages/shared/src/__tests__/proposals.test.ts`): `resolveProposalLineQuantity`, `calculateProposalLineAmounts` e `calculateProposalTotals` (incluindo limite padrão de 5% / `500 bps` sem aprovação especial e cálculo de margem estimada).
  - Esquemas Zod `proposalPayloadSchema`, `proposalItemPayloadSchema`, `proposalStatusActionSchema` e `proposalConvertSchema`.
- `APP_INFO.schemaVersion` atualizado para `'10'`.

### 2. Banco de Dados (`apps/server/prisma`)
- Novos modelos em `schema.prisma` e migração `20261215120000_etapa11_propostas_orcamentos`:
  - `Proposal` (`PROP-xxxx` — vinculada a `Client`, `BuffetEvent`, `BuffetPackage`, `EventVenue`, `CommercialConsultant`, `EventContract` convertido e `ClientEventRecord`)
  - `ProposalItem` (linhas do orçamento com preço de venda e custo estimado em centavos)
  - `ProposalVersion` (snapshots JSON imutáveis a cada revisão)

### 3. APIs e PDF Offline (`apps/server`)
- `apps/server/src/services/pdf-proposal.ts`:
  - Gerador de PDF 1.4 puro em Node.js com layout comercial completo (cabeçalho da empresa, cliente, data pretendida, tabela de itens, investimento total, valor médio por convidado, condições de pagamento e inclusos).
- `apps/server/src/services/proposals.ts` e `apps/server/src/routes/proposals.ts`:
  - `GET /api/v1/proposals/overview`, `GET/POST/PUT/DELETE /api/v1/proposals`, `GET /api/v1/proposals/:id`.
  - `POST /api/v1/proposals/:id/duplicate` e `POST /api/v1/proposals/:id/status`.
  - `POST /api/v1/proposals/:id/convert`: conversão transacional criando o evento confirmado na agenda (respeitando bloqueio `409` de conflito de espaço/horário) e emitindo o contrato jurídico a partir do modelo selecionado.
  - `GET /api/v1/proposals/:id/pdf` e `POST /api/v1/proposals/:id/archive-pdf` (`entityType: 'Proposal'`).

### 4. Interface Web (`apps/web`)
- Módulo ativado em **Clientes e Contratos → Propostas e Orçamentos** (`ProposalsHub.tsx`):
  1. **Painel e KPIs Comerciais**: propostas em aberto, valor em negociação, aprovadas/convertidas e taxa de conversão, além da listagem pesquisável com filtro por situação e download direto do PDF.
  2. **Construtor Interativo de Orçamento** (`ProposalFormModal.tsx`): aplicação rápida de pacotes do cardápio, inclusão de serviços extras, ajuste automático de quantidades ao alterar adultos/crianças, visão de margem estimada e aviso automático quando o desconto ultrapassa 5%.
  3. **Ficha da Proposta e Conversão** (`ProposalDetailModal.tsx`): 3 abas (Orçamento detalhado, Histórico de Versões e Anexos/PDF Arquivados) com ações de duplicar, aprovar, recusar com motivo e converter diretamente em Contrato + Agenda.
