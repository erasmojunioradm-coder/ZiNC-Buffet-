import { z } from 'zod';
import { assertSafeCents, splitCentsEqually, sumCents } from './money.js';

export const CHART_ACCOUNT_TYPES = ['receita', 'despesa'] as const;
export type ChartAccountType = (typeof CHART_ACCOUNT_TYPES)[number];

export const CHART_ACCOUNT_TYPE_LABELS: Record<ChartAccountType, string> = {
  receita: 'Receita',
  despesa: 'Despesa',
};

export const COST_CENTER_TYPES = ['evento_festa', 'administrativo'] as const;
export type CostCenterType = (typeof COST_CENTER_TYPES)[number];

export const COST_CENTER_TYPE_LABELS: Record<CostCenterType, string> = {
  evento_festa: 'Evento / Festa',
  administrativo: 'Categoria administrativa',
};

export const BANK_ACCOUNT_TYPES = [
  'conta_corrente',
  'caixa_fisico',
  'carteira_digital',
  'poupanca',
] as const;
export type BankAccountType = (typeof BANK_ACCOUNT_TYPES)[number];

export const BANK_ACCOUNT_TYPE_LABELS: Record<BankAccountType, string> = {
  conta_corrente: 'Conta bancária',
  caixa_fisico: 'Caixa físico',
  carteira_digital: 'Carteira digital',
  poupanca: 'Conta poupança',
};

export const PAYMENT_METHODS = [
  'pix',
  'dinheiro',
  'transferencia',
  'cartao_debito',
  'cartao_credito',
  'boleto',
  'a_prazo',
  'outra',
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  pix: 'Pix',
  dinheiro: 'Dinheiro',
  transferencia: 'Transferência',
  cartao_debito: 'Cartão de débito',
  cartao_credito: 'Cartão de crédito',
  boleto: 'Boleto',
  a_prazo: 'A prazo',
  outra: 'Outra',
};

export const FINANCE_ENTRY_TYPES = ['receber', 'pagar'] as const;
export type FinanceEntryType = (typeof FINANCE_ENTRY_TYPES)[number];

export const FINANCE_ENTRY_TYPE_LABELS: Record<FinanceEntryType, string> = {
  receber: 'Conta a receber',
  pagar: 'Conta a pagar',
};

export const FINANCE_ORIGINS = [
  'manual',
  'despesa_avulsa',
  'saldo_inicial',
  'contrato_evento',
  'pagamento_cliente',
  'compra_insumos',
  'escala_equipe',
] as const;
export type FinanceOrigin = (typeof FINANCE_ORIGINS)[number];

export const FINANCE_ORIGIN_LABELS: Record<FinanceOrigin, string> = {
  manual: 'Lançamento manual',
  despesa_avulsa: 'Despesa operacional avulsa',
  saldo_inicial: 'Saldo inicial (implantação)',
  contrato_evento: 'Contrato de evento',
  pagamento_cliente: 'Pagamento de cliente',
  compra_insumos: 'Compra de insumos',
  escala_equipe: 'Escala de equipe / diárias',
};

export const INSTALLMENT_INTERVALS = ['unico', 'mensal', 'quinzenal', 'semanal'] as const;
export type InstallmentInterval = (typeof INSTALLMENT_INTERVALS)[number];

export const INSTALLMENT_INTERVAL_LABELS: Record<InstallmentInterval, string> = {
  unico: 'Parcela única',
  mensal: 'Mensal',
  quinzenal: 'A cada 15 dias',
  semanal: 'Semanal',
};

export const INSTALLMENT_STATUSES = ['aberta', 'parcial', 'paga', 'estornada', 'cancelada'] as const;
export type InstallmentStatus = (typeof INSTALLMENT_STATUSES)[number];

export const INSTALLMENT_STATUS_LABELS: Record<InstallmentStatus, string> = {
  aberta: 'Em aberto',
  parcial: 'Baixa parcial',
  paga: 'Quitada',
  estornada: 'Estornada',
  cancelada: 'Cancelada',
};

export const COUNTERPARTY_TYPES = ['cliente', 'fornecedor', 'equipe', 'outro'] as const;
export type CounterpartyType = (typeof COUNTERPARTY_TYPES)[number];

export const CASH_FLOW_PERIODS = ['semanal', 'mensal', 'anual'] as const;
export type CashFlowPeriod = (typeof CASH_FLOW_PERIODS)[number];

export interface GeneratedInstallment {
  installmentNumber: number;
  totalInstallments: number;
  dueDate: string;
  amountCents: number;
}

export function addDaysIsoDate(isoDate: string, days: number): string {
  const parts = isoDate.split('-').map(Number);
  const year = parts[0] ?? 2026;
  const month = parts[1] ?? 1;
  const day = parts[2] ?? 1;
  const dt = new Date(Date.UTC(year, month - 1, day + days));
  return dt.toISOString().slice(0, 10);
}

export function addMonthsIsoDate(isoDate: string, months: number): string {
  const parts = isoDate.split('-').map(Number);
  const year = parts[0] ?? 2026;
  const month = parts[1] ?? 1;
  const day = parts[2] ?? 1;
  const targetMonthIndex = month - 1 + months;
  const targetYear = year + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
  const maxDayInMonth = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, maxDayInMonth);
  return new Date(Date.UTC(targetYear, normalizedMonth, clampedDay)).toISOString().slice(0, 10);
}

export function diffDaysIsoDate(fromIsoDate: string, toIsoDate: string): number {
  const [fy = 2026, fm = 1, fd = 1] = fromIsoDate.split('-').map(Number);
  const [ty = 2026, tm = 1, td = 1] = toIsoDate.split('-').map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.floor((toUtc - fromUtc) / 86_400_000);
}

/**
 * Gera parcelas usando rateio exato de centavos (soma == totalCents)
 * nos intervalos único, mensal, a cada 15 dias ou semanal.
 */
export function generateInstallmentSchedule(params: {
  totalCents: number;
  count: number;
  firstDueDate: string;
  interval: InstallmentInterval;
  customAmountsCents?: number[];
}): GeneratedInstallment[] {
  const totalCents = assertSafeCents(params.totalCents, 'valor total');
  if (totalCents <= 0) {
    throw new Error('O valor total do lançamento deve ser maior que zero.');
  }

  const count = params.interval === 'unico' ? 1 : Math.max(1, Math.min(60, Math.trunc(params.count)));

  let amounts: number[];
  if (params.customAmountsCents && params.customAmountsCents.length === count) {
    const customSum = sumCents(params.customAmountsCents);
    if (customSum !== totalCents) {
      throw new Error('A soma das parcelas informadas deve ser exatamente igual ao valor total.');
    }
    amounts = params.customAmountsCents;
  } else {
    amounts = splitCentsEqually(totalCents, count);
  }

  return amounts.map((amountCents, index) => {
    let dueDate = params.firstDueDate;
    if (index > 0) {
      if (params.interval === 'mensal') {
        dueDate = addMonthsIsoDate(params.firstDueDate, index);
      } else if (params.interval === 'quinzenal') {
        dueDate = addDaysIsoDate(params.firstDueDate, index * 15);
      } else if (params.interval === 'semanal') {
        dueDate = addDaysIsoDate(params.firstDueDate, index * 7);
      }
    }

    return {
      installmentNumber: index + 1,
      totalInstallments: count,
      dueDate,
      amountCents,
    };
  });
}

export interface LateChargeSummary {
  daysOverdue: number;
  outstandingPrincipalCents: number;
  fineCents: number;
  interestCents: number;
  totalDueCents: number;
}

/**
 * Calcula multa fixa e juros diários sobre o saldo principal em aberto
 * quando a data de referência é posterior ao vencimento.
 * Percentuais são armazenados em basis points (ex.: 200 = 2,00%, 33 = 0,33% ao dia).
 */
export function calculateLateCharges(params: {
  principalCents: number;
  paidPrincipalCents?: number;
  dueDate: string;
  referenceDate: string;
  finePercentBps: number;
  dailyInterestPercentBps: number;
}): LateChargeSummary {
  const principal = assertSafeCents(params.principalCents, 'valor da parcela');
  const paid = assertSafeCents(params.paidPrincipalCents ?? 0, 'valor já pago');
  const outstanding = Math.max(0, principal - paid);

  if (outstanding === 0) {
    return {
      daysOverdue: 0,
      outstandingPrincipalCents: 0,
      fineCents: 0,
      interestCents: 0,
      totalDueCents: 0,
    };
  }

  const daysOverdue = Math.max(0, diffDaysIsoDate(params.dueDate, params.referenceDate));
  if (daysOverdue === 0) {
    return {
      daysOverdue: 0,
      outstandingPrincipalCents: outstanding,
      fineCents: 0,
      interestCents: 0,
      totalDueCents: outstanding,
    };
  }

  const fineBps = Math.max(0, Math.round(params.finePercentBps));
  const dailyInterestBps = Math.max(0, Math.round(params.dailyInterestPercentBps));
  const fineCents = Math.round((outstanding * fineBps) / 10000);
  const interestCents = Math.round((outstanding * dailyInterestBps * daysOverdue) / 10000);

  return {
    daysOverdue,
    outstandingPrincipalCents: outstanding,
    fineCents,
    interestCents,
    totalDueCents: outstanding + fineCents + interestCents,
  };
}

export function computeInstallmentStatus(params: {
  amountCents: number;
  paidPrincipalCents: number;
  canceled?: boolean;
  reversedOnly?: boolean;
}): InstallmentStatus {
  if (params.canceled) return 'cancelada';
  if (params.paidPrincipalCents >= params.amountCents && params.amountCents > 0) return 'paga';
  if (params.paidPrincipalCents > 0) return 'parcial';
  if (params.reversedOnly) return 'estornada';
  return 'aberta';
}

const isoDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe uma data válida no formato AAAA-MM-DD.');

export const chartAccountSchema = z.object({
  code: z.string().trim().max(24).optional().default(''),
  name: z.string().trim().min(2, 'Informe o nome da categoria do plano de contas.').max(120),
  type: z.enum(CHART_ACCOUNT_TYPES),
  parentGroup: z.string().trim().max(80).optional().default('Operacional'),
  active: z.boolean().default(true),
});

export const costCenterSchema = z.object({
  code: z.string().trim().max(24).optional().default(''),
  name: z.string().trim().min(2, 'Informe o nome do centro de custo.').max(140),
  type: z.enum(COST_CENTER_TYPES).default('administrativo'),
  clientEventRecordId: z.string().trim().nullable().optional().default(null),
  eventDate: z
    .string()
    .trim()
    .optional()
    .default('')
    .refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Data inválida.'),
  notes: z.string().trim().max(500).optional().default(''),
  active: z.boolean().default(true),
});

export const bankAccountSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome da conta ou caixa.').max(120),
  accountType: z.enum(BANK_ACCOUNT_TYPES).default('conta_corrente'),
  bankName: z.string().trim().max(80).optional().default(''),
  branch: z.string().trim().max(24).optional().default(''),
  accountNumber: z.string().trim().max(40).optional().default(''),
  initialBalanceCents: z.number().int().min(-999_999_999).max(999_999_999).default(0),
  initialBalanceDate: z
    .string()
    .trim()
    .optional()
    .default('')
    .refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Data de abertura inválida.'),
  isDefault: z.boolean().default(false),
  active: z.boolean().default(true),
});

export const bankTransferSchema = z
  .object({
    sourceAccountId: z.string().trim().min(1, 'Selecione a conta de origem.'),
    targetAccountId: z.string().trim().min(1, 'Selecione a conta de destino.'),
    amountCents: z.number().int().positive('Informe um valor positivo para transferência.').max(999_999_999),
    transferDate: isoDateSchema,
    paymentMethod: z.enum(PAYMENT_METHODS).default('transferencia'),
    description: z.string().trim().min(2, 'Informe a descrição da transferência.').max(180),
    notes: z.string().trim().max(500).optional().default(''),
  })
  .refine((data) => data.sourceAccountId !== data.targetAccountId, {
    message: 'A conta de destino deve ser diferente da conta de origem.',
    path: ['targetAccountId'],
  });

export const financeInstallmentOverrideSchema = z.object({
  dueDate: isoDateSchema,
  amountCents: z.number().int().positive().max(999_999_999),
  notes: z.string().trim().max(300).optional().default(''),
});

export const financeEntryCreateSchema = z.object({
  entryType: z.enum(FINANCE_ENTRY_TYPES),
  origin: z.enum(FINANCE_ORIGINS).default('manual'),
  title: z.string().trim().min(2, 'Informe a descrição do lançamento.').max(180),
  description: z.string().trim().max(500).optional().default(''),
  counterpartyType: z.enum(COUNTERPARTY_TYPES).default('outro'),
  counterpartyName: z.string().trim().max(160).optional().default(''),
  clientId: z.string().trim().nullable().optional().default(null),
  supplierId: z.string().trim().nullable().optional().default(null),
  employeeId: z.string().trim().nullable().optional().default(null),
  clientEventRecordId: z.string().trim().nullable().optional().default(null),
  chartAccountId: z.string().trim().min(1, 'Selecione a categoria do plano de contas.'),
  costCenterId: z.string().trim().nullable().optional().default(null),
  defaultPaymentMethod: z.enum(PAYMENT_METHODS).default('pix'),
  issueDate: isoDateSchema,
  firstDueDate: isoDateSchema,
  totalAmountCents: z.number().int().positive('Valor total deve ser maior que zero.').max(999_999_999),
  installmentsCount: z.number().int().min(1).max(60).default(1),
  installmentInterval: z.enum(INSTALLMENT_INTERVALS).default('unico'),
  finePercentBps: z.number().int().min(0).max(5000).default(200),
  dailyInterestPercentBps: z.number().int().min(0).max(500).default(33),
  isOpeningBalance: z.boolean().default(false),
  notes: z.string().trim().max(1000).optional().default(''),
  customInstallments: z.array(financeInstallmentOverrideSchema).optional(),
  confirmImmediateSettlement: z.boolean().optional().default(false),
  immediateBankAccountId: z.string().trim().nullable().optional().default(null),
});

export const installmentSettleSchema = z.object({
  bankAccountId: z.string().trim().min(1, 'Selecione a conta ou caixa para movimentação.'),
  settledDate: isoDateSchema,
  principalCents: z.number().int().positive('Informe o valor principal da baixa.').max(999_999_999),
  fineCents: z.number().int().min(0).max(999_999_999).default(0),
  interestCents: z.number().int().min(0).max(999_999_999).default(0),
  discountCents: z.number().int().min(0).max(999_999_999).default(0),
  paymentMethod: z.enum(PAYMENT_METHODS),
  notes: z.string().trim().max(500).optional().default(''),
});

export const settlementReverseSchema = z.object({
  reason: z.string().trim().min(3, 'Informe o motivo do estorno.').max(300),
});

export const openingBalanceAccountItemSchema = z.object({
  bankAccountId: z.string().trim().min(1),
  balanceCents: z.number().int().min(-999_999_999).max(999_999_999),
});

export const openingBalanceTitleItemSchema = z.object({
  entryType: z.enum(FINANCE_ENTRY_TYPES),
  title: z.string().trim().min(2).max(180),
  counterpartyName: z.string().trim().max(160).optional().default(''),
  clientId: z.string().trim().nullable().optional().default(null),
  supplierId: z.string().trim().nullable().optional().default(null),
  chartAccountId: z.string().trim().min(1),
  costCenterId: z.string().trim().nullable().optional().default(null),
  dueDate: isoDateSchema,
  amountCents: z.number().int().positive().max(999_999_999),
  paymentMethod: z.enum(PAYMENT_METHODS).default('pix'),
  notes: z.string().trim().max(500).optional().default(''),
});

export const openingBalancesBatchSchema = z.object({
  cutoffDate: isoDateSchema,
  accounts: z.array(openingBalanceAccountItemSchema).default([]),
  titles: z.array(openingBalanceTitleItemSchema).default([]),
});

export const importOpeningBalancesBatchSchema = z.object({
  cutoffDate: isoDateSchema,
  rows: z.array(z.record(z.string(), z.unknown())).min(1).max(2000),
  mapping: z.record(z.string(), z.string()),
});

export type ChartAccountPayload = z.infer<typeof chartAccountSchema>;
export type CostCenterPayload = z.infer<typeof costCenterSchema>;
export type BankAccountPayload = z.infer<typeof bankAccountSchema>;
export type BankTransferPayload = z.infer<typeof bankTransferSchema>;
export type FinanceEntryCreatePayload = z.infer<typeof financeEntryCreateSchema>;
export type InstallmentSettlePayload = z.infer<typeof installmentSettleSchema>;
export type SettlementReversePayload = z.infer<typeof settlementReverseSchema>;
export type OpeningBalancesBatchPayload = z.infer<typeof openingBalancesBatchSchema>;
