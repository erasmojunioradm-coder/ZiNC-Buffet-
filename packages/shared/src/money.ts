import { APP_INFO } from './constants.js';
import { AppError, ErrorCode } from './errors.js';

const brlFormatter = new Intl.NumberFormat(APP_INFO.locale, {
  style: 'currency',
  currency: APP_INFO.currency,
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function assertSafeCents(cents: number, label = 'valor'): number {
  if (!Number.isInteger(cents) || !Number.isSafeInteger(cents)) {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      `O campo "${label}" deve ser um número inteiro válido em centavos.`,
    );
  }
  return cents;
}

export function formatBRL(cents: number): string {
  assertSafeCents(cents, 'centavos');
  const normalized = cents === 0 ? 0 : cents / 100;
  return brlFormatter.format(normalized);
}

export function parseBRLToCents(input: string): number {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new AppError(ErrorCode.VALIDATION_ERROR, 'Valor monetário não informado.');
  }

  const isNegative = trimmed.startsWith('-');
  const cleaned = trimmed
    .replace(/[R$\s-]/g, '')
    .replace(/\./g, '')
    .replace(',', '.');

  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      `Formato monetário inválido: "${input}". Use o padrão brasileiro (ex.: 1.250,50).`,
    );
  }

  const [wholePart = '0', decPart = ''] = cleaned.split('.');
  const cents = Number(wholePart) * 100 + Number(decPart.padEnd(2, '0'));
  const signed = isNegative ? -cents : cents;
  return signed === 0 ? 0 : assertSafeCents(signed, 'valor');
}

export function sumCents(values: readonly number[]): number {
  let total = 0;
  for (const value of values) {
    total += assertSafeCents(value, 'parcela');
  }
  return assertSafeCents(total, 'soma');
}

export function percentageOfCents(baseCents: number, percent: number): number {
  assertSafeCents(baseCents, 'base');
  if (!Number.isFinite(percent)) {
    throw new AppError(ErrorCode.VALIDATION_ERROR, 'Percentual inválido.');
  }
  return Math.round((baseCents * percent) / 100);
}

/**
 * Rateia um valor inteiro em centavos proporcionalmente aos pesos informados,
 * garantindo que a soma das partes seja exatamente igual ao total original.
 * Utiliza o método do maior resto (Hamilton) para distribuir os centavos residuais.
 */
export function allocateCents(totalCents: number, weights: readonly number[]): number[] {
  assertSafeCents(totalCents, 'total');

  if (weights.length === 0) {
    throw new AppError(ErrorCode.VALIDATION_ERROR, 'Informe ao menos um peso para o rateio.');
  }

  for (const w of weights) {
    if (!Number.isFinite(w) || w < 0) {
      throw new AppError(
        ErrorCode.VALIDATION_ERROR,
        'Os pesos do rateio devem ser números maiores ou iguais a zero.',
      );
    }
  }

  const weightSum = weights.reduce((acc, w) => acc + w, 0);
  if (weightSum <= 0) {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      'A soma dos pesos do rateio deve ser maior que zero.',
    );
  }

  if (totalCents === 0) {
    return weights.map(() => 0);
  }

  const sign = totalCents < 0 ? -1 : 1;
  const absTotal = Math.abs(totalCents);

  const shares = weights.map((weight, index) => {
    const exact = (absTotal * weight) / weightSum;
    const floored = Math.floor(exact);
    return {
      index,
      floored,
      remainder: exact - floored,
    };
  });

  let allocated = shares.reduce((acc, s) => acc + s.floored, 0);
  let remaining = absTotal - allocated;

  const sortedByRemainder = [...shares].sort((a, b) => {
    if (b.remainder !== a.remainder) {
      return b.remainder - a.remainder;
    }
    return a.index - b.index;
  });

  const result = new Array<number>(weights.length).fill(0);
  for (const share of shares) {
    result[share.index] = share.floored;
  }

  let cursor = 0;
  while (remaining > 0 && cursor < sortedByRemainder.length) {
    const target = sortedByRemainder[cursor];
    if (target) {
      result[target.index] = (result[target.index] ?? 0) + 1;
      allocated += 1;
      remaining -= 1;
    }
    cursor += 1;
  }

  return result.map((val) => (val === 0 ? 0 : val * sign));
}

export function splitCentsEqually(totalCents: number, parts: number): number[] {
  if (!Number.isInteger(parts) || parts <= 0) {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      'A quantidade de partes para divisão deve ser um inteiro positivo.',
    );
  }
  const weights = Array.from({ length: parts }, () => 1);
  return allocateCents(totalCents, weights);
}
