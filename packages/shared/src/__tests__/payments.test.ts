import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BRAND_RATE_PRESETS,
  buildPixBrCodePayload,
  calculatePaymentChargeBreakdown,
  calculateRefundTotals,
  computePixCrc16,
  summarizePaymentsMetrics,
} from '../payments.js';

describe('Etapa 13 — Regras compartilhadas de Pix e Maquininhas', () => {
  it('gera payload EMV Pix BR Code válido com CRC16-CCITT offline', () => {
    const payload = buildPixBrCodePayload({
      pixKey: '11222333000181',
      merchantName: 'ZiNC Buffet Eventos',
      merchantCity: 'São Paulo',
      txid: 'ZINCPAG0001',
      amountCents: 150050,
      description: 'Sinal Festa 15 Anos',
    });

    expect(payload.startsWith('000201')).toBe(true);
    expect(payload).toContain('br.gov.bcb.pix');
    expect(payload).toContain('11222333000181');
    expect(payload).toContain('54071500.50');
    expect(payload).toContain('5802BR');
    expect(payload).toContain('ZINCPAG0001');

    // Verifica integridade do CRC16 nos últimos 4 dígitos
    const withoutCrc = payload.slice(0, -4);
    const crc = payload.slice(-4);
    expect(computePixCrc16(withoutCrc)).toBe(crc);
  });

  it('calcula taxa, valor líquido e data de liquidação para maquininha SumUp e Pix', () => {
    const sumup = DEFAULT_BRAND_RATE_PRESETS.SumUp;

    const pixBreakdown = calculatePaymentChargeBreakdown({
      grossAmountCents: 200000,
      channel: 'pix_estatico_copia_cola',
      issueDate: '2026-12-15',
      terminal: sumup,
    });
    expect(pixBreakdown.feeBps).toBe(0);
    expect(pixBreakdown.feeAmountCents).toBe(0);
    expect(pixBreakdown.netAmountCents).toBe(200000);
    expect(pixBreakdown.expectedSettlementDate).toBe('2026-12-15');

    // SumUp 3x => faixa 2-6x = 4,90% (490 bps) e D+1
    const card3x = calculatePaymentChargeBreakdown({
      grossAmountCents: 100000,
      channel: 'maquininha_credito_parcelado',
      installmentsCount: 3,
      issueDate: '2026-12-15',
      terminal: sumup,
    });
    expect(card3x.feeBps).toBe(490);
    expect(card3x.feeAmountCents).toBe(4900);
    expect(card3x.netAmountCents).toBe(95100);
    expect(card3x.installmentsCount).toBe(3);
    expect(card3x.expectedSettlementDate).toBe('2026-12-16');
  });

  it('calcula estornos parciais/totais e consolida métricas financeiras do hub', () => {
    const r1 = calculateRefundTotals({
      grossAmountCents: 100000,
      alreadyRefundedCents: 0,
      requestedRefundCents: 40000,
    });
    expect(r1.appliedRefundCents).toBe(40000);
    expect(r1.remainingAfterCents).toBe(60000);
    expect(r1.nextStatus).toBe('estornada_parcial');

    const r2 = calculateRefundTotals({
      grossAmountCents: 100000,
      alreadyRefundedCents: 40000,
      requestedRefundCents: 60000,
    });
    expect(r2.appliedRefundCents).toBe(60000);
    expect(r2.remainingAfterCents).toBe(0);
    expect(r2.nextStatus).toBe('estornada_total');

    const summary = summarizePaymentsMetrics([
      {
        channel: 'pix_estatico_copia_cola',
        status: 'confirmada',
        grossAmountCents: 150000,
        feeAmountCents: 0,
        netAmountCents: 150000,
        refundedAmountCents: 0,
        reconciled: true,
      },
      {
        channel: 'maquininha_credito_avista',
        status: 'confirmada',
        grossAmountCents: 100000,
        feeAmountCents: 3100,
        netAmountCents: 96900,
        refundedAmountCents: 0,
        reconciled: false,
      },
      {
        channel: 'link_pagamento',
        status: 'pendente',
        grossAmountCents: 50000,
        feeAmountCents: 1550,
        netAmountCents: 48450,
        refundedAmountCents: 0,
        reconciled: false,
      },
    ]);

    expect(summary.confirmedCount).toBe(2);
    expect(summary.pendingCount).toBe(1);
    expect(summary.grossConfirmedCents).toBe(250000);
    expect(summary.totalFeesCents).toBe(3100);
    expect(summary.netConfirmedCents).toBe(246900);
    expect(summary.pixConfirmedCents).toBe(150000);
    expect(summary.cardConfirmedCents).toBe(100000);
    expect(summary.reconciledCount).toBe(1);
  });
});
