import { describe, expect, it } from 'vitest';
import {
  calculateProposalLineAmounts,
  calculateProposalTotals,
  proposalConvertSchema,
  proposalPayloadSchema,
} from '../proposals.js';

describe('Regras compartilhadas da Etapa 11 — Propostas e Orçamentos', () => {
  it('calcula quantidades dinâmicas por adulto, criança, convidado total, hora e item fixo', () => {
    const adLine = calculateProposalLineAmounts(
      { billingBasis: 'adulto', quantity: 1, unitPriceCents: 18_000, unitCostCents: 8_000 },
      90,
      20,
      5,
    );
    expect(adLine.effectiveQuantity).toBe(90);
    expect(adLine.totalCents).toBe(1_620_000);
    expect(adLine.estimatedCostTotalCents).toBe(720_000);

    const crLine = calculateProposalLineAmounts(
      { billingBasis: 'crianca', quantity: 1, unitPriceCents: 9_000, unitCostCents: 4_000 },
      90,
      20,
      5,
    );
    expect(crLine.effectiveQuantity).toBe(20);
    expect(crLine.totalCents).toBe(180_000);

    const totalGuestLine = calculateProposalLineAmounts(
      { billingBasis: 'convidado_total', quantity: 1, unitPriceCents: 1_500, unitCostCents: 500 },
      90,
      20,
      5,
    );
    expect(totalGuestLine.effectiveQuantity).toBe(110);
    expect(totalGuestLine.totalCents).toBe(165_000);

    const hourLine = calculateProposalLineAmounts(
      { billingBasis: 'hora', quantity: 0, unitPriceCents: 50_000, unitCostCents: 20_000 },
      90,
      20,
      5,
    );
    expect(hourLine.effectiveQuantity).toBe(5);
    expect(hourLine.totalCents).toBe(250_000);
  });

  it('calcula subtotal, desconto percentual + fixo, margem estimada e exige alçada acima de 5%', () => {
    const withinLimit = calculateProposalTotals({
      items: [
        { totalCents: 1_500_000, estimatedCostTotalCents: 700_000 },
        { totalCents: 500_000, estimatedCostTotalCents: 200_000 },
      ],
      discountPercentBps: 500, // 5% exato -> não exige aprovação especial
      discountCents: 0,
    });

    expect(withinLimit.subtotalCents).toBe(2_000_000);
    expect(withinLimit.totalDiscountCents).toBe(100_000);
    expect(withinLimit.finalAmountCents).toBe(1_900_000);
    expect(withinLimit.effectiveDiscountBps).toBe(500);
    expect(withinLimit.requiresDiscountApproval).toBe(false);
    expect(withinLimit.estimatedMarginCents).toBe(1_000_000);

    const specialDiscount = calculateProposalTotals({
      items: [{ totalCents: 2_000_000, estimatedCostTotalCents: 900_000 }],
      discountPercentBps: 800, // 8% -> exige proposals:approve
      discountCents: 50_000,
    });

    expect(specialDiscount.totalDiscountCents).toBe(210_000);
    expect(specialDiscount.finalAmountCents).toBe(1_790_000);
    expect(specialDiscount.requiresDiscountApproval).toBe(true);
  });

  it('valida esquemas Zod de proposta com ao menos 1 item e conversão em contrato', () => {
    const emptyItems = proposalPayloadSchema.safeParse({
      title: 'Orçamento Sem Itens',
      clientId: 'cli-1',
      issueDate: '2026-12-15',
      validUntilDate: '2026-12-25',
      items: [],
    });
    expect(emptyItems.success).toBe(false);

    const validConvert = proposalConvertSchema.safeParse({
      contractTitle: 'Contrato Festa Infantil Leo',
      eventDate: '2027-02-14',
      startTime: '14:00',
      endTime: '18:00',
      createAgendaEvent: true,
    });
    expect(validConvert.success).toBe(true);
  });
});
