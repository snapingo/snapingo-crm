-- Yearly paid leave (12 days by default) and how much of a payslip's leave went beyond it.
ALTER TABLE "AttendanceSetting" ADD COLUMN "annualLeaveDays" INTEGER NOT NULL DEFAULT 12;
ALTER TABLE "Payslip" ADD COLUMN "unpaidLeaveDays" DOUBLE PRECISION NOT NULL DEFAULT 0;
