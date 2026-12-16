import { z } from 'zod';

export const CLOSING_STATUSES = [
  'rascunho',
  'em_conferencia',
  'concluido',
  'reaberto',
] as const;
export type ClosingStatus = (typeof CLOSING_STATUSES)[number];

export const CLOSING_STATUS_LABELS: Record<ClosingStatus, string> = {
  rascunho: 'Rascunho',
  em_conferencia: 'Em conferência',
  concluido: 'Concluído',
  reaberto: 'Reaberto',
};

export const CLOSING_ITEM_TYPES = [
  'receita_extra',
  'pix_compra',
  'custo_equipe',
  'custo_extra',
  'desconto_ajuste',
] as const;
export type ClosingItemType = (typeof CLOSING_ITEM_TYPES)[number];

export const CLOSING_ITEM_TYPE_LABELS: Record<ClosingItemType, string> = {
  receita_extra: 'Receita extra / Adicional',
  pix_compra: 'Pix de compra direta',
  custo_equipe: 'Equipe / Diária / Cachê',
  custo_extra: 'Outro custo operacional',
  desconto_ajuste: 'Desconto / Abatimento ao cliente',
};

export const CLOSING_PAYERS = ['caixa_evento', 'zinc', 'parceria'] as const;
export type ClosingPayer = (typeof CLOSING_PAYERS)[number];

export const CLOSING_PAYER_LABELS: Record<ClosingPayer, string> = {
  caixa_evento: 'Caixa da festa / ZiNC Buffet',
  zinc: 'Adiantado pela ZiNC (reembolsar)',
  parceria: 'Adiantado pela Parceria (reembolsar)',
};

export const CLOSING_STRUCTURE_BASES = ['receita_bruta', 'receita_liquida'] as const;
export type ClosingStructureBase = (typeof CLOSING_STRUCTURE_BASES)[number];

export const CLOSING_STRUCTURE_BASE_LABELS: Record<ClosingStructureBase, string> = {
  receita_bruta: 'Sobre a Receita Bruta',
  receita_liquida: 'Sobre a Receita Líquida (após taxas)',
};

export interface ClosingItemInput {
  itemType: ClosingItemType | string;
  amountCents: number;
  paidBy?: ClosingPayer | string;
}

export interface EventClosingCalculationInput {
  contractRevenueCents: number;
  autoPaymentFeesCents: number;
  autoSuppliesCostCents: number;
  autoFinanceExpensesCents: number;
  autoCommissionsCents: number;
  taxPercentBps: number;
  structureFeeBps: number;
  structureBase: ClosingStructureBase | string;
  structureFeeOverrideCents?: number | null;
  zincShareBps: number;
  items: ClosingItemInput[];
}

export interface EventClosingCalculationResult {
  contractRevenueCents: number;
  extraRevenueCents: number;
  discountsCents: number;
  grossRevenueCents: number;
  paymentFeesCents: number;
  taxDeductionCents: number;
  netRevenueCents: number;
  structureBaseCents: number;
  structureFeeBps: number;
  structureFeeCents: number;
  autoSuppliesCostCents: number;
  autoFinanceExpensesCents: number;
  autoCommissionsCents: number;
  pixPurchasesCents: number;
  manualStaffCostsCents: number;
  manualOtherCostsCents: number;
  totalDirectCostsCents: number;
  distributableProfitCents: number;
  marginPercentBps: number;
  zincShareBps: number;
  partnerShareBps: number;
  zincProfitShareCents: number;
  partnerProfitShareCents: number;
  zincReimbursementCents: number;
  partnerReimbursementCents: number;
  zincTotalRetentionCents: number;
  partnerNetTransferCents: number;
}

export function calculateEventClosingSummary(
  input: EventClosingCalculationInput,
): EventClosingCalculationResult {
  const contractRevenueCents = Math.max(0, Math.round(input.contractRevenueCents));
  const paymentFeesCents = Math.max(0, Math.round(input.autoPaymentFeesCents));
  const autoSuppliesCostCents = Math.max(0, Math.round(input.autoSuppliesCostCents));
  const autoFinanceExpensesCents = Math.max(0, Math.round(input.autoFinanceExpensesCents));
  const autoCommissionsCents = Math.max(0, Math.round(input.autoCommissionsCents));

  let extraRevenueCents = 0;
  let discountsCents = 0;
  let pixPurchasesCents = 0;
  let manualStaffCostsCents = 0;
  let manualOtherCostsCents = 0;
  let zincReimbursementCents = 0;
  let partnerReimbursementCents = 0;

  for (const item of input.items) {
    const amount = Math.max(0, Math.round(item.amountCents));
    switch (item.itemType) {
      case 'receita_extra':
        extraRevenueCents += amount;
        break;
      case 'desconto_ajuste':
        discountsCents += amount;
        break;
      case 'pix_compra':
        pixPurchasesCents += amount;
        if (item.paidBy === 'zinc') zincReimbursementCents += amount;
        else if (item.paidBy === 'parceria') partnerReimbursementCents += amount;
        break;
      case 'custo_equipe':
        manualStaffCostsCents += amount;
        if (item.paidBy === 'zinc') zincReimbursementCents += amount;
        else if (item.paidBy === 'parceria') partnerReimbursementCents += amount;
        break;
      case 'custo_extra':
        manualOtherCostsCents += amount;
        if (item.paidBy === 'zinc') zincReimbursementCents += amount;
        else if (item.paidBy === 'parceria') partnerReimbursementCents += amount;
        break;
    }
  }

  const grossRevenueCents = Math.max(0, contractRevenueCents + extraRevenueCents - discountsCents);
  const safeTaxBps = Math.max(0, Math.min(5000, Math.round(input.taxPercentBps)));
  const taxDeductionCents = Math.round((grossRevenueCents * safeTaxBps) / 10000);
  const netRevenueCents = grossRevenueCents - paymentFeesCents - taxDeductionCents;

  const structureBaseCents =
    input.structureBase === 'receita_liquida'
      ? Math.max(0, netRevenueCents)
      : grossRevenueCents;

  const safeStructureBps = Math.max(0, Math.min(8000, Math.round(input.structureFeeBps)));
  const structureFeeCents =
    typeof input.structureFeeOverrideCents === 'number' && input.structureFeeOverrideCents >= 0
      ? Math.round(input.structureFeeOverrideCents)
      : Math.round((structureBaseCents * safeStructureBps) / 10000);

  const totalDirectCostsCents =
    autoSuppliesCostCents +
    autoFinanceExpensesCents +
    autoCommissionsCents +
    pixPurchasesCents +
    manualStaffCostsCents +
    manualOtherCostsCents;

  const distributableProfitCents = netRevenueCents - structureFeeCents - totalDirectCostsCents;
  const marginPercentBps =
    grossRevenueCents > 0
      ? Math.round((distributableProfitCents / grossRevenueCents) * 10000)
      : 0;

  const zincShareBps = Math.max(0, Math.min(10000, Math.round(input.zincShareBps)));
  const partnerShareBps = 10000 - zincShareBps;

  // Conservação exata de centavos: ZiNC + Parceria === distributableProfitCents
  const zincProfitShareCents = Math.round((distributableProfitCents * zincShareBps) / 10000);
  const partnerProfitShareCents = distributableProfitCents - zincProfitShareCents;

  const zincTotalRetentionCents =
    structureFeeCents + zincProfitShareCents + zincReimbursementCents;
  const partnerNetTransferCents = partnerProfitShareCents + partnerReimbursementCents;

  return {
    contractRevenueCents,
    extraRevenueCents,
    discountsCents,
    grossRevenueCents,
    paymentFeesCents,
    taxDeductionCents,
    netRevenueCents,
    structureBaseCents,
    structureFeeBps: safeStructureBps,
    structureFeeCents,
    autoSuppliesCostCents,
    autoFinanceExpensesCents,
    autoCommissionsCents,
    pixPurchasesCents,
    manualStaffCostsCents,
    manualOtherCostsCents,
    totalDirectCostsCents,
    distributableProfitCents,
    marginPercentBps,
    zincShareBps,
    partnerShareBps,
    zincProfitShareCents,
    partnerProfitShareCents,
    zincReimbursementCents,
    partnerReimbursementCents,
    zincTotalRetentionCents,
    partnerNetTransferCents,
  };
}

export interface ClosingOverviewMetricInput {
  status: string;
  grossRevenueCents: number;
  structureFeeCents: number;
  pixPurchasesCents: number;
  distributableProfitCents: number;
  partnerNetTransferCents: number;
}

export function summarizeClosingsOverview(rows: ClosingOverviewMetricInput[]) {
  let concludedCount = 0;
  let openCount = 0;
  let totalGrossRevenueCents = 0;
  let totalStructureFeeCents = 0;
  let totalPixPurchasesCents = 0;
  let totalDistributableProfitCents = 0;
  let totalPartnerTransferCents = 0;

  for (const r of rows) {
    if (r.status === 'concluido') concludedCount += 1;
    else openCount += 1;

    totalGrossRevenueCents += r.grossRevenueCents;
    totalStructureFeeCents += r.structureFeeCents;
    totalPixPurchasesCents += r.pixPurchasesCents;
    totalDistributableProfitCents += r.distributableProfitCents;
    totalPartnerTransferCents += r.partnerNetTransferCents;
  }

  return {
    totalClosings: rows.length,
    concludedCount,
    openCount,
    totalGrossRevenueCents,
    totalStructureFeeCents,
    totalPixPurchasesCents,
    totalDistributableProfitCents,
    totalPartnerTransferCents,
  };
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

export const eventClosingCreateSchema = z.object({
  buffetEventId: z.string().trim().min(1, 'Selecione o evento da Agenda para fechar.'),
  partnerName: z.string().trim().min(2, 'Informe o nome da parceria / sócia.').max(120).optional().default('Parceria Comercial'),
  structureFeeBps: z.number().int().min(0).max(8000).optional().default(3000),
  structureBase: z.enum(CLOSING_STRUCTURE_BASES).optional().default('receita_bruta'),
  taxPercentBps: z.number().int().min(0).max(5000).optional().default(0),
  zincShareBps: z.number().int().min(0).max(10000).optional().default(5000),
  notes: z.string().trim().max(1500).optional().default(''),
});

export const eventClosingUpdateSchema = z.object({
  partnerName: z.string().trim().min(2, 'Informe o nome da parceria / sócia.').max(120),
  structureFeeBps: z.number().int().min(0).max(8000),
  structureBase: z.enum(CLOSING_STRUCTURE_BASES),
  structureFeeOverrideCents: z.number().int().min(0).max(999_999_999).nullable().optional().default(null),
  taxPercentBps: z.number().int().min(0).max(5000).default(0),
  zincShareBps: z.number().int().min(0).max(10000),
  notes: z.string().trim().max(1500).optional().default(''),
  partnerNotes: z.string().trim().max(1500).optional().default(''),
});

export const eventClosingItemCreateSchema = z.object({
  itemType: z.enum(CLOSING_ITEM_TYPES),
  categoryLabel: z.string().trim().max(80).optional().default(''),
  description: z.string().trim().min(2, 'Informe a descrição do lançamento.').max(180),
  amountCents: z.number().int().positive('Informe um valor maior que zero.').max(999_999_999),
  occurredDate: optionalIsoDateSchema,
  paidBy: z.enum(CLOSING_PAYERS).optional().default('caixa_evento'),
  pixKey: z.string().trim().max(140).optional().default(''),
  pixTxidOrReceipt: z.string().trim().max(120).optional().default(''),
  payeeName: z.string().trim().max(120).optional().default(''),
  reimbursed: z.boolean().optional().default(false),
  launchInFinance: z.boolean().optional().default(false),
  bankAccountId: z.string().trim().nullable().optional().default(null),
  notes: z.string().trim().max(800).optional().default(''),
});

export const eventClosingItemToggleSchema = z.object({
  reimbursed: z.boolean(),
});

export const eventClosingConcludeSchema = z.object({
  generatePartnerPayable: z.boolean().optional().default(false),
  bankAccountId: z.string().trim().nullable().optional().default(null),
  dueDate: optionalIsoDateSchema,
  notes: z.string().trim().max(800).optional().default(''),
});

export const eventClosingReopenSchema = z.object({
  reason: z.string().trim().min(3, 'Informe o motivo para reabrir o fechamento.').max(400),
});

export const eventClosingSyncSchema = z.object({
  notes: isoDateSchema.optional(),
});

export type EventClosingCreatePayload = z.infer<typeof eventClosingCreateSchema>;
export type EventClosingUpdatePayload = z.infer<typeof eventClosingUpdateSchema>;
export type EventClosingItemCreatePayload = z.infer<typeof eventClosingItemCreateSchema>;
export type EventClosingConcludePayload = z.infer<typeof eventClosingConcludeSchema>;
export type EventClosingReopenPayload = z.infer<typeof eventClosingReopenSchema>;
