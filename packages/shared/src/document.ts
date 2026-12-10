export function onlyDigits(value: string): string {
  return value.replace(/\D/g, '');
}

export function isValidCPF(input: string): boolean {
  const digits = onlyDigits(input);
  if (digits.length !== 11) {
    return false;
  }

  if (/^(\d)\1{10}$/.test(digits)) {
    return false;
  }

  const calcDigit = (length: number): number => {
    let sum = 0;
    for (let i = 0; i < length; i += 1) {
      sum += Number(digits[i]) * (length + 1 - i);
    }
    const remainder = (sum * 10) % 11;
    return remainder === 10 ? 0 : remainder;
  };

  const digit1 = calcDigit(9);
  const digit2 = calcDigit(10);

  return digit1 === Number(digits[9]) && digit2 === Number(digits[10]);
}

export function isValidCNPJ(input: string): boolean {
  const digits = onlyDigits(input);
  if (digits.length !== 14) {
    return false;
  }

  if (/^(\d)\1{13}$/.test(digits)) {
    return false;
  }

  const calcDigit = (length: number): number => {
    const weights =
      length === 12
        ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
        : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

    let sum = 0;
    for (let i = 0; i < length; i += 1) {
      sum += Number(digits[i]) * (weights[i] ?? 0);
    }
    const remainder = sum % 11;
    return remainder < 2 ? 0 : 11 - remainder;
  };

  const digit1 = calcDigit(12);
  const digit2 = calcDigit(13);

  return digit1 === Number(digits[12]) && digit2 === Number(digits[13]);
}

export function isValidCpfOrCnpj(input: string): boolean {
  const digits = onlyDigits(input);
  if (digits.length === 11) {
    return isValidCPF(digits);
  }
  if (digits.length === 14) {
    return isValidCNPJ(digits);
  }
  return false;
}

export function formatCPF(input: string): string {
  const digits = onlyDigits(input).slice(0, 11);
  if (digits.length !== 11) {
    return input;
  }
  return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
}

export function formatCNPJ(input: string): string {
  const digits = onlyDigits(input).slice(0, 14);
  if (digits.length !== 14) {
    return input;
  }
  return digits.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
}

export function formatCpfOrCnpj(input: string): string {
  const digits = onlyDigits(input);
  if (digits.length === 11) {
    return formatCPF(digits);
  }
  if (digits.length === 14) {
    return formatCNPJ(digits);
  }
  return input;
}
