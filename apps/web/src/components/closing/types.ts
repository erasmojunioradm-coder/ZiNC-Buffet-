export interface ClosingItemRecord {
  id: string;
  closingId: string;
  itemType: string;
  categoryLabel: string;
  description: string;
  amountCents: number;
  occurredDate: string;
  paidBy: string;
  pixKey: string;
  pixTxidOrReceipt: string;
  payeeName: string;
  reimbursed: boolean;
  financeEntryId: string | null;
  notes: string;
  createdByName: string;
  createdAt: string;
}

export interface EventClosingRecord {
  id: string;
  code: string;
  buffetEventId: string;
  costCenterId: string | null;
  title: string;
  status: string;
  eventDate: string;
  clientName: string;
  venueName: string;
  guestCount: number;
  partnerName: string;
  contractRevenueCents: number;
  receivedAmountCents: number;
  extraRevenueCents: number;
  discountsCents: number;
  grossRevenueCents: number;
  paymentFeesCents: number;
  taxPercentBps: number;
  taxDeductionCents: number;
  netRevenueCents: number;
  structureFeeBps: number;
  structureBase: string;
  structureFeeOverrideCents: number | null;
  structureFeeCents: number;
  autoSuppliesCostCents: number;
  autoFinanceExpensesCents: number;
  autoCommissionsCents: number;
  pixPurchasesCents: number;
  manualStaffCostsCents: number;
  manualOtherCostsCents: number;
  totalDirectCostsCents: number;
  distributableProfitCents: number;
  marginPercentBps: number;
  zincShareBps: number;
  partnerShareBps: number;
  zincProfitShareCents: number;
  partnerProfitShareCents: number;
  zincReimbursementCents: number;
  partnerReimbursementCents: number;
  zincTotalRetentionCents: number;
  partnerNetTransferCents: number;
  partnerFinanceEntryId: string | null;
  lastSyncedAt: string;
  concludedAt: string | null;
  concludedByName: string;
  reopenedAt: string | null;
  reopenReason: string;
  notes: string;
  partnerNotes: string;
  createdByName: string;
  items?: ClosingItemRecord[];
  _count?: { items: number };
}

export interface ClosingSnapshotData {
  syncedAt: string;
  contracts: Array<{ id: string; code: string; title: string; status: string; finalAmountCents: number }>;
  payments: Array<{
    id: string;
    code: string;
    title: string;
    channel: string;
    grossAmountCents: number;
    feeAmountCents: number;
    netAmountCents: number;
    refundedAmountCents: number;
  }>;
  financeEntries: Array<{
    id: string;
    code: string;
    title: string;
    entryType: string;
    totalAmountCents: number;
    issueDate: string;
  }>;
  requisitions: Array<{
    id: string;
    code: string;
    status: string;
    estimatedCostCents: number;
    itemsCount: number;
  }>;
  commissions: Array<{
    id: string;
    consultantName: string;
    contractCode: string;
    commissionAmountCents: number;
    status: string;
  }>;
}

export interface ClosingOverviewResponse {
  kpis: {
    totalClosings: number;
    concludedCount: number;
    openCount: number;
    totalGrossRevenueCents: number;
    totalStructureFeeCents: number;
    totalPixPurchasesCents: number;
    totalDistributableProfitCents: number;
    totalPartnerTransferCents: number;
  };
  closings: EventClosingRecord[];
  availableEvents: Array<{
    id: string;
    code: string;
    title: string;
    eventDate: string;
    status: string;
    venueName: string;
    guestCount: number;
    contractedAmountCents: number;
    clientName: string;
    hasClosing: boolean;
  }>;
  bankAccounts: Array<{
    id: string;
    name: string;
    accountType: string;
    isDefault: boolean;
  }>;
}

export interface ClosingDetailResponse {
  item: EventClosingRecord & { items: ClosingItemRecord[] };
  snapshot: ClosingSnapshotData;
}
