-- AlterTable
ALTER TABLE "Attendance" ADD COLUMN     "awayMinutes" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "checkOutReason" TEXT,
ADD COLUMN     "breakWarnedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "AttendanceSetting" ADD COLUMN     "breakHardLimitMinutes" INTEGER NOT NULL DEFAULT 100;
