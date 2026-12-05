CREATE TABLE "CalendarEvent" (
    "ownerId" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "date" VARCHAR(10) NOT NULL,
    "start" VARCHAR(5) NOT NULL,
    "end" VARCHAR(5) NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "color" VARCHAR(20) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "CalendarEvent_pkey" PRIMARY KEY ("ownerId", "id")
);

CREATE INDEX "CalendarEvent_ownerId_date_idx"
ON "CalendarEvent"("ownerId", "date");
