import { z } from 'zod';

export const SUPPLY_GROUPS = [
  'alimento',
  'bebida',
  'descartavel_consumo',
  'higiene_limpeza',
  'embalagem',
] as const;

export type SupplyGroup = (typeof SUPPLY_GROUPS)[number];

export const SUPPLY_GROUP_LABELS: Record<SupplyGroup, string> = {
  alimento: 'Alimento / Ingrediente',
  bebida: 'Bebida',
  descartavel_consumo: 'Descartável / Material de Consumo',
  higiene_limpeza: 'Higiene e Limpeza',
  embalagem: 'Embalagem e Transporte',
};

export const PURCHASE_UNITS = ['kg', 'g', 'L', 'ml', 'un', 'cx', 'pct', 'fd', 'gf', 'lt'] as const;
export type PurchaseUnit = (typeof PURCHASE_UNITS)[number];

export const CONSUMPTION_UNITS = ['g', 'ml', 'un', 'kg', 'L', 'fatia', 'porcao'] as const;
export type ConsumptionUnit = (typeof CONSUMPTION_UNITS)[number];

export const STORAGE_LOCATIONS = [
  'despensa_seca',
  'camara_fria',
  'freezer',
  'adega',
  'deposito_descartaveis',
] as const;

export type StorageLocation = (typeof STORAGE_LOCATIONS)[number];

export const STORAGE_LOCATION_LABELS: Record<StorageLocation, string> = {
  despensa_seca: 'Despensa seca',
  camara_fria: 'Câmara fria / Geladeira',
  freezer: 'Freezer',
  adega: 'Adega / Depósito de bebidas',
  deposito_descartaveis: 'Depósito de descartáveis',
};

export const MENU_CATEGORIES = [
  'formato_coquetel',
  'formato_almoco_jantar',
  'formato_brunch',
  'formato_coffee_break',
  'entradas',
  'salgados',
  'pratos_principais',
  'acompanhamentos',
  'massas',
  'estacao_gourmet_churrasco',
  'sobremesas',
  'bolos',
  'doces',
  'bebidas_nao_alcoolicas',
  'bebidas_alcoolicas',
] as const;

export type MenuCategory = (typeof MENU_CATEGORIES)[number];

export const MENU_CATEGORY_LABELS: Record<MenuCategory, string> = {
  formato_coquetel: 'Formato: Coquetel',
  formato_almoco_jantar: 'Formato: Almoço ou Jantar',
  formato_brunch: 'Formato: Brunch',
  formato_coffee_break: 'Formato: Coffee Break',
  entradas: 'Entradas',
  salgados: 'Salgados',
  pratos_principais: 'Pratos principais',
  acompanhamentos: 'Acompanhamentos',
  massas: 'Massas',
  estacao_gourmet_churrasco: 'Estação gourmet / Churrasco',
  sobremesas: 'Sobremesas',
  bolos: 'Bolos (massa e recheio)',
  doces: 'Doces finos e tradicionais',
  bebidas_nao_alcoolicas: 'Bebidas não alcoólicas',
  bebidas_alcoolicas: 'Bebidas alcoólicas',
};

export const SERVICE_FORMATS = [
  'Coquetel',
  'Almoço ou Jantar',
  'Brunch',
  'Coffee Break',
  'Personalizado',
] as const;

export type ServiceFormat = (typeof SERVICE_FORMATS)[number];

export const PACKAGE_EVENT_PROFILES = [
  'Coquetel Infantil',
  'Almoço/Jantar Completo',
  'Festa 15 Anos',
  'Casamento Clássico',
  'Coffee Break Corporativo',
  'Personalizado',
] as const;

export const EXTRA_SERVICE_CATEGORIES = [
  'decoracao_terceirizada',
  'dj_som_iluminacao',
  'espaco_kids',
  'bartender',
  'garcons_extras',
  'copeiros',
  'churrasqueiro',
  'recreadores',
  'fotografo_cabine',
  'outros',
] as const;

export type ExtraServiceCategory = (typeof EXTRA_SERVICE_CATEGORIES)[number];

export const EXTRA_SERVICE_CATEGORY_LABELS: Record<ExtraServiceCategory, string> = {
  decoracao_terceirizada: 'Decoração terceirizada',
  dj_som_iluminacao: 'DJ, som e iluminação',
  espaco_kids: 'Espaço Kids',
  bartender: 'Bartender',
  garcons_extras: 'Garçons extras',
  copeiros: 'Copeiros',
  churrasqueiro: 'Churrasqueiro',
  recreadores: 'Recreadores',
  fotografo_cabine: 'Fotógrafo / Cabine',
  outros: 'Outros serviços de evento',
};

export const EXTRA_SERVICE_PRICING_MODES = ['por_pessoa', 'por_hora', 'fixo'] as const;
export type ExtraServicePricingMode = (typeof EXTRA_SERVICE_PRICING_MODES)[number];

export const EXTRA_SERVICE_PRICING_MODE_LABELS: Record<ExtraServicePricingMode, string> = {
  por_pessoa: 'Por pessoa',
  por_hora: 'Por hora',
  fixo: 'Valor fixo',
};

/**
 * Calcula quantas unidades brutas de compra correspondem a 1 unidade de consumo,
 * retornando o custo unitário em centavos (pode ter precisão decimal para cálculos de receita).
 */
export function calculateUnitConsumptionCost(
  purchaseCostCents: number,
  conversionFactor: number,
  yieldPercent = 100,
): {
  grossCostPerConsumptionUnitCents: number;
  netCostPerConsumptionUnitCents: number;
  lossPercent: number;
} {
  const safeCost = Math.max(0, Number(purchaseCostCents) || 0);
  const safeFactor = Math.max(0.0001, Number(conversionFactor) || 1);
  const safeYield = Math.min(100, Math.max(1, Number(yieldPercent) || 100));

  const grossCostPerConsumptionUnitCents = safeCost / safeFactor;
  const netCostPerConsumptionUnitCents = grossCostPerConsumptionUnitCents / (safeYield / 100);
  const lossPercent = Math.round((100 - safeYield) * 100) / 100;

  return {
    grossCostPerConsumptionUnitCents,
    netCostPerConsumptionUnitCents,
    lossPercent,
  };
}

export function calculateGrossFromNet(netQuantity: number, yieldPercent: number): number {
  const safeNet = Math.max(0, Number(netQuantity) || 0);
  const safeYield = Math.min(100, Math.max(1, Number(yieldPercent) || 100));
  return Math.round((safeNet / (safeYield / 100)) * 10000) / 10000;
}

export function calculateLossPercent(grossQuantity: number, netQuantity: number): number {
  const gross = Math.max(0, Number(grossQuantity) || 0);
  const net = Math.max(0, Number(netQuantity) || 0);
  if (gross <= 0 || net >= gross) return 0;
  return Math.round(((gross - net) / gross) * 10000) / 100;
}

export interface RecipeCostIngredientInput {
  grossQuantity: number;
  netQuantity: number;
  purchaseCostCents: number;
  conversionFactor: number;
}

export interface RecipeTotalsResult {
  totalCostCents: number;
  costPerPortionCents: number;
  costPerAdultCents: number;
  costPerChildCents: number;
  totalGrossQuantity: number;
  totalNetQuantity: number;
  avgLossPercent: number;
  ingredientCostsCents: number[];
}

export function calculateRecipeTotals(params: {
  yieldPortions: number;
  adultAvgConsumption: number;
  childAvgConsumption: number;
  ingredients: RecipeCostIngredientInput[];
}): RecipeTotalsResult {
  const safeYield = Math.max(0.01, Number(params.yieldPortions) || 1);
  const safeAdult = Math.max(0, Number(params.adultAvgConsumption) || 0);
  const safeChild = Math.max(0, Number(params.childAvgConsumption) || 0);

  const ingredientCostsCents: number[] = [];
  let totalCostPrecise = 0;
  let totalGross = 0;
  let totalNet = 0;

  for (const ing of params.ingredients) {
    const gross = Math.max(0, Number(ing.grossQuantity) || 0);
    const net = Math.max(0, Number(ing.netQuantity) || 0);
    const factor = Math.max(0.0001, Number(ing.conversionFactor) || 1);
    const unitCost = Math.max(0, Number(ing.purchaseCostCents) || 0) / factor;
    const ingCost = gross * unitCost;
    totalCostPrecise += ingCost;
    totalGross += gross;
    totalNet += net;
    ingredientCostsCents.push(Math.round(ingCost));
  }

  const totalCostCents = Math.round(totalCostPrecise);
  const costPerPortionPrecise = totalCostPrecise / safeYield;
  const costPerPortionCents = Math.round(costPerPortionPrecise);
  const costPerAdultCents = Math.round(costPerPortionPrecise * safeAdult);
  const costPerChildCents = Math.round(costPerPortionPrecise * safeChild);
  const avgLossPercent = calculateLossPercent(totalGross, totalNet);

  return {
    totalCostCents,
    costPerPortionCents,
    costPerAdultCents,
    costPerChildCents,
    totalGrossQuantity: Math.round(totalGross * 1000) / 1000,
    totalNetQuantity: Math.round(totalNet * 1000) / 1000,
    avgLossPercent,
    ingredientCostsCents,
  };
}

export function calculatePackageEconomics(params: {
  basePricePerGuestCents: number;
  minGuests: number;
  items: Array<{
    costPerAdultCents: number;
    costPerChildCents?: number;
    servingsMultiplier?: number;
  }>;
}) {
  const minGuests = Math.max(1, Math.round(Number(params.minGuests) || 1));
  const basePrice = Math.max(0, Math.round(Number(params.basePricePerGuestCents) || 0));

  let estimatedCostPerGuestCents = 0;
  let estimatedCostPerChildCents = 0;

  for (const item of params.items) {
    const mult = Math.max(0, Number(item.servingsMultiplier ?? 1));
    estimatedCostPerGuestCents += Math.round((item.costPerAdultCents || 0) * mult);
    estimatedCostPerChildCents += Math.round((item.costPerChildCents ?? 0) * mult);
  }

  const estimatedMarginPerGuestCents = basePrice - estimatedCostPerGuestCents;
  const estimatedMarginPercent =
    basePrice > 0
      ? Math.round(((basePrice - estimatedCostPerGuestCents) / basePrice) * 10000) / 100
      : 0;

  return {
    estimatedCostPerGuestCents,
    estimatedCostPerChildCents,
    estimatedMarginPerGuestCents,
    estimatedMarginPercent,
    estimatedMinRevenueCents: basePrice * minGuests,
    estimatedMinCostCents: estimatedCostPerGuestCents * minGuests,
  };
}

export function applyPercentageAdjustmentCents(cents: number, percent: number): number {
  const safeCents = Math.max(0, Math.round(Number(cents) || 0));
  const next = Math.round(safeCents * (1 + percent / 100));
  return Math.max(0, next);
}

// ---------- Zod Schemas ----------

export const supplyItemPayloadSchema = z.object({
  code: z.string().trim().max(30).optional().default(''),
  name: z.string().trim().min(2, 'Informe o nome do insumo ou ingrediente.').max(140),
  supplyGroup: z.enum(SUPPLY_GROUPS).default('alimento'),
  categoryLabel: z.string().trim().max(80).optional().default(''),
  purchaseUnit: z.string().trim().min(1, 'Informe a unidade de compra.').max(20),
  consumptionUnit: z.string().trim().min(1, 'Informe a unidade de consumo.').max(20),
  conversionFactor: z.number().positive('Fator de conversão deve ser maior que zero.').max(1_000_000),
  yieldPercent: z
    .number()
    .min(1, 'Aproveitamento mínimo de 1%.')
    .max(100, 'Aproveitamento máximo de 100%.')
    .default(100),
  purchaseCostCents: z.number().int().min(0, 'Custo unitário não pode ser negativo.'),
  defaultShelfLifeDays: z.number().int().min(0).max(3650).default(30),
  minStockConsumption: z.number().min(0).default(0),
  storageLocation: z.enum(STORAGE_LOCATIONS).default('despensa_seca'),
  supplierName: z.string().trim().max(120).optional().default(''),
  barcode: z.string().trim().max(60).optional().default(''),
  allergenInfo: z.string().trim().max(160).optional().default(''),
  notes: z.string().trim().max(1000).optional().default(''),
  active: z.boolean().default(true),
});

export type SupplyItemPayload = z.infer<typeof supplyItemPayloadSchema>;

export const recipeIngredientInputSchema = z.object({
  supplyItemId: z.string().trim().min(1, 'Selecione o insumo.'),
  grossQuantity: z.number().positive('Quantidade bruta deve ser maior que zero.'),
  netQuantity: z.number().min(0, 'Quantidade líquida não pode ser negativa.'),
  unit: z.string().trim().min(1).max(20),
  notes: z.string().trim().max(240).optional().default(''),
});

export const recipePayloadSchema = z.object({
  code: z.string().trim().max(30).optional().default(''),
  name: z.string().trim().min(2, 'Informe o nome do prato, bebida ou receita.').max(140),
  category: z.enum(MENU_CATEGORIES).default('pratos_principais'),
  serviceFormat: z.string().trim().max(60).optional().default('Almoço ou Jantar'),
  prepSummary: z.string().trim().max(4000).optional().default(''),
  yieldPortions: z.number().positive('Rendimento deve ser maior que zero.').max(100_000),
  yieldUnit: z.string().trim().min(1).max(30).default('porções'),
  adultAvgConsumption: z.number().min(0).max(1000).default(1),
  childAvgConsumption: z.number().min(0).max(1000).default(0.5),
  cakeMass: z.string().trim().max(120).optional().default(''),
  cakeFilling: z.string().trim().max(160).optional().default(''),
  notes: z.string().trim().max(1500).optional().default(''),
  active: z.boolean().default(true),
  ingredients: z
    .array(recipeIngredientInputSchema)
    .min(1, 'Adicione pelo menos 1 insumo na ficha técnica.'),
});

export type RecipePayload = z.infer<typeof recipePayloadSchema>;

export const buffetPackageItemInputSchema = z.object({
  recipeId: z.string().trim().min(1, 'Selecione a ficha técnica do item.'),
  category: z.enum(MENU_CATEGORIES).default('pratos_principais'),
  servingsMultiplier: z.number().positive().max(100).default(1),
  notes: z.string().trim().max(240).optional().default(''),
});

export const buffetPackagePayloadSchema = z.object({
  code: z.string().trim().max(30).optional().default(''),
  name: z.string().trim().min(2, 'Informe o nome do pacote de Buffet.').max(140),
  eventProfile: z.string().trim().min(2).max(80).default('Almoço/Jantar Completo'),
  serviceFormat: z.string().trim().min(2).max(60).default('Almoço ou Jantar'),
  description: z.string().trim().max(2000).optional().default(''),
  customizable: z.boolean().default(true),
  basePricePerGuestCents: z.number().int().min(0),
  childPriceCents: z.number().int().min(0).default(0),
  minGuests: z.number().int().min(1).max(10_000).default(30),
  notes: z.string().trim().max(1500).optional().default(''),
  active: z.boolean().default(true),
  items: z
    .array(buffetPackageItemInputSchema)
    .min(1, 'Inclua ao menos 1 prato ou bebida no pacote.'),
});

export type BuffetPackagePayload = z.infer<typeof buffetPackagePayloadSchema>;

export const extraServicePayloadSchema = z.object({
  code: z.string().trim().max(30).optional().default(''),
  name: z.string().trim().min(2, 'Informe o nome do serviço extra.').max(140),
  category: z.enum(EXTRA_SERVICE_CATEGORIES).default('outros'),
  pricingMode: z.enum(EXTRA_SERVICE_PRICING_MODES).default('fixo'),
  salePriceCents: z.number().int().min(0),
  estimatedCostCents: z.number().int().min(0).default(0),
  minQuantity: z.number().int().min(1).max(10_000).default(1),
  description: z.string().trim().max(1000).optional().default(''),
  notes: z.string().trim().max(1000).optional().default(''),
  active: z.boolean().default(true),
});

export type ExtraServicePayload = z.infer<typeof extraServicePayloadSchema>;

export const bulkPriceAdjustSchema = z.object({
  percent: z
    .number()
    .min(-90, 'Redução máxima permitida é -90%.')
    .max(500, 'Aumento máximo permitido em uma operação é 500%.')
    .refine((val) => val !== 0, 'Informe um percentual diferente de zero.'),
  ids: z.array(z.string().trim().min(1)).optional(),
  supplyGroup: z.enum(SUPPLY_GROUPS).optional(),
  reason: z.string().trim().max(240).optional().default('Reajuste de tabela'),
});

export const importSuppliesBatchSchema = z.object({
  rows: z.array(z.record(z.string(), z.unknown())).min(1).max(2000),
  mapping: z.record(z.string(), z.string()),
  skipDuplicates: z.boolean().default(true),
});

export const importRecipesBatchSchema = z.object({
  rows: z.array(z.record(z.string(), z.unknown())).min(1).max(2000),
  mapping: z.record(z.string(), z.string()),
  skipDuplicates: z.boolean().default(true),
});
