-- Calls made or received from a staff member's own phone, written down by them
-- after the call. New enums and a new table only; nothing existing is altered
-- except the foreign keys the new table adds. Row Level Security is switched on
-- so Supabase's public API cannot read it; the app's role bypasses RLS.

-- CreateEnum
CREATE TYPE "CallDirection" AS ENUM ('OUTGOING', 'INCOMING');

-- CreateEnum
CREATE TYPE "CallOutcome" AS ENUM ('CONNECTED', 'NOT_PICKED', 'BUSY', 'SWITCHED_OFF', 'MISSED');

-- CreateTable
CREATE TABLE "CallLog" (
    "id" TEXT NOT NULL,
    "leadId" TEXT,
    "userId" TEXT NOT NULL,
    "direction" "CallDirection" NOT NULL,
    "counterparty" TEXT NOT NULL,
    "outcome" "CallOutcome" NOT NULL,
    "durationSec" INTEGER,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CallLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CallLog_userId_startedAt_idx" ON "CallLog"("userId", "startedAt");

-- CreateIndex
CREATE INDEX "CallLog_leadId_startedAt_idx" ON "CallLog"("leadId", "startedAt");

-- CreateIndex
CREATE INDEX "CallLog_startedAt_idx" ON "CallLog"("startedAt");

-- AddForeignKey
ALTER TABLE "CallLog" ADD CONSTRAINT "CallLog_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CallLog" ADD CONSTRAINT "CallLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "StaffUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;



-- Keep the Data API away from it
ALTER TABLE "CallLog" ENABLE ROW LEVEL SECURITY;
