# ETAPA 12 — Produção e Cozinha (`ZiNC Buffet`)

**Status:** Concluída  
**Versão do esquema:** `11`  
**Rota principal:** `/operacao?aba=cozinha` (**Operação e Equipe → Produção e Cozinha**)

---

## O que foi entregue

1. **Regras compartilhadas (`packages/shared/src/production.ts`):**
   - Cálculos determinísticos de fator de escala de receitas (`calculateRecipeBatchScaling`) para adultos, crianças e multiplicador de porções do pacote.
   - Balanço de estoque por insumo (`calculateIngredientStockBalance`) comparando peso bruto escalado contra saldo livre FEFO e sugerindo unidades de compra (`kg`, `L`, `cx`).
   - Consolidação de progresso do checklist por fase (`D-7`, `D-3`, `D-1`, `Dia D`, `Pos-Evento`) via `summarizeProductionProgress` e mapeamento automático de categorias culinárias para praças de preparo (`Cozinha Quente`, `Garde Manger`, `Confeitaria e Bolos`, `Churrasqueira`, `Copa e Bebidas`, `Salão`).
   - Checklist padrão de cozinha com 10 marcos operacionais (`DEFAULT_KITCHEN_PRODUCTION_TASKS`) e schemas Zod completos.

2. **Banco de dados e APIs (`apps/server`):**
   - Modelos Prisma `ProductionOrder` (`PROD-xxxx`), `ProductionOrderDish`, `ProductionOrderIngredient` e `ProductionOrderTask`, integrados a `BuffetEvent`, `EventContract`, `BuffetPackage` e `EventStockRequisition`.
   - Migração SQLite `20261215150000_etapa12_producao_cozinha` atualizando `SystemMetadata.schemaVersion` para `11` e sequência `PRODUCTION_ORDER` (`PROD-`).
   - Rotas protegidas por RBAC (`production:view`, `production:create`, `production:edit`, `production:export`):
     - `GET /api/v1/production/overview`
     - `GET /api/v1/production/orders/:id`
     - `POST /api/v1/production/orders`
     - `PUT /api/v1/production/orders/:id` (com opção de recálculo automático pelo cardápio/público)
     - `POST /api/v1/production/orders/:id/status`
     - `POST /api/v1/production/orders/:id/requisition` (gera requisição `REQ-xxxx` e reserva lotes FEFO sem conflito entre festas)
     - `PATCH /api/v1/production/orders/:id/dishes/:dishId`
     - `POST /api/v1/production/orders/:id/tasks`, `PATCH .../tasks/:taskId`, `DELETE .../tasks/:taskId`
     - `GET /api/v1/production/orders/:id/pdf` e `POST /api/v1/production/orders/:id/archive-pdf` (PDF 1.4 100% offline com arquivamento em `Attachment`).

3. **Interface Web (`apps/web/src/components/production`):**
   - `ProductionHub`: KPIs operacionais (Em produção, Prontas p/ Dia D, Tarefas pendentes, Eventos sem ficha/com falta), aviso do próximo evento sem ficha operacional e tabela com barra de progresso, badge de requisição FEFO e download de PDF.
   - `ProductionFormModal`: geração rápida a partir de eventos da Agenda/Contrato com pré-preenchimento de pacote, público, receitas avulsas e opção de reserva imediata no estoque.
   - `ProductionDetailModal`: ficha operacional interativa com alerta destacado de restrições alimentares/alergias dos convidados, filtro por praça de preparo, balanço de insumos com 1-clique para reservar FEFO, checklist D-7..Pós-Evento interativo, roteiro do Dia D e anexos.

---

## Cobertura de testes automatizados

- `packages/shared/src/__tests__/production.test.ts`: cálculos de escala por adulto/criança, balanço de faltas/compra, consolidação de progresso e validação Zod.
- `apps/server/src/__tests__/production.test.ts`: fluxo completo com perfil `chef-cozinha`, agregação de alergias dos convidados, escala `9x` (`18 kg`), atualização de status de pratos/tarefas, reserva FEFO (`REQ-0001` e bloqueio `409` em duplicação), geração de PDF `%PDF-1.4` offline, arquivamento em `Attachment`, recálculo para `100` convidados e exclusão lógica.
