import { z } from 'zod';

export const EVENT_TYPES = [
  'Aniversário Infantil',
  'Aniversário Adulto',
  '15 Anos',
  'Casamento',
  'Evento Corporativo',
  'Formatura',
  'Confraternização',
  'Bodas / Noivado',
  'Batizado / Chá',
  'Outro',
] as const;

export type BuffetEventType = (typeof EVENT_TYPES)[number];

export const EVENT_STATUSES = [
  'pre_reserva',
  'confirmado',
  'em_execucao',
  'realizado',
  'adiado',
  'cancelado',
] as const;

export type BuffetEventStatus = (typeof EVENT_STATUSES)[number];

export const EVENT_STATUS_LABELS: Record<BuffetEventStatus, string> = {
  pre_reserva: 'Pré-reserva',
  confirmado: 'Confirmado',
  em_execucao: 'Em execução (Dia D)',
  realizado: 'Realizado',
  adiado: 'Adiado',
  cancelado: 'Cancelado',
};

export const EVENT_VENUE_MODES = [
  'salao_proprio',
  'salao_parceiro',
  'externo_cliente',
  'corporativo_in_company',
] as const;

export type EventVenueMode = (typeof EVENT_VENUE_MODES)[number];

export const EVENT_VENUE_MODE_LABELS: Record<EventVenueMode, string> = {
  salao_proprio: 'Salão próprio ZiNC Buffet',
  salao_parceiro: 'Salão parceiro / Espaço conveniado',
  externo_cliente: 'Evento externo / Residência / Chácara',
  corporativo_in_company: 'Espaço corporativo do cliente',
};

export const EVENT_GUEST_AGE_GROUPS = ['adulto', 'crianca'] as const;
export type EventGuestAgeGroup = (typeof EVENT_GUEST_AGE_GROUPS)[number];

export const EVENT_GUEST_RSVP_STATUSES = ['pendente', 'confirmado', 'ausente'] as const;
export type EventGuestRsvpStatus = (typeof EVENT_GUEST_RSVP_STATUSES)[number];

export const EVENT_GUEST_RSVP_LABELS: Record<EventGuestRsvpStatus, string> = {
  pendente: 'Aguardando confirmação',
  confirmado: 'Confirmado',
  ausente: 'Ausente / Não vai',
};

export const EVENT_CHECKLIST_PHASES = [
  'D-30',
  'D-15',
  'D-7',
  'D-2',
  'D-1',
  'Dia D',
  'D+1',
] as const;

export type EventChecklistPhase = (typeof EVENT_CHECKLIST_PHASES)[number];

export interface DefaultEventChecklistTemplateItem {
  phase: EventChecklistPhase;
  title: string;
  responsibleName: string;
  daysBefore: number;
}

export const DEFAULT_EVENT_CHECKLIST_TEMPLATE: DefaultEventChecklistTemplateItem[] = [
  {
    phase: 'D-30',
    title: 'Confirmar layout do salão, cardápio e serviços extras com o cliente',
    responsibleName: 'Consultor / Atendimento',
    daysBefore: 30,
  },
  {
    phase: 'D-15',
    title: 'Solicitar prévia da lista de convidados e restrições alimentares',
    responsibleName: 'Atendimento',
    daysBefore: 15,
  },
  {
    phase: 'D-7',
    title: 'Fechar número final de adultos e crianças e gerar requisição de estoque',
    responsibleName: 'Produção / Estoque',
    daysBefore: 7,
  },
  {
    phase: 'D-2',
    title: 'Confirmar escala da equipe de salão, cozinha e motorista',
    responsibleName: 'Coordenação Operacional',
    daysBefore: 2,
  },
  {
    phase: 'D-1',
    title: 'Separar insumos secos, bebidas, descartáveis e utensílios para o evento',
    responsibleName: 'Cozinha / Estoque',
    daysBefore: 1,
  },
  {
    phase: 'Dia D',
    title: 'Conferir montagem do salão, reposição e entrega de sobras pós-festa',
    responsibleName: 'Gerente de Salão',
    daysBefore: 0,
  },
];

export interface DefaultEventTimelineTemplateItem {
  time: string;
  title: string;
  responsibleName: string;
  durationMinutes: number;
  notes: string;
}

export const DEFAULT_EVENT_TIMELINE_TEMPLATE: DefaultEventTimelineTemplateItem[] = [
  {
    time: '16:00',
    title: 'Abertura do salão, montagem de mesas e mise en place da cozinha',
    responsibleName: 'Equipe de Produção',
    durationMinutes: 120,
    notes: 'Conferir gelo, bebidas geladas e utensílios.',
  },
  {
    time: '18:30',
    title: 'Briefing rápido da equipe e checagem final do buffet',
    responsibleName: 'Gerente de Salão',
    durationMinutes: 30,
    notes: 'Revisar restrições alimentares de convidados.',
  },
  {
    time: '19:00',
    title: 'Recepção dos convidados e início do serviço de entradas/bebidas',
    responsibleName: 'Salão / Garçons',
    durationMinutes: 60,
    notes: '',
  },
  {
    time: '20:30',
    title: 'Serviço principal do buffet',
    responsibleName: 'Cozinha / Salão',
    durationMinutes: 90,
    notes: '',
  },
  {
    time: '22:00',
    title: 'Parabéns / Corte do bolo e mesa de doces',
    responsibleName: 'Cerimonial / Salão',
    durationMinutes: 45,
    notes: '',
  },
  {
    time: '23:00',
    title: 'Encerramento, devolução de sobras autorizadas e desmontagem',
    responsibleName: 'Gerente de Salão',
    durationMinutes: 60,
    notes: '',
  },
];

export const dateIsoRegex = /^\d{4}-\d{2}-\d{2}$/;
export const timeHhmmRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Converte HH:mm em minutos desde 00:00.
 */
export function minutesFromTimeString(hhmm: string): number {
  const match = /^(\d{2}):(\d{2})$/.exec((hhmm ?? '').trim());
  if (!match) return 0;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return Math.max(0, Math.min(23 * 60 + 59, hours * 60 + minutes));
}

/**
 * Soma/subtrai dias de uma data YYYY-MM-DD em UTC seguro.
 */
export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  if (!dateIsoRegex.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d! + deltaDays));
  return dt.toISOString().slice(0, 10);
}

/**
 * Normaliza nome do salão/espaço para comparação determinística de conflito.
 */
export function normalizeVenueNameKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Verifica se duas janelas horárias [start, end] se sobrepõem considerando um intervalo de preparação/limpeza.
 * Suporta eventos que terminam após a meia-noite (ex.: 20:00 -> 02:00).
 */
export function doTimeWindowsOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string,
  bufferMinutes = 60,
): boolean {
  const aStart = minutesFromTimeString(startA);
  let aEnd = minutesFromTimeString(endA);
  if (aEnd <= aStart) aEnd += 24 * 60;

  const bStart = minutesFromTimeString(startB);
  let bEnd = minutesFromTimeString(endB);
  if (bEnd <= bStart) bEnd += 24 * 60;

  const safeBuffer = Math.max(0, Number(bufferMinutes) || 0);
  const aEndWithBuffer = aEnd + safeBuffer;
  const bEndWithBuffer = bEnd + safeBuffer;

  return aStart < bEndWithBuffer && bStart < aEndWithBuffer;
}

export interface ConflictCheckCandidate {
  id?: string | null;
  eventDate: string;
  startTime: string;
  endTime: string;
  venueId?: string | null;
  venueMode: EventVenueMode;
  venueName: string;
  status: BuffetEventStatus;
}

export interface ConflictCheckExistingEvent {
  id: string;
  code: string;
  title: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  venueId?: string | null;
  venueMode: string;
  venueName: string;
  status: string;
  turnaroundMinutes?: number;
}

export interface EventConflictItem {
  otherEventId: string;
  otherEventCode: string;
  otherEventTitle: string;
  otherStartTime: string;
  otherEndTime: string;
  otherVenueName: string;
  otherStatus: string;
  kind: 'espaco_horario' | 'simultaneo';
  severity: 'blocking' | 'warning';
  message: string;
}

/**
 * Analisa conflitos reais de espaço/horário e eventos simultâneos na mesma data.
 * Eventos cancelados ou adiados nunca bloqueiam datas.
 */
export function detectEventConflicts(
  candidate: ConflictCheckCandidate,
  existingEvents: ConflictCheckExistingEvent[],
  defaultTurnaroundMinutes = 60,
): {
  hasBlockingConflict: boolean;
  hasWarnings: boolean;
  conflicts: EventConflictItem[];
} {
  if (
    !dateIsoRegex.test(candidate.eventDate) ||
    candidate.status === 'cancelado' ||
    candidate.status === 'adiado'
  ) {
    return { hasBlockingConflict: false, hasWarnings: false, conflicts: [] };
  }

  const candidateVenueKey = normalizeVenueNameKey(candidate.venueName);
  const conflicts: EventConflictItem[] = [];

  for (const other of existingEvents) {
    if (candidate.id && other.id === candidate.id) continue;
    if (other.eventDate !== candidate.eventDate) continue;
    if (other.status === 'cancelado' || other.status === 'adiado') continue;

    const sameVenueById = Boolean(candidate.venueId && other.venueId && candidate.venueId === other.venueId);
    const otherVenueKey = normalizeVenueNameKey(other.venueName);
    const sameVenueByName = Boolean(
      candidateVenueKey && otherVenueKey && candidateVenueKey === otherVenueKey,
    );
    const bothUnnamedOwnSpace =
      !candidate.venueId &&
      !other.venueId &&
      candidate.venueMode === 'salao_proprio' &&
      other.venueMode === 'salao_proprio' &&
      (!candidateVenueKey || !otherVenueKey || candidateVenueKey === otherVenueKey);

    const sameSpace = sameVenueById || sameVenueByName || bothUnnamedOwnSpace;
    const buffer = Math.max(0, other.turnaroundMinutes ?? defaultTurnaroundMinutes);
    const overlapsTime = doTimeWindowsOverlap(
      candidate.startTime,
      candidate.endTime,
      other.startTime,
      other.endTime,
      buffer,
    );

    if (sameSpace && overlapsTime) {
      conflicts.push({
        otherEventId: other.id,
        otherEventCode: other.code,
        otherEventTitle: other.title,
        otherStartTime: other.startTime,
        otherEndTime: other.endTime,
        otherVenueName: other.venueName || 'Salão ZiNC Buffet',
        otherStatus: other.status,
        kind: 'espaco_horario',
        severity: 'blocking',
        message: `Conflito de espaço e horário com "${other.title}" (${other.code}) das ${other.startTime} às ${other.endTime} (+${buffer} min de intervalo).`,
      });
    } else {
      conflicts.push({
        otherEventId: other.id,
        otherEventCode: other.code,
        otherEventTitle: other.title,
        otherStartTime: other.startTime,
        otherEndTime: other.endTime,
        otherVenueName: other.venueName || 'Outro local',
        otherStatus: other.status,
        kind: 'simultaneo',
        severity: 'warning',
        message: `Evento simultâneo na mesma data: "${other.title}" (${other.code}, ${other.startTime}–${other.endTime}). Conferir equipe e cozinha.`,
      });
    }
  }

  return {
    hasBlockingConflict: conflicts.some((c) => c.severity === 'blocking'),
    hasWarnings: conflicts.some((c) => c.severity === 'warning'),
    conflicts,
  };
}

export function isPreReservationExpired(
  status: string,
  expiresAt: string,
  referenceDate: string,
): boolean {
  if (status !== 'pre_reserva') return false;
  if (!dateIsoRegex.test(expiresAt) || !dateIsoRegex.test(referenceDate)) return false;
  return expiresAt < referenceDate;
}

export function mapBuffetStatusToClientEventStatus(
  status: BuffetEventStatus,
): 'orcamento' | 'agendado' | 'realizado' | 'cancelado' {
  if (status === 'pre_reserva') return 'orcamento';
  if (status === 'confirmado' || status === 'em_execucao' || status === 'adiado') return 'agendado';
  if (status === 'realizado') return 'realizado';
  return 'cancelado';
}

// ---------------------------------------------------------------------------
// Esquemas Zod
// ---------------------------------------------------------------------------
export const eventVenuePayloadSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome do salão ou espaço.').max(120),
  isOwnSpace: z.boolean().default(true),
  capacityGuests: z.coerce.number().int().min(10, 'Capacidade mínima de 10 convidados.').max(5000),
  turnaroundMinutes: z.coerce.number().int().min(0).max(480).default(60),
  defaultFeeCents: z.coerce.number().int().min(0).default(0),
  address: z.string().trim().max(240).default(''),
  notes: z.string().trim().max(1000).default(''),
  active: z.boolean().default(true),
});

export type EventVenuePayload = z.infer<typeof eventVenuePayloadSchema>;

export const buffetEventPayloadSchema = z.object({
  title: z.string().trim().min(2, 'Informe o título da festa ou evento.').max(140),
  eventType: z.string().trim().min(2, 'Selecione o tipo de evento.').max(80),
  status: z.enum(EVENT_STATUSES).default('confirmado'),
  clientId: z.string().trim().min(1, 'Selecione o cliente contratante.'),
  consultantId: z.string().trim().nullable().optional(),
  packageId: z.string().trim().nullable().optional(),
  venueId: z.string().trim().nullable().optional(),
  venueMode: z.enum(EVENT_VENUE_MODES).default('salao_proprio'),
  venueName: z.string().trim().max(140).default('Salão Principal ZiNC Buffet'),
  venueAddress: z.string().trim().max(240).default(''),
  eventDate: z.string().trim().regex(dateIsoRegex, 'Data do evento deve estar no formato AAAA-MM-DD.'),
  startTime: z.string().trim().regex(timeHhmmRegex, 'Horário inicial inválido (use HH:MM).').default('19:00'),
  endTime: z.string().trim().regex(timeHhmmRegex, 'Horário final inválido (use HH:MM).').default('23:30'),
  setupMinutes: z.coerce.number().int().min(0).max(480).default(120),
  preReservationExpiresAt: z.string().trim().default(''),
  adultsCount: z.coerce.number().int().min(0).max(5000).default(80),
  childrenCount: z.coerce.number().int().min(0).max(5000).default(20),
  staffPlannedCount: z.coerce.number().int().min(0).max(500).default(6),
  honoreeName: z.string().trim().max(120).default(''),
  themeOrColors: z.string().trim().max(140).default(''),
  contractedAmountCents: z.coerce.number().int().min(0).default(0),
  menuNotes: z.string().trim().max(1500).default(''),
  logisticsNotes: z.string().trim().max(1500).default(''),
  internalNotes: z.string().trim().max(1500).default(''),
  allowConflictOverride: z.boolean().default(false),
});

export type BuffetEventPayload = z.infer<typeof buffetEventPayloadSchema>;

export const eventConflictCheckSchema = z.object({
  id: z.string().trim().nullable().optional(),
  eventDate: z.string().trim().regex(dateIsoRegex, 'Informe uma data válida.'),
  startTime: z.string().trim().regex(timeHhmmRegex, 'Horário inicial inválido.').default('19:00'),
  endTime: z.string().trim().regex(timeHhmmRegex, 'Horário final inválido.').default('23:30'),
  venueId: z.string().trim().nullable().optional(),
  venueMode: z.enum(EVENT_VENUE_MODES).default('salao_proprio'),
  venueName: z.string().trim().max(140).default(''),
  status: z.enum(EVENT_STATUSES).default('confirmado'),
});

export type EventConflictCheckPayload = z.infer<typeof eventConflictCheckSchema>;

export const eventStatusChangeSchema = z.object({
  status: z.enum(EVENT_STATUSES),
  newEventDate: z.string().trim().optional(),
  newStartTime: z.string().trim().optional(),
  newEndTime: z.string().trim().optional(),
  reason: z.string().trim().max(500).default(''),
  allowConflictOverride: z.boolean().default(false),
});

export type EventStatusChangePayload = z.infer<typeof eventStatusChangeSchema>;

export const eventChecklistItemPayloadSchema = z.object({
  phase: z.enum(EVENT_CHECKLIST_PHASES).default('D-7'),
  title: z.string().trim().min(2, 'Informe a descrição da tarefa.').max(220),
  dueDate: z.string().trim().default(''),
  responsibleName: z.string().trim().max(100).default(''),
});

export type EventChecklistItemPayload = z.infer<typeof eventChecklistItemPayloadSchema>;

export const eventChecklistToggleSchema = z.object({
  completed: z.boolean(),
});

export const eventTimelineItemPayloadSchema = z.object({
  time: z.string().trim().regex(timeHhmmRegex, 'Horário inválido (use HH:MM).'),
  title: z.string().trim().min(2, 'Informe o título do momento/etapa.').max(200),
  responsibleName: z.string().trim().max(100).default(''),
  durationMinutes: z.coerce.number().int().min(5).max(720).default(30),
  notes: z.string().trim().max(500).default(''),
});

export type EventTimelineItemPayload = z.infer<typeof eventTimelineItemPayloadSchema>;

export const eventGuestPayloadSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome do convidado.').max(140),
  ageGroup: z.enum(EVENT_GUEST_AGE_GROUPS).default('adulto'),
  tableLabel: z.string().trim().max(60).default(''),
  rsvpStatus: z.enum(EVENT_GUEST_RSVP_STATUSES).default('confirmado'),
  dietaryNotes: z.string().trim().max(240).default(''),
  checkedIn: z.boolean().default(false),
  notes: z.string().trim().max(300).default(''),
});

export type EventGuestPayload = z.infer<typeof eventGuestPayloadSchema>;
