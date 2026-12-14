# ETAPA 08 — Estoque, Compras e Inventário

**Status:** Concluída  
**Escopo:** ZiNC Buffet (empresa única) — Estoque multi-localização por lotes com validade e prioridade FEFO, movimentações auditáveis (entradas, saídas, ajustes, perdas/desperdícios, uso interno e devolução a fornecedor), histórico de preços, patrimônio/utensílios operacionais separados (individual ou por quantidade) com depreciação configurável e exportação ao contador, inventário físico em duas frentes (`insumos` e `patrimonio`) com aprovação gerencial (`inventory:approve`), reservas e requisições por evento com bloqueio contra conflito simultâneo, pedidos de compra com recebimento parcial/total integrado ao Contas a Pagar e recálculo de fichas técnicas, importação segura de NF-e XML (bloqueio XXE), lista de compras agrupada entre múltiplos eventos e relatórios de Curva ABC, giro e perdas.

## O que foi construído

### 1. Pacote Compartilhado (`packages/shared`)
- `packages/shared/src/inventory.ts`:
  - Domínio completo de Estoque, Patrimônio, Inventário, Requisições por Evento e Compras: localizações de estoque (`camara_fria`, `freezer`, `despensa_seca`, `adega`, `deposito_descartaveis`, `geral`), motivos de perda (`validade_vencida`, `avaria_manuseio`, `sobra_descartada`, `quebra_transporte`, `outro`), modos de controle patrimonial (`individual`, `lote_quantidade`), condições operacionais (`otimo`, `bom`, `atencao`, `manutencao`, `baixado`), status de requisições de evento e pedidos de compra.
  - Funções puras testadas: `sortLotsByFefo`, `allocateLotsFefo`, `evaluateLotExpiryStatus`, `calculateAssetDepreciation`, `computeAbcClassification` e `computeGroupedShoppingList`.
  - Esquemas Zod para validação estrita no cliente e no servidor.
- `packages/shared/src/people.ts`: extensão de `ATTACHMENT_ENTITY_TYPES` com `OperationalAsset`, `InventorySession`, `PurchaseOrder` e `EventStockRequisition`.
- `APP_INFO.schemaVersion` atualizado para `'7'`.

### 2. Banco de Dados (`apps/server/prisma`)
- Novos modelos em `schema.prisma` e migração `20261213100000_etapa8_estoque_compras_inventario`:
  - `SupplyLot` (lotes com fabricação, validade, condição de conservação e saldo consumível)
  - `StockMovement` (`MOV-xxxx` — razão imutável de entradas, saídas, reservas, perdas e ajustes de inventário)
  - `SupplyPriceHistory` (histórico de preços pagos por fornecedor e compra)
  - `OperationalAsset` (`PAT-xxxx` — utensílios, móveis e equipamentos operacionais)
  - `AssetMovement` (rastreio por evento, manutenção, perda, dano e ajuste patrimonial)
  - `InventorySession` e `InventoryItemCount` (`INV-xxxx` — contagens de insumos ou patrimônio com divergência, justificativa e aprovação)
  - `EventStockRequisition` e `EventStockRequisitionItem` (`REQ-xxxx` — reserva, retirada FEFO para produção e retorno com controle sanitário de sobras)
  - `PurchaseOrder` e `PurchaseOrderItem` (`CMP-xxxx` — pedidos de compra e recebimentos parciais/totais)
- `apps/server/src/services/bootstrap.ts`: sequências automáticas `STOCK_MOV`, `ASSET`, `INVENTORY`, `REQUISITION` e `PURCHASE`.

### 3. APIs e Serviços (`apps/server`)
- `apps/server/src/services/nfe-xml.ts`: parser determinístico de XML de NF-e com bloqueio explícito contra XXE (`<!DOCTYPE`/`<!ENTITY`).
- `apps/server/src/services/inventory.ts`:
  - Controle de lotes com prioridade **FEFO** (`allocateLotsFefo`) e atualização automática de status de validade (`ok`, `vencendo`, `vencido`, `sem_validade`).
  - Reservas transacionais por evento impedindo alocação dupla em datas simultâneas (`409 CONFLICT`), baixa em produção e devolução de sobras aproveitáveis somente mediante autorização sanitária.
  - Recebimento parcial/total de pedidos de compra gerando lotes/patrimônio, atualizando histórico de preços, recalculando fichas técnicas em cascata (`recalculateRecipeHierarchy`) e lançando conta a pagar via `createFinanceEntryTx`.
  - Inventário físico separado para insumos e patrimônio com aprovação exclusiva via `inventory:approve`, lista de compras agrupada com memória de cálculo e relatórios de Curva ABC, giro e perdas.
- `apps/server/src/routes/inventory.ts`: rotas `/api/v1/inventory/*` e `/api/v1/purchases/*` com auditoria (`recordAudit`).

### 4. Interface Web (`apps/web`)
- **Cardápios e Estoque → Insumos e Estoque** (`InventoryHub.tsx`):
  1. **Estoque & Lotes (FEFO)**: posição consolidada por item, alertas de validade/mínimo, entrada de lote (compra/saldo inicial), baixa/perda/transferência e histórico de preços.
  2. **Eventos & Reservas**: cálculo automático de insumos a partir de fichas técnicas/pacotes e público (adultos/crianças), reserva transacional, baixa FEFO e lançamento de consumo real e sobras.
  3. **Utensílios & Patrimônio**: gestão individual (série/QR) ou por lote, movimentação por evento/manutenção, modal para impressão de etiquetas QR, cálculo de depreciação e exportação CSV para contador.
  4. **Inventário Físico**: abertura de contagem por escopo (`insumos` ou `patrimonio`) e local, busca por código/QR, justificativa de divergências e aprovação/rejeição gerencial.
  5. **Movimentações**: livro-razão completo de entradas, saídas, reservas e ajustes.
  6. **Curva ABC & Perdas**: classificação A/B/C, giro de estoque, perdas e vencimentos.
- **Cardápios e Estoque → Compras e Fornecedores** (`PurchasesAndSuppliersHub.tsx`):
  - **Pedidos & Recebimento** (criação manual ou por importação segura de NF-e XML, recebimento parcial/total integrado ao financeiro), **Lista de Compras Agrupada** (seleção de múltiplos eventos futuros com memória de cálculo) e **Fornecedores** (cadastro existente integrado).
