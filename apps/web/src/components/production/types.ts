import type {
  ProductionDishStatus,
  ProductionOrderStatus,
  ProductionProgressSummary,
  ProductionStation,
  ProductionTaskPhase,
  StorageLocation,
} from '@zinc/shared';

export interface ProductionOrderSummary {
  id: string;
  code: string;
  title: string;
  status: ProductionOrderStatus;
  buffetEventId: string;
  eventCode: string;
  eventTitle: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  venueName: string;
  clientName: string;
  contractId: string | null;
  contractCode: string;
  packageId: string | null;
  packageName: string;
  requisitionId: string | null;
  requisitionCode: string;
  requisitionStatus: string;
  adultsCount: number;
  childrenCount: number;
  guestCount: number;
  responsibleName: string;
  hasDietaryAlerts: boolean;
  dishesCount: number;
  dishesReadyCount: number;
  ingredientsCount: number;
  shortagesCount: number;
  progress: ProductionProgressSummary;
  createdAt: string;
  updatedAt: string;
}

export interface ProductionEventOption {
  id: string;
  code: string;
  title: string;
  eventType: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  venueName: string;
  clientName: string;
  adultsCount: number;
  childrenCount: number;
  guestCount: number;
  packageId: string | null;
  packageName: string;
  contractId: string | null;
  contractCode: string;
  hasProductionOrder: boolean;
}

export interface ProductionPackageOption {
  id: string;
  code: string;
  name: string;
  eventProfile: string;
}

export interface ProductionRecipeOption {
  id: string;
  code: string;
  name: string;
  category: string;
  yieldPortions: number;
  yieldUnit: string;
}

export interface ProductionOverviewResponse {
  kpis: {
    totalOrders: number;
    inKitchenCount: number;
    readyForDayDCount: number;
    pendingTasksCount: number;
    shortageOrdersCount: number;
    upcomingEventsWithoutOrder: number;
  };
  orders: ProductionOrderSummary[];
  events: ProductionEventOption[];
  packages: ProductionPackageOption[];
  recipes: ProductionRecipeOption[];
}

export interface ProductionDishRow {
  id: string;
  recipeId: string | null;
  recipeCode: string;
  recipeName: string;
  category: string;
  station: ProductionStation;
  servingsMultiplier: number;
  yieldPortions: number;
  yieldUnit: string;
  scaleFactor: number;
  plannedPortions: number;
  preparedPortions: number;
  status: ProductionDishStatus;
  prepSummary: string;
  cakeDetails: string;
  notes: string;
}

export interface ProductionIngredientRow {
  id: string;
  supplyItemId: string;
  supplyCode: string;
  supplyName: string;
  consumptionUnit: string;
  purchaseUnit: string;
  conversionFactor: number;
  storageLocation: StorageLocation;
  grossRequiredQty: number;
  netRequiredQty: number;
  sourceRecipes: string[];
  notes: string;
  onHandQty: number;
  freeAvailableQty: number;
  shortageQty: number;
  purchaseUnitsToBuy: number;
  stockStatus: 'disponivel' | 'parcial' | 'em_falta';
}

export interface ProductionTaskRow {
  id: string;
  phase: ProductionTaskPhase;
  station: ProductionStation;
  title: string;
  dueDate: string;
  scheduledTime: string;
  responsibleName: string;
  completed: boolean;
  completedAt: string | null;
  completedByName: string;
  notes: string;
}

export interface ProductionOrderDetailResponse {
  item: {
    id: string;
    code: string;
    title: string;
    status: ProductionOrderStatus;
    buffetEventId: string;
    contractId: string | null;
    packageId: string | null;
    requisitionId: string | null;
    eventTitle: string;
    eventDate: string;
    startTime: string;
    endTime: string;
    venueName: string;
    clientName: string;
    adultsCount: number;
    childrenCount: number;
    guestCount: number;
    responsibleName: string;
    dietarySummary: string;
    kitchenNotes: string;
    contract: { id: string; code: string; title: string; status: string } | null;
    buffetPackage: { id: string; code: string; name: string; serviceFormat: string } | null;
    requisition: { id: string; code: string; status: string } | null;
    buffetEvent: {
      id: string;
      code: string;
      title: string;
      client: { id: string; fullName: string; phones: string };
    };
    dishes: ProductionDishRow[];
    ingredients: ProductionIngredientRow[];
    tasks: ProductionTaskRow[];
    timelineSummary: Array<{ time: string; title: string; responsibleName: string }>;
    guestDietaryList: Array<{ id: string; name: string; ageGroup: string; dietaryNotes: string }>;
    progress: ProductionProgressSummary;
    createdAt: string;
    updatedAt: string;
  };
}
