export interface InventorySummary {
  totalSuppliesCount: number;
  totalStockValueCents: number;
  belowMinCount: number;
  expiringSoonLotsCount: number;
  expiredLotsCount: number;
  assetsCount: number;
  openRequisitionsCount: number;
  openOrdersCount: number;
}

export interface StockPositionRow {
  supplyItemId: string;
  code: string;
  name: string;
  supplyGroup: string;
  categoryLabel: string;
  purchaseUnit: string;
  consumptionUnit: string;
  conversionFactor: number;
  purchaseCostCents: number;
  minStockConsumption: number;
  storageLocation: string;
  supplierName: string;
  barcode: string;
  onHandQty: number;
  expiredQty: number;
  reservedQty: number;
  freeAvailableQty: number;
  valuationCents: number;
  nextExpiryDate: string;
  isBelowMin: boolean;
  lotsCount: number;
}

export interface SupplyLotRow {
  id: string;
  supplyItemId: string;
  supplyCode: string;
  supplyName: string;
  consumptionUnit: string;
  purchaseUnit: string;
  conversionFactor: number;
  lotNumber: string;
  manufactureDate: string;
  expiryDate: string;
  expiryStatus: 'sem_validade' | 'vencido' | 'vencendo' | 'ok';
  storageLocation: string;
  conservationCondition: string;
  supplierId: string | null;
  supplierName: string;
  unitCostCents: number;
  initialQtyConsumption: number;
  remainingQtyConsumption: number;
  reservedQtyConsumption: number;
  freeAvailableQtyConsumption: number;
  status: string;
  notes: string;
  createdAt: string;
}

export interface StockAlertItem {
  id: string;
  severity: 'danger' | 'warning' | 'info';
  kind: 'vencido' | 'vencendo' | 'estoque_minimo' | 'sem_estoque';
  supplyItemId: string;
  supplyName: string;
  lotId?: string;
  lotNumber?: string;
  expiryDate?: string;
  message: string;
}

export interface StockMovementRow {
  id: string;
  code: string;
  supplyItemId: string;
  supplyCode: string;
  supplyName: string;
  consumptionUnit: string;
  lotId: string | null;
  lotNumber: string;
  expiryDate: string;
  movementType: string;
  storageLocation: string;
  targetLocation: string | null;
  quantityConsumption: number;
  unitCostCents: number;
  totalCostCents: number;
  reason: string;
  documentRef: string;
  supplierName: string;
  eventRequisitionId: string | null;
  eventTitle: string;
  inventorySessionId: string | null;
  purchaseOrderId: string | null;
  actorName: string;
  createdAt: string;
}

export interface SupplyPriceHistoryRow {
  id: string;
  supplyItemId: string;
  supplyCode: string;
  supplyName: string;
  purchaseUnit: string;
  supplierId: string | null;
  supplierName: string;
  purchaseOrderId: string | null;
  unitPurchaseCostCents: number;
  recordedDate: string;
  notes: string;
}

export interface InventoryOverviewResponse {
  referenceDate: string;
  summary: InventorySummary;
  positions: StockPositionRow[];
  lots: SupplyLotRow[];
  alerts: StockAlertItem[];
  movements: StockMovementRow[];
  priceHistory: SupplyPriceHistoryRow[];
}

export interface OperationalAssetRow {
  id: string;
  code: string;
  name: string;
  category: string;
  controlMode: 'individual' | 'lote_quantidade';
  serialNumber: string;
  barcodeOrQr: string;
  quantity: number;
  location: string;
  condition: string;
  responsibleName: string;
  acquisitionDate: string;
  acquisitionCostCents: number;
  isPatrimonial: boolean;
  annualDepreciationRateBps: number;
  residualValueCents: number;
  usefulLifeMonths: number;
  notes: string;
  active: boolean;
}

export interface AssetMovementRow {
  id: string;
  assetId: string;
  movementType: string;
  fromLocation: string;
  toLocation: string;
  quantity: number;
  conditionAfter: string;
  reason: string;
  documentRef: string;
  eventTitle: string;
  responsibleName: string;
  actorName: string;
  createdAt: string;
  asset?: { code: string; name: string };
}

export interface InventoryItemCountRow {
  id: string;
  sessionId: string;
  supplyItemId: string | null;
  lotId: string | null;
  assetId: string | null;
  itemCode: string;
  itemName: string;
  unitLabel: string;
  lotNumber: string;
  expiryDate: string;
  systemQty: number;
  countedQty: number | null;
  recountedQty: number | null;
  differenceQty: number;
  assetFinding: string | null;
  countedByName: string;
  countedAt: string | null;
  justification: string;
  approvalStatus: string;
}

export interface InventorySessionRow {
  id: string;
  code: string;
  scope: 'insumos' | 'patrimonio';
  location: string;
  title: string;
  isInitialBalance: boolean;
  status: 'em_andamento' | 'aprovada' | 'cancelada';
  createdByName: string;
  approvedByName: string;
  approvedAt: string | null;
  notes: string;
  createdAt: string;
  counts: InventoryItemCountRow[];
}

export interface EventRequisitionItemRow {
  id: string;
  supplyItemId: string;
  preferredLotId: string | null;
  requestedQtyConsumption: number;
  reservedQtyConsumption: number;
  withdrawnQtyConsumption: number;
  usedQtyConsumption: number;
  usableLeftoverQty: number;
  discardedLeftoverQty: number;
  lostQty: number;
  unit: string;
  notes: string;
  supplyItem: {
    id: string;
    code: string;
    name: string;
    consumptionUnit: string;
  };
}

export interface EventRequisitionRow {
  id: string;
  code: string;
  clientEventRecordId: string | null;
  eventTitle: string;
  eventDate: string;
  guestCount: number;
  adultsCount: number;
  childrenCount: number;
  recipeId: string | null;
  packageId: string | null;
  status: 'aberta' | 'reservada' | 'retirada_producao' | 'retorno_concluido' | 'cancelada';
  responsibleName: string;
  notes: string;
  createdAt: string;
  items: EventRequisitionItemRow[];
}

export interface PurchaseOrderItemRow {
  id: string;
  supplyItemId: string | null;
  itemName: string;
  classification: string;
  purchaseUnit: string;
  conversionFactor: number;
  quantityOrdered: number;
  quantityReceived: number;
  unitCostCents: number;
  totalCostCents: number;
  storageLocation: string;
  notes: string;
}

export interface PurchaseOrderRow {
  id: string;
  code: string;
  supplierId: string | null;
  supplierName: string;
  classification: string;
  status: 'rascunho' | 'enviado' | 'recebido_parcial' | 'recebido_total' | 'cancelado';
  orderDate: string;
  expectedDate: string;
  paymentTerms: string;
  paymentMethod: string;
  installmentsCount: number;
  firstDueDate: string;
  totalCents: number;
  nfeNumber: string;
  nfeKey: string;
  financeEntryId: string | null;
  notes: string;
  items: PurchaseOrderItemRow[];
}

export interface InventoryReportsResponse {
  referenceDate: string;
  abcBasis: 'consumo_saidas' | 'valor_em_estoque';
  abcCurve: Array<{
    id: string;
    name: string;
    valueCents: number;
    sharePercent: number;
    cumulativePercent: number;
    abcClass: 'A' | 'B' | 'C';
  }>;
  turnover: Array<{
    supplyItemId: string;
    code: string;
    name: string;
    unit: string;
    entriesQty: number;
    exitsQty: number;
    lossesQty: number;
    lossesValueCents: number;
  }>;
  expiringOrExpiredLots: SupplyLotRow[];
  totalLossesValueCents: number;
}

export interface SimpleSupplierOption {
  id: string;
  companyName: string;
  tradeName: string;
  document: string;
}

export interface SimpleRecipeOption {
  id: string;
  code: string;
  name: string;
}

export interface SimplePackageOption {
  id: string;
  code: string;
  name: string;
}

export interface SimpleChartAccountOption {
  id: string;
  code: string;
  name: string;
  type: string;
}
