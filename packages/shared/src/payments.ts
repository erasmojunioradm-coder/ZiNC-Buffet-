import { z } from 'zod';
import { addDaysIsoDate } from './finance.js';

export const CARD_TERMINAL_BRANDS = [
  'SumUp',
  'Stone',
  'PagBank',
  'Cielo',
  'Rede',
  'Getnet',
  'Mercado Pago',
  'InfinitePay',
  'Outra',
] as const;
export type CardTerminalBrand = (typeof CARD_TERMINAL_BRANDS)[number];

export const TERMINAL_CONNECTION_MODES = [
  'sumup_solo',
  'bluetooth_app',
  'smart_pos',
  'tef_balcao',
  'link_online',
] as const;
export type TerminalConnectionMode = (typeof TERMINAL_CONNECTION_MODES)[number];

export const TERMINAL_CONNECTION_MODE_LABELS: Record<TerminalConnectionMode, string> = {
  sumup_solo: 'SumUp Solo / Wi-Fi',
  bluetooth_app: 'Maquininha Bluetooth (Celular)',
  smart_pos: 'Smart POS (Touch com impressora)',
  tef_balcao: 'TEF / Balcão Fixo',
  link_online: 'Link de Pagamento Online',
};

export const PAYMENT_CHARGE_CHANNELS = [
  'pix_estatico_copia_cola',
  'pix_dinamico_manual',
  'link_pagamento',
  'maquininha_debito',
  'maquininha_credito_avista',
  'maquininha_credito_parcelado',
  'maquininha_pix',
] as const;
export type PaymentChargeChannel = (typeof PAYMENT_CHARGE_CHANNELS)[number];

export const PAYMENT_CHARGE_CHANNEL_LABELS: Record<PaymentChargeChannel, string> = {
  pix_estatico_copia_cola: 'Pix QR / Copia e Cola',
  pix_dinamico_manual: 'Pix Direto (Chave ZiNC)',
  link_pagamento: 'Link de Pagamento',
  maquininha_debito: 'Maquininha — Débito',
  maquininha_credito_avista: 'Maquininha — Crédito à Vista',
  maquininha_credito_parcelado: 'Maquininha — Crédito Parcelado',
  maquininha_pix: 'Pix na Maquininha',
};

export const PAYMENT_TRANSACTION_STATUSES = [
  'pendente',
  'aguardando_confirmacao',
  'confirmada',
  'estornada_parcial',
  'estornada_total',
  'cancelada',
  'expirada',
] as const;
export type PaymentTransactionStatus = (typeof PAYMENT_TRANSACTION_STATUSES)[number];

export const PAYMENT_TRANSACTION_STATUS_LABELS: Record<PaymentTransactionStatus, string> = {
  pendente: 'Pendente',
  aguardando_confirmacao: 'Aguardando confirmação',
  confirmada: 'Confirmada / Recebida',
  estornada_parcial: 'Estorno parcial',
  estornada_total: 'Estornada total',
  cancelada: 'Cancelada',
  expirada: 'Expirada',
};

export interface TerminalRatePreset {
  debitFeeBps: number;
  creditCashFeeBps: number;
  creditInstallment2To6FeeBps: number;
  creditInstallment7To12FeeBps: number;
  pixMachineFeeBps: number;
  anticipationFeeBps: number;
  settlementDaysDebit: number;
  settlementDaysCredit: number;
  settlementDaysPix: number;
}

export const DEFAULT_BRAND_RATE_PRESETS: Record<CardTerminalBrand, TerminalRatePreset> = {
  SumUp: {
    debitFeeBps: 135,
    creditCashFeeBps: 310,
    creditInstallment2To6FeeBps: 490,
    creditInstallment7To12FeeBps: 690,
    pixMachineFeeBps: 0,
    anticipationFeeBps: 0,
    settlementDaysDebit: 1,
    settlementDaysCredit: 1,
    settlementDaysPix: 0,
  },
  Stone: {
    debitFeeBps: 145,
    creditCashFeeBps: 299,
    creditInstallment2To6FeeBps: 470,
    creditInstallment7To12FeeBps: 650,
    pixMachineFeeBps: 79,
    anticipationFeeBps: 0,
    settlementDaysDebit: 1,
    settlementDaysCredit: 1,
    settlementDaysPix: 0,
  },
  PagBank: {
    debitFeeBps: 149,
    creditCashFeeBps: 319,
    creditInstallment2To6FeeBps: 520,
    creditInstallment7To12FeeBps: 720,
    pixMachineFeeBps: 0,
    anticipationFeeBps: 0,
    settlementDaysDebit: 1,
    settlementDaysCredit: 1,
    settlementDaysPix: 0,
  },
  Cielo: {
    debitFeeBps: 165,
    creditCashFeeBps: 335,
    creditInstallment2To6FeeBps: 540,
    creditInstallment7To12FeeBps: 760,
    pixMachineFeeBps: 90,
    anticipationFeeBps: 0,
    settlementDaysDebit: 1,
    settlementDaysCredit: 30,
    settlementDaysPix: 0,
  },
  Rede: {
    debitFeeBps: 160,
    creditCashFeeBps: 330,
    creditInstallment2To6FeeBps: 530,
    creditInstallment7To12FeeBps: 750,
    pixMachineFeeBps: 85,
    anticipationFeeBps: 0,
    settlementDaysDebit: 1,
    settlementDaysCredit: 30,
    settlementDaysPix: 0,
  },
  Getnet: {
    debitFeeBps: 155,
    creditCashFeeBps: 320,
    creditInstallment2To6FeeBps: 510,
    creditInstallment7To12FeeBps: 730,
    pixMachineFeeBps: 80,
    anticipationFeeBps: 0,
    settlementDaysDebit: 1,
    settlementDaysCredit: 2,
    settlementDaysPix: 0,
  },
  'Mercado Pago': {
    debitFeeBps: 149,
    creditCashFeeBps: 315,
    creditInstallment2To6FeeBps: 500,
    creditInstallment7To12FeeBps: 699,
    pixMachineFeeBps: 0,
    anticipationFeeBps: 0,
    settlementDaysDebit: 0,
    settlementDaysCredit: 0,
    settlementDaysPix: 0,
  },
  InfinitePay: {
    debitFeeBps: 138,
    creditCashFeeBps: 295,
    creditInstallment2To6FeeBps: 465,
    creditInstallment7To12FeeBps: 645,
    pixMachineFeeBps: 0,
    anticipationFeeBps: 0,
    settlementDaysDebit: 1,
    settlementDaysCredit: 1,
    settlementDaysPix: 0,
  },
  Outra: {
    debitFeeBps: 150,
    creditCashFeeBps: 320,
    creditInstallment2To6FeeBps: 500,
    creditInstallment7To12FeeBps: 700,
    pixMachineFeeBps: 0,
    anticipationFeeBps: 0,
    settlementDaysDebit: 1,
    settlementDaysCredit: 1,
    settlementDaysPix: 0,
  },
};

export function formatFeePercentBps(bps: number): string {
  const safe = Number.isFinite(bps) ? bps : 0;
  return `${(safe / 100).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}%`;
}

export function normalizePixMerchantText(value: string, maxLen: number): string {
  const clean = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9 .,-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return clean.slice(0, maxLen) || 'ZINC BUFFET';
}

export function normalizePixTxid(txid: string): string {
  const clean = txid
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]/g, '')
    .slice(0, 25);
  return clean || '***';
}

function formatEmvTlv(id: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${id}${len}${value}`;
}

/**
 * Calcula CRC16-CCITT (polinômio 0x1021, inicial 0xFFFF) conforme padrão EMV/Pix do Banco Central.
 */
export function computePixCrc16(payloadWithoutCrcValue: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payloadWithoutCrcValue.length; i++) {
    crc ^= payloadWithoutCrcValue.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/**
 * Gera string Pix Copia e Cola (BR Code EMV 100% compatível com apps bancários brasileiros) offline.
 */
export function buildPixBrCodePayload(params: {
  pixKey: string;
  merchantName: string;
  merchantCity: string;
  txid?: string;
  amountCents?: number;
  description?: string;
}): string {
  const pixKey = params.pixKey.trim();
  if (!pixKey) {
    return '';
  }

  const merchantName = normalizePixMerchantText(params.merchantName || 'ZINC BUFFET', 25);
  const merchantCity = normalizePixMerchantText(params.merchantCity || 'SAO PAULO', 15);
  const txid = normalizePixTxid(params.txid || '***');
  const desc = params.description
    ? normalizePixMerchantText(params.description, 40)
    : '';

  let merchantAccountInfo =
    formatEmvTlv('00', 'br.gov.bcb.pix') + formatEmvTlv('01', pixKey);
  if (desc) {
    // Garante que o bloco 26 completo não exceda 99 caracteres
    const remainingBudget = 99 - merchantAccountInfo.length - 4;
    if (remainingBudget >= 4) {
      merchantAccountInfo += formatEmvTlv('02', desc.slice(0, remainingBudget));
    }
  }

  let body =
    formatEmvTlv('00', '01') +
    formatEmvTlv('26', merchantAccountInfo) +
    formatEmvTlv('52', '0000') +
    formatEmvTlv('53', '986');

  if (typeof params.amountCents === 'number' && params.amountCents > 0) {
    const formattedAmount = (params.amountCents / 100).toFixed(2);
    body += formatEmvTlv('54', formattedAmount);
  }

  body +=
    formatEmvTlv('58', 'BR') +
    formatEmvTlv('59', merchantName) +
    formatEmvTlv('60', merchantCity) +
    formatEmvTlv('62', formatEmvTlv('05', txid)) +
    '6304';

  const crc = computePixCrc16(body);
  return `${body}${crc}`;
}

export interface TerminalRateInput {
  debitFeeBps: number;
  creditCashFeeBps: number;
  creditInstallment2To6FeeBps: number;
  creditInstallment7To12FeeBps: number;
  pixMachineFeeBps: number;
  anticipationFeeBps?: number;
  settlementDaysDebit: number;
  settlementDaysCredit: number;
  settlementDaysPix: number;
}

export function resolveTerminalFeeAndDays(params: {
  channel: PaymentChargeChannel;
  installmentsCount: number;
  terminal?: TerminalRateInput | null;
}): { feeBps: number; settlementDays: number } {
  const t = params.terminal;
  switch (params.channel) {
    case 'pix_estatico_copia_cola':
    case 'pix_dinamico_manual':
      return { feeBps: 0, settlementDays: 0 };
    case 'maquininha_pix':
      return {
        feeBps: t?.pixMachineFeeBps ?? 0,
        settlementDays: t?.settlementDaysPix ?? 0,
      };
    case 'maquininha_debito':
      return {
        feeBps: t?.debitFeeBps ?? 135,
        settlementDays: t?.settlementDaysDebit ?? 1,
      };
    case 'maquininha_credito_avista':
    case 'link_pagamento':
      return {
        feeBps: (t?.creditCashFeeBps ?? 310) + (t?.anticipationFeeBps ?? 0),
        settlementDays: t?.settlementDaysCredit ?? 1,
      };
    case 'maquininha_credito_parcelado': {
      const n = Math.max(2, Math.min(24, params.installmentsCount || 2));
      const base =
        n <= 6
          ? (t?.creditInstallment2To6FeeBps ?? 490)
          : (t?.creditInstallment7To12FeeBps ?? 690);
      return {
        feeBps: base + (t?.anticipationFeeBps ?? 0),
        settlementDays: t?.settlementDaysCredit ?? 1,
      };
    }
  }
}

export interface PaymentBreakdownResult {
  grossAmountCents: number;
  feeBps: number;
  feeAmountCents: number;
  netAmountCents: number;
  installmentsCount: number;
  installmentAmountCents: number;
  settlementDays: number;
  expectedSettlementDate: string;
}

export function calculatePaymentChargeBreakdown(params: {
  grossAmountCents: number;
  channel: PaymentChargeChannel;
  installmentsCount?: number;
  feeBpsOverride?: number | null;
  settlementDaysOverride?: number | null;
  issueDate: string;
  terminal?: TerminalRateInput | null;
}): PaymentBreakdownResult {
  const gross = Math.max(0, Math.round(params.grossAmountCents));
  const installmentsCount =
    params.channel === 'maquininha_credito_parcelado'
      ? Math.max(2, Math.min(24, Math.round(params.installmentsCount ?? 2)))
      : 1;

  const resolved = resolveTerminalFeeAndDays({
    channel: params.channel,
    installmentsCount,
    terminal: params.terminal,
  });

  const feeBps =
    typeof params.feeBpsOverride === 'number' && params.feeBpsOverride >= 0
      ? Math.round(params.feeBpsOverride)
      : resolved.feeBps;

  const settlementDays =
    typeof params.settlementDaysOverride === 'number' && params.settlementDaysOverride >= 0
      ? Math.round(params.settlementDaysOverride)
      : resolved.settlementDays;

  const feeAmountCents = Math.min(gross, Math.round((gross * feeBps) / 10000));
  const netAmountCents = Math.max(0, gross - feeAmountCents);
  const installmentAmountCents = Math.round(gross / installmentsCount);
  const expectedSettlementDate = addDaysIsoDate(params.issueDate, settlementDays);

  return {
    grossAmountCents: gross,
    feeBps,
    feeAmountCents,
    netAmountCents,
    installmentsCount,
    installmentAmountCents,
    settlementDays,
    expectedSettlementDate,
  };
}

export function calculateRefundTotals(params: {
  grossAmountCents: number;
  alreadyRefundedCents: number;
  requestedRefundCents: number;
}): {
  remainingBeforeCents: number;
  appliedRefundCents: number;
  totalRefundedCents: number;
  remainingAfterCents: number;
  nextStatus: 'estornada_parcial' | 'estornada_total';
} {
  const gross = Math.max(0, Math.round(params.grossAmountCents));
  const already = Math.max(0, Math.min(gross, Math.round(params.alreadyRefundedCents)));
  const remainingBeforeCents = Math.max(0, gross - already);
  const requested = Math.max(0, Math.round(params.requestedRefundCents));
  const appliedRefundCents = Math.min(remainingBeforeCents, requested);
  const totalRefundedCents = already + appliedRefundCents;
  const remainingAfterCents = Math.max(0, gross - totalRefundedCents);
  const nextStatus = remainingAfterCents === 0 ? 'estornada_total' : 'estornada_parcial';
  return {
    remainingBeforeCents,
    appliedRefundCents,
    totalRefundedCents,
    remainingAfterCents,
    nextStatus,
  };
}

export interface PaymentMetricInput {
  channel: string;
  status: string;
  grossAmountCents: number;
  feeAmountCents: number;
  netAmountCents: number;
  refundedAmountCents: number;
  reconciled: boolean;
}

export function summarizePaymentsMetrics(rows: PaymentMetricInput[]) {
  let confirmedCount = 0;
  let pendingCount = 0;
  let refundedCount = 0;
  let grossConfirmedCents = 0;
  let totalFeesCents = 0;
  let netConfirmedCents = 0;
  let pixConfirmedCents = 0;
  let cardConfirmedCents = 0;
  let linkConfirmedCents = 0;
  let totalRefundedCents = 0;
  let reconciledCount = 0;

  for (const r of rows) {
    if (r.status === 'pendente' || r.status === 'aguardando_confirmacao') {
      pendingCount += 1;
    }
    if (r.status === 'confirmada' || r.status === 'estornada_parcial') {
      confirmedCount += 1;
      const effectiveGross = Math.max(0, r.grossAmountCents - r.refundedAmountCents);
      const effectiveNet = Math.max(0, r.netAmountCents - r.refundedAmountCents);
      grossConfirmedCents += effectiveGross;
      totalFeesCents += r.feeAmountCents;
      netConfirmedCents += effectiveNet;
      if (
        r.channel === 'pix_estatico_copia_cola' ||
        r.channel === 'pix_dinamico_manual' ||
        r.channel === 'maquininha_pix'
      ) {
        pixConfirmedCents += effectiveGross;
      } else if (r.channel === 'link_pagamento') {
        linkConfirmedCents += effectiveGross;
      } else {
        cardConfirmedCents += effectiveGross;
      }
    }
    if (r.status === 'estornada_parcial' || r.status === 'estornada_total') {
      refundedCount += 1;
      totalRefundedCents += r.refundedAmountCents;
    }
    if (r.reconciled) {
      reconciledCount += 1;
    }
  }

  return {
    totalCharges: rows.length,
    confirmedCount,
    pendingCount,
    refundedCount,
    grossConfirmedCents,
    totalFeesCents,
    netConfirmedCents,
    pixConfirmedCents,
    cardConfirmedCents,
    linkConfirmedCents,
    totalRefundedCents,
    reconciledCount,
  };
}

/** Map a channel onto FinanceSettlement.paymentMethod */
export function mapPaymentChannelToFinanceMethod(
  channel: PaymentChargeChannel,
): 'pix' | 'cartao_debito' | 'cartao_credito' | 'transferencia' {
  switch (channel) {
    case 'pix_estatico_copia_cola':
    case 'pix_dinamico_manual':
    case 'maquininha_pix':
      return 'pix';
    case 'maquininha_debito':
      return 'cartao_debito';
    case 'maquininha_credito_avista':
    case 'maquininha_credito_parcelado':
    case 'link_pagamento':
      return 'cartao_credito';
  }
}

const isoDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe uma data válida (AAAA-MM-DD).');

const optionalIsoDateSchema = z
  .string()
  .trim()
  .optional()
  .default('')
  .refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Data inválida (AAAA-MM-DD).');

export const cardTerminalPayloadSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome identificador da maquininha.').max(120),
  brand: z.enum(CARD_TERMINAL_BRANDS).default('SumUp'),
  model: z.string().trim().max(80).optional().default('Solo'),
  serialNumber: z.string().trim().max(80).optional().default(''),
  connectionMode: z.enum(TERMINAL_CONNECTION_MODES).default('sumup_solo'),
  defaultBankAccountId: z.string().trim().nullable().optional().default(null),
  debitFeeBps: z.number().int().min(0).max(5000).default(135),
  creditCashFeeBps: z.number().int().min(0).max(5000).default(310),
  creditInstallment2To6FeeBps: z.number().int().min(0).max(5000).default(490),
  creditInstallment7To12FeeBps: z.number().int().min(0).max(5000).default(690),
  pixMachineFeeBps: z.number().int().min(0).max(5000).default(0),
  anticipationFeeBps: z.number().int().min(0).max(5000).default(0),
  settlementDaysDebit: z.number().int().min(0).max(60).default(1),
  settlementDaysCredit: z.number().int().min(0).max(180).default(1),
  settlementDaysPix: z.number().int().min(0).max(30).default(0),
  isDefault: z.boolean().optional().default(false),
  active: z.boolean().optional().default(true),
  notes: z.string().trim().max(1000).optional().default(''),
});

export const paymentTransactionCreateSchema = z.object({
  title: z.string().trim().min(2, 'Informe a descrição da cobrança.').max(180),
  channel: z.enum(PAYMENT_CHARGE_CHANNELS),
  terminalId: z.string().trim().nullable().optional().default(null),
  clientId: z.string().trim().nullable().optional().default(null),
  buffetEventId: z.string().trim().nullable().optional().default(null),
  contractId: z.string().trim().nullable().optional().default(null),
  financeInstallmentId: z.string().trim().nullable().optional().default(null),
  bankAccountId: z.string().trim().nullable().optional().default(null),
  grossAmountCents: z.number().int().positive('Informe o valor da cobrança.').max(999_999_999),
  installmentsCount: z.number().int().min(1).max(24).optional().default(1),
  feeBpsOverride: z.number().int().min(0).max(5000).nullable().optional().default(null),
  settlementDaysOverride: z.number().int().min(0).max(180).nullable().optional().default(null),
  issueDate: isoDateSchema.optional(),
  dueDate: optionalIsoDateSchema,
  cardBrandLabel: z.string().trim().max(40).optional().default(''),
  cardLast4: z.string().trim().max(4).optional().default(''),
  nsuOrAuthCode: z.string().trim().max(80).optional().default(''),
  paymentLinkUrl: z.string().trim().max(300).optional().default(''),
  pixKeyOverride: z.string().trim().max(140).optional().default(''),
  confirmImmediately: z.boolean().optional().default(false),
  autoSettleInstallment: z.boolean().optional().default(true),
  notes: z.string().trim().max(1000).optional().default(''),
});

export const paymentTransactionConfirmSchema = z.object({
  bankAccountId: z.string().trim().nullable().optional().default(null),
  settledDate: optionalIsoDateSchema,
  nsuOrAuthCode: z.string().trim().max(80).optional().default(''),
  cardBrandLabel: z.string().trim().max(40).optional().default(''),
  cardLast4: z.string().trim().max(4).optional().default(''),
  endToEndId: z.string().trim().max(80).optional().default(''),
  autoSettleInstallment: z.boolean().optional().default(true),
  notes: z.string().trim().max(600).optional().default(''),
});

export const paymentTransactionRefundSchema = z.object({
  refundAmountCents: z.number().int().positive('Informe o valor do estorno.').max(999_999_999),
  reason: z.string().trim().min(3, 'Informe o motivo do estorno.').max(400),
  reverseFinanceSettlement: z.boolean().optional().default(true),
});

export const paymentTransactionReconcileSchema = z.object({
  reconciled: z.boolean(),
  reconciledNote: z.string().trim().max(400).optional().default(''),
});

export type CardTerminalPayload = z.infer<typeof cardTerminalPayloadSchema>;
export type PaymentTransactionCreatePayload = z.infer<typeof paymentTransactionCreateSchema>;
export type PaymentTransactionConfirmPayload = z.infer<typeof paymentTransactionConfirmSchema>;
export type PaymentTransactionRefundPayload = z.infer<typeof paymentTransactionRefundSchema>;
export type PaymentTransactionReconcilePayload = z.infer<typeof paymentTransactionReconcileSchema>;
