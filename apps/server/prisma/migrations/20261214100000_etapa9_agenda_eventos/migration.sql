-- CreateTable
CREATE TABLE "EventVenue" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "name" TEXT NOT NULL,
    "isOwnSpace" BOOLEAN NOT NULL DEFAULT true,
    "capacityGuests" INTEGER NOT NULL DEFAULT 150,
    "turnaroundMinutes" INTEGER NOT NULL DEFAULT 60,
    "defaultFeeCents" INTEGER NOT NULL DEFAULT 0,
    "address" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "BuffetEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyId" TEXT NOT NULL DEFAULT 'singleton',
    "code" TEXT NOT NULL DEFAULT '',
    "title" TEXT NOT NULL,
    "eventType" TEXT NOT NULL DEFAULT 'Aniversário Infantil',
    "status" TEXT NOT NULL DEFAULT 'confirmado',
    "clientId" TEXT NOT NULL,
    "clientEventRecordId" TEXT,
    "consultantId" TEXT,
    "packageId" TEXT,
    "venueId" TEXT,
    "costCenterId" TEXT,
    "venueMode" TEXT NOT NULL DEFAULT 'salao_proprio',
    "venueName" TEXT NOT NULL DEFAULT 'Salão Principal ZiNC Buffet',
    "venueAddress" TEXT NOT NULL DEFAULT '',
    "eventDate" TEXT NOT NULL,
    "startTime" TEXT NOT NULL DEFAULT '19:00',
    "endTime" TEXT NOT NULL DEFAULT '23:30',
    "setupMinutes" INTEGER NOT NULL DEFAULT 120,
    "preReservationExpiresAt" TEXT NOT NULL DEFAULT '',
    "adultsCount" INTEGER NOT NULL DEFAULT 80,
    "childrenCount" INTEGER NOT NULL DEFAULT 20,
    "guestCount" INTEGER NOT NULL DEFAULT 100,
    "staffPlannedCount" INTEGER NOT NULL DEFAULT 6,
    "honoreeName" TEXT NOT NULL DEFAULT '',
    "themeOrColors" TEXT NOT NULL DEFAULT '',
    "contractedAmountCents" INTEGER NOT NULL DEFAULT 0,
    "paidAmountCents" INTEGER NOT NULL DEFAULT 0,
    "menuNotes" TEXT NOT NULL DEFAULT '',
    "logisticsNotes" TEXT NOT NULL DEFAULT '',
    "internalNotes" TEXT NOT NULL DEFAULT '',
    "cancelReason" TEXT NOT NULL DEFAULT '',
    "conflictOverrideByName" TEXT NOT NULL DEFAULT '',
    "createdByUserId" TEXT,
    "createdByName" TEXT NOT NULL DEFAULT '',
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "BuffetEvent_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "BuffetEvent_consultantId_fkey" FOREIGN KEY ("consultantId") REFERENCES "CommercialConsultant" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "BuffetEvent_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "BuffetPackage" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "BuffetEvent_venueId_fkey" FOREIGN KEY ("venueId") REFERENCES "EventVenue" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "BuffetEvent_costCenterId_fkey" FOREIGN KEY ("costCenterId") REFERENCES "CostCenter" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "BuffetEventChecklistItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "eventId" TEXT NOT NULL,
    "phase" TEXT NOT NULL DEFAULT 'D-7',
    "title" TEXT NOT NULL,
    "dueDate" TEXT NOT NULL DEFAULT '',
    "responsibleName" TEXT NOT NULL DEFAULT '',
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "completedAt" DATETIME,
    "completedByName" TEXT NOT NULL DEFAULT '',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BuffetEventChecklistItem_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "BuffetEvent" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "BuffetEventTimelineItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "eventId" TEXT NOT NULL,
    "time" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "responsibleName" TEXT NOT NULL DEFAULT '',
    "durationMinutes" INTEGER NOT NULL DEFAULT 30,
    "notes" TEXT NOT NULL DEFAULT '',
    "done" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BuffetEventTimelineItem_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "BuffetEvent" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "BuffetEventGuest" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "eventId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "ageGroup" TEXT NOT NULL DEFAULT 'adulto',
    "tableLabel" TEXT NOT NULL DEFAULT '',
    "rsvpStatus" TEXT NOT NULL DEFAULT 'confirmado',
    "dietaryNotes" TEXT NOT NULL DEFAULT '',
    "checkedIn" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "BuffetEventGuest_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "BuffetEvent" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "EventVenue_companyId_name_idx" ON "EventVenue"("companyId", "name");

-- CreateIndex
CREATE INDEX "EventVenue_active_idx" ON "EventVenue"("active");

-- CreateIndex
CREATE INDEX "BuffetEvent_companyId_eventDate_idx" ON "BuffetEvent"("companyId", "eventDate");

-- CreateIndex
CREATE INDEX "BuffetEvent_status_idx" ON "BuffetEvent"("status");

-- CreateIndex
CREATE INDEX "BuffetEvent_clientId_idx" ON "BuffetEvent"("clientId");

-- CreateIndex
CREATE INDEX "BuffetEvent_venueId_idx" ON "BuffetEvent"("venueId");

-- CreateIndex
CREATE INDEX "BuffetEvent_code_idx" ON "BuffetEvent"("code");

-- CreateIndex
CREATE INDEX "BuffetEventChecklistItem_eventId_idx" ON "BuffetEventChecklistItem"("eventId");

-- CreateIndex
CREATE INDEX "BuffetEventTimelineItem_eventId_idx" ON "BuffetEventTimelineItem"("eventId");

-- CreateIndex
CREATE INDEX "BuffetEventGuest_eventId_idx" ON "BuffetEventGuest"("eventId");
