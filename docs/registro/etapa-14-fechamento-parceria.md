# ETAPA 14 — Fechamento e Parceria (ZiNC Buffet)

## O que foi construído

1. **Regras de DRE, 30% Estrutura, Pix de Compras e Parceria (`packages/shared/src/closing.ts`):**
   - Cálculo padronizado em centavos da **DRE do Evento**: Receita contratual + extras - descontos = **Receita Bruta**; dedução de taxas de maquininha/cartão e impostos configuráveis = **Receita Líquida**.
   - Apuração automática da **Reserva de Estrutura ZiNC** (padrão **30,00%** configurável sobre Receita Bruta ou Líquida), soma dos custos diretos consolidados e apuração do **Lucro Líquido Partilhável**.
   - Divisão configurável **ZiNC × Parceria** (padrão 50% / 50%) com conservação exata de centavos, mais cálculo separado de reembolsos para compras Pix/adiantamentos pagos pela `ZiNC` ou pela `Parceria`.

2. **Banco de Dados, Base Única e APIs (`apps/server`):**
   - Modelos `EventClosing` (`FEC-xxxx`) e `EventClosingItem` adicionados ao `schema.prisma` (versão de esquema `13`) com migração `20261216120000_etapa14_fechamento_parceria`.
   - Consolidação automática da **Base Única da Festa**: coleta contratos vigentes (`EventContract`), transações de cartão/Pix confirmadas (`PaymentTransaction`), receitas/despesas do centro de custo da festa (`FinanceEntry`), requisições de estoque avaliadas pelo custo dos insumos (`EventStockRequisition`) e comissões comerciais (`ConsultantCommission`), evitando dupla contagem ao ressincronizar.
   - Lançamento de extras, descontos, equipe avulsa e **Pix de compras diretas** (com opção de espelhamento no Contas a Pagar da festa e controle de reembolso), conclusão/reabertura restritas a `closing:approve` (com geração opcional da conta a pagar de repasse à Parceria) e anexos comprovatórios (`EventClosing`).
   - Gerador de **PDF 1.4 offline** (`apps/server/src/services/pdf-closing.ts`) com dois modos dedicados: **Relatório Gerencial ZiNC** (`/api/v1/closing/:id/report/zinc.pdf`) e **Demonstrativo de Parceria** (`/api/v1/closing/:id/report/parceria.pdf`), além de exportação CSV consolidada.

3. **Interface Web (`apps/web`):**
   - Hub **Financeiro → Fechamento e Parceria** (`/financeiro?aba=fechamento`) com KPIs de faturamento, 30% estrutura, lucro partilhável e repasses, tabela com busca/filtros/ordenação, assistente de abertura por festa da Agenda e modal completo com 4 abas (**DRE, 30% e Parceria**, **Base Única da Festa**, **Extras e Pix de Compras**, **Comprovantes / Anexos**).

4. **Testes e Qualidade:**
   - Testes unitários em `packages/shared/src/__tests__/closing.test.ts` e testes de integração completos em `apps/server/src/__tests__/closing.test.ts`.
   - `npm run check:isolation` validando exclusividade integral do **ZiNC Buffet**.
