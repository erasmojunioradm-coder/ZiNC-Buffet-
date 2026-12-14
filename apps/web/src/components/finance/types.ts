import type {
  BankAccountType,
  CashFlowPeriod,
  ChartAccountType,
  CostCenterType,
  CounterpartyType,
  FinanceEntryType,
  FinanceOrigin,
  InstallmentInterval,
  InstallmentStatus,
  LateChargeSummary,
  PaymentMethod,
} from '@zinc/shared';

export interface ChartAccountRecord {
  id: string;
  code: string;
  name: string;
  type: ChartAccountType;
  parentGroup: string;
  isSystem: boolean;
  active: boolean;
}

export interface CostCenterRecord {
  id: string;
  code: string;
  name: string;
  type: CostCenterType;
  clientEventRecordId: string | null;
  eventDate: string;
  notes: string;
  active: boolean;
}

export interface BankAccountRecord {
  id: string;
  name: string;
  accountType: BankAccountType;
  bankName: string;
  branch: string;
  accountNumber: string;
  initialBalanceCents: number;
  initialBalanceDate: string;
  currentBalanceCents: number;
  isDefault: boolean;
  active: boolean;
}

export interface BankTransferRecord {
  id: string;
  code: string;
  sourceAccountId: string;
  targetAccountId: string;
  amountCents: number;
  transferDate: string;
  paymentMethod: PaymentMethod;
  description: string;
  notes: string;
  createdByName: string;
  reversedAt: string | null;
  reversedByName: string;
  reverseReason: string;
  createdAt: string;
  sourceAccount: { id: string; name: string; accountType?: BankAccountType };
  targetAccount: { id: string; name: string; accountType?: BankAccountType };
}

export interface FinanceSettlementRecord {
  id: string;
  installmentId: string;
  entryId: string;
  bankAccountId: string;
  settledDate: string;
  amountCents: number;
  principalCents: number;
  fineCents: number;
  interestCents: number;
  discountCents: number;
  paymentMethod: PaymentMethod;
  notes: string;
  createdByName: string;
  reversedAt: string | null;
  reversedByName: string;
  reverseReason: string;
  createdAt: string;
  bankAccount: { id: string; name: string };
}

export interface FinanceEntrySummary {
  id: string;
  code: string;
  entryType: FinanceEntryType;
  origin: FinanceOrigin;
  title: string;
  description: string;
  counterpartyType: CounterpartyType;
  counterpartyName: string;
  clientId: string | null;
  supplierId: string | null;
  employeeId: string | null;
  clientEventRecordId: string | null;
  chartAccountId: string;
  costCenterId: string | null;
  defaultPaymentMethod: PaymentMethod;
  issueDate: string;
  totalAmountCents: number;
  installmentsCount: number;
  installmentInterval: InstallmentInterval;
  finePercentBps: number;
  dailyInterestPercentBps: number;
  isOpeningBalance: boolean;
  notes: string;
  createdByName: string;
  chartAccount: { id: string; code: string; name: string; type: ChartAccountType };
  costCenter: { id: string; code: string; name: string; type: CostCenterType } | null;
}

export interface FinanceInstallmentRow {
  id: string;
  entryId: string;
  installmentNumber: number;
  totalInstallments: number;
  dueDate: string;
  amountCents: number;
  paidAmountCents: number;
  finePaidCents: number;
  interestPaidCents: number;
  discountCents: number;
  status: InstallmentStatus;
  notes: string;
  entry: FinanceEntrySummary;
  settlements: FinanceSettlementRecord[];
  lateCharges: LateChargeSummary;
  isOverdue: boolean;
  attachmentsCount: number;
}

export interface FinanceOverviewResponse {
  period: CashFlowPeriod;
  referenceDate: string;
  rangeStart: string;
  rangeEnd: string;
  kpis: {
    receivedInCents: number;
    paidOutCents: number;
    cashResultCents: number;
    totalCashBalanceCents: number;
    openReceivableCents: number;
    openPayableCents: number;
    netOpenBalanceCents: number;
    overdueReceivableCents: number;
    overduePayableCents: number;
  };
  series: Array<{
    key: string;
    label: string;
    startDate: string;
    endDate: string;
    receivedCents: number;
    paidCents: number;
    netCents: number;
  }>;
  expenseBreakdown: Array<{ label: string; valueCents: number }>;
  revenueBreakdown: Array<{ label: string; valueCents: number }>;
  accounts: BankAccountRecord[];
  recentSettlements: Array<
    FinanceSettlementRecord & {
      entry: {
        entryType: FinanceEntryType;
        title: string;
        chartAccount: { name: string; type: ChartAccountType };
      };
    }
  >;
  recentTransfers: Array<{
    id: string;
    code: string;
    amountCents: number;
    transferDate: string;
    description: string;
    sourceAccount: { name: string };
    targetAccount: { name: string };
  }>;
}

export interface SimpleClientOption {
  id: string;
  fullName: string;
}

export interface SimpleSupplierOption {
  id: string;
  companyName: string;
  tradeName: string;
}
