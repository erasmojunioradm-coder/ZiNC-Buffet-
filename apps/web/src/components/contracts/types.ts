import type {
  ContractAddendumStatus,
  ContractAddendumType,
  ContractSignatureMode,
  ContractStatus,
} from '@zinc/shared';

export interface ContractTemplateRow {
  id: string;
  code: string;
  name: string;
  eventProfile: string;
  description: string;
  bodyText: string;
  isDefault: boolean;
  active: boolean;
  createdAt: string;
}

export interface ContractClientOption {
  id: string;
  fullName: string;
  personType: string;
  document: string;
  email: string;
  phones: Array<{ number: string; isPrimary: boolean }>;
  addresses: Array<{
    street: string;
    number: string;
    neighborhood: string;
    city: string;
    state: string;
    isPrimary: boolean;
  }>;
}

export interface ContractEventOption {
  id: string;
  code: string;
  title: string;
  eventType: string;
  clientId: string;
  consultantId: string | null;
  eventDate: string;
  startTime: string;
  endTime: string;
  venueName: string;
  adultsCount: number;
  childrenCount: number;
  guestCount: number;
  contractedAmountCents: number;
  buffetPackage: { name: string } | null;
}

export interface ContractConsultantOption {
  id: string;
  name: string;
}

export interface ContractRow {
  id: string;
  code: string;
  title: string;
  status: ContractStatus;
  version: number;
  clientId: string;
  clientName: string;
  clientDocument: string;
  buffetEventId: string | null;
  buffetEventCode: string;
  buffetEventTitle: string;
  templateId: string | null;
  templateName: string;
  consultantId: string | null;
  consultantName: string;
  contractDate: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  venueName: string;
  adultsCount: number;
  childrenCount: number;
  guestCount: number;
  baseAmountCents: number;
  discountCents: number;
  addendumsTotalCents: number;
  finalAmountCents: number;
  paymentTerms: string;
  bodyText: string;
  notes: string;
  internalNotes: string;
  signedAt: string | null;
  signedByName: string;
  signatureMode: string;
  signatureHash: string;
  addendumsCount: number;
  versionsCount: number;
  createdAt: string;
}

export interface ContractsOverviewResponse {
  kpis: {
    totalContracts: number;
    draftCount: number;
    awaitingSignatureCount: number;
    signedCount: number;
    cancelledCount: number;
    totalContractedCents: number;
    signedAmountCents: number;
  };
  contracts: ContractRow[];
  templates: ContractTemplateRow[];
  clients: ContractClientOption[];
  buffetEvents: ContractEventOption[];
  consultants: ContractConsultantOption[];
  companySummary: {
    name: string;
    cnpj: string;
    address: string;
    defaultContractText: string;
  };
}

export interface ContractVersionRow {
  id: string;
  versionNumber: number;
  changeSummary: string;
  bodyText: string;
  amountCents: number;
  guestCount: number;
  createdByName: string;
  createdAt: string;
}

export interface ContractAddendumRow {
  id: string;
  code: string;
  addendumType: ContractAddendumType;
  title: string;
  description: string;
  guestDelta: number;
  amountDeltaCents: number;
  effectiveDate: string;
  bodyText: string;
  status: ContractAddendumStatus;
  approvedAt: string | null;
  approvedByName: string;
  createdByName: string;
  createdAt: string;
}

export interface ContractDetailResponse {
  item: {
    id: string;
    code: string;
    title: string;
    status: ContractStatus;
    version: number;
    clientId: string;
    buffetEventId: string | null;
    templateId: string | null;
    consultantId: string | null;
    contractDate: string;
    eventDate: string;
    startTime: string;
    endTime: string;
    venueName: string;
    adultsCount: number;
    childrenCount: number;
    guestCount: number;
    baseAmountCents: number;
    discountCents: number;
    addendumsTotalCents: number;
    finalAmountCents: number;
    paymentTerms: string;
    bodyText: string;
    notes: string;
    internalNotes: string;
    sentForSignatureAt: string | null;
    signedAt: string | null;
    signedByName: string;
    signedByDocument: string;
    signedByEmail: string;
    signatureMode: ContractSignatureMode;
    signatureHash: string;
    signatureDataUrl: string;
    cancelledAt: string | null;
    cancelReason: string;
    approvedByName: string;
    createdByName: string;
    createdAt: string;
    client: ContractClientOption;
    buffetEvent: {
      id: string;
      code: string;
      title: string;
      eventType: string;
      eventDate: string;
      status: string;
      buffetPackage: { name: string } | null;
    } | null;
    template: { id: string; code: string; name: string } | null;
    consultant: { id: string; name: string } | null;
    versions: ContractVersionRow[];
    addendums: ContractAddendumRow[];
  };
}
