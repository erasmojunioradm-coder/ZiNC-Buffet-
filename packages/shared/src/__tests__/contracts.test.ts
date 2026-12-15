import { describe, expect, it } from 'vitest';
import {
  calculateContractFinancialSummary,
  contractAddendumPayloadSchema,
  contractPayloadSchema,
  contractSignSchema,
  DEFAULT_CONTRACT_TEMPLATES,
  renderContractTemplate,
} from '../contracts.js';

describe('Regras compartilhadas da Etapa 10 — Contratos de Eventos', () => {
  it('substitui variáveis do modelo padrão com dados do cliente, evento e valor formatado', () => {
    const template = DEFAULT_CONTRACT_TEMPLATES[0]!;
    const rendered = renderContractTemplate(template.bodyText, {
      contractCode: 'CONT-0001',
      contractDate: '2026-12-15',
      companyName: 'ZiNC Buffet',
      companyCnpj: '11.222.333/0001-81',
      companyAddress: 'Rua das Festas, 100 - São Paulo/SP',
      clientName: 'Marina Souza Silva',
      clientDocument: '529.982.247-25',
      clientContact: '(11) 98888-1111',
      clientAddress: 'Rua das Flores, 45',
      eventTitle: '15 Anos Sofia',
      eventType: '15 Anos',
      eventDate: '2026-12-26',
      startTime: '19:00',
      endTime: '23:30',
      venueName: 'Salão Principal ZiNC Buffet',
      packageName: 'Buffet Completo Ouro',
      guestCount: 130,
      adultsCount: 110,
      childrenCount: 20,
      finalAmountCents: 2450000,
      paymentTerms: '30% de sinal + saldo até 7 dias antes',
    });

    expect(rendered).toContain('CONT-0001');
    expect(rendered).toContain('ZiNC Buffet');
    expect(rendered).toContain('Marina Souza Silva');
    expect(rendered).toContain('15 Anos Sofia');
    expect(rendered).toContain('26/12/2026');
    expect(rendered).toContain('19:00 às 23:30');
    expect(rendered).toContain('130 convidados (110 adultos e 20 crianças)');
    expect(rendered).toContain('R$\u00a024.500,00');
    expect(rendered).not.toContain('{{CLIENTE_NOME}}');
    expect(rendered).not.toContain('{{VALOR_TOTAL}}');
  });

  it('calcula resumo financeiro considerando apenas aditivos aprovados e sem valor negativo', () => {
    const summary = calculateContractFinancialSummary(2_000_000, 150_000, [
      { status: 'aprovado', amountDeltaCents: 320_000, guestDelta: 20 },
      { status: 'rascunho', amountDeltaCents: 900_000, guestDelta: 50 },
      { status: 'cancelado', amountDeltaCents: 500_000, guestDelta: 30 },
      { status: 'aprovado', amountDeltaCents: -70_000, guestDelta: -5 },
    ]);

    expect(summary.baseAmountCents).toBe(2_000_000);
    expect(summary.discountCents).toBe(150_000);
    expect(summary.addendumsTotalCents).toBe(250_000);
    expect(summary.finalAmountCents).toBe(2_100_000);
    expect(summary.approvedGuestDelta).toBe(15);

    const clamped = calculateContractFinancialSummary(100_000, 250_000, [
      { status: 'aprovado', amountDeltaCents: -50_000, guestDelta: 0 },
    ]);
    expect(clamped.finalAmountCents).toBe(0);
  });

  it('valida esquemas Zod de minuta, assinatura manuscrita PNG e aditivo contratual', () => {
    const validContract = contractPayloadSchema.safeParse({
      title: 'Contrato Casamento Lucas e Bia',
      clientId: 'cli-1',
      contractDate: '2026-12-15',
      eventDate: '2027-03-20',
      adultsCount: 140,
      childrenCount: 15,
      baseAmountCents: 3_500_000,
      discountCents: 100_000,
      bodyText: 'Cláusula primeira de prestação de serviços de buffet completo.',
    });
    expect(validContract.success).toBe(true);

    const invalidSignPng = contractSignSchema.safeParse({
      signerName: 'Lucas Almeida',
      signatureMode: 'assinatura_eletronica_interna',
      signatureDataUrl: 'data:text/plain;base64,SGVsbG8=',
    });
    expect(invalidSignPng.success).toBe(false);

    const validSign = contractSignSchema.safeParse({
      signerName: 'Lucas Almeida',
      signerDocument: '52998224725',
      signerEmail: 'lucas@example.local',
      signatureMode: 'assinatura_eletronica_interna',
      signatureDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
    });
    expect(validSign.success).toBe(true);

    const invalidAddendum = contractAddendumPayloadSchema.safeParse({
      title: 'OK',
      effectiveDate: '15/12/2026',
    });
    expect(invalidAddendum.success).toBe(false);
  });
});
