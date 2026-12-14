import { describe, expect, it } from 'vitest';
import {
  calculateLateCharges,
  computeInstallmentStatus,
  generateInstallmentSchedule,
  sumCents,
} from '../index.js';

describe('Finance rules — parcelas, juros/multa e rateio exato de centavos', () => {
  it('divide o valor em parcelas com rateio exato de centavos e vencimento mensal ajustado', () => {
    const schedule = generateInstallmentSchedule({
      totalCents: 10000, // R$ 100,00 em 3x -> 33,34 + 33,33 + 33,33
      count: 3,
      firstDueDate: '2026-01-31',
      interval: 'mensal',
    });

    expect(schedule).toHaveLength(3);
    expect(schedule.map((s) => s.amountCents)).toEqual([3334, 3333, 3333]);
    expect(sumCents(schedule.map((s) => s.amountCents))).toBe(10000);
    expect(schedule.map((s) => s.dueDate)).toEqual(['2026-01-31', '2026-02-28', '2026-03-31']);
  });

  it('gera vencimentos quinzenais (15 dias) e semanais (7 dias) mantendo soma exata', () => {
    const biweekly = generateInstallmentSchedule({
      totalCents: 10001,
      count: 4,
      firstDueDate: '2026-05-01',
      interval: 'quinzenal',
    });
    expect(biweekly.map((s) => s.amountCents)).toEqual([2501, 2500, 2500, 2500]);
    expect(sumCents(biweekly.map((s) => s.amountCents))).toBe(10001);
    expect(biweekly.map((s) => s.dueDate)).toEqual([
      '2026-05-01',
      '2026-05-16',
      '2026-05-31',
      '2026-06-15',
    ]);

    const weekly = generateInstallmentSchedule({
      totalCents: 5000,
      count: 2,
      firstDueDate: '2026-06-01',
      interval: 'semanal',
    });
    expect(weekly.map((s) => s.dueDate)).toEqual(['2026-06-01', '2026-06-08']);
  });

  it('valida soma exata ao informar valores customizados de parcelas', () => {
    expect(() =>
      generateInstallmentSchedule({
        totalCents: 10000,
        count: 2,
        firstDueDate: '2026-06-01',
        interval: 'mensal',
        customAmountsCents: [6000, 3999],
      }),
    ).toThrow(/exatamente igual ao valor total/i);
  });

  it('calcula multa configurável e juros diários apenas após o vencimento e sobre o saldo em aberto', () => {
    const onTime = calculateLateCharges({
      principalCents: 100000,
      paidPrincipalCents: 0,
      dueDate: '2026-07-10',
      referenceDate: '2026-07-10',
      finePercentBps: 200, // 2%
      dailyInterestPercentBps: 33, // 0,33%/dia
    });
    expect(onTime).toEqual({
      daysOverdue: 0,
      outstandingPrincipalCents: 100000,
      fineCents: 0,
      interestCents: 0,
      totalDueCents: 100000,
    });

    // Após baixa parcial de R$ 400,00 -> saldo R$ 600,00 (60000c), 10 dias em atraso
    const overdue = calculateLateCharges({
      principalCents: 100000,
      paidPrincipalCents: 40000,
      dueDate: '2026-07-01',
      referenceDate: '2026-07-11',
      finePercentBps: 200, // 2% de 60000 = 1200
      dailyInterestPercentBps: 10, // 0,10%/dia * 10 dias = 1% de 60000 = 600
    });
    expect(overdue.daysOverdue).toBe(10);
    expect(overdue.outstandingPrincipalCents).toBe(60000);
    expect(overdue.fineCents).toBe(1200);
    expect(overdue.interestCents).toBe(600);
    expect(overdue.totalDueCents).toBe(61800);
  });

  it('calcula corretamente os status de parcela (aberta, parcial, paga, estornada, cancelada)', () => {
    expect(computeInstallmentStatus({ amountCents: 10000, paidPrincipalCents: 0 })).toBe('aberta');
    expect(computeInstallmentStatus({ amountCents: 10000, paidPrincipalCents: 4000 })).toBe('parcial');
    expect(computeInstallmentStatus({ amountCents: 10000, paidPrincipalCents: 10000 })).toBe('paga');
    expect(
      computeInstallmentStatus({ amountCents: 10000, paidPrincipalCents: 0, reversedOnly: true }),
    ).toBe('estornada');
    expect(
      computeInstallmentStatus({ amountCents: 10000, paidPrincipalCents: 0, canceled: true }),
    ).toBe('cancelada');
  });
});
