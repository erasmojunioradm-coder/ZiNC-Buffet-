import type {
  ExtraServiceCategory,
  ExtraServicePricingMode,
  MenuCategory,
  StorageLocation,
  SupplyGroup,
} from '@zinc/shared';

export interface SupplyRecord {
  id: string;
  code: string;
  name: string;
  supplyGroup: SupplyGroup;
  categoryLabel: string;
  purchaseUnit: string;
  consumptionUnit: string;
  conversionFactor: number;
  yieldPercent: number;
  lossPercent: number;
  purchaseCostCents: number;
  grossConsumptionUnitCostCents: number;
  netConsumptionUnitCostCents: number;
  defaultShelfLifeDays: number;
  minStockConsumption: number;
  storageLocation: StorageLocation;
  supplierName: string;
  barcode: string;
  allergenInfo: string;
  notes: string;
  active: boolean;
  recipesCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface RecipeIngredientRecord {
  id: string;
  supplyItemId: string;
  supplyCode: string;
  supplyName: string;
  grossQuantity: number;
  netQuantity: number;
  lossPercent: number;
  unit: string;
  estimatedCostCents: number;
  notes: string;
  sortOrder: number;
}

export interface RecipeRecord {
  id: string;
  code: string;
  name: string;
  category: MenuCategory;
  serviceFormat: string;
  prepSummary: string;
  yieldPortions: number;
  yieldUnit: string;
  adultAvgConsumption: number;
  childAvgConsumption: number;
  cakeMass: string;
  cakeFilling: string;
  totalCostCents: number;
  costPerPortionCents: number;
  costPerAdultCents: number;
  costPerChildCents: number;
  avgLossPercent: number;
  totalGrossQuantity: number;
  totalNetQuantity: number;
  notes: string;
  active: boolean;
  packagesCount: number;
  ingredients: RecipeIngredientRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface BuffetPackageItemRecord {
  id: string;
  recipeId: string;
  recipeCode: string;
  recipeName: string;
  category: MenuCategory;
  servingsMultiplier: number;
  costPerAdultCents: number;
  costPerChildCents: number;
  cakeMass: string;
  cakeFilling: string;
  notes: string;
  sortOrder: number;
}

export interface BuffetPackageRecord {
  id: string;
  code: string;
  name: string;
  eventProfile: string;
  serviceFormat: string;
  description: string;
  customizable: boolean;
  basePricePerGuestCents: number;
  childPriceCents: number;
  minGuests: number;
  estimatedCostPerGuestCents: number;
  estimatedCostPerChildCents: number;
  estimatedMarginPerGuestCents: number;
  estimatedMarginPercent: number;
  estimatedMinRevenueCents: number;
  estimatedMinCostCents: number;
  notes: string;
  active: boolean;
  items: BuffetPackageItemRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface ExtraServiceRecord {
  id: string;
  code: string;
  name: string;
  category: ExtraServiceCategory;
  pricingMode: ExtraServicePricingMode;
  salePriceCents: number;
  estimatedCostCents: number;
  marginCents: number;
  marginPercent: number;
  minQuantity: number;
  description: string;
  notes: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CulinaryReportResponse {
  simulation: {
    adults: number;
    children: number;
    packageId: string | null;
    packageName: string;
    totalEstimatedCostCents: number;
  };
  supplyConsumption: Array<{
    supplyItemId: string;
    code: string;
    name: string;
    supplyGroup: SupplyGroup;
    consumptionUnit: string;
    purchaseUnit: string;
    conversionFactor: number;
    totalGrossQty: number;
    totalNetQty: number;
    purchaseUnitsNeeded: number;
    wasteQty: number;
    lossPercent: number;
    totalCostCents: number;
  }>;
  recipeWasteRows: Array<{
    recipeId: string;
    code: string;
    name: string;
    category: MenuCategory;
    yieldPortions: number;
    totalGrossQuantity: number;
    totalNetQuantity: number;
    avgLossPercent: number;
    totalCostCents: number;
    costPerPortionCents: number;
    costPerAdultCents: number;
    costPerChildCents: number;
  }>;
  packageSummaries: Array<{
    id: string;
    code: string;
    name: string;
    basePricePerGuestCents: number;
    estimatedCostPerGuestCents: number;
    estimatedMarginPerGuestCents: number;
    estimatedMarginPercent: number;
  }>;
}
