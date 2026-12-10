import { describe, expect, it } from 'vitest';
import {
  APP_TIMEZONE,
  formatDateBR,
  formatDateTimeBR,
  formatTimeBR,
  getSaoPauloDateKey,
} from '../date.js';

describe('Utilitários de data UTC / America/Sao_Paulo (@zinc/shared)', () => {
  it('usa o fuso America/Sao_Paulo por padrão', () => {
    expect(APP_TIMEZONE).toBe('America/Sao_Paulo');
  });

  it('converte UTC para o horário local de São Paulo corretamente', () => {
    const utcMidnight = '2026-07-15T02:30:00.000Z';
    expect(formatDateBR(utcMidnight)).toBe('14/07/2026');
    expect(formatTimeBR(utcMidnight)).toBe('23:30');
    expect(formatDateTimeBR(utcMidnight)).toBe('14/07/2026 23:30');
    expect(getSaoPauloDateKey(utcMidnight)).toBe('2026-07-14');
  });
});
