import { describe, expect, it } from 'vitest';
import {
  formatCNPJ,
  formatCPF,
  isValidCNPJ,
  isValidCPF,
  isValidCpfOrCnpj,
} from '../document.js';

describe('Validação de CPF e CNPJ (@zinc/shared)', () => {
  it('valida CPFs válidos e recusa dígitos inválidos ou repetidos', () => {
    expect(isValidCPF('52998224725')).toBe(true);
    expect(isValidCPF('529.982.247-25')).toBe(true);
    expect(isValidCPF('11111111111')).toBe(false);
    expect(isValidCPF('52998224720')).toBe(false);
    expect(isValidCPF('123')).toBe(false);
  });

  it('valida CNPJs válidos e recusa dígitos inválidos ou repetidos', () => {
    expect(isValidCNPJ('11222333000181')).toBe(true);
    expect(isValidCNPJ('11.222.333/0001-81')).toBe(true);
    expect(isValidCNPJ('00000000000000')).toBe(false);
    expect(isValidCNPJ('11222333000182')).toBe(false);
  });

  it('detecta e formata CPF ou CNPJ automaticamente', () => {
    expect(isValidCpfOrCnpj('52998224725')).toBe(true);
    expect(isValidCpfOrCnpj('11222333000181')).toBe(true);
    expect(isValidCpfOrCnpj('123456')).toBe(false);
    expect(formatCPF('52998224725')).toBe('529.982.247-25');
    expect(formatCNPJ('11222333000181')).toBe('11.222.333/0001-81');
  });
});
