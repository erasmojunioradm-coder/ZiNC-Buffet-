import type {
  BuffetEventType,
  EventVenueMode,
  ProposalBillingBasis,
  ProposalItemType,
  ProposalStatus,
} from '@zinc/shared';

export interface ProposalClientOption {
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

export interface ProposalEventOption {
  id: string;
  code: string;
  title: string;
  eventType: string;
  clientId: string;
  packageId: string | null;
  venueId: string | null;
  consultantId: string | null;
  venueMode: string;
  venueName: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  adultsCount: number;
  childrenCount: number;
  guestCount: number;
}

export interface ProposalPackageOption {
  id: string;
  code: string;
  name: string;
  eventProfile: string;
  serviceFormat: string;
  basePricePerGuestCents: number;
  childPriceCents: number;
  estimatedCostPerGuestCents: number;
  minGuests: number;
  description: string;
}

export interface ProposalExtraServiceOption {
  id: string;
  code: string;
  name: string;
  category: string;
  pricingMode: string;
  salePriceCents: number;
  estimatedCostCents: number;
  minQuantity: number;
  description: string;
}

export interface ProposalVenueOption {
  id: string;
  name: string;
  isOwnSpace: boolean;
  capacityGuests: number;
  defaultFeeCents: number;
}

export interface ProposalConsultantOption {
  id: string;
  name: string;
}

export interface ProposalTemplateOption {
  id: string;
  code: string;
  name: string;
  isDefault: boolean;
  bodyText: string;
}

export interface ProposalRow {
  id: string;
  code: string;
  title: string;
  status: ProposalStatus;
  version: number;
  clientId: string;
  clientName: string;
  clientDocument: string;
  buffetEventId: string | null;
  buffetEventCode: string;
  buffetEventTitle: string;
  packageId: string | null;
  packageName: string;
  venueId: string | null;
  venueMode: EventVenueMode;
  venueName: string;
  consultantId: string | null;
  consultantName: string;
  convertedContractId: string | null;
  convertedContractCode: string;
  eventType: BuffetEventType;
  eventDate: string;
  startTime: string;
  endTime: string;
  durationHours: number;
  adultsCount: number;
  childrenCount: number;
  guestCount: number;
  issueDate: string;
  validUntilDate: string;
  subtotalCents: number;
  discountPercentBps: number;
  discountCents: number;
  totalDiscountCents: number;
  finalAmountCents: number;
  estimatedCostCents: number;
  estimatedMarginCents: number;
  paymentTerms: string;
  inclusionsText: string;
  notes: string;
  internalNotes: string;
  rejectionReason: string;
  itemsCount: number;
  versionsCount: number;
  createdAt: string;
}

export interface ProposalItemRecord {
  id: string;
  itemType: ProposalItemType;
  billingBasis: ProposalBillingBasis;
  referenceId: string | null;
  code: string;
  name: string;
  description: string;
  quantity: number;
  unitPriceCents: number;
  unitCostCents: number;
  totalCents: number;
  estimatedCostTotalCents: number;
  sortOrder: number;
}

export interface ProposalVersionRecord {
  id: string;
  versionNumber: number;
  changeSummary: string;
  snapshotJson: string;
  adultsCount: number;
  childrenCount: number;
  guestCount: number;
  finalAmountCents: number;
  createdByName: string;
  createdAt: string;
}

export interface ProposalDetailResponse {
  item: ProposalRow & {
    client: ProposalClientOption;
    buffetEvent: { id: string; code: string; title: string; eventDate: string; status: string } | null;
    buffetPackage: { id: string; code: string; name: string } | null;
    venue: { id: string; name: string; isOwnSpace: boolean } | null;
    consultant: { id: string; name: string } | null;
    convertedContract: {
      id: string;
      code: string;
      title: string;
      status: string;
      version: number;
    } | null;
    items: ProposalItemRecord[];
    versions: ProposalVersionRecord[];
  };
}

export interface ProposalsOverviewResponse {
  proposals: ProposalRow[];
  kpis: {
    totalProposals: number;
    openCount: number;
    negotiatingCount: number;
    approvedOrConvertedCount: number;
    convertedCount: number;
    conversionRatePercent: number;
    openPipelineCents: number;
    wonAmountCents: number;
  };
  clients: ProposalClientOption[];
  buffetEvents: ProposalEventOption[];
  packages: ProposalPackageOption[];
  extraServices: ProposalExtraServiceOption[];
  venues: ProposalVenueOption[];
  consultants: ProposalConsultantOption[];
  contractTemplates: ProposalTemplateOption[];
  companySummary: {
    name: string;
    cnpj: string;
    address: string;
    contact: string;
  };
}
