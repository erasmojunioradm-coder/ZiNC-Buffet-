import { z } from 'zod';
import { formatDateBR } from './date.js';
import { formatBRL } from './money.js';

export const CONTRACT_STATUSES = [
  'rascunho',
  'aguardando_assinatura',
  'assinado',
  'distratado',
] as const;
export type ContractStatus = (typeof CONTRACT_STATUSES)[number];

export const CONTRACT_STATUS_LABELS: Record<ContractStatus, string> = {
  rascunho: 'Rascunho',
  aguardando_assinatura: 'Aguardando Assinatura',
  assinado: 'Assinado / Vigente',
  distratado: 'Distratado',
};

export const CONTRACT_SIGNATURE_MODES = [
  'assinatura_eletronica_interna',
  'assinatura_presencial',
] as const;
export type ContractSignatureMode = (typeof CONTRACT_SIGNATURE_MODES)[number];

export const CONTRACT_SIGNATURE_MODE_LABELS: Record<ContractSignatureMode, string> = {
  assinatura_eletronica_interna: 'Assinatura Eletrônica no Sistema',
  assinatura_presencial: 'Assinatura Física / Presencial',
};

export const CONTRACT_ADDENDUM_TYPES = [
  'acrescimo_convidados',
  'reducao_convidados',
  'servico_extra',
  'alteracao_data_local',
  'desconto_ou_ajuste',
  'outro',
] as const;
export type ContractAddendumType = (typeof CONTRACT_ADDENDUM_TYPES)[number];

export const CONTRACT_ADDENDUM_TYPE_LABELS: Record<ContractAddendumType, string> = {
  acrescimo_convidados: 'Acréscimo de Convidados',
  reducao_convidados: 'Redução de Convidados',
  servico_extra: 'Inclusão de Serviço Extra / Cardápio',
  alteracao_data_local: 'Alteração de Data, Horário ou Salão',
  desconto_ou_ajuste: 'Ajuste Comercial / Desconto',
  outro: 'Outras Cláusulas',
};

export const CONTRACT_ADDENDUM_STATUSES = ['rascunho', 'aprovado', 'cancelado'] as const;
export type ContractAddendumStatus = (typeof CONTRACT_ADDENDUM_STATUSES)[number];

export const CONTRACT_ADDENDUM_STATUS_LABELS: Record<ContractAddendumStatus, string> = {
  rascunho: 'Em Aprovação',
  aprovado: 'Aprovado no Contrato',
  cancelado: 'Cancelado',
};

export const CONTRACT_TEMPLATE_PLACEHOLDERS = [
  '{{CONTRATO_CODIGO}}',
  '{{DATA_EMISSAO}}',
  '{{EMPRESA_NOME}}',
  '{{EMPRESA_CNPJ}}',
  '{{EMPRESA_ENDERECO}}',
  '{{CLIENTE_NOME}}',
  '{{CLIENTE_DOC}}',
  '{{CLIENTE_CONTATO}}',
  '{{CLIENTE_ENDERECO}}',
  '{{EVENTO_TITULO}}',
  '{{EVENTO_TIPO}}',
  '{{EVENTO_DATA}}',
  '{{EVENTO_HORARIO}}',
  '{{EVENTO_LOCAL}}',
  '{{PACOTE_CARDAPIO}}',
  '{{CONVIDADOS_TOTAL}}',
  '{{CONVIDADOS_ADULTOS}}',
  '{{CONVIDADOS_CRIANCAS}}',
  '{{VALOR_TOTAL}}',
  '{{CONDICOES_PAGAMENTO}}',
] as const;

export interface ContractTemplateSeed {
  code: string;
  name: string;
  eventProfile: string;
  description: string;
  isDefault: boolean;
  bodyText: string;
}

export const DEFAULT_CONTRACT_TEMPLATES: ContractTemplateSeed[] = [
  {
    code: 'MOD-PADRAO',
    name: 'Contrato Padrão de Buffet (Festas e Aniversários)',
    eventProfile: 'Aniversário / Confraternização',
    description:
      'Modelo completo com cláusulas de objeto, cardápio, número mínimo de convidados, horários de montagem, pagamento e política de adiamento/cancelamento.',
    isDefault: true,
    bodyText: `CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE BUFFET Nº {{CONTRATO_CODIGO}}

CONTRATADA: {{EMPRESA_NOME}}, pessoa jurídica de direito privado inscrita no CNPJ nº {{EMPRESA_CNPJ}}, com sede em {{EMPRESA_ENDERECO}}.

CONTRATANTE: {{CLIENTE_NOME}}, inscrito(a) no CPF/CNPJ nº {{CLIENTE_DOC}}, contato {{CLIENTE_CONTATO}}, residente/sediado(a) em {{CLIENTE_ENDERECO}}.

CLÁUSULA 1ª — DO OBJETO E DADOS DA FESTA
A CONTRATADA compromete-se a prestar os serviços de gastronomia e atendimento de buffet para o evento "{{EVENTO_TITULO}}" ({{EVENTO_TIPO}}), a realizar-se no dia {{EVENTO_DATA}}, das {{EVENTO_HORARIO}}, no local {{EVENTO_LOCAL}}.

CLÁUSULA 2ª — DO PÚBLICO E CARDÁPIO CONTRATADO
O atendimento compreenderá o pacote "{{PACOTE_CARDAPIO}}" para {{CONVIDADOS_TOTAL}} convidados ({{CONVIDADOS_ADULTOS}} adultos e {{CONVIDADOS_CRIANCAS}} crianças).
Parágrafo único: A confirmação final da quantidade de convidados e eventuais restrições alimentares deverá ocorrer até 7 (sete) dias antes da data do evento, mediante termo aditivo caso haja acréscimo.

CLÁUSULA 3ª — DO PREÇO E CONDIÇÕES DE PAGAMENTO
Pela prestação integral dos serviços descritos neste instrumento, a CONTRATANTE pagará à CONTRATADA o valor total de {{VALOR_TOTAL}}, nas seguintes condições: {{CONDICOES_PAGAMENTO}}.

CLÁUSULA 4ª — MONTAGEM, HORÁRIOS E EQUIPE
A equipe do {{EMPRESA_NOME}} terá acesso ao local com antecedência mínima para montagem e organização das estações gastronômicas. Eventuais horas adicionais de serviço além do horário previsto estarão sujeitas à disponibilidade operacional e cobrança proporcional via aditivo.

CLÁUSULA 5ª — ADIAMENTO, FORÇA MAIOR E CANCELAMENTO
Em caso de necessidade de remarcação, a solicitação deve ser formalizada com antecedência mínima de 30 (trinta) dias, sujeita à disponibilidade na agenda do {{EMPRESA_NOME}}. Desistências unilaterais observarão a retenção proporcional aos custos operacionais e insumos já reservados.

CLÁUSULA 6ª — DO FORO
As partes elegem o foro da comarca da sede da CONTRATADA para dirimir quaisquer dúvidas oriundas deste contrato.

Emitido em {{DATA_EMISSAO}}.`,
  },
  {
    code: 'MOD-CASAMENTO',
    name: 'Contrato Completo de Casamento / 15 Anos',
    eventProfile: 'Casamento / 15 Anos / Formatura',
    description:
      'Cláusulas específicas de degustação prévia, cronograma do Dia D, cerimonial, alergênicos e corte de bebidas/bolo.',
    isDefault: false,
    bodyText: `CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE BUFFET PARA EVENTO SOCIAL Nº {{CONTRATO_CODIGO}}

CONTRATADA: {{EMPRESA_NOME}} (CNPJ {{EMPRESA_CNPJ}}), situada em {{EMPRESA_ENDERECO}}.
CONTRATANTE: {{CLIENTE_NOME}} (CPF/CNPJ {{CLIENTE_DOC}}), contato {{CLIENTE_CONTATO}}, endereço {{CLIENTE_ENDERECO}}.

1. OBJETO E DATA DA CELEBRAÇÃO
Prestação de serviços completos de gastronomia, louças, copos, rechauds e equipe de salão e cozinha para "{{EVENTO_TITULO}}" ({{EVENTO_TIPO}}), em {{EVENTO_DATA}}, horário {{EVENTO_HORARIO}}, em {{EVENTO_LOCAL}}.

2. CARDÁPIO, DEGUSTAÇÃO E RESTRIÇÕES ALIMENTARES
Serviço conforme pacote "{{PACOTE_CARDAPIO}}" dimensionado para {{CONVIDADOS_TOTAL}} convidados ({{CONVIDADOS_ADULTOS}} adultos e {{CONVIDADOS_CRIANCAS}} crianças). A degustação prévia de alinhamento e a lista nominal de convidados com restrições alimentares deverão ser validadas até 15 (quinze) dias antes do evento.

3. INVESTIMENTO E PAGAMENTO
Valor global ajustado: {{VALOR_TOTAL}}.
Forma de pagamento: {{CONDICOES_PAGAMENTO}}.

4. CRONOGRAMA DO DIA D E EQUIPE DE APOIO
Os horários de coquetel, jantar/almoço, sobremesas e encerramento seguirão o roteiro oficial aprovado pelas partes e pela equipe de cerimonial.

5. ADITIVOS E ALTERAÇÕES
Qualquer inclusão de convidados extras, ilhas gastronômicas ou serviços adicionais será formalizada por Aditivo Contratual registrado neste sistema.

Data de emissão: {{DATA_EMISSAO}}.`,
  },
  {
    code: 'MOD-CORP',
    name: 'Contrato Corporativo / Eventos Empresariais',
    eventProfile: 'Corporativo / Coffee Break / Confraternização',
    description:
      'Direcionado a pessoas jurídicas, com previsão de faturamento, emissão de NF e logística in-company.',
    isDefault: false,
    bodyText: `CONTRATO DE FORNECIMENTO DE BUFFET CORPORATIVO Nº {{CONTRATO_CODIGO}}

CONTRATADA: {{EMPRESA_NOME}} — CNPJ {{EMPRESA_CNPJ}} — {{EMPRESA_ENDERECO}}.
CONTRATANTE: {{CLIENTE_NOME}} — CNPJ/CPF {{CLIENTE_DOC}} — Contato: {{CLIENTE_CONTATO}} — {{CLIENTE_ENDERECO}}.

1. ESCOPO DO SERVIÇO CORPORATIVO
Fornecimento de alimentação, bebidas não alcoólicas/serviços e brigada operacional para "{{EVENTO_TITULO}}" ({{EVENTO_TIPO}}) em {{EVENTO_DATA}}, das {{EVENTO_HORARIO}}, no endereço {{EVENTO_LOCAL}}.

2. QUANTITATIVO E PACOTE
Pacote selecionado: {{PACOTE_CARDAPIO}}. Público estimado: {{CONVIDADOS_TOTAL}} participantes ({{CONVIDADOS_ADULTOS}} adultos, {{CONVIDADOS_CRIANCAS}} crianças).

3. VALOR E FATURAMENTO
Valor total contratado: {{VALOR_TOTAL}}. Condições de faturamento/pagamento: {{CONDICOES_PAGAMENTO}}.

4. ACESSO, CARGA E DESCARGA
A CONTRATANTE assegurará autorização de acesso para veículo e equipe da CONTRATADA para montagem e desmontagem nos horários acordados.

Emitido em {{DATA_EMISSAO}}.`,
  },
];

export interface ContractTemplateVars {
  contractCode?: string;
  contractDate?: string;
  companyName?: string;
  companyCnpj?: string;
  companyAddress?: string;
  clientName?: string;
  clientDocument?: string;
  clientContact?: string;
  clientAddress?: string;
  eventTitle?: string;
  eventType?: string;
  eventDate?: string;
  startTime?: string;
  endTime?: string;
  venueName?: string;
  packageName?: string;
  guestCount?: number;
  adultsCount?: number;
  childrenCount?: number;
  finalAmountCents?: number;
  paymentTerms?: string;
}

export function renderContractTemplate(
  templateText: string,
  vars: ContractTemplateVars,
): string {
  const horario =
    vars.startTime && vars.endTime
      ? `${vars.startTime} às ${vars.endTime}`
      : vars.startTime || 'A definir';
  const replacements: Record<string, string> = {
    '{{CONTRATO_CODIGO}}': vars.contractCode?.trim() || 'CONT-NOVO',
    '{{DATA_EMISSAO}}': vars.contractDate ? formatDateBR(vars.contractDate) : 'Data atual',
    '{{EMPRESA_NOME}}': vars.companyName?.trim() || 'ZiNC Buffet',
    '{{EMPRESA_CNPJ}}': vars.companyCnpj?.trim() || 'Não informado',
    '{{EMPRESA_ENDERECO}}': vars.companyAddress?.trim() || 'Sede ZiNC Buffet',
    '{{CLIENTE_NOME}}': vars.clientName?.trim() || 'Cliente contratante',
    '{{CLIENTE_DOC}}': vars.clientDocument?.trim() || 'Não informado',
    '{{CLIENTE_CONTATO}}': vars.clientContact?.trim() || 'Não informado',
    '{{CLIENTE_ENDERECO}}': vars.clientAddress?.trim() || 'Não informado',
    '{{EVENTO_TITULO}}': vars.eventTitle?.trim() || 'Evento ZiNC Buffet',
    '{{EVENTO_TIPO}}': vars.eventType?.trim() || 'Festa / Evento',
    '{{EVENTO_DATA}}': vars.eventDate ? formatDateBR(vars.eventDate) : 'A definir',
    '{{EVENTO_HORARIO}}': horario,
    '{{EVENTO_LOCAL}}': vars.venueName?.trim() || 'Salão Principal ZiNC Buffet',
    '{{PACOTE_CARDAPIO}}': vars.packageName?.trim() || 'Cardápio personalizado ZiNC Buffet',
    '{{CONVIDADOS_TOTAL}}': String(vars.guestCount ?? 0),
    '{{CONVIDADOS_ADULTOS}}': String(vars.adultsCount ?? 0),
    '{{CONVIDADOS_CRIANCAS}}': String(vars.childrenCount ?? 0),
    '{{VALOR_TOTAL}}': formatBRL(vars.finalAmountCents ?? 0),
    '{{CONDICOES_PAGAMENTO}}': vars.paymentTerms?.trim() || 'Conforme combinado entre as partes',
  };

  let output = templateText;
  for (const [token, value] of Object.entries(replacements)) {
    output = output.split(token).join(value);
  }
  return output;
}

export interface AddendumFinancialInput {
  status: string;
  amountDeltaCents: number;
  guestDelta: number;
}

export function calculateContractFinancialSummary(
  baseAmountCents: number,
  discountCents: number,
  addendums: AddendumFinancialInput[],
): {
  baseAmountCents: number;
  discountCents: number;
  addendumsTotalCents: number;
  finalAmountCents: number;
  approvedGuestDelta: number;
} {
  const safeBase = Math.max(0, Math.round(baseAmountCents));
  const safeDiscount = Math.max(0, Math.round(discountCents));

  let addendumsTotalCents = 0;
  let approvedGuestDelta = 0;

  for (const add of addendums) {
    if (add.status === 'aprovado') {
      addendumsTotalCents += Math.round(add.amountDeltaCents);
      approvedGuestDelta += Math.round(add.guestDelta);
    }
  }

  const finalAmountCents = Math.max(0, safeBase - safeDiscount + addendumsTotalCents);
  return {
    baseAmountCents: safeBase,
    discountCents: safeDiscount,
    addendumsTotalCents,
    finalAmountCents,
    approvedGuestDelta,
  };
}

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;
const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

export const contractTemplatePayloadSchema = z.object({
  code: z.string().trim().max(40).optional().default(''),
  name: z.string().trim().min(3, 'Informe o nome do modelo de contrato.').max(160),
  eventProfile: z.string().trim().max(120).optional().default('Geral'),
  description: z.string().trim().max(500).optional().default(''),
  bodyText: z.string().trim().min(20, 'Informe o texto padrão das cláusulas do modelo.').max(60000),
  isDefault: z.boolean().default(false),
  active: z.boolean().default(true),
});

export const contractPayloadSchema = z.object({
  title: z.string().trim().min(3, 'Informe o título do contrato.').max(180),
  status: z.enum(['rascunho', 'aguardando_assinatura']).optional(),
  clientId: z.string().trim().min(1, 'Selecione o cliente contratante.'),
  buffetEventId: z.string().trim().nullable().optional().default(null),
  templateId: z.string().trim().nullable().optional().default(null),
  consultantId: z.string().trim().nullable().optional().default(null),
  contractDate: z
    .string()
    .trim()
    .regex(isoDateRegex, 'Data de emissão inválida (AAAA-MM-DD).'),
  eventDate: z
    .string()
    .trim()
    .refine((v) => v === '' || isoDateRegex.test(v), 'Data do evento inválida.')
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
  venueName: z.string().trim().max(160).optional().default('Salão Principal ZiNC Buffet'),
  adultsCount: z.number().int().min(0).max(10000).default(80),
  childrenCount: z.number().int().min(0).max(10000).default(20),
  baseAmountCents: z.number().int().min(0).max(999_999_999).default(0),
  discountCents: z.number().int().min(0).max(999_999_999).default(0),
  paymentTerms: z.string().trim().max(500).optional().default(''),
  bodyText: z.string().trim().min(20, 'Informe o texto/cláusulas da minuta do contrato.').max(80000),
  notes: z.string().trim().max(2500).optional().default(''),
  internalNotes: z.string().trim().max(2500).optional().default(''),
  changeSummary: z.string().trim().max(240).optional().default(''),
});

export const contractSignSchema = z.object({
  signerName: z.string().trim().min(3, 'Informe o nome completo de quem está assinando.').max(160),
  signerDocument: z.string().trim().max(24).optional().default(''),
  signerEmail: z
    .string()
    .trim()
    .email('E-mail do signatário inválido.')
    .or(z.literal(''))
    .optional()
    .default(''),
  signatureMode: z.enum(CONTRACT_SIGNATURE_MODES).default('assinatura_eletronica_interna'),
  signatureDataUrl: z
    .string()
    .trim()
    .max(500_000)
    .refine((v) => v === '' || v.startsWith('data:image/png;base64,'), {
      message: 'Assinatura desenhada deve estar no formato PNG válido.',
    })
    .optional()
    .default(''),
  notes: z.string().trim().max(1000).optional().default(''),
});

export const contractAddendumPayloadSchema = z.object({
  addendumType: z.enum(CONTRACT_ADDENDUM_TYPES).default('acrescimo_convidados'),
  title: z.string().trim().min(3, 'Informe o título do aditivo contratual.').max(160),
  description: z.string().trim().max(2000).optional().default(''),
  guestDelta: z.number().int().min(-5000).max(5000).default(0),
  amountDeltaCents: z.number().int().min(-999_999_999).max(999_999_999).default(0),
  effectiveDate: z.string().trim().regex(isoDateRegex, 'Data de vigência inválida.'),
  bodyText: z.string().trim().max(30000).optional().default(''),
  approveImmediately: z.boolean().default(false),
});

export const contractCancelSchema = z.object({
  reason: z.string().trim().min(3, 'Informe o motivo do distrato ou cancelamento.').max(500),
});

export type ContractTemplatePayload = z.infer<typeof contractTemplatePayloadSchema>;
export type ContractPayload = z.infer<typeof contractPayloadSchema>;
export type ContractSignPayload = z.infer<typeof contractSignSchema>;
export type ContractAddendumPayload = z.infer<typeof contractAddendumPayloadSchema>;
export type ContractCancelPayload = z.infer<typeof contractCancelSchema>;
