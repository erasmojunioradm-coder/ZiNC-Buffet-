import type {
  BankAccountType,
  CardTerminalBrand,
  PaymentChargeChannel,
  PaymentTransactionStatus,
  TerminalConnectionMode,
} from '@zinc/shared';

export interface CompanyPixSummary {
  tradeName: string;
  cnpj: string;
  pixKeyType: string;
  pixKey: string;
  pixReceiverName: string;
  pixCity: string;
}

export interface PaymentBankAccountOption {
  id: string;
  name: string;
  accountType: BankAccountType;
  currentBalanceCents: number;
  isDefault: boolean;
}

export interface CardTerminalRecord {
  id: string;
  name: string;
  brand: CardTerminalBrand;
  model: string;
  serialNumber: string;
  connectionMode: TerminalConnectionMode;
  defaultBankAccountId: string | null;
  debitFeeBps: number;
  creditCashFeeBps: number;
  creditInstallment2To6FeeBps: number;
  creditInstallment7To12FeeBps: number;
  pixMachineFeeBps: number;
  anticipationFeeBps: number;
  settlementDaysDebit: number;
  settlementDaysCredit: number;
  settlementDaysPix: number;
  isDefault: boolean;
  active: boolean;
  notes: string;
  defaultBankAccount: {
    id: string;
    name: string;
    accountType: BankAccountType;
  } | null;
}

export interface PaymentRefundRecord {
  id: string;
  refundCode: string;
  amountCents: number;
  reason: string;
  financeReversed: boolean;
  createdByName: string;
  createdAt: string;
}

export interface PaymentTransactionRecord {
  id: string;
  code: string;
  title: string;
  channel: PaymentChargeChannel;
  status: PaymentTransactionStatus;
  terminalId: string | null;
  clientId: string | null;
  buffetEventId: string | null;
  contractId: string | null;
  financeInstallmentId: string | null;
  financeSettlementId: string | null;
  bankAccountId: string | null;
  grossAmountCents: number;
  feeBps: number;
  feeAmountCents: number;
  netAmountCents: number;
  refundedAmountCents: number;
  installmentsCount: number;
  installmentAmountCents: number;
  issueDate: string;
  dueDate: string;
  expectedSettlementDate: string;
  settledDate: string;
  paidAt: string | null;
  pixTxid: string;
  pixKeyUsed: string;
  pixPayload: string;
  paymentLinkUrl: string;
  cardBrandLabel: string;
  cardLast4: string;
  nsuOrAuthCode: string;
  endToEndId: string;
  reconciled: boolean;
  reconciledAt: string | null;
  reconciledByName: string;
  reconciledNote: string;
  notes: string;
  createdByName: string;
  createdAt: string;
  terminal: { id: string; name: string; brand: string; model: string } | null;
  client: { id: string; fullName: string } | null;
  buffetEvent: { id: string; code: string; title: string; eventDate: string } | null;
  contract: { id: string; code: string; title: string } | null;
  bankAccount: { id: string; name: string; accountType: BankAccountType } | null;
  financeInstallment: {
    id: string;
    installmentNumber: number;
    totalInstallments: number;
    dueDate: string;
    amountCents: number;
    paidAmountCents: number;
    status: string;
    entry: { id: string; code: string; title: string };
  } | null;
  refunds: PaymentRefundRecord[];
}

export interface PaymentTransactionDetailResponse {
  item: PaymentTransactionRecord & {
    pixQrSvg: string;
  };
}

export interface OpenInstallmentOption {
  id: string;
  installmentNumber: number;
  totalInstallments: number;
  dueDate: string;
  amountCents: number;
  paidAmountCents: number;
  status: string;
  entry: {
    id: string;
    code: string;
    title: string;
    clientId: string | null;
    counterpartyName: string;
  };
}

export interface PaymentsOverviewResponse {
  companyPix: CompanyPixSummary;
  kpis: {
    totalCharges: number;
    confirmedCount: number;
    pendingCount: number;
    refundedCount: number;
    grossConfirmedCents: number;
    totalFeesCents: number;
    netConfirmedCents: number;
    pixConfirmedCents: number;
    cardConfirmedCents: number;
    linkConfirmedCents: number;
    totalRefundedCents: number;
    reconciledCount: number;
  };
  terminals: CardTerminalRecord[];
  transactions: PaymentTransactionRecord[];
  bankAccounts: PaymentBankAccountOption[];
  clients: Array<{ id: string; fullName: string }>;
  events: Array<{ id: string; code: string; title: string; eventDate: string; clientId: string }>;
  contracts: Array<{
    id: string;
    code: string;
    title: string;
    clientId: string;
    buffetEventId: string | null;
    finalAmountCents: number;
  }>;
  openInstallments: OpenInstallmentOption[];
}
