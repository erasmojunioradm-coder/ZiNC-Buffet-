import type {
  BuffetEventStatus,
  EventChecklistPhase,
  EventConflictItem,
  EventGuestAgeGroup,
  EventGuestRsvpStatus,
  EventVenueMode,
} from '@zinc/shared';

export interface EventVenueRow {
  id: string;
  name: string;
  isOwnSpace: boolean;
  capacityGuests: number;
  turnaroundMinutes: number;
  defaultFeeCents: number;
  address: string;
  notes: string;
  active: boolean;
}

export interface SimpleClientOption {
  id: string;
  fullName: string;
  personType: string;
  status: string;
}

export interface SimplePackageOption {
  id: string;
  code: string;
  name: string;
  basePricePerGuestCents: number;
  childPriceCents: number;
  minGuests: number;
}

export interface SimpleConsultantOption {
  id: string;
  name: string;
  commissionPercentBps: number;
}

export interface BuffetEventRow {
  id: string;
  code: string;
  title: string;
  eventType: string;
  status: BuffetEventStatus;
  clientId: string;
  clientName: string;
  clientStatus: string;
  clientEventRecordId: string | null;
  consultantId: string | null;
  consultantName: string;
  packageId: string | null;
  packageName: string;
  venueId: string | null;
  venueMode: EventVenueMode;
  venueName: string;
  venueAddress: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  setupMinutes: number;
  preReservationExpiresAt: string;
  expiredPreReservation: boolean;
  adultsCount: number;
  childrenCount: number;
  guestCount: number;
  staffPlannedCount: number;
  honoreeName: string;
  themeOrColors: string;
  contractedAmountCents: number;
  paidAmountCents: number;
  menuNotes: string;
  logisticsNotes: string;
  internalNotes: string;
  cancelReason: string;
  conflictOverrideByName: string;
  checklistTotal: number;
  checklistDone: number;
  guestsCount: number;
  dietaryAlertCount: number;
  hasSameDaySimultaneous: boolean;
  createdAt: string;
}

export interface EventsOverviewKpis {
  totalEvents: number;
  upcoming30DaysCount: number;
  confirmedCount: number;
  preReservationCount: number;
  expiredPreReservationCount: number;
  simultaneousDatesCount: number;
  realizedCount: number;
}

export interface EventsOverviewResponse {
  referenceDate: string;
  kpis: EventsOverviewKpis;
  events: BuffetEventRow[];
  allEventsCalendar: BuffetEventRow[];
  venues: EventVenueRow[];
  clients: SimpleClientOption[];
  packages: SimplePackageOption[];
  consultants: SimpleConsultantOption[];
}

export interface BuffetEventChecklistRow {
  id: string;
  eventId: string;
  phase: EventChecklistPhase;
  title: string;
  dueDate: string;
  responsibleName: string;
  completed: boolean;
  completedAt: string | null;
  completedByName: string;
  sortOrder: number;
}

export interface BuffetEventTimelineRow {
  id: string;
  eventId: string;
  time: string;
  title: string;
  responsibleName: string;
  durationMinutes: number;
  notes: string;
  done: boolean;
  sortOrder: number;
}

export interface BuffetEventGuestRow {
  id: string;
  eventId: string;
  name: string;
  ageGroup: EventGuestAgeGroup;
  tableLabel: string;
  rsvpStatus: EventGuestRsvpStatus;
  dietaryNotes: string;
  checkedIn: boolean;
  notes: string;
}

export interface BuffetEventDetailResponse {
  item: {
    id: string;
    code: string;
    title: string;
    eventType: string;
    status: BuffetEventStatus;
    clientId: string;
    clientEventRecordId: string | null;
    consultantId: string | null;
    packageId: string | null;
    venueId: string | null;
    costCenterId: string | null;
    venueMode: EventVenueMode;
    venueName: string;
    venueAddress: string;
    eventDate: string;
    startTime: string;
    endTime: string;
    setupMinutes: number;
    preReservationExpiresAt: string;
    adultsCount: number;
    childrenCount: number;
    guestCount: number;
    staffPlannedCount: number;
    honoreeName: string;
    themeOrColors: string;
    contractedAmountCents: number;
    paidAmountCents: number;
    menuNotes: string;
    logisticsNotes: string;
    internalNotes: string;
    cancelReason: string;
    conflictOverrideByName: string;
    client: {
      id: string;
      fullName: string;
      document: string;
      email: string;
      status: string;
      phones: Array<{ number: string; isWhatsapp: boolean; isPrimary: boolean }>;
    };
    venue: EventVenueRow | null;
    buffetPackage: SimplePackageOption | null;
    consultant: { id: string; name: string } | null;
    costCenter: { id: string; code: string; name: string } | null;
    checklistItems: BuffetEventChecklistRow[];
    timelineItems: BuffetEventTimelineRow[];
    guests: BuffetEventGuestRow[];
  };
  conflicts: EventConflictItem[];
  linkedRequisitions: Array<{
    id: string;
    code: string;
    eventTitle: string;
    eventDate: string;
    status: string;
    guestCount: number;
  }>;
  linkedFinanceEntries: Array<{
    id: string;
    code: string;
    entryType: string;
    title: string;
    totalAmountCents: number;
    issueDate: string;
  }>;
  linkedContracts?: Array<{
    id: string;
    code: string;
    title: string;
    status: string;
    version: number;
    finalAmountCents: number;
    signedAt: string | null;
  }>;
}
