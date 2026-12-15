import { z } from 'zod';
import { dateIsoRegex } from './events.js';

export const PRODUCTION_ORDER_STATUSES = [
  'planejada',
  'em_preparo',
  'pronta_dia_d',
  'concluida',
  'cancelada',
] as const;

export type ProductionOrderStatus = (typeof PRODUCTION_ORDER_STATUSES)[number];

export const PRODUCTION_ORDER_STATUS_LABELS: Record<ProductionOrderStatus, string> = {
  planejada: 'Planejada',
  em_preparo: 'Em preparo',
  pronta_dia_d: 'Pronta para o Dia D',
  concluida: 'Concluída',
  cancelada: 'Cancelada',
};

export const PRODUCTION_DISH_STATUSES = [
  'pendente',
  'pre_preparo',
  'pronto',
  'servido',
] as const;

export type ProductionDishStatus = (typeof PRODUCTION_DISH_STATUSES)[number];

export const PRODUCTION_DISH_STATUS_LABELS: Record<ProductionDishStatus, string> = {
  pendente: 'Pendente',
  pre_preparo: 'Em pré-preparo',
  pronto: 'Pronto',
  servido: 'Servido no evento',
};

export const PRODUCTION_TASK_PHASES = [
  'D-7',
  'D-3',
  'D-1',
  'Dia D',
  'Pos-Evento',
] as const;

export type ProductionTaskPhase = (typeof PRODUCTION_TASK_PHASES)[number];

export const PRODUCTION_TASK_PHASE_LABELS: Record<ProductionTaskPhase, string> = {
  'D-7': 'D-7 · Planejamento, compras e reserva de estoque',
  'D-3': 'D-3 · Pré-preparo, marinadas e bases congeladas',
  'D-1': 'D-1 · Mise en place, geladeira e bebidas',
  'Dia D': 'Dia D · Finalização quente, montagem e serviço',
  'Pos-Evento': 'Pós-Evento · Devolução de sobras e higienização',
};

export const PRODUCTION_TASK_PHASE_DAYS_BEFORE: Record<ProductionTaskPhase, number> = {
  'D-7': 7,
  'D-3': 3,
  'D-1': 1,
  'Dia D': 0,
  'Pos-Evento': -1,
};

export const PRODUCTION_STATIONS = [
  'cozinha_quente',
  'garde_manger',
  'confeitaria_bolos',
  'churrasco',
  'copa_bebidas',
  'salao_montagem',
] as const;

export type ProductionStation = (typeof PRODUCTION_STATIONS)[number];

export const PRODUCTION_STATION_LABELS: Record<ProductionStation, string> = {
  cozinha_quente: 'Cozinha Quente',
  garde_manger: 'Garde Manger / Frios e Entradas',
  confeitaria_bolos: 'Confeitaria e Bolos',
  churrasco: 'Churrasqueira / Estação Gourmet',
  copa_bebidas: 'Copa e Bebidas',
  salao_montagem: 'Montagem / Salão e Dia D',
};

export function inferStationFromMenuCategory(category: string): ProductionStation {
  switch (category) {
    case 'bolos':
    case 'doces':
    case 'sobremesas':
      return 'confeitaria_bolos';
    case 'entradas':
    case 'formato_coquetel':
    case 'formato_brunch':
      return 'garde_manger';
    case 'estacao_gourmet_churrasco':
      return 'churrasco';
    case 'bebidas_nao_alcoolicas':
    case 'bebidas_alcoolicas':
      return 'copa_bebidas';
    default:
      return 'cozinha_quente';
  }
}

export interface DefaultKitchenTaskTemplate {
  phase: ProductionTaskPhase;
  station: ProductionStation;
  title: string;
  scheduledTime: string;
  responsibleName: string;
  notes: string;
}

export const DEFAULT_KITCHEN_PRODUCTION_TASKS: DefaultKitchenTaskTemplate[] = [
  {
    phase: 'D-7',
    station: 'cozinha_quente',
    title: 'Confirmar contagem final de adultos, crianças e restrições alimentares do evento',
    scheduledTime: '09:00',
    responsibleName: 'Chef / Coordenação',
    notes: 'Revisar alergias, opções sem glúten/lactose e cardápio infantil.',
  },
  {
    phase: 'D-7',
    station: 'copa_bebidas',
    title: 'Gerar requisição e reservar lotes FEFO no estoque (ou sinalizar compras)',
    scheduledTime: '14:00',
    responsibleName: 'Estoquista / Cozinha',
    notes: 'Garantir disponibilidade sem conflito com outros eventos do fim de semana.',
  },
  {
    phase: 'D-3',
    station: 'cozinha_quente',
    title: 'Executar bases, molhos, caldos e porcionamento de proteínas congeladas',
    scheduledTime: '08:30',
    responsibleName: 'Cozinha Quente',
    notes: 'Etiquetar recipientes com lote, data de validade e nome do evento.',
  },
  {
    phase: 'D-3',
    station: 'confeitaria_bolos',
    title: 'Assar massas de bolo, preparar recheios e finalizar doces que suportam refrigeração',
    scheduledTime: '10:00',
    responsibleName: 'Confeitaria',
    notes: 'Conferir tema/cores da festa e peso final do bolo.',
  },
  {
    phase: 'D-1',
    station: 'garde_manger',
    title: 'Realizar higienização de hortifrúti, mise en place de saladas, frios e canapés',
    scheduledTime: '09:00',
    responsibleName: 'Garde Manger',
    notes: 'Manter em câmara fria devidamente tampado e identificado.',
  },
  {
    phase: 'D-1',
    station: 'copa_bebidas',
    title: 'Separar bebidas, gelar lotes necessários e confirmar estoque de gelo filtrado',
    scheduledTime: '15:00',
    responsibleName: 'Copa / Estoque',
    notes: 'Validar garrafas por faixa etária e bebidas não alcoólicas.',
  },
  {
    phase: 'D-1',
    station: 'salao_montagem',
    title: 'Conferir réchauds, travessas, pegadores, descartáveis e caixa térmico para transporte',
    scheduledTime: '16:30',
    responsibleName: 'Líder de Salão',
    notes: 'Separar kit de apoio para pratos especiais (restrições alimentares).',
  },
  {
    phase: 'Dia D',
    station: 'cozinha_quente',
    title: 'Finalização térmica, controle de temperatura dos alimentos (> 60°C) e reposição',
    scheduledTime: '17:00',
    responsibleName: 'Chef de Cozinha',
    notes: 'Liberar primeiro serviço 15 min antes da abertura do buffet.',
  },
  {
    phase: 'Dia D',
    station: 'confeitaria_bolos',
    title: 'Montar mesa do bolo/doces e acionar serviço de corte no horário do cronograma',
    scheduledTime: '20:30',
    responsibleName: 'Confeitaria / Salão',
    notes: 'Separar pratinhos e guardanapos extras para o parabéns.',
  },
  {
    phase: 'Pos-Evento',
    station: 'copa_bebidas',
    title: 'Registrar sobras aproveitáveis, devolução de bebidas lacradas e perdas pós-evento',
    scheduledTime: '10:00',
    responsibleName: 'Chef / Estoquista',
    notes: 'Atualizar retorno na requisição de estoque e conferir utensílios.',
  },
];

function round3(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 1000) / 1000;
}

export interface RecipeBatchScalingInput {
  adultsCount: number;
  childrenCount: number;
  adultAvgConsumption: number;
  childAvgConsumption: number;
  servingsMultiplier: number;
  yieldPortions: number;
}

export interface RecipeBatchScalingResult {
  equivalentPortions: number;
  scaleFactor: number;
  plannedPortions: number;
}

export function calculateRecipeBatchScaling(
  input: RecipeBatchScalingInput,
): RecipeBatchScalingResult {
  const adults = Math.max(0, Number(input.adultsCount) || 0);
  const children = Math.max(0, Number(input.childrenCount) || 0);
  const adultCons = Math.max(0, Number(input.adultAvgConsumption) || 0);
  const childCons = Math.max(0, Number(input.childAvgConsumption) || 0);
  const mult = Math.max(0.01, Number(input.servingsMultiplier) || 1);
  const yieldPortions = Math.max(0.01, Number(input.yieldPortions) || 1);

  const equivalentPortions = round3((adults * adultCons + children * childCons) * mult);
  const scaleFactor = round3(equivalentPortions / yieldPortions);

  return {
    equivalentPortions,
    scaleFactor,
    plannedPortions: equivalentPortions,
  };
}

export interface IngredientStockBalanceInput {
  grossRequiredQty: number;
  conversionFactor: number;
  onHandQty: number;
  freeAvailableQty: number;
}

export interface IngredientStockBalanceResult {
  grossRequiredQty: number;
  onHandQty: number;
  freeAvailableQty: number;
  shortageQty: number;
  purchaseUnitsToBuy: number;
  stockStatus: 'disponivel' | 'parcial' | 'em_falta';
}

export function calculateIngredientStockBalance(
  input: IngredientStockBalanceInput,
): IngredientStockBalanceResult {
  const required = Math.max(0, round3(input.grossRequiredQty));
  const onHand = Math.max(0, round3(input.onHandQty));
  const free = Math.max(0, round3(input.freeAvailableQty));
  const shortage = Math.max(0, round3(required - free));
  const factor = Math.max(0.0001, Number(input.conversionFactor) || 1);
  const purchaseUnitsToBuy =
    shortage > 0 ? Math.ceil((shortage / factor) * 100) / 100 : 0;

  let stockStatus: 'disponivel' | 'parcial' | 'em_falta' = 'disponivel';
  if (shortage > 0.0001) {
    stockStatus = free > 0.0001 ? 'parcial' : 'em_falta';
  }

  return {
    grossRequiredQty: required,
    onHandQty: onHand,
    freeAvailableQty: free,
    shortageQty: shortage,
    purchaseUnitsToBuy,
    stockStatus,
  };
}

export interface ProductionProgressSummary {
  totalTasks: number;
  completedTasks: number;
  progressPercent: number;
  pendingCount: number;
  byPhase: Record<ProductionTaskPhase, { total: number; completed: number }>;
}

export function summarizeProductionProgress(
  tasks: Array<{ phase: string; completed: boolean }>,
): ProductionProgressSummary {
  const byPhase: Record<ProductionTaskPhase, { total: number; completed: number }> = {
    'D-7': { total: 0, completed: 0 },
    'D-3': { total: 0, completed: 0 },
    'D-1': { total: 0, completed: 0 },
    'Dia D': { total: 0, completed: 0 },
    'Pos-Evento': { total: 0, completed: 0 },
  };

  let completedTasks = 0;
  for (const t of tasks) {
    if (t.completed) completedTasks += 1;
    const phase = (
      PRODUCTION_TASK_PHASES.includes(t.phase as ProductionTaskPhase) ? t.phase : 'Dia D'
    ) as ProductionTaskPhase;
    byPhase[phase].total += 1;
    if (t.completed) byPhase[phase].completed += 1;
  }

  const totalTasks = tasks.length;
  const progressPercent = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  return {
    totalTasks,
    completedTasks,
    progressPercent,
    pendingCount: Math.max(0, totalTasks - completedTasks),
    byPhase,
  };
}

export const productionOrderCreateSchema = z.object({
  buffetEventId: z.string().min(1, 'Selecione o evento da agenda.'),
  contractId: z.string().optional().nullable(),
  packageId: z.string().optional().nullable(),
  title: z.string().trim().max(180).optional().default(''),
  adultsCount: z.number().int().min(0).max(5000).optional(),
  childrenCount: z.number().int().min(0).max(5000).optional(),
  responsibleName: z.string().trim().max(120).optional().default(''),
  dietarySummary: z.string().trim().max(2000).optional().default(''),
  kitchenNotes: z.string().trim().max(3000).optional().default(''),
  customRecipeIds: z.array(z.string().min(1)).optional().default([]),
  reserveStockImmediately: z.boolean().optional().default(false),
});

export type ProductionOrderCreatePayload = z.infer<typeof productionOrderCreateSchema>;

export const productionOrderUpdateSchema = z.object({
  title: z.string().trim().min(2, 'Informe o título da ficha operacional.').max(180),
  packageId: z.string().optional().nullable(),
  adultsCount: z.number().int().min(0).max(5000),
  childrenCount: z.number().int().min(0).max(5000),
  responsibleName: z.string().trim().max(120).optional().default(''),
  dietarySummary: z.string().trim().max(2000).optional().default(''),
  kitchenNotes: z.string().trim().max(3000).optional().default(''),
  recalculateFromMenu: z.boolean().optional().default(false),
});

export type ProductionOrderUpdatePayload = z.infer<typeof productionOrderUpdateSchema>;

export const productionOrderStatusSchema = z.object({
  status: z.enum(PRODUCTION_ORDER_STATUSES),
  notes: z.string().trim().max(500).optional().default(''),
});

export type ProductionOrderStatusPayload = z.infer<typeof productionOrderStatusSchema>;

export const productionDishProgressSchema = z.object({
  status: z.enum(PRODUCTION_DISH_STATUSES),
  preparedPortions: z.number().min(0).max(100000).optional(),
  notes: z.string().trim().max(500).optional(),
});

export type ProductionDishProgressPayload = z.infer<typeof productionDishProgressSchema>;

export const productionTaskCreateSchema = z.object({
  phase: z.enum(PRODUCTION_TASK_PHASES),
  station: z.enum(PRODUCTION_STATIONS).default('cozinha_quente'),
  title: z.string().trim().min(2, 'Descreva a tarefa da cozinha.').max(220),
  dueDate: z
    .string()
    .trim()
    .refine((v) => !v || dateIsoRegex.test(v), 'Data inválida.')
    .optional()
    .default(''),
  scheduledTime: z.string().trim().max(10).optional().default(''),
  responsibleName: z.string().trim().max(120).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
});

export type ProductionTaskCreatePayload = z.infer<typeof productionTaskCreateSchema>;

export const productionTaskToggleSchema = z.object({
  completed: z.boolean(),
  notes: z.string().trim().max(500).optional(),
});

export type ProductionTaskTogglePayload = z.infer<typeof productionTaskToggleSchema>;
