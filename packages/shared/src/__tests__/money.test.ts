import { describe, expect, it } from 'vitest';
import {
  allocateCents,
  formatBRL,
  parseBRLToCents,
  percentageOfCents,
  splitCentsEqually,
  sumCents,
} from '../money.js';

describe('Utilitários monetários em centavos (@zinc/shared)', () => {
  it('formata valores em BRL a partir de centavos inteiros', () => {
    expect(formatBRL(0)).toBe('R$\u00a00,00');
    expect(formatBRL(125050)).toBe('R$\u00a01.250,50');
    expect(formatBRL(-990)).toBe('-R$\u00a09,90');
  });

  it('converte string em BRL para centavos inteiros', () => {
    expect(parseBRLToCents('R$ 1.250,50')).toBe(125050);
    expect(parseBRLToCents('100,00')).toBe(10000);
    expect(parseBRLToCents('-45,99')).toBe(-4599);
  });

  it('soma centavos sem perda de precisão', () => {
    expect(sumCents([1000, 2550, 450])).toBe(4000);
    expect(sumCents([])).toBe(0);
  });

  it('calcula percentual inteiro em centavos', () => {
    expect(percentageOfCents(1000000, 30)).toBe(300000);
    expect(percentageOfCents(101, 50)).toBe(51);
  });

  it('rateia centavos com soma exatamente igual ao total original', () => {
    const split3 = splitCentsEqually(100, 3);
    expect(split3).toEqual([34, 33, 33]);
    expect(sumCents(split3)).toBe(100);

    const splitOdd = splitCentsEqually(10001, 2);
    expect(splitOdd).toEqual([5001, 5000]);
    expect(sumCents(splitOdd)).toBe(10001);

    const weighted = allocateCents(1000, [1, 2, 3]);
    expect(sumCents(weighted)).toBe(1000);
    expect(weighted).toEqual([167, 333, 500]);

    const negativeSplit = splitCentsEqually(-100, 3);
    expect(negativeSplit).toEqual([-34, -33, -33]);
    expect(sumCents(negativeSplit)).toBe(-100);
  });
});
