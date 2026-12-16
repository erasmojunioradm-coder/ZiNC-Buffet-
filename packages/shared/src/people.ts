import { z } from 'zod';
import { isValidCNPJ, isValidCPF, onlyDigits } from './document.js';

export const CLIENT_TYPES = ['PF', 'PJ'] as const;
export type ClientPersonType = (typeof CLIENT_TYPES)[number];

export const CLIENT_STATUSES = [
  'ativo',
  'bloqueado_inadimplencia',
  'restrito',
] as const;
export type ClientStatus = (typeof CLIENT_STATUSES)[number];

export const CLIENT_STATUS_LABELS: Record<ClientStatus, string> = {
  ativo: 'Ativo',
  bloqueado_inadimplencia: 'Bloqueado por inadimplência',
  restrito: 'Restrito',
};

export const CLIENT_ORIGINS = [
  'Indicação',
  'Instagram',
  'Google',
  'Site',
  'WhatsApp',
  'Indicação de Parceiro',
  'Feira / Evento',
  'Outro',
] as const;

export const ADDRESS_TYPES = [
  'residencial',
  'cobranca',
  'local_evento',
  'comercial',
] as const;
export type ClientAddressType = (typeof ADDRESS_TYPES)[number];

export const ADDRESS_TYPE_LABELS: Record<ClientAddressType, string> = {
  residencial: 'Residencial',
  cobranca: 'Cobrança',
  local_evento: 'Salão / Local do evento',
  comercial: 'Comercial',
};

export const CLIENT_EVENT_RECORD_STATUSES = [
  'orcamento',
  'agendado',
  'realizado',
  'cancelado',
] as const;
export type ClientEventRecordStatus = (typeof CLIENT_EVENT_RECORD_STATUSES)[number];

export const CLIENT_EVENT_RECORD_STATUS_LABELS: Record<ClientEventRecordStatus, string> = {
  orcamento: 'Orçamento',
  agendado: 'Agendado',
  realizado: 'Realizado',
  cancelado: 'Cancelado',
};

export const SUPPLIER_CATEGORIES = [
  'Hortifrúti',
  'Açougue e Frios',
  'Bebidas',
  'Descartáveis',
  'Doces terceirizados',
  'Mercearia e Laticínios',
  'Utensílios de cozinha',
  'Parceiros',
  'Outros',
] as const;

export const STAFF_ROLES = [
  'garcom',
  'copeiro',
  'cozinheiro',
  'auxiliar_cozinha',
  'churrasqueiro',
  'bartender',
  'recepcionista',
  'recreador',
  'motorista',
  'limpeza',
  'gerente_salao',
  'outro',
] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const STAFF_ROLE_LABELS: Record<StaffRole, string> = {
  garcom: 'Garçom',
  copeiro: 'Copeiro',
  cozinheiro: 'Cozinheiro',
  auxiliar_cozinha: 'Auxiliar de cozinha',
  churrasqueiro: 'Churrasqueiro',
  bartender: 'Bartender',
  recepcionista: 'Recepcionista',
  recreador: 'Recreador',
  motorista: 'Motorista',
  limpeza: 'Limpeza',
  gerente_salao: 'Líder de salão',
  outro: 'Outra função',
};

export const EMPLOYMENT_TYPES = ['CLT', 'MEI', 'diarista_freelancer'] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

export const EMPLOYMENT_TYPE_LABELS: Record<EmploymentType, string> = {
  CLT: 'CLT',
  MEI: 'MEI',
  diarista_freelancer: 'Diarista / Freelancer',
};

export const COMMISSION_STATUSES = ['prevista', 'fechada', 'paga', 'cancelada'] as const;
export type CommissionStatus = (typeof COMMISSION_STATUSES)[number];

export const COMMISSION_STATUS_LABELS: Record<CommissionStatus, string> = {
  prevista: 'Prevista',
  fechada: 'Fechada para pagamento',
  paga: 'Paga',
  cancelada: 'Cancelada',
};

export const ATTACHMENT_CATEGORIES = [
  'documento',
  'comprovante',
  'foto',
  'layout_salao',
] as const;
export type AttachmentCategory = (typeof ATTACHMENT_CATEGORIES)[number];

export const ATTACHMENT_CATEGORY_LABELS: Record<AttachmentCategory, string> = {
  documento: 'Documento',
  comprovante: 'Comprovante',
  foto: 'Foto',
  layout_salao: 'Layout de salão',
};

export const ATTACHMENT_ENTITY_TYPES = [
  'Client',
  'Supplier',
  'Employee',
  'CommercialConsultant',
  'ConsultantCommission',
  'ClientEventRecord',
  'Event',
  'BuffetEvent',
  'Proposal',
  'Contract',
  'Payment',
  'Expense',
  'FinanceEntry',
  'FinanceInstallment',
  'FinanceSettlement',
  'BankTransfer',
  'OperationalAsset',
  'InventorySession',
  'PurchaseOrder',
  'EventStockRequisition',
  'ProductionOrder',
  'PaymentTransaction',
  'EventClosing',
  'CrmLead',
] as const;
export type AttachmentEntityType = (typeof ATTACHMENT_ENTITY_TYPES)[number];

export const ALLOWED_ATTACHMENT_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export const MAX_ATTACHMENT_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export function normalizePhoneDigits(phone: string): string {
  return onlyDigits(phone);
}

export function formatPhoneBR(input: string): string {
  const digits = onlyDigits(input);
  if (digits.length === 11) {
    return digits.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3');
  }
  if (digits.length === 10) {
    return digits.replace(/(\d{2})(\d{4})(\d{4})/, '($1) $2-$3');
  }
  return input;
}

export function formatCommissionPercent(bps: number): string {
  return `${(bps / 100).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}%`;
}

export function calculateCommissionCents(baseAmountCents: number, percentBps: number): number {
  if (!Number.isFinite(baseAmountCents) || !Number.isFinite(percentBps)) return 0;
  return Math.round((baseAmountCents * percentBps) / 10000);
}

export function validatePersonDocument(
  personType: ClientPersonType,
  rawDocument: string,
): { ok: true; digits: string } | { ok: false; message: string } {
  const digits = onlyDigits(rawDocument ?? '');
  if (!digits) {
    return { ok: true, digits: '' };
  }
  if (personType === 'PF') {
    if (!isValidCPF(digits)) {
      return { ok: false, message: 'CPF inválido para cliente Pessoa Física.' };
    }
    return { ok: true, digits };
  }
  if (!isValidCNPJ(digits)) {
    return { ok: false, message: 'CNPJ inválido para Pessoa Jurídica.' };
  }
  return { ok: true, digits };
}

const optionalDateSchema = z
  .string()
  .trim()
  .optional()
  .default('')
  .refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), {
    message: 'Data inválida. Use o formato AAAA-MM-DD.',
  });

const optionalCpfSchema = z
  .string()
  .trim()
  .optional()
  .default('')
  .refine((val) => val === '' || isValidCPF(val), { message: 'CPF inválido.' })
  .transform((val) => (val === '' ? '' : onlyDigits(val)));

export const clientPhoneSchema = z.object({
  id: z.string().trim().optional(),
  label: z.string().trim().max(40).optional().default('Principal'),
  number: z
    .string()
    .trim()
    .min(8, 'Informe um telefone válido com DDD.')
    .max(30),
  isWhatsapp: z.boolean().default(true),
  isPrimary: z.boolean().default(false),
});

export const clientAddressSchema = z.object({
  id: z.string().trim().optional(),
  type: z.enum(ADDRESS_TYPES).default('residencial'),
  label: z.string().trim().max(60).optional().default(''),
  zipCode: z
    .string()
    .trim()
    .max(12)
    .optional()
    .default('')
    .transform((v) => onlyDigits(v)),
  street: z.string().trim().max(160).optional().default(''),
  number: z.string().trim().max(30).optional().default(''),
  complement: z.string().trim().max(100).optional().default(''),
  neighborhood: z.string().trim().max(100).optional().default(''),
  city: z.string().trim().max(100).optional().default(''),
  state: z
    .string()
    .trim()
    .max(2)
    .optional()
    .default('')
    .transform((v) => v.toUpperCase()),
  isPrimary: z.boolean().default(false),
});

export const clientPayloadSchema = z
  .object({
    personType: z.enum(CLIENT_TYPES).default('PF'),
    fullName: z.string().trim().min(2, 'Informe o nome completo ou razão social.').max(160),
    tradeName: z.string().trim().max(160).optional().default(''),
    document: z.string().trim().max(24).optional().default(''),
    rgIe: z.string().trim().max(40).optional().default(''),
    birthDate: optionalDateSchema,
    email: z
      .string()
      .trim()
      .email('E-mail principal inválido.')
      .toLowerCase()
      .or(z.literal(''))
      .optional()
      .default(''),
    additionalEmails: z
      .array(z.string().trim().email('E-mail adicional inválido.').toLowerCase())
      .max(5)
      .optional()
      .default([]),
    phones: z.array(clientPhoneSchema).max(10).optional().default([]),
    addresses: z.array(clientAddressSchema).max(10).optional().default([]),
    origin: z.string().trim().max(80).optional().default('Indicação'),
    tags: z.array(z.string().trim().min(1).max(40)).max(20).optional().default([]),
    creditLimitCents: z.number().int().min(0).max(999_999_999).default(0),
    status: z.enum(CLIENT_STATUSES).default('ativo'),
    notes: z.string().trim().max(2500).optional().default(''),
  })
  .superRefine((data, ctx) => {
    const docCheck = validatePersonDocument(data.personType, data.document);
    if (!docCheck.ok) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['document'],
        message: docCheck.message,
      });
    }
  });

export const clientDuplicateCheckSchema = z.object({
  excludeClientId: z.string().trim().optional(),
  document: z.string().trim().optional().default(''),
  phones: z.array(z.string().trim()).optional().default([]),
});

export const clientEventRecordPayloadSchema = z.object({
  title: z.string().trim().min(2, 'Informe o título da festa ou evento.').max(160),
  eventType: z.string().trim().max(80).optional().default('Aniversário'),
  eventDate: optionalDateSchema,
  guestCount: z.number().int().min(0).max(50000).default(0),
  venueName: z.string().trim().max(160).optional().default(''),
  status: z.enum(CLIENT_EVENT_RECORD_STATUSES).default('orcamento'),
  proposalCode: z.string().trim().max(40).optional().default(''),
  contractCode: z.string().trim().max(40).optional().default(''),
  contractedAmountCents: z.number().int().min(0).max(999_999_999).default(0),
  paidAmountCents: z.number().int().min(0).max(999_999_999).default(0),
  notes: z.string().trim().max(1500).optional().default(''),
});

export const supplierItemSchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome do insumo ou serviço.').max(120),
  unit: z.string().trim().max(24).optional().default('un'),
  referencePriceCents: z.number().int().min(0).max(999_999_999).optional().default(0),
});

export const supplierPayloadSchema = z
  .object({
    personType: z.enum(CLIENT_TYPES).default('PJ'),
    companyName: z.string().trim().min(2, 'Informe a razão social ou nome do fornecedor.').max(160),
    tradeName: z.string().trim().max(160).optional().default(''),
    document: z.string().trim().max(24).optional().default(''),
    stateRegistration: z.string().trim().max(40).optional().default(''),
    contactName: z.string().trim().max(120).optional().default(''),
    email: z
      .string()
      .trim()
      .email('E-mail do fornecedor inválido.')
      .toLowerCase()
      .or(z.literal(''))
      .optional()
      .default(''),
    phone: z.string().trim().max(30).optional().default(''),
    whatsapp: z.string().trim().max(30).optional().default(''),
    zipCode: z
      .string()
      .trim()
      .max(12)
      .optional()
      .default('')
      .transform((v) => onlyDigits(v)),
    street: z.string().trim().max(160).optional().default(''),
    number: z.string().trim().max(30).optional().default(''),
    complement: z.string().trim().max(100).optional().default(''),
    neighborhood: z.string().trim().max(100).optional().default(''),
    city: z.string().trim().max(100).optional().default(''),
    state: z
      .string()
      .trim()
      .max(2)
      .optional()
      .default('')
      .transform((v) => v.toUpperCase()),
    categories: z.array(z.string().trim().min(1).max(60)).min(1, 'Selecione ao menos uma categoria.'),
    paymentTerms: z.string().trim().max(160).optional().default('À vista no Pix'),
    rating: z.number().int().min(1).max(5).default(5),
    suppliedItems: z.array(supplierItemSchema).max(50).optional().default([]),
    notes: z.string().trim().max(2000).optional().default(''),
    active: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    const docCheck = validatePersonDocument(data.personType, data.document);
    if (!docCheck.ok) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['document'],
        message: docCheck.message,
      });
    }
  });

export const staffAvailabilitySchema = z.object({
  weekdays: z.array(z.number().int().min(0).max(6)).default([0, 1, 2, 3, 4, 5, 6]),
  blockedDates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).default([]),
  availableDates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).default([]),
});

export const teamMemberPayloadSchema = z.object({
  fullName: z.string().trim().min(2, 'Informe o nome completo do profissional.').max(140),
  cpf: optionalCpfSchema,
  email: z
    .string()
    .trim()
    .email('E-mail do profissional inválido.')
    .toLowerCase()
    .or(z.literal(''))
    .optional()
    .default(''),
  phone: z.string().trim().max(30).optional().default(''),
  staffRole: z.enum(STAFF_ROLES).default('garcom'),
  jobTitle: z.string().trim().max(80).optional().default(''),
  employmentType: z.enum(EMPLOYMENT_TYPES).default('diarista_freelancer'),
  dailyRateCents: z.number().int().min(0).max(999_999_999).default(0),
  pixKey: z.string().trim().max(140).optional().default(''),
  availability: staffAvailabilitySchema.optional().default({
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    blockedDates: [],
    availableDates: [],
  }),
  documentsNotes: z.string().trim().max(500).optional().default(''),
  notes: z.string().trim().max(1000).optional().default(''),
  userId: z.string().trim().nullable().optional(),
  active: z.boolean().default(true),
});

export const consultantPayloadSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome do consultor comercial.').max(140),
  cpf: optionalCpfSchema,
  email: z
    .string()
    .trim()
    .email('E-mail do consultor inválido.')
    .toLowerCase()
    .or(z.literal(''))
    .optional()
    .default(''),
  phone: z.string().trim().max(30).optional().default(''),
  commissionPercentBps: z
    .number()
    .int()
    .min(0, 'Percentual inválido.')
    .max(5000, 'Percentual máximo permitido é 50,00%.')
    .default(300),
  employeeId: z.string().trim().nullable().optional().default(null),
  userId: z.string().trim().nullable().optional().default(null),
  notes: z.string().trim().max(1000).optional().default(''),
  active: z.boolean().default(true),
});

export const consultantCommissionPayloadSchema = z.object({
  consultantId: z.string().trim().min(1, 'Selecione o consultor comercial.'),
  clientId: z.string().trim().nullable().optional().default(null),
  eventTitle: z.string().trim().min(2, 'Informe a identificação do evento ou proposta.').max(160),
  eventDate: optionalDateSchema,
  proposalCode: z.string().trim().max(40).optional().default(''),
  contractCode: z.string().trim().max(40).optional().default(''),
  baseAmountCents: z.number().int().min(0).max(999_999_999),
  commissionPercentBps: z.number().int().min(0).max(5000).optional(),
  status: z.enum(COMMISSION_STATUSES).default('prevista'),
  paymentMethod: z.string().trim().max(60).optional().default(''),
  notes: z.string().trim().max(1000).optional().default(''),
});

export const attachmentUploadSchema = z.object({
  entityType: z.enum(ATTACHMENT_ENTITY_TYPES),
  entityId: z.string().trim().min(1, 'Registro vinculado obrigatório.').max(120),
  category: z.enum(ATTACHMENT_CATEGORIES).default('documento'),
  title: z.string().trim().max(120).optional().default(''),
  fileName: z.string().trim().min(1, 'Informe o nome do arquivo.').max(180),
  mimeType: z.enum(ALLOWED_ATTACHMENT_MIMES),
  dataBase64: z.string().min(4, 'Conteúdo do arquivo obrigatório.'),
});

export const importClientsBatchSchema = z.object({
  rows: z.array(z.record(z.string(), z.unknown())).min(1).max(2000),
  mapping: z.record(z.string(), z.string()),
  skipDuplicates: z.boolean().default(true),
});

export const importSuppliersBatchSchema = z.object({
  rows: z.array(z.record(z.string(), z.unknown())).min(1).max(2000),
  mapping: z.record(z.string(), z.string()),
  skipDuplicates: z.boolean().default(true),
});

export type ClientPhoneInput = z.infer<typeof clientPhoneSchema>;
export type ClientAddressInput = z.infer<typeof clientAddressSchema>;
export type ClientPayload = z.infer<typeof clientPayloadSchema>;
export type ClientEventRecordPayload = z.infer<typeof clientEventRecordPayloadSchema>;
export type SupplierPayload = z.infer<typeof supplierPayloadSchema>;
export type StaffAvailability = z.infer<typeof staffAvailabilitySchema>;
export type TeamMemberPayload = z.infer<typeof teamMemberPayloadSchema>;
export type ConsultantPayload = z.infer<typeof consultantPayloadSchema>;
export type ConsultantCommissionPayload = z.infer<typeof consultantCommissionPayloadSchema>;
export type AttachmentUploadPayload = z.infer<typeof attachmentUploadSchema>;
