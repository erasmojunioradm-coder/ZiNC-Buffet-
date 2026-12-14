import { z } from 'zod';
import { addDaysIsoDate, diffDaysIsoDate } from './finance.js';

export const STOCK_LOCATIONS = [
  'despensa_seca',
  'camara_fria',
  'freezer',
  'adega',
  'deposito_descartaveis',
  'cozinha',
  'salao',
  'veiculo',
] as const;
export type StockLocation = (typeof STOCK_LOCATIONS)[number];

export const STOCK_LOCATION_LABELS: Record<StockLocation, string> = {
  despensa_seca: 'Despensa seca',
  camara_fria: 'Câmara fria / Geladeira',
  freezer: 'Freezer',
  adega: 'Adega / Depósito de bebidas',
  deposito_descartaveis: 'Depósito de descartáveis',
  cozinha: 'Cozinha / Produção',
  salao: 'Salão / Copa',
  veiculo: 'Veículo de transporte',
};

export const STOCK_MOVEMENT_TYPES = [
  'entrada',
  'saida',
  'ajuste',
  'transferencia',
  'perda',
  'desperdicio',
  'vencimento',
  'avaria',
  'consumo_interno',
  'devolucao_fornecedor',
  'reserva',
  'liberacao_reserva',
  'retorno_sobra',
  'saldo_inicial',
] as const;
export type StockMovementType = (typeof STOCK_MOVEMENT_TYPES)[number];

export const STOCK_MOVEMENT_LABELS: Record<StockMovementType, string> = {
  entrada: 'Entrada de compra / reposição',
  saida: 'Saída para produção / evento',
  ajuste: 'Ajuste de inventário',
  transferencia: 'Transferência entre locais',
  perda: 'Perda operacional',
  desperdicio: 'Desperdício / descarte',
  vencimento: 'Baixa por vencimento',
  avaria: 'Avaria',
  consumo_interno: 'Consumo interno / degustação',
  devolucao_fornecedor: 'Devolução ao fornecedor',
  reserva: 'Reserva para evento',
  liberacao_reserva: 'Liberação de reserva',
  retorno_sobra: 'Retorno de sobra aproveitável',
  saldo_inicial: 'Saldo inicial (implantação)',
};

export const LOT_STATUSES = ['ativo', 'esgotado', 'vencido', 'descartado'] as const;
export type LotStatus = (typeof LOT_STATUSES)[number];

export const ASSET_CATEGORIES = [
  'panelas_rechauds',
  'equipamento_cozinha',
  'refrigeracao',
  'fogoes_fornos',
  'mesas_cadeiras',
  'loucas_tacas_talheres',
  'caixas_termicas',
  'transporte_servico',
  'outros',
] as const;
export type AssetCategory = (typeof ASSET_CATEGORIES)[number];

export const ASSET_CATEGORY_LABELS: Record<AssetCategory, string> = {
  panelas_rechauds: 'Panelas, travessas e rechauds',
  equipamento_cozinha: 'Equipamentos de cozinha industrial',
  refrigeracao: 'Freezers e geladeiras',
  fogoes_fornos: 'Fogões, fornos e chapas',
  mesas_cadeiras: 'Mesas, cadeiras e aparadores',
  loucas_tacas_talheres: 'Louças, taças e talheres reutilizáveis',
  caixas_termicas: 'Caixas térmicas e hot-boxes',
  transporte_servico: 'Carrinhos, bandejas e transporte',
  outros: 'Outros bens operacionais',
};

export const ASSET_CONTROL_MODES = ['individual', 'lote_quantidade'] as const;
export type AssetControlMode = (typeof ASSET_CONTROL_MODES)[number];

export const ASSET_CONDITIONS = [
  'otimo',
  'bom',
  'regular',
  'manutencao',
  'avariado',
  'baixado',
] as const;
export type AssetCondition = (typeof ASSET_CONDITIONS)[number];

export const ASSET_CONDITION_LABELS: Record<AssetCondition, string> = {
  otimo: 'Ótimo estado',
  bom: 'Bom estado',
  regular: 'Uso regular',
  manutencao: 'Em manutenção',
  avariado: 'Avariado',
  baixado: 'Baixado / inutilizado',
};

export const ASSET_MOVEMENT_TYPES = [
  'aquisicao',
  'movimentacao_local',
  'envio_manutencao',
  'retorno_manutencao',
  'avaria',
  'perda',
  'uso_evento',
  'retorno_evento',
  'conferencia',
  'ajuste_inventario',
] as const;
export type AssetMovementType = (typeof ASSET_MOVEMENT_TYPES)[number];

export const ASSET_MOVEMENT_LABELS: Record<AssetMovementType, string> = {
  aquisicao: 'Aquisição / implantação',
  movimentacao_local: 'Transferência de local',
  envio_manutencao: 'Envio para manutenção',
  retorno_manutencao: 'Retorno da manutenção',
  avaria: 'Registro de avaria',
  perda: 'Registro de perda / extravio',
  uso_evento: 'Saída para evento',
  retorno_evento: 'Retorno de evento',
  conferencia: 'Conferência física',
  ajuste_inventario: 'Ajuste de inventário',
};

export const INVENTORY_SCOPES = ['insumos', 'patrimonio'] as const;
export type InventoryScope = (typeof INVENTORY_SCOPES)[number];

export const INVENTORY_SESSION_STATUSES = ['em_andamento', 'aprovada', 'cancelada'] as const;
export type InventorySessionStatus = (typeof INVENTORY_SESSION_STATUSES)[number];

export const INVENTORY_APPROVAL_STATUSES = ['pendente', 'aprovado', 'rejeitado'] as const;
export type InventoryApprovalStatus = (typeof INVENTORY_APPROVAL_STATUSES)[number];

export const ASSET_INVENTORY_FINDINGS = [
  'encontrado',
  'nao_localizado',
  'avariado',
  'em_manutencao',
  'em_uso_evento',
] as const;
export type AssetInventoryFinding = (typeof ASSET_INVENTORY_FINDINGS)[number];

export const ASSET_INVENTORY_FINDING_LABELS: Record<AssetInventoryFinding, string> = {
  encontrado: 'Encontrado',
  nao_localizado: 'Não localizado',
  avariado: 'Avariado',
  em_manutencao: 'Em manutenção',
  em_uso_evento: 'Em uso em evento',
};

export const REQUISITION_STATUSES = [
  'aberta',
  'reservada',
  'retirada_producao',
  'retorno_concluido',
  'cancelada',
] as const;
export type RequisitionStatus = (typeof REQUISITION_STATUSES)[number];

export const REQUISITION_STATUS_LABELS: Record<RequisitionStatus, string> = {
  aberta: 'Aberta (rascunho)',
  reservada: 'Estoque reservado',
  retirada_producao: 'Retirada para produção',
  retorno_concluido: 'Retorno e sobras lançados',
  cancelada: 'Cancelada',
};

export const PURCHASE_CLASSIFICATIONS = [
  'insumo_alimenticio',
  'bebida',
  'material_consumo',
  'equipamento_patrimonio',
  'despesa_operacional',
] as const;
export type PurchaseClassification = (typeof PURCHASE_CLASSIFICATIONS)[number];

export const PURCHASE_CLASSIFICATION_LABELS: Record<PurchaseClassification, string> = {
  insumo_alimenticio: 'Insumo alimentício',
  bebida: 'Bebida',
  material_consumo: 'Material de consumo / descartável',
  equipamento_patrimonio: 'Equipamento / utensílio patrimonial',
  despesa_operacional: 'Despesa operacional',
};

export const PURCHASE_STATUSES = [
  'rascunho',
  'enviado',
  'recebido_parcial',
  'recebido_total',
  'cancelado',
] as const;
export type PurchaseStatus = (typeof PURCHASE_STATUSES)[number];

export const PURCHASE_STATUS_LABELS: Record<PurchaseStatus, string> = {
  rascunho: 'Rascunho',
  enviado: 'Pedido enviado',
  recebido_parcial: 'Recebido parcial',
  recebido_total: 'Recebido total',
  cancelado: 'Cancelado',
};

export interface FefoLotCandidate {
  id: string;
  lotNumber: string;
  expiryDate: string;
  storageLocation: string;
  remainingQtyConsumption: number;
  reservedQtyConsumption: number;
  unitCostCents: number;
  createdAt?: string | Date;
}

export interface FefoAllocationSlice {
  lotId: string;
  lotNumber: string;
  expiryDate: string;
  storageLocation: string;
  allocatedQty: number;
  unitCostCents: number;
}

export interface FefoAllocationResult {
  requestedQty: number;
  allocatedTotalQty: number;
  shortfallQty: number;
  slices: FefoAllocationSlice[];
}

/**
 * Ordena lotes pela regra FEFO (primeiro que vence, primeiro que sai).
 * Lotes com data de validade vêm antes de lotes sem validade definida, ordenados da menor para maior data.
 */
export function sortLotsByFefo<T extends Pick<FefoLotCandidate, 'expiryDate' | 'createdAt'>>(lots: T[]): T[] {
  return [...lots].sort((a, b) => {
    const aExp = a.expiryDate?.trim() || '';
    const bExp = b.expiryDate?.trim() || '';
    if (aExp && bExp) {
      if (aExp !== bExp) return aExp < bExp ? -1 : 1;
    } else if (aExp && !bExp) {
      return -1;
    } else if (!aExp && bExp) {
      return 1;
    }
    const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return aTime - bTime;
  });
}

/**
 * Aloca quantidade solicitada entre lotes disponíveis seguindo FEFO.
 * Respeita reservas existentes (`available = remaining - reserved`) quando `useAvailableOnly = true`.
 */
export function allocateLotsFefo(params: {
  lots: FefoLotCandidate[];
  quantityNeeded: number;
  useAvailableOnly?: boolean;
  preferredLotId?: string | null;
}): FefoAllocationResult {
  const needed = Math.max(0, Math.round(params.quantityNeeded * 1000) / 1000);
  if (needed === 0) {
    return { requestedQty: 0, allocatedTotalQty: 0, shortfallQty: 0, slices: [] };
  }

  let ordered = sortLotsByFefo(params.lots);
  if (params.preferredLotId) {
    const preferred = ordered.find((l) => l.id === params.preferredLotId);
    if (preferred) {
      ordered = [preferred, ...ordered.filter((l) => l.id !== params.preferredLotId)];
    }
  }

  let remainingToAllocate = needed;
  const slices: FefoAllocationSlice[] = [];

  for (const lot of ordered) {
    if (remainingToAllocate <= 0.0001) break;
    const available = params.useAvailableOnly
      ? Math.max(0, lot.remainingQtyConsumption - lot.reservedQtyConsumption)
      : Math.max(0, lot.remainingQtyConsumption);
    if (available <= 0.0001) continue;

    const take = Math.min(remainingToAllocate, available);
    const roundedTake = Math.round(take * 1000) / 1000;
    if (roundedTake <= 0) continue;

    slices.push({
      lotId: lot.id,
      lotNumber: lot.lotNumber,
      expiryDate: lot.expiryDate,
      storageLocation: lot.storageLocation,
      allocatedQty: roundedTake,
      unitCostCents: lot.unitCostCents,
    });
    remainingToAllocate = Math.max(0, Math.round((remainingToAllocate - roundedTake) * 1000) / 1000);
  }

  const allocatedTotalQty = Math.round((needed - remainingToAllocate) * 1000) / 1000;
  return {
    requestedQty: needed,
    allocatedTotalQty,
    shortfallQty: remainingToAllocate,
    slices,
  };
}

/**
 * Classifica o status de validade de um lote frente à data de referência.
 */
export function evaluateLotExpiryStatus(
  expiryDate: string,
  referenceDate: string,
  warningDays = 15,
): 'sem_validade' | 'vencido' | 'vencendo' | 'ok' {
  if (!expiryDate || !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate)) return 'sem_validade';
  const daysLeft = diffDaysIsoDate(referenceDate, expiryDate);
  if (daysLeft < 0) return 'vencido';
  if (daysLeft <= warningDays) return 'vencendo';
  return 'ok';
}

/**
 * Calcula depreciação acumulada estimada de bem patrimonial (para auxílio ao contador).
 */
export function calculateAssetDepreciation(params: {
  acquisitionCostCents: number;
  acquisitionDate: string;
  annualDepreciationRateBps: number;
  residualValueCents: number;
  referenceDate: string;
}): {
  elapsedDays: number;
  depreciatedCents: number;
  bookValueCents: number;
} {
  const cost = Math.max(0, Math.round(params.acquisitionCostCents));
  const residual = Math.min(cost, Math.max(0, Math.round(params.residualValueCents)));
  if (
    cost === 0 ||
    params.annualDepreciationRateBps <= 0 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(params.acquisitionDate)
  ) {
    return { elapsedDays: 0, depreciatedCents: 0, bookValueCents: cost };
  }

  const elapsedDays = Math.max(0, diffDaysIsoDate(params.acquisitionDate, params.referenceDate));
  const maxDepreciable = Math.max(0, cost - residual);
  const rawDepreciated = Math.round(
    (cost * (params.annualDepreciationRateBps / 10000) * (elapsedDays / 365)) ,
  );
  const depreciatedCents = Math.min(maxDepreciable, Math.max(0, rawDepreciated));
  return {
    elapsedDays,
    depreciatedCents,
    bookValueCents: cost - depreciatedCents,
  };
}

export interface AbcInputItem {
  id: string;
  name: string;
  valueCents: number;
}

export interface AbcOutputItem extends AbcInputItem {
  sharePercent: number;
  cumulativePercent: number;
  abcClass: 'A' | 'B' | 'C';
}

/**
 * Calcula classificação da Curva ABC pelo valor acumulado (A até 80%, B até 95%, C acima).
 */
export function computeAbcClassification(items: AbcInputItem[]): AbcOutputItem[] {
  const sorted = [...items].sort((a, b) => b.valueCents - a.valueCents);
  const total = sorted.reduce((acc, item) => acc + Math.max(0, item.valueCents), 0);
  if (total <= 0) {
    return sorted.map((item) => ({
      ...item,
      sharePercent: 0,
      cumulativePercent: 0,
      abcClass: 'C',
    }));
  }

  let running = 0;
  return sorted.map((item, idx) => {
    const val = Math.max(0, item.valueCents);
    const prevCum = (running / total) * 100;
    running += val;
    const cum = (running / total) * 100;
    const share = (val / total) * 100;
    let abcClass: 'A' | 'B' | 'C' = 'C';
    if (idx === 0 || prevCum < 80) abcClass = 'A';
    else if (prevCum < 95) abcClass = 'B';
    return {
      ...item,
      sharePercent: Math.round(share * 100) / 100,
      cumulativePercent: Math.round(cum * 100) / 100,
      abcClass,
    };
  });
}

export interface GroupedShoppingDemandInput {
  supplyItemId: string;
  supplyCode: string;
  supplyName: string;
  purchaseUnit: string;
  consumptionUnit: string;
  conversionFactor: number;
  purchaseCostCents: number;
  minStockConsumption: number;
  onHandQty: number;
  alreadyReservedElsewhereQty: number;
  demands: Array<{
    requisitionId: string;
    requisitionCode: string;
    eventTitle: string;
    eventDate: string;
    neededQtyConsumption: number;
    alreadyReservedForThisReqQty: number;
  }>;
}

export interface GroupedShoppingListRow {
  supplyItemId: string;
  supplyCode: string;
  supplyName: string;
  purchaseUnit: string;
  consumptionUnit: string;
  conversionFactor: number;
  totalEventDemandQty: number;
  onHandQty: number;
  reservedOtherEventsQty: number;
  freeAvailableQty: number;
  minStockConsumption: number;
  shortfallForEventsQty: number;
  shortfallWithMinStockQty: number;
  suggestedPurchaseUnits: number;
  estimatedPurchaseCostCents: number;
  memoryText: string;
  eventBreakdown: Array<{
    requisitionId: string;
    requisitionCode: string;
    eventTitle: string;
    eventDate: string;
    neededQtyConsumption: number;
  }>;
}

/**
 * Gera a "lista de compras agrupada" somando necessidades de múltiplos eventos,
 * descontando estoque disponível e reservas existentes, com memória completa do cálculo.
 */
export function computeGroupedShoppingList(
  items: GroupedShoppingDemandInput[],
): GroupedShoppingListRow[] {
  return items
    .map((item) => {
      const totalEventDemandQty =
        Math.round(
          item.demands.reduce((acc, d) => acc + Math.max(0, d.neededQtyConsumption), 0) * 1000,
        ) / 1000;
      const reservedBySelected =
        Math.round(
          item.demands.reduce((acc, d) => acc + Math.max(0, d.alreadyReservedForThisReqQty), 0) *
            1000,
        ) / 1000;
      const freeAvailableQty = Math.max(
        0,
        Math.round((item.onHandQty - item.alreadyReservedElsewhereQty) * 1000) / 1000,
      );
      const effectiveNetNeed = Math.max(
        0,
        Math.round((totalEventDemandQty - reservedBySelected - freeAvailableQty) * 1000) / 1000,
      );
      const shortfallWithMinStockQty = Math.max(
        effectiveNetNeed,
        Math.max(
          0,
          Math.round(
            (totalEventDemandQty +
              item.minStockConsumption -
              reservedBySelected -
              freeAvailableQty) *
              1000,
          ) / 1000,
        ),
      );
      const factor = Math.max(0.0001, item.conversionFactor || 1);
      const suggestedPurchaseUnits =
        shortfallWithMinStockQty > 0
          ? Math.ceil((shortfallWithMinStockQty / factor) * 100) / 100
          : 0;
      const estimatedPurchaseCostCents = Math.round(
        suggestedPurchaseUnits * Math.max(0, item.purchaseCostCents),
      );

      const eventsSummary = item.demands
        .map((d) => `${d.eventTitle} (${d.neededQtyConsumption} ${item.consumptionUnit})`)
        .join(' + ');

      const memoryText =
        `Demanda: ${totalEventDemandQty} ${item.consumptionUnit}` +
        (eventsSummary ? ` [${eventsSummary}]` : '') +
        ` − Disponível livre: ${freeAvailableQty} ${item.consumptionUnit}` +
        (reservedBySelected > 0
          ? ` − Já reservado p/ eventos: ${reservedBySelected} ${item.consumptionUnit}`
          : '') +
        (item.minStockConsumption > 0
          ? ` + Estoque mín.: ${item.minStockConsumption} ${item.consumptionUnit}`
          : '') +
        ` = Comprar ${shortfallWithMinStockQty} ${item.consumptionUnit} (${suggestedPurchaseUnits} ${item.purchaseUnit})`;

      return {
        supplyItemId: item.supplyItemId,
        supplyCode: item.supplyCode,
        supplyName: item.supplyName,
        purchaseUnit: item.purchaseUnit,
        consumptionUnit: item.consumptionUnit,
        conversionFactor: factor,
        totalEventDemandQty,
        onHandQty: item.onHandQty,
        reservedOtherEventsQty: item.alreadyReservedElsewhereQty,
        freeAvailableQty,
        minStockConsumption: item.minStockConsumption,
        shortfallForEventsQty: effectiveNetNeed,
        shortfallWithMinStockQty,
        suggestedPurchaseUnits,
        estimatedPurchaseCostCents,
        memoryText,
        eventBreakdown: item.demands.map((d) => ({
          requisitionId: d.requisitionId,
          requisitionCode: d.requisitionCode,
          eventTitle: d.eventTitle,
          eventDate: d.eventDate,
          neededQtyConsumption: d.neededQtyConsumption,
        })),
      };
    })
    .filter((row) => row.totalEventDemandQty > 0 || row.shortfallWithMinStockQty > 0);
}

const optionalIsoDateSchema = z
  .string()
  .trim()
  .optional()
  .default('')
  .refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Data inválida (AAAA-MM-DD).');

const requiredIsoDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe uma data válida (AAAA-MM-DD).');

export const supplyLotEntrySchema = z.object({
  supplyItemId: z.string().trim().min(1, 'Selecione o insumo.'),
  lotNumber: z.string().trim().max(80).optional().default(''),
  manufactureDate: optionalIsoDateSchema,
  expiryDate: optionalIsoDateSchema,
  storageLocation: z.enum(STOCK_LOCATIONS).default('despensa_seca'),
  conservationCondition: z.string().trim().max(120).optional().default(''),
  supplierId: z.string().trim().nullable().optional().default(null),
  supplierName: z.string().trim().max(140).optional().default(''),
  quantityInPurchaseUnits: z.number().positive('Informe a quantidade de entrada.').max(1_000_000),
  unitPurchaseCostCents: z.number().int().min(0).max(999_999_999).default(0),
  isInitialBalance: z.boolean().default(false),
  documentRef: z.string().trim().max(80).optional().default(''),
  reason: z.string().trim().min(2, 'Informe o motivo da entrada.').max(250),
});

export const stockMovementActionSchema = z.object({
  supplyItemId: z.string().trim().min(1, 'Selecione o insumo.'),
  lotId: z.string().trim().nullable().optional().default(null),
  movementType: z.enum([
    'saida',
    'ajuste',
    'transferencia',
    'perda',
    'desperdicio',
    'vencimento',
    'avaria',
    'consumo_interno',
    'devolucao_fornecedor',
  ]),
  quantityConsumption: z.number().positive('Informe a quantidade na unidade de consumo.').max(10_000_000),
  storageLocation: z.enum(STOCK_LOCATIONS).default('despensa_seca'),
  targetLocation: z.enum(STOCK_LOCATIONS).nullable().optional().default(null),
  reason: z.string().trim().min(3, 'Informe o motivo da movimentação.').max(300),
  documentRef: z.string().trim().max(80).optional().default(''),
  eventTitle: z.string().trim().max(160).optional().default(''),
});

export const operationalAssetPayloadSchema = z.object({
  code: z.string().trim().max(32).optional().default(''),
  name: z.string().trim().min(2, 'Informe o nome do utensílio ou equipamento.').max(160),
  category: z.enum(ASSET_CATEGORIES).default('panelas_rechauds'),
  controlMode: z.enum(ASSET_CONTROL_MODES).default('lote_quantidade'),
  serialNumber: z.string().trim().max(80).optional().default(''),
  barcodeOrQr: z.string().trim().max(120).optional().default(''),
  quantity: z.number().int().min(0).max(100_000).default(1),
  location: z.enum(STOCK_LOCATIONS).default('cozinha'),
  condition: z.enum(ASSET_CONDITIONS).default('bom'),
  responsibleName: z.string().trim().max(120).optional().default(''),
  acquisitionDate: optionalIsoDateSchema,
  acquisitionCostCents: z.number().int().min(0).max(999_999_999).default(0),
  isPatrimonial: z.boolean().default(false),
  annualDepreciationRateBps: z.number().int().min(0).max(10000).default(1000),
  residualValueCents: z.number().int().min(0).max(999_999_999).default(0),
  usefulLifeMonths: z.number().int().min(0).max(600).default(60),
  notes: z.string().trim().max(1000).optional().default(''),
  active: z.boolean().default(true),
});

export const assetMovementPayloadSchema = z.object({
  movementType: z.enum(ASSET_MOVEMENT_TYPES),
  toLocation: z.enum(STOCK_LOCATIONS).optional(),
  quantity: z.number().int().min(1).max(100_000).default(1),
  conditionAfter: z.enum(ASSET_CONDITIONS).optional(),
  reason: z.string().trim().min(2, 'Informe o motivo da movimentação.').max(300),
  documentRef: z.string().trim().max(80).optional().default(''),
  eventTitle: z.string().trim().max(160).optional().default(''),
  responsibleName: z.string().trim().max(120).optional().default(''),
});

export const inventorySessionCreateSchema = z.object({
  title: z.string().trim().min(2, 'Informe o título da sessão de inventário.').max(160),
  scope: z.enum(INVENTORY_SCOPES).default('insumos'),
  location: z.string().trim().min(1).max(40).default('geral'),
  isInitialBalance: z.boolean().default(false),
  notes: z.string().trim().max(600).optional().default(''),
});

export const inventoryCountRowSubmitSchema = z.object({
  countId: z.string().trim().min(1),
  countedQty: z.number().min(0).max(10_000_000),
  recount: z.boolean().optional().default(false),
  assetFinding: z.enum(ASSET_INVENTORY_FINDINGS).nullable().optional().default(null),
  justification: z.string().trim().max(400).optional().default(''),
});

export const inventoryApproveSchema = z.object({
  decision: z.enum(['aprovar', 'rejeitar']),
  notes: z.string().trim().max(400).optional().default(''),
});

export const eventRequisitionItemInputSchema = z.object({
  supplyItemId: z.string().trim().min(1),
  preferredLotId: z.string().trim().nullable().optional().default(null),
  requestedQtyConsumption: z.number().positive().max(10_000_000),
  notes: z.string().trim().max(300).optional().default(''),
});

export const eventRequisitionCreateSchema = z.object({
  clientEventRecordId: z.string().trim().nullable().optional().default(null),
  eventTitle: z.string().trim().min(2, 'Informe a identificação do evento ou festa.').max(180),
  eventDate: requiredIsoDateSchema,
  guestCount: z.number().int().min(1).max(50000).default(100),
  adultsCount: z.number().int().min(0).max(50000).default(100),
  childrenCount: z.number().int().min(0).max(50000).default(0),
  recipeId: z.string().trim().nullable().optional().default(null),
  packageId: z.string().trim().nullable().optional().default(null),
  responsibleName: z.string().trim().max(120).optional().default(''),
  notes: z.string().trim().max(800).optional().default(''),
  items: z.array(eventRequisitionItemInputSchema).min(1, 'Adicione ao menos um insumo à requisição.'),
  reserveImmediately: z.boolean().optional().default(true),
});

export const eventRequisitionReturnSchema = z.object({
  items: z.array(
    z.object({
      itemId: z.string().trim().min(1),
      usedQtyConsumption: z.number().min(0).max(10_000_000),
      usableLeftoverQty: z.number().min(0).max(10_000_000).default(0),
      discardedLeftoverQty: z.number().min(0).max(10_000_000).default(0),
      lostQty: z.number().min(0).max(10_000_000).default(0),
      returnStorageLocation: z.enum(STOCK_LOCATIONS).default('despensa_seca'),
      notes: z.string().trim().max(300).optional().default(''),
    }),
  ),
  foodSafetyAuthorized: z.boolean().default(false),
  notes: z.string().trim().max(500).optional().default(''),
});

export const purchaseOrderItemSchema = z.object({
  supplyItemId: z.string().trim().nullable().optional().default(null),
  itemName: z.string().trim().min(1, 'Informe o nome do item comprado.').max(160),
  classification: z.enum(PURCHASE_CLASSIFICATIONS).default('insumo_alimenticio'),
  purchaseUnit: z.string().trim().min(1).max(24).default('un'),
  conversionFactor: z.number().positive().max(1_000_000).default(1),
  quantityOrdered: z.number().positive().max(1_000_000),
  unitCostCents: z.number().int().min(0).max(999_999_999),
  storageLocation: z.enum(STOCK_LOCATIONS).default('despensa_seca'),
  notes: z.string().trim().max(300).optional().default(''),
});

export const purchaseOrderCreateSchema = z.object({
  supplierId: z.string().trim().nullable().optional().default(null),
  supplierName: z.string().trim().min(2, 'Informe o fornecedor.').max(160),
  classification: z.enum(PURCHASE_CLASSIFICATIONS).default('insumo_alimenticio'),
  orderDate: requiredIsoDateSchema,
  expectedDate: optionalIsoDateSchema,
  paymentTerms: z.string().trim().max(120).optional().default('À vista no Pix'),
  paymentMethod: z
    .enum(['pix', 'dinheiro', 'transferencia', 'cartao_debito', 'cartao_credito', 'boleto', 'a_prazo', 'outra'])
    .default('pix'),
  installmentsCount: z.number().int().min(1).max(24).default(1),
  firstDueDate: optionalIsoDateSchema,
  nfeNumber: z.string().trim().max(60).optional().default(''),
  nfeKey: z.string().trim().max(60).optional().default(''),
  notes: z.string().trim().max(800).optional().default(''),
  items: z.array(purchaseOrderItemSchema).min(1, 'Adicione ao menos um item no pedido de compra.'),
});

export const purchaseOrderReceiveSchema = z.object({
  receivedDate: requiredIsoDateSchema,
  generatePayable: z.boolean().default(true),
  chartAccountId: z.string().trim().nullable().optional().default(null),
  installmentsCount: z.number().int().min(1).max(24).default(1),
  firstDueDate: optionalIsoDateSchema,
  paymentMethod: z
    .enum(['pix', 'dinheiro', 'transferencia', 'cartao_debito', 'cartao_credito', 'boleto', 'a_prazo', 'outra'])
    .default('boleto'),
  items: z.array(
    z.object({
      purchaseItemId: z.string().trim().min(1),
      quantityReceived: z.number().min(0).max(1_000_000),
      unitCostCents: z.number().int().min(0).max(999_999_999).optional(),
      lotNumber: z.string().trim().max(80).optional().default(''),
      expiryDate: optionalIsoDateSchema,
      manufactureDate: optionalIsoDateSchema,
      storageLocation: z.enum(STOCK_LOCATIONS).default('despensa_seca'),
    }),
  ),
  notes: z.string().trim().max(500).optional().default(''),
});

export const nfeXmlParseSchema = z.object({
  xmlContent: z.string().min(20, 'Conteúdo XML de NF-e inválido ou vazio.').max(2_000_000),
});

export function defaultWarningDate(referenceDate: string, daysAhead = 15): string {
  return addDaysIsoDate(referenceDate, daysAhead);
}

export type SupplyLotEntryPayload = z.infer<typeof supplyLotEntrySchema>;
export type StockMovementActionPayload = z.infer<typeof stockMovementActionSchema>;
export type OperationalAssetPayload = z.infer<typeof operationalAssetPayloadSchema>;
export type AssetMovementPayload = z.infer<typeof assetMovementPayloadSchema>;
export type InventorySessionCreatePayload = z.infer<typeof inventorySessionCreateSchema>;
export type InventoryCountRowSubmitPayload = z.infer<typeof inventoryCountRowSubmitSchema>;
export type EventRequisitionCreatePayload = z.infer<typeof eventRequisitionCreateSchema>;
export type EventRequisitionReturnPayload = z.infer<typeof eventRequisitionReturnSchema>;
export type PurchaseOrderCreatePayload = z.infer<typeof purchaseOrderCreateSchema>;
export type PurchaseOrderReceivePayload = z.infer<typeof purchaseOrderReceiveSchema>;
