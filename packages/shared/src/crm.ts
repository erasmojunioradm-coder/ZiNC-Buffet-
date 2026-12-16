import { z } from 'zod';
import { onlyDigits } from './document.js';
import { EVENT_VENUE_MODES } from './events.js';

export const CRM_STAGES = [
  'novo_contato',
  'qualificado',
  'degustacao_agendada',
  'proposta_enviada',
  'negociacao',
  'fechado_ganho',
  'perdido',
] as const;
export type CrmStage = (typeof CRM_STAGES)[number];

export const CRM_STAGE_LABELS: Record<CrmStage, string> = {
  novo_contato: 'Novo contato',
  qualificado: 'Qualificado / Orçando',
  degustacao_agendada: 'Degustação agendada',
  proposta_enviada: 'Proposta enviada',
  negociacao: 'Em negociação',
  fechado_ganho: 'Fechado / Ganho',
  perdido: 'Perdido',
};

export const CRM_ACTIVE_STAGES: CrmStage[] = [
  'novo_contato',
  'qualificado',
  'degustacao_agendada',
  'proposta_enviada',
  'negociacao',
];

export const CRM_STAGE_PROBABILITY_BPS: Record<CrmStage, number> = {
  novo_contato: 1500,
  qualificado: 3000,
  degustacao_agendada: 5000,
  proposta_enviada: 6500,
  negociacao: 8000,
  fechado_ganho: 10000,
  perdido: 0,
};

export const CRM_TEMPERATURES = ['quente', 'morno', 'frio'] as const;
export type CrmTemperature = (typeof CRM_TEMPERATURES)[number];

export const CRM_TEMPERATURE_LABELS: Record<CrmTemperature, string> = {
  quente: 'Quente',
  morno: 'Morno',
  frio: 'Frio',
};

export const CRM_TASTING_STATUSES = [
  'nenhuma',
  'agendada',
  'realizada',
  'remarcada',
  'cancelada',
] as const;
export type CrmTastingStatus = (typeof CRM_TASTING_STATUSES)[number];

export const CRM_TASTING_STATUS_LABELS: Record<CrmTastingStatus, string> = {
  nenhuma: 'Sem degustação',
  agendada: 'Agendada',
  realizada: 'Realizada',
  remarcada: 'Remarcada',
  cancelada: 'Cancelada',
};

export const CRM_INTERACTION_TYPES = [
  'whatsapp',
  'ligacao',
  'visita',
  'degustacao',
  'email',
  'proposta',
  'anotacao',
] as const;
export type CrmInteractionType = (typeof CRM_INTERACTION_TYPES)[number];

export const CRM_INTERACTION_TYPE_LABELS: Record<CrmInteractionType, string> = {
  whatsapp: 'WhatsApp',
  ligacao: 'Ligação',
  visita: 'Visita ao espaço',
  degustacao: 'Degustação',
  email: 'E-mail',
  proposta: 'Envio de proposta',
  anotacao: 'Anotação interna',
};

export const CRM_ORIGINS = [
  'WhatsApp',
  'Instagram',
  'Indicação',
  'Google',
  'Site',
  'Indicação de Parceiro',
  'Feira / Evento',
  'Outro',
] as const;

export const CRM_LOSS_REASONS = [
  'Preço / Orçamento',
  'Data indisponível',
  'Fechou com concorrente',
  'Adiou o evento',
  'Sem retorno do cliente',
  'Outro',
] as const;

export function calculateLeadProbabilityBps(
  stage: CrmStage,
  temperature: CrmTemperature,
): number {
  const base = CRM_STAGE_PROBABILITY_BPS[stage] ?? 0;
  if (stage === 'fechado_ganho' || stage === 'perdido') return base;
  if (temperature === 'quente') return Math.min(9500, base + 1000);
  if (temperature === 'frio') return Math.max(500, base - 1000);
  return base;
}

export function buildWhatsAppFollowUpLink(phoneOrWhatsapp: string, message: string): string {
  const digits = onlyDigits(phoneOrWhatsapp);
  if (!digits) return '';
  const normalized = digits.length <= 11 && !digits.startsWith('55') ? `55${digits}` : digits;
  const text = encodeURIComponent(message.trim());
  return `https://wa.me/${normalized}${text ? `?text=${text}` : ''}`;
}

export interface CrmLeadSummaryInput {
  stage: CrmStage;
  temperature: CrmTemperature;
  estimatedBudgetCents: number;
  nextFollowUpDate: string;
  tastingStatus: CrmTastingStatus;
  tastingDate: string;
}

export interface CrmFunnelStageSummary {
  stage: CrmStage;
  label: string;
  count: number;
  totalBudgetCents: number;
}

export interface CrmFunnelSummary {
  totalCount: number;
  activeCount: number;
  wonCount: number;
  lostCount: number;
  closedDecisionsCount: number;
  conversionRateBps: number;
  activePipelineCents: number;
  weightedForecastCents: number;
  wonValueCents: number;
  scheduledTastingsCount: number;
  overdueFollowUpsCount: number;
  byStage: CrmFunnelStageSummary[];
}

export function summarizeCrmFunnel(
  leads: CrmLeadSummaryInput[],
  referenceDate: string,
): CrmFunnelSummary {
  const stageMap = new Map<CrmStage, CrmFunnelStageSummary>();
  for (const stage of CRM_STAGES) {
    stageMap.set(stage, {
      stage,
      label: CRM_STAGE_LABELS[stage],
      count: 0,
      totalBudgetCents: 0,
    });
  }

  let activeCount = 0;
  let wonCount = 0;
  let lostCount = 0;
  let activePipelineCents = 0;
  let weightedForecastCents = 0;
  let wonValueCents = 0;
  let scheduledTastingsCount = 0;
  let overdueFollowUpsCount = 0;

  for (const lead of leads) {
    const budget = Math.max(0, Math.round(lead.estimatedBudgetCents || 0));
    const bucket = stageMap.get(lead.stage);
    if (bucket) {
      bucket.count += 1;
      bucket.totalBudgetCents += budget;
    }

    if (lead.stage === 'fechado_ganho') {
      wonCount += 1;
      wonValueCents += budget;
    } else if (lead.stage === 'perdido') {
      lostCount += 1;
    } else {
      activeCount += 1;
      activePipelineCents += budget;
      const probBps = calculateLeadProbabilityBps(lead.stage, lead.temperature);
      weightedForecastCents += Math.round((budget * probBps) / 10000);

      if (lead.nextFollowUpDate && referenceDate && lead.nextFollowUpDate < referenceDate) {
        overdueFollowUpsCount += 1;
      }
    }

    if (
      (lead.tastingStatus === 'agendada' || lead.tastingStatus === 'remarcada') &&
      lead.stage !== 'perdido'
    ) {
      scheduledTastingsCount += 1;
    }
  }

  const closedDecisionsCount = wonCount + lostCount;
  const conversionRateBps =
    closedDecisionsCount > 0 ? Math.round((wonCount * 10000) / closedDecisionsCount) : 0;

  return {
    totalCount: leads.length,
    activeCount,
    wonCount,
    lostCount,
    closedDecisionsCount,
    conversionRateBps,
    activePipelineCents,
    weightedForecastCents,
    wonValueCents,
    scheduledTastingsCount,
    overdueFollowUpsCount,
    byStage: CRM_STAGES.map((stage) => stageMap.get(stage)!),
  };
}

const optionalDateSchema = z
  .string()
  .trim()
  .optional()
  .default('')
  .refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), {
    message: 'Data inválida. Use AAAA-MM-DD.',
  });

const optionalTimeSchema = z
  .string()
  .trim()
  .optional()
  .default('')
  .refine((v) => v === '' || /^\d{2}:\d{2}$/.test(v), {
    message: 'Horário inválido. Use HH:MM.',
  });

export const crmLeadPayloadSchema = z.object({
  title: z.string().trim().min(2, 'Informe o título do atendimento ou evento desejado.').max(180),
  contactName: z.string().trim().min(2, 'Informe o nome do contato principal.').max(140),
  phone: z.string().trim().max(30).optional().default(''),
  whatsapp: z.string().trim().max(30).optional().default(''),
  email: z
    .string()
    .trim()
    .email('E-mail do contato inválido.')
    .toLowerCase()
    .or(z.literal(''))
    .optional()
    .default(''),
  origin: z.string().trim().max(60).optional().default('WhatsApp'),
  eventType: z.string().trim().max(80).optional().default('Aniversário Infantil'),
  preferredDate: optionalDateSchema,
  preferredStartTime: optionalTimeSchema.default('19:00'),
  preferredEndTime: optionalTimeSchema.default('23:30'),
  adultsCount: z.number().int().min(0).max(5000).default(80),
  childrenCount: z.number().int().min(0).max(5000).default(20),
  estimatedBudgetCents: z.number().int().min(0).max(999_999_999).default(0),
  temperature: z.enum(CRM_TEMPERATURES).default('morno'),
  stage: z.enum(CRM_STAGES).default('novo_contato'),
  venueMode: z.enum(EVENT_VENUE_MODES).default('salao_proprio'),
  venueId: z.string().trim().nullable().optional().default(null),
  venueName: z.string().trim().max(160).optional().default(''),
  packageId: z.string().trim().nullable().optional().default(null),
  consultantId: z.string().trim().nullable().optional().default(null),
  clientId: z.string().trim().nullable().optional().default(null),
  nextFollowUpDate: optionalDateSchema,
  nextFollowUpNote: z.string().trim().max(300).optional().default(''),
  tastingDate: optionalDateSchema,
  tastingTime: optionalTimeSchema,
  tastingLocation: z.string().trim().max(160).optional().default(''),
  tastingStatus: z.enum(CRM_TASTING_STATUSES).default('nenhuma'),
  tastingMenuNotes: z.string().trim().max(600).optional().default(''),
  tastingGuestsCount: z.number().int().min(1).max(30).default(2),
  lossReason: z.string().trim().max(160).optional().default(''),
  notes: z.string().trim().max(2500).optional().default(''),
  internalNotes: z.string().trim().max(2000).optional().default(''),
});

export const crmStageMoveSchema = z.object({
  stage: z.enum(CRM_STAGES),
  lossReason: z.string().trim().max(160).optional(),
  nextFollowUpDate: optionalDateSchema.optional(),
  nextFollowUpNote: z.string().trim().max(300).optional(),
  note: z.string().trim().max(400).optional().default(''),
});

export const crmInteractionCreateSchema = z.object({
  interactionType: z.enum(CRM_INTERACTION_TYPES).default('whatsapp'),
  subject: z.string().trim().min(2, 'Informe o assunto do contato.').max(140),
  summary: z.string().trim().min(2, 'Descreva o resumo do atendimento.').max(1500),
  occurredDate: optionalDateSchema,
  occurredTime: optionalTimeSchema,
  nextFollowUpDate: optionalDateSchema.optional(),
  nextFollowUpNote: z.string().trim().max(300).optional(),
});

export const crmTastingScheduleSchema = z.object({
  tastingDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data da degustação (AAAA-MM-DD).'),
  tastingTime: z.string().trim().regex(/^\d{2}:\d{2}$/, 'Informe o horário da degustação (HH:MM).'),
  tastingLocation: z.string().trim().max(160).optional().default('Salão Principal ZiNC Buffet'),
  tastingGuestsCount: z.number().int().min(1).max(30).default(2),
  tastingMenuNotes: z.string().trim().max(600).optional().default(''),
  tastingStatus: z.enum(CRM_TASTING_STATUSES).default('agendada'),
});

export const crmConvertLeadSchema = z.object({
  mode: z.enum(['client_only', 'client_and_proposal', 'client_and_event']).default('client_and_proposal'),
  createAgendaEvent: z.boolean().default(false),
  eventDate: optionalDateSchema,
  startTime: optionalTimeSchema.default('19:00'),
  endTime: optionalTimeSchema.default('23:30'),
  eventStatus: z.enum(['pre_reserva', 'confirmado']).default('pre_reserva'),
  proposalTitle: z.string().trim().max(180).optional().default(''),
  validUntilDate: optionalDateSchema,
});

export type CrmLeadPayload = z.infer<typeof crmLeadPayloadSchema>;
export type CrmStageMovePayload = z.infer<typeof crmStageMoveSchema>;
export type CrmInteractionCreatePayload = z.infer<typeof crmInteractionCreateSchema>;
export type CrmTastingSchedulePayload = z.infer<typeof crmTastingScheduleSchema>;
export type CrmConvertLeadPayload = z.infer<typeof crmConvertLeadSchema>;
