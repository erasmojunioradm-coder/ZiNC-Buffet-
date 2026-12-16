import type {
  CrmFunnelSummary,
  CrmInteractionType,
  CrmStage,
  CrmTastingStatus,
  CrmTemperature,
  EventVenueMode,
} from '@zinc/shared';

export interface CrmClientOption {
  id: string;
  fullName: string;
  email: string;
}

export interface CrmConsultantOption {
  id: string;
  name: string;
  commissionPercentBps: number;
}

export interface CrmVenueOption {
  id: string;
  name: string;
  isOwnSpace: boolean;
  capacityGuests: number;
}

export interface CrmPackageOption {
  id: string;
  code: string;
  name: string;
  basePricePerGuestCents: number;
  childPriceCents: number;
  estimatedCostPerGuestCents: number;
}

export interface CrmLeadListItem {
  id: string;
  code: string;
  title: string;
  contactName: string;
  phone: string;
  whatsapp: string;
  email: string;
  origin: string;
  eventType: string;
  preferredDate: string;
  preferredStartTime: string;
  preferredEndTime: string;
  adultsCount: number;
  childrenCount: number;
  guestCount: number;
  estimatedBudgetCents: number;
  probabilityBps: number;
  temperature: CrmTemperature;
  stage: CrmStage;
  lossReason: string;
  venueMode: EventVenueMode;
  venueId: string | null;
  venueName: string;
  packageId: string | null;
  packageName: string;
  consultantId: string | null;
  consultantName: string;
  clientId: string | null;
  clientName: string;
  convertedEventId: string | null;
  convertedEventCode: string;
  convertedProposalId: string | null;
  convertedProposalCode: string;
  nextFollowUpDate: string;
  nextFollowUpNote: string;
  isOverdueFollowUp: boolean;
  isFollowUpToday: boolean;
  lastContactAt: string;
  tastingDate: string;
  tastingTime: string;
  tastingLocation: string;
  tastingStatus: CrmTastingStatus;
  tastingGuestsCount: number;
  interactionsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CrmOverviewResponse {
  todayKey: string;
  summary: CrmFunnelSummary;
  leads: CrmLeadListItem[];
  upcomingTastings: CrmLeadListItem[];
  pendingFollowUps: CrmLeadListItem[];
  clients: CrmClientOption[];
  consultants: CrmConsultantOption[];
  venues: CrmVenueOption[];
  packages: CrmPackageOption[];
}

export interface CrmInteractionRecord {
  id: string;
  leadId: string;
  interactionType: CrmInteractionType;
  subject: string;
  summary: string;
  occurredDate: string;
  occurredTime: string;
  createdByName: string;
  createdAt: string;
}

export interface CrmLeadDetailResponse {
  item: {
    id: string;
    code: string;
    title: string;
    contactName: string;
    phone: string;
    whatsapp: string;
    email: string;
    origin: string;
    eventType: string;
    preferredDate: string;
    preferredStartTime: string;
    preferredEndTime: string;
    adultsCount: number;
    childrenCount: number;
    guestCount: number;
    estimatedBudgetCents: number;
    temperature: CrmTemperature;
    stage: CrmStage;
    lossReason: string;
    venueMode: EventVenueMode;
    venueId: string | null;
    venueName: string;
    packageId: string | null;
    consultantId: string | null;
    clientId: string | null;
    convertedEventId: string | null;
    convertedProposalId: string | null;
    nextFollowUpDate: string;
    nextFollowUpNote: string;
    lastContactAt: string;
    tastingDate: string;
    tastingTime: string;
    tastingLocation: string;
    tastingStatus: CrmTastingStatus;
    tastingMenuNotes: string;
    tastingGuestsCount: number;
    notes: string;
    internalNotes: string;
    createdByName: string;
    client: { id: string; fullName: string; email: string; document: string } | null;
    consultant: { id: string; name: string; commissionPercentBps: number } | null;
    venue: { id: string; name: string; isOwnSpace: boolean; capacityGuests: number } | null;
    buffetPackage: CrmPackageOption | null;
    convertedEvent: {
      id: string;
      code: string;
      title: string;
      eventDate: string;
      status: string;
    } | null;
    convertedProposal: {
      id: string;
      code: string;
      title: string;
      status: string;
      finalAmountCents: number;
    } | null;
    interactions: CrmInteractionRecord[];
  };
  dateAvailability: {
    checked: boolean;
    eventDate: string;
    hasBlockingConflict: boolean;
    hasWarnings: boolean;
    conflicts: Array<{
      otherEventCode: string;
      otherEventTitle: string;
      otherStartTime: string;
      otherEndTime: string;
      otherVenueName: string;
      severity: string;
      message: string;
    }>;
  };
}
