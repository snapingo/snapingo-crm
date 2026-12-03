-- AlterTable
ALTER TABLE "AttendanceSetting" ADD COLUMN     "nonEmployeeIds" TEXT[] DEFAULT ARRAY[]::TEXT[];
