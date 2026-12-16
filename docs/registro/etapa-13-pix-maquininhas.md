# ETAPA 13 — Pix e Maquininhas (`ZiNC Buffet`)

**Status:** Concluída  
**Versão do esquema:** `12`  
**Rota principal:** `/financeiro?aba=pagamentos` (**Financeiro → Pix e Maquininhas**)

---

## O que foi entregue

1. **Regras compartilhadas (`packages/shared/src/payments.ts`):**
   - Gerador offline de **Pix BR Code EMV (`buildPixBrCodePayload`)** com **CRC16-CCITT (`computePixCrc16`)** 100% aderente ao padrão do Banco Central do Brasil (sem dependência de API externa de pagamento).
   - Presets editáveis de taxas para **SumUp** (Solo/Top/Smart), **Stone**, **PagBank**, **Cielo**, **Rede**, **Getnet**, **Mercado Pago** e **InfinitePay** (`DEFAULT_BRAND_RATE_PRESETS`).
   - Cálculo determinístico de taxa por canal e faixa de parcelamento (`calculatePaymentChargeBreakdown` para Débito, Crédito à Vista, Crédito 2x–6x, Crédito 7x–12x, Link e Pix), cálculo de estornos parciais/totais (`calculateRefundTotals`) e consolidação de KPIs (`summarizePaymentsMetrics`).

2. **Banco de dados e APIs (`apps/server`):**
   - Modelos Prisma `CardTerminal`, `PaymentTransaction` (`PAG-xxxx`) e `PaymentRefund` (`EST-xxxx`), integrados a `BankAccount`, `Client`, `BuffetEvent`, `EventContract` e `FinanceInstallment`.
   - Migração SQLite `20261215170000_etapa13_pix_maquininhas` atualizando `SystemMetadata.schemaVersion` para `12` e sequências `PAYMENT_CHARGE` (`PAG-`) e `PAYMENT_REFUND` (`EST-`).
   - Rotas protegidas por RBAC (`payments:view`, `payments:create`, `payments:edit`, `payments:approve`, `payments:export`):
     - `GET /api/v1/payments/overview`
     - `POST/PUT/DELETE /api/v1/payments/terminals`
     - `GET/POST/DELETE /api/v1/payments/transactions`
     - `GET /api/v1/payments/transactions/:id/qr.svg` (QR Code SVG offline gerado via `qrcode`)
     - `POST /api/v1/payments/transactions/:id/confirm` (com baixa automática na parcela financeira vinculada)
     - `POST /api/v1/payments/transactions/:id/cancel`
     - `POST /api/v1/payments/transactions/:id/refund` (exige `payments:approve`, suporta estorno parcial/total e estorno automático no Financeiro)
     - `POST /api/v1/payments/transactions/:id/reconcile`
     - `GET /api/v1/payments/reconciliation/export` (exportação CSV UTF-8 BOM para conciliação)

3. **Interface Web (`apps/web/src/components/payments`):**
   - `PaymentsHub`: KPIs (Recebido Bruto, Líquido ZiNC, Taxas de Cartão, Pendentes/Estornos), alerta quando a empresa ainda não configurou chave Pix padrão, filtro por situação/conciliação e alternância rápida entre **Cobranças Pix e Cartão** e **Maquininhas e Taxas**.
   - `PaymentChargeModal`: emissão de QR Code Pix, Link ou venda na maquininha com vínculo opcional direto a parcela em aberto/contrato/evento e prévia em tempo real de taxa e líquido.
   - `PaymentDetailModal`: exibição e download do QR Code SVG, Pix Copia e Cola, confirmação de recebimento, conciliação, estorno parcial/total com histórico e anexos de filipetas/comprovantes (`PaymentTransaction`).
   - `TerminalFormModal`: cadastro completo de maquininhas SumUp e outras operadoras com botão de sugestão automática de taxas da marca.

---

## Cobertura de testes automatizados

- `packages/shared/src/__tests__/payments.test.ts`: validação do Pix BR Code EMV + CRC16-CCITT, cálculo de taxa SumUp 3x vs. Pix, estorno parcial/total e métricas consolidadas.
- `apps/server/src/__tests__/payments.test.ts`: cadastro de maquininha SumUp, geração de Pix com QR SVG offline e baixa automática em parcela e saldo bancário, cálculo 4,90% em 3x, bloqueio RBAC `403` em estorno sem `payments:approve`, estorno parcial e total com reversão financeira, conciliação, exportação CSV e exclusão lógica.
