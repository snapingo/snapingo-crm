-- AlterTable
ALTER TABLE "AttendanceSetting" ADD COLUMN     "idleTimeoutMinutes" INTEGER NOT NULL DEFAULT 30;

-- AlterTable
ALTER TABLE "Attendance" ADD COLUMN     "breakMinutes" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "lastSeenAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "BreakType" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "allowedMinutes" INTEGER NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "BreakType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BreakLog" (
    "id" TEXT NOT NULL,
    "attendanceId" TEXT NOT NULL,
    "breakTypeId" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "BreakLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BreakLog_attendanceId_idx" ON "BreakLog"("attendanceId");

-- CreateIndex
CREATE INDEX "BreakLog_endedAt_idx" ON "BreakLog"("endedAt");

-- AddForeignKey
ALTER TABLE "BreakLog" ADD CONSTRAINT "BreakLog_attendanceId_fkey" FOREIGN KEY ("attendanceId") REFERENCES "Attendance"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BreakLog" ADD CONSTRAINT "BreakLog_breakTypeId_fkey" FOREIGN KEY ("breakTypeId") REFERENCES "BreakType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Break tables are private, like the rest of attendance
ALTER TABLE "BreakType" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BreakLog" ENABLE ROW LEVEL SECURITY;

-- The two breaks the owner chose: lunch 45 minutes, tea 15 minutes (editable by a Super Admin)
INSERT INTO "BreakType" ("id", "name", "allowedMinutes", "order") VALUES ('break_lunch', 'Lunch', 45, 0), ('break_tea', 'Tea', 15, 1);
