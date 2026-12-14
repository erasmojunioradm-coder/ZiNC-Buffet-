# ETAPA 07 — Financeiro Base (Contas e Fluxo)

**Status:** Concluída  
**Escopo:** ZiNC Buffet (empresa única) — Plano de contas, centros de custo por evento/administrativo, contas a receber e pagar com parcelamento exato em centavos, multa e juros diários configuráveis, comprovação por anexo, baixa parcial/total com estorno, despesas operacionais avulsas, contas bancárias/caixas, transferências internas entre contas da empresa, visão gráfica de fluxo de caixa (semanal/mensal/anual) e implantação de saldos iniciais manual ou via planilha.

## O que foi construído

### 1. Pacote Compartilhado (`packages/shared`)
- `packages/shared/src/finance.ts`:
  - Domínio financeiro completo do Buffet: tipos de plano de contas (`receita`, `despesa`), centros de custo (`evento_festa`, `administrativo`), contas/caixas (`conta_corrente`, `caixa_fisico`, `carteira_digital`, `poupanca`), 8 formas de pagamento (`pix`, `dinheiro`, `transferencia`, `cartao_debito`, `cartao_credito`, `boleto`, `a_prazo`, `outra`), origens (`manual`, `despesa_avulsa`, `saldo_inicial`, `contrato_evento`, `pagamento_cliente`, `compra_insumos`, `escala_equipe`), intervalos (`unico`, `mensal`, `quinzenal` / 15 dias, `semanal`) e status de parcela (`aberta`, `parcial`, `paga`, `estornada`, `cancelada`).
  - Funções puras testadas: `generateInstallmentSchedule` (rateio exato de centavos com `splitCentsEqually`), `calculateLateCharges` (multa e juros diários configuráveis em basis points sobre o saldo em aberto) e `computeInstallmentStatus`.
  - Esquemas Zod para validação estrita no cliente e no servidor.
- `packages/shared/src/people.ts`: extensão de `ATTACHMENT_ENTITY_TYPES` com `FinanceEntry`, `FinanceInstallment`, `FinanceSettlement` e `BankTransfer`.
- `APP_INFO.schemaVersion` atualizado para `'6'`.

### 2. Banco de Dados (`apps/server/prisma`)
- Novos modelos em `schema.prisma` e migração `20261212100000_etapa7_financeiro_base`:
  - `ChartAccount` (Plano de contas)
  - `CostCenter` (Centros de custo por evento ou administrativo)
  - `BankAccount` (Contas bancárias, caixas físicos e carteiras digitais)
  - `BankTransfer` (`TRF-xxxx` — transferências entre contas da mesma empresa, com estorno)
  - `FinanceEntry` (`FIN-xxxx` — título financeiro pai)
  - `FinanceInstallment` (parcelas individuais com vencimento, valor, multa/juros/desconto e status)
  - `FinanceSettlement` (histórico de baixas parciais/totais e estornos vinculados a conta/caixa)
- `apps/server/src/services/bootstrap.ts`: semeia automaticamente o plano de contas inicial do ZiNC Buffet (14 categorias), centros de custo iniciais (3 centros) e o `Caixa Interno ZiNC Buffet` padrão, além das sequências `FINANCE_ENTRY` (`FIN-`) e `BANK_TRANSFER` (`TRF-`).

### 3. APIs e Serviços (`apps/server`)
- `apps/server/src/services/finance.ts`:
  - `recalculateBankAccountBalance` e `recalculateClientEventPaidAmount` (atualização determinística de saldo a partir de saldo inicial + baixas ativas + transferências ativas).
  - `createFinanceEntryTx`, `settleInstallmentTx`, `reverseSettlementTx`, `createBankTransferTx`, `reverseBankTransferTx`, `applyOpeningBalancesBatchTx` e `buildFinanceOverview` (`semanal`, `mensal`, `anual`).
- `apps/server/src/routes/finance.ts`: rotas `/api/v1/finance/overview`, `/chart-accounts`, `/cost-centers`, `/bank-accounts`, `/transfers`, `/entries`, `/installments`, `/installments/:id/settle`, `/settlements/:id/reverse` e `/opening-balances`.
- `apps/server/src/services/spreadsheets.ts` e `apps/server/src/routes/spreadsheets.ts`: suporte ao importador `opening_balances` (modelo `.xlsx`/`.csv`, preview e commit).

### 4. Interface Web (`apps/web`)
- Módulo ativado em **Financeiro → Contas e Fluxo** (`FinanceHub.tsx`) com 5 sub-abas integradas no padrão visual Omie ERP:
  1. **Visão Geral (Fluxo)**: KPIs (entradas recebidas, saídas pagas, resultado de caixa, saldo em aberto), filtro `Semanal` / `Mensal` / `Anual`, gráficos 2D (colunas empilhadas + rosca por categoria), alerta de atrasos e saldos por conta.
  2. **Contas a Receber e Pagar**: criação manual com parcelamento automático e prévia de parcelas, lançamento de despesa operacional avulsa, baixa parcial ou total com cálculo automático de multa/juros, estorno de baixas e anexo de comprovantes (foto/PDF).
  3. **Contas, Caixas e Transferências**: cadastro de bancos/caixas/carteiras e transferências internas com estorno.
  4. **Plano de Contas e Centros de Custo**: gestão completa de categorias e centros de custo por festa/administrativo.
  5. **Saldos Iniciais (Implantação)**: definição de data de corte, saldos iniciais das contas, inclusão manual de títulos em aberto e importação em lote via planilha CSV/Excel.
