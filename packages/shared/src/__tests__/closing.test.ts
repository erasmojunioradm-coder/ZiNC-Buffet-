import { describe, expect, it } from 'vitest';
import {
  calculateEventClosingSummary,
  summarizeClosingsOverview,
} from '../closing.js';

describe('Fechamento e Parceria (@zinc/shared)', () => {
  it('calcula DRE com 30% estrutura sobre a receita bruta, Pix de compras e repasse 50/50 com conservação de centavos', () => {
    const result = calculateEventClosingSummary({
      contractRevenueCents: 1000000, // R$ 10.000,00
      autoPaymentFeesCents: 20000, // R$ 200,00 taxa maquininha
      autoSuppliesCostCents: 220000, // R$ 2.200,00 insumos estoque
      autoFinanceExpensesCents: 80000, // R$ 800,00 contas a pagar CC
      autoCommissionsCents: 30000, // R$ 300,00 comissão consultor
      taxPercentBps: 0,
      structureFeeBps: 3000, // 30,00%
      structureBase: 'receita_bruta',
      zincShareBps: 5000, // 50,00%
      items: [
        { itemType: 'receita_extra', amountCents: 150000, paidBy: 'caixa_evento' }, // + R$ 1.500,00 hora extra
        { itemType: 'desconto_ajuste', amountCents: 50000, paidBy: 'caixa_evento' }, // - R$ 500,00 abatimento
        { itemType: 'pix_compra', amountCents: 45001, paidBy: 'parceria' }, // R$ 450,01 pago via Pix pela parceria
        { itemType: 'custo_equipe', amountCents: 90000, paidBy: 'zinc' }, // R$ 900,00 equipe adiantada pela ZiNC
      ],
    });

    // Bruto = 10.000 + 1.500 - 500 = 11.000,00 (1.100.000)
    expect(result.grossRevenueCents).toBe(1100000);
    // Líquido = 11.000 - 200 = 10.800,00 (1.080.000)
    expect(result.netRevenueCents).toBe(1080000);
    // 30% sobre bruto = 3.300,00 (330.000)
    expect(result.structureFeeCents).toBe(330000);
    // Custos diretos = 220.000 + 80.000 + 30.000 + 45.001 + 90.000 = 465.001
    expect(result.totalDirectCostsCents).toBe(465001);
    // Lucro partilhável = 1.080.000 - 330.000 - 465.001 = 284.999
    expect(result.distributableProfitCents).toBe(284999);
    // Conservação de centavos
    expect(result.zincProfitShareCents + result.partnerProfitShareCents).toBe(284999);
    expect(result.zincReimbursementCents).toBe(90000);
    expect(result.partnerReimbursementCents).toBe(45001);
    expect(result.zincTotalRetentionCents).toBe(330000 + result.zincProfitShareCents + 90000);
    expect(result.partnerNetTransferCents).toBe(result.partnerProfitShareCents + 45001);
  });

  it('permite 30% sobre receita líquida e calcula prejuízo compartilhado proporcionalmente', () => {
    const result = calculateEventClosingSummary({
      contractRevenueCents: 400000,
      autoPaymentFeesCents: 10000,
      autoSuppliesCostCents: 250000,
      autoFinanceExpensesCents: 100000,
      autoCommissionsCents: 0,
      taxPercentBps: 500, // 5%
      structureFeeBps: 3000, // 30%
      structureBase: 'receita_liquida',
      zincShareBps: 6000, // 60% ZiNC / 40% Parceria
      items: [],
    });

    // Tax = 5% de 400.000 = 20.000; Líquida = 400.000 - 10.000 - 20.000 = 370.000
    expect(result.netRevenueCents).toBe(370000);
    // 30% sobre 370.000 = 111.000
    expect(result.structureFeeCents).toBe(111000);
    // Lucro = 370.000 - 111.000 - 350.000 = -91.000
    expect(result.distributableProfitCents).toBe(-91000);
    expect(result.zincProfitShareCents).toBe(-54600);
    expect(result.partnerProfitShareCents).toBe(-36400);
    expect(result.zincProfitShareCents + result.partnerProfitShareCents).toBe(-91000);
  });

  it('consolida métricas do hub de fechamentos', () => {
    const summary = summarizeClosingsOverview([
      {
        status: 'concluido',
        grossRevenueCents: 1000000,
        structureFeeCents: 300000,
        pixPurchasesCents: 50000,
        distributableProfitCents: 200000,
        partnerNetTransferCents: 110000,
      },
      {
        status: 'em_conferencia',
        grossRevenueCents: 500000,
        structureFeeCents: 150000,
        pixPurchasesCents: 25000,
        distributableProfitCents: 100000,
        partnerNetTransferCents: 50000,
      },
    ]);

    expect(summary.totalClosings).toBe(2);
    expect(summary.concludedCount).toBe(1);
    expect(summary.openCount).toBe(1);
    expect(summary.totalGrossRevenueCents).toBe(1500000);
    expect(summary.totalStructureFeeCents).toBe(450000);
    expect(summary.totalPixPurchasesCents).toBe(75000);
    expect(summary.totalDistributableProfitCents).toBe(300000);
    expect(summary.totalPartnerTransferCents).toBe(160000);
  });
});
