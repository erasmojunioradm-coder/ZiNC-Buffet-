# ETAPA 06 — Insumos, Fichas Técnicas, Cardápios e Serviços do Buffet

**Status:** Concluída  
**Escopo:** ZiNC Buffet (empresa única) — Gestão completa de insumos, fichas técnicas, categorias de cardápio, pacotes de Buffet, catálogo de serviços extras, importação CSV/Excel, reajuste em massa, duplicação, etiquetas de identificação para cozinha e relatório de consumo, desperdício e custos.

## O que foi construído

### 1. Pacote Compartilhado (`packages/shared`)
- `packages/shared/src/culinary.ts`:
  - Constantes e rótulos de domínio do Buffet: grupos de insumos (`alimento`, `bebida`, `descartavel_consumo`, `higiene_limpeza`, `embalagem`), unidades de compra e consumo, locais de armazenamento (`despensa_seca`, `camara_fria`, `freezer`, `adega`, `deposito_descartaveis`), 15 categorias de cardápio (formatos de serviço, entradas, salgados, pratos principais, acompanhamentos, massas, estação gourmet/churrasco, sobremesas, bolos com massa/recheio, doces, bebidas não alcoólicas e alcoólicas), perfis de pacotes de Buffet e categorias/modos de cobrança de serviços extras.
  - Funções puras de cálculo: `calculateUnitConsumptionCost`, `calculateGrossFromNet`, `calculateLossPercent`, `calculateRecipeTotals`, `calculatePackageEconomics` e `applyPercentageAdjustmentCents`.
  - Esquemas Zod para validação estrita no cliente e no servidor.
- `APP_INFO.schemaVersion` atualizado para `'5'`.

### 2. Banco de Dados (`apps/server/prisma`)
- Novos modelos em `schema.prisma` e migração `20261211100000_etapa6_insumos_cardapios_servicos`:
  - `SupplyItem` (`INS-xxxx`)
  - `Recipe` (`FIC-xxxx`) e `RecipeIngredient`
  - `BuffetPackage` (`PAC-xxxx`) e `BuffetPackageItem`
  - `ExtraService` (`SRV-xxxx`)
- Sequências `SUPPLY`, `RECIPE`, `PACKAGE` e `EXTRA_SERVICE` registradas em `services/bootstrap.ts`.

### 3. APIs e Serviços (`apps/server`)
- `apps/server/src/services/culinary-recalc.ts`: recálculo transacional em cascata de todas as fichas técnicas e pacotes de Buffet afetados quando o custo, fator de conversão ou aproveitamento de um insumo é alterado ou reajustado em massa.
- `apps/server/src/routes/culinary.ts`:
  - `GET/POST/PUT/DELETE /api/v1/supplies` + `POST /api/v1/supplies/bulk-adjust`
  - `GET/POST/PUT/DELETE /api/v1/recipes` + `POST /api/v1/recipes/:id/duplicate`
  - `GET/POST/PUT/DELETE /api/v1/packages` + `POST /api/v1/packages/:id/duplicate` + `POST /api/v1/packages/bulk-adjust`
  - `GET/POST/PUT/DELETE /api/v1/extra-services` + `POST /api/v1/extra-services/bulk-adjust`
  - `GET /api/v1/culinary/report` (simulador de convidados, consumo bruto/líquido, desperdício e rentabilidade por pacote).
- `apps/server/src/services/spreadsheets.ts` e `apps/server/src/routes/spreadsheets.ts`: suporte estendido para importação CSV/Excel (`.csv` e `.xlsx`) com planilha modelo, pré-visualização e relatório de erros para `supplies` e `recipes`.

### 4. Interface Web (`apps/web`)
- Novo módulo em **Cardápios e Estoque → Cardápios e Fichas** (`MenuAndCulinaryHub.tsx`) com 5 sub-abas integradas:
  1. **Insumos e Ingredientes** (`SuppliesPanel.tsx`): cadastro com prévia instantânea de conversão e perda, reajuste em massa (%), importação CSV/Excel e impressor de **etiquetas de cozinha**.
  2. **Fichas Técnicas** (`RecipesPanel.tsx`): composição ligada aos insumos, quantidade bruta/líquida, campos específicos de massa e recheio para bolos, rendimento e cálculo automático por porção/adulto/criança, botão **Duplicar** e importação CSV/Excel.
  3. **Pacotes de Buffet** (`PackagesPanel.tsx`): composição de pratos/bebidas por ficha técnica, faixa mínima, margem estimada automática, botão **Duplicar** e reajuste em massa (%).
  4. **Serviços Extras** (`ExtraServicesPanel.tsx`): catálogo por pessoa, por hora ou fixo com custo estimado, margem e reajuste em massa (%).
  5. **Consumo, Desperdício e Custos** (`CulinaryReportPanel.tsx`): simulador por pacote e nº de adultos/crianças, KPIs, gráficos 2D e exportação CSV.
