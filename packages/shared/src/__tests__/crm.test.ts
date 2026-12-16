import { describe, expect, it } from 'vitest';
import {
  buildWhatsAppFollowUpLink,
  calculateLeadProbabilityBps,
  crmLeadPayloadSchema,
  summarizeCrmFunnel,
} from '../crm.js';

describe('CRM e Atendimentos (@zinc/shared)', () => {
  it('calcula probabilidade por etapa/temperatura e resumo ponderado do funil', () => {
    expect(calculateLeadProbabilityBps('negociacao', 'quente')).toBe(9000);
    expect(calculateLeadProbabilityBps('novo_contato', 'frio')).toBe(500);
    expect(calculateLeadProbabilityBps('fechado_ganho', 'frio')).toBe(10000);
    expect(calculateLeadProbabilityBps('perdido', 'quente')).toBe(0);

    const summary = summarizeCrmFunnel(
      [
        {
          stage: 'negociacao',
          temperature: 'quente',
          estimatedBudgetCents: 2_000_000,
          nextFollowUpDate: '2026-12-10',
          tastingStatus: 'realizada',
          tastingDate: '2026-12-08',
        },
        {
          stage: 'degustacao_agendada',
          temperature: 'morno',
          estimatedBudgetCents: 1_000_000,
          nextFollowUpDate: '2026-12-20',
          tastingStatus: 'agendada',
          tastingDate: '2026-12-18',
        },
        {
          stage: 'fechado_ganho',
          temperature: 'quente',
          estimatedBudgetCents: 1_500_000,
          nextFollowUpDate: '',
          tastingStatus: 'realizada',
          tastingDate: '2026-12-01',
        },
        {
          stage: 'perdido',
          temperature: 'frio',
          estimatedBudgetCents: 800_000,
          nextFollowUpDate: '2026-12-05',
          tastingStatus: 'cancelada',
          tastingDate: '2026-12-02',
        },
      ],
      '2026-12-16',
    );

    expect(summary.totalCount).toBe(4);
    expect(summary.activeCount).toBe(2);
    expect(summary.wonCount).toBe(1);
    expect(summary.lostCount).toBe(1);
    expect(summary.conversionRateBps).toBe(5000);
    expect(summary.activePipelineCents).toBe(3_000_000);
    // 2.000.000 * 90% + 1.000.000 * 50% = 1.800.000 + 500.000 = 2.300.000
    expect(summary.weightedForecastCents).toBe(2_300_000);
    expect(summary.scheduledTastingsCount).toBe(1);
    expect(summary.overdueFollowUpsCount).toBe(1);
  });

  it('monta link wa.me normalizando DDI +55 e codificando mensagem', () => {
    const url = buildWhatsAppFollowUpLink('(11) 99876-5432', 'Olá! Cardápio ZiNC.');
    expect(url).toBe('https://wa.me/5511998765432?text=Ol%C3%A1!%20Card%C3%A1pio%20ZiNC.');
    expect(buildWhatsAppFollowUpLink('', 'Teste')).toBe('');
  });

  it('valida payload de lead com defaults de Buffet', () => {
    const parsed = crmLeadPayloadSchema.parse({
      title: '15 Anos Valentina',
      contactName: 'Patrícia Alves',
      whatsapp: '(11) 98888-7777',
      preferredDate: '2027-05-15',
      adultsCount: 110,
      childrenCount: 15,
    });
    expect(parsed.venueMode).toBe('salao_proprio');
    expect(parsed.stage).toBe('novo_contato');
  });
});
