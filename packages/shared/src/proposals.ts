import { z } from 'zod';
import { EVENT_TYPES, EVENT_VENUE_MODES } from './events.js';

export const PROPOSAL_STATUSES = [
  'rascunho',
  'enviada',
  'em_negociacao',
  'aprovada',
  'recusada',
  'expirada',
  'convertida',
] as const;
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];

export const PROPOSAL_STATUS_LABELS: Record<ProposalStatus, string> = {
  rascunho: 'Rascunho',
  enviada: 'Enviada ao Cliente',
  em_negociacao: 'Em Negociação',
  aprovada: 'Aprovada',
  recusada: 'Recusada',
  expirada: 'Expirada',
  convertida: 'Convertida em Contrato',
};

export const PROPOSAL_ITEM_TYPES = [
  'pacote_buffet',
  'servico_extra',
  'espaco_salao',
  'item_personalizado',
] as const;
export type ProposalItemType = (typeof PROPOSAL_ITEM_TYPES)[number];

export const PROPOSAL_ITEM_TYPE_LABELS: Record<ProposalItemType, string> = {
  pacote_buffet: 'Pacote de Buffet',
  servico_extra: 'Serviço Extra',
  espaco_salao: 'Locação de Salão / Espaço',
  item_personalizado: 'Item Personalizado',
};

export const PROPOSAL_BILLING_BASES = [
  'adulto',
  'crianca',
  'convidado_total',
  'hora',
  'fixo',
] as const;
export type ProposalBillingBasis = (typeof PROPOSAL_BILLING_BASES)[number];

export const PROPOSAL_BILLING_BASIS_LABELS: Record<ProposalBillingBasis, string> = {
  adulto: 'Por adulto',
  crianca: 'Por criança',
  convidado_total: 'Por convidado total',
  hora: 'Por hora de evento',
  fixo: 'Valor fixo / Quantidade',
};

/**
 * Limite padrão de desconto comercial sem alçada gerencial (`proposals:approve`): 5,00% (500 bps).
 */
export const PROPOSAL_STANDARD_DISCOUNT_LIMIT_BPS = 500;

export const DEFAULT_PROPOSAL_PAYMENT_TERMS =
  'Sinal de 30% na assinatura do contrato e saldo restante parcelado até 7 dias antes do evento.';

export const DEFAULT_PROPOSAL_INCLUSIONS_TEXT = `• Equipe completa de cozinha, copeiros e garçons uniformizados durante todo o evento.
• Louças, talheres, copos, rechauds, guardanapos e montagem das estações gastronômicas.
• Degustação prévia para alinhamento do cardápio após confirmação da reserva (para eventos acima de 80 convidados).
• Validade desta proposta sujeita à disponibilidade da data na agenda do ZiNC Buffet até o vencimento informado.`;

export interface ProposalLineCalcInput {
  billingBasis: ProposalBillingBasis | string;
  quantity: number;
  unitPriceCents: number;
  unitCostCents?: number;
}

export function resolveProposalLineQuantity(
  billingBasis: ProposalBillingBasis | string,
  explicitQuantity: number,
  adultsCount: number,
  childrenCount: number,
  durationHours: number,
): number {
  const safeAdults = Math.max(0, Math.round(adultsCount));
  const safeChildren = Math.max(0, Math.round(childrenCount));
  const safeDuration = Math.max(0, Number(durationHours) || 0);
  const safeExplicit = Math.max(0, Number(explicitQuantity) || 0);

  if (billingBasis === 'adulto') return safeAdults;
  if (billingBasis === 'crianca') return safeChildren;
  if (billingBasis === 'convidado_total') return safeAdults + safeChildren;
  if (billingBasis === 'hora') return safeExplicit > 0 ? safeExplicit : safeDuration || 1;
  return safeExplicit > 0 ? safeExplicit : 1;
}

export function calculateProposalLineAmounts(
  input: ProposalLineCalcInput,
  adultsCount: number,
  childrenCount: number,
  durationHours: number,
): {
  effectiveQuantity: number;
  totalCents: number;
  estimatedCostTotalCents: number;
} {
  const effectiveQuantity = resolveProposalLineQuantity(
    input.billingBasis,
    input.quantity,
    adultsCount,
    childrenCount,
    durationHours,
  );
  const safePrice = Math.max(0, Math.round(input.unitPriceCents));
  const safeCost = Math.max(0, Math.round(input.unitCostCents ?? 0));

  return {
    effectiveQuantity,
    totalCents: Math.round(safePrice * effectiveQuantity),
    estimatedCostTotalCents: Math.round(safeCost * effectiveQuantity),
  };
}

export interface ProposalTotalsInput {
  items: Array<{
    totalCents: number;
    estimatedCostTotalCents?: number;
  }>;
  discountPercentBps?: number;
  discountCents?: number;
}

export function calculateProposalTotals(input: ProposalTotalsInput): {
  subtotalCents: number;
  percentDiscountCents: number;
  fixedDiscountCents: number;
  totalDiscountCents: number;
  finalAmountCents: number;
  effectiveDiscountBps: number;
  requiresDiscountApproval: boolean;
  estimatedCostCents: number;
  estimatedMarginCents: number;
  estimatedMarginPercentBps: number;
} {
  const subtotalCents = input.items.reduce(
    (sum, item) => sum + Math.max(0, Math.round(item.totalCents)),
    0,
  );
  const estimatedCostCents = input.items.reduce(
    (sum, item) => sum + Math.max(0, Math.round(item.estimatedCostTotalCents ?? 0)),
    0,
  );

  const safePercentBps = Math.min(10000, Math.max(0, Math.round(input.discountPercentBps ?? 0)));
  const percentDiscountCents = Math.round((subtotalCents * safePercentBps) / 10000);
  const fixedDiscountCents = Math.max(0, Math.round(input.discountCents ?? 0));
  const totalDiscountCents = Math.min(subtotalCents, percentDiscountCents + fixedDiscountCents);
  const finalAmountCents = Math.max(0, subtotalCents - totalDiscountCents);

  const effectiveDiscountBps =
    subtotalCents > 0 ? Math.round((totalDiscountCents * 10000) / subtotalCents) : 0;
  const requiresDiscountApproval = effectiveDiscountBps > PROPOSAL_STANDARD_DISCOUNT_LIMIT_BPS;

  const estimatedMarginCents = finalAmountCents - estimatedCostCents;
  const estimatedMarginPercentBps =
    finalAmountCents > 0 ? Math.round((estimatedMarginCents * 10000) / finalAmountCents) : 0;

  return {
    subtotalCents,
    percentDiscountCents,
    fixedDiscountCents,
    totalDiscountCents,
    finalAmountCents,
    effectiveDiscountBps,
    requiresDiscountApproval,
    estimatedCostCents,
    estimatedMarginCents,
    estimatedMarginPercentBps,
  };
}

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;
const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

export const proposalItemPayloadSchema = z.object({
  itemType: z.enum(PROPOSAL_ITEM_TYPES).default('item_personalizado'),
  billingBasis: z.enum(PROPOSAL_BILLING_BASES).default('fixo'),
  referenceId: z.string().trim().nullable().optional().default(null),
  code: z.string().trim().max(40).optional().default(''),
  name: z.string().trim().min(2, 'Informe a descrição do item da proposta.').max(180),
  description: z.string().trim().max(500).optional().default(''),
  quantity: z.number().min(0).max(100000).default(1),
  unitPriceCents: z.number().int().min(0).max(999_999_999),
  unitCostCents: z.number().int().min(0).max(999_999_999).default(0),
});

export const proposalPayloadSchema = z.object({
  title: z.string().trim().min(3, 'Informe o título da proposta comercial.').max(180),
  status: z.enum(['rascunho', 'enviada', 'em_negociacao', 'aprovada']).optional(),
  clientId: z.string().trim().min(1, 'Selecione o cliente contratante.'),
  buffetEventId: z.string().trim().nullable().optional().default(null),
  packageId: z.string().trim().nullable().optional().default(null),
  venueId: z.string().trim().nullable().optional().default(null),
  consultantId: z.string().trim().nullable().optional().default(null),
  eventType: z.enum(EVENT_TYPES).default('Aniversário Infantil'),
  eventDate: z
    .string()
    .trim()
    .refine((v) => v === '' || isoDateRegex.test(v), 'Data pretendida do evento inválida.')
    .optional()
    .default(''),
  startTime: z
    .string()
    .trim()
    .refine((v) => v === '' || timeRegex.test(v), 'Horário inicial inválido.')
    .optional()
    .default('19:00'),
  endTime: z
    .string()
    .trim()
    .refine((v) => v === '' || timeRegex.test(v), 'Horário final inválido.')
    .optional()
    .default('23:30'),
  durationHours: z.number().min(0.5).max(72).default(4.5),
  venueMode: z.enum(EVENT_VENUE_MODES).default('salao_proprio'),
  venueName: z.string().trim().max(160).optional().default('Salão Principal ZiNC Buffet'),
  adultsCount: z.number().int().min(0).max(10000).default(80),
  childrenCount: z.number().int().min(0).max(10000).default(20),
  issueDate: z.string().trim().regex(isoDateRegex, 'Data de emissão inválida.'),
  validUntilDate: z.string().trim().regex(isoDateRegex, 'Data de validade inválida.'),
  discountPercentBps: z.number().int().min(0).max(10000).default(0),
  discountCents: z.number().int().min(0).max(999_999_999).default(0),
  paymentTerms: z.string().trim().max(1000).optional().default(DEFAULT_PROPOSAL_PAYMENT_TERMS),
  inclusionsText: z.string().trim().max(15000).optional().default(DEFAULT_PROPOSAL_INCLUSIONS_TEXT),
  notes: z.string().trim().max(3000).optional().default(''),
  internalNotes: z.string().trim().max(3000).optional().default(''),
  changeSummary: z.string().trim().max(240).optional().default(''),
  items: z.array(proposalItemPayloadSchema).min(1, 'Inclua ao menos 1 item no orçamento.'),
});

export const proposalStatusActionSchema = z.object({
  status: z.enum(['enviada', 'em_negociacao', 'aprovada', 'recusada', 'expirada']),
  reason: z.string().trim().max(500).optional().default(''),
});

export const proposalConvertSchema = z.object({
  templateId: z.string().trim().nullable().optional().default(null),
  contractTitle: z.string().trim().min(3, 'Informe o título do contrato gerado.').max(180),
  contractStatus: z.enum(['rascunho', 'aguardando_assinatura']).default('aguardando_assinatura'),
  createAgendaEvent: z.boolean().default(true),
  eventDate: z.string().trim().regex(isoDateRegex, 'Informe a data definitiva da festa.'),
  startTime: z.string().trim().regex(timeRegex, 'Horário inicial inválido.').default('19:00'),
  endTime: z.string().trim().regex(timeRegex, 'Horário final inválido.').default('23:30'),
  venueId: z.string().trim().nullable().optional().default(null),
  venueMode: z.enum(EVENT_VENUE_MODES).default('salao_proprio'),
  venueName: z.string().trim().max(160).optional().default('Salão Principal ZiNC Buffet'),
  paymentTerms: z.string().trim().max(1000).optional().default(''),
  notes: z.string().trim().max(2500).optional().default(''),
});

export type ProposalItemPayload = z.infer<typeof proposalItemPayloadSchema>;
export type ProposalPayload = z.infer<typeof proposalPayloadSchema>;
export type ProposalStatusActionPayload = z.infer<typeof proposalStatusActionSchema>;
export type ProposalConvertPayload = z.infer<typeof proposalConvertSchema>;
