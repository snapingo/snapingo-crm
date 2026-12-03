import Link from "next/link";
import { requireSuperAdmin } from "@/lib/dal";
import { getAttendanceSettings } from "@/lib/attendanceData";
import { SettingsForm } from "@/components/admin/attendance/Forms";
import BreakSettings from "@/components/admin/attendance/BreakSettings";
import { db } from "@/lib/db";

export const metadata = { title: "Shift and office" };

export default async function AttendanceSettingsPage() {
  await requireSuperAdmin();
  const [s, breakTypes] = await Promise.all([getAttendanceSettings(), db.breakType.findMany({ orderBy: { order: "asc" } })]);
  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/super-admin/attendance" className="text-sm font-medium text-ink-500 hover:text-ink-900">
        Back to team attendance
      </Link>
      <h1 className="mt-2 font-heading text-2xl font-bold text-ink-900">Shift and office</h1>
      <p className="mt-1 text-sm text-ink-500">Lateness is counted from the shift start once the grace minutes are over. Check-in from the office needs the phone or laptop to be inside the allowed distance.</p>
      <div className="mt-6">
        <SettingsForm
          values={{
            shiftStart: s.shiftStart ?? "",
            shiftEnd: s.shiftEnd ?? "",
            graceMinutes: s.graceMinutes,
            halfDayBelowHours: s.halfDayBelowHours,
            weeklyOffDays: s.weeklyOffDays,
            officeName: s.officeName,
            officeAddress: s.officeAddress,
            officeRadiusM: s.officeRadiusM,
            maxAccuracyM: s.maxAccuracyM,
            annualLeaveDays: s.annualLeaveDays,
            idleTimeoutMinutes: s.idleTimeoutMinutes,
            breakHardLimitMinutes: s.breakHardLimitMinutes,
            trackingStartsOn: s.trackingStartsOn ?? "",
            officeLat: s.officeLat,
            officeLng: s.officeLng,
            roundRobinEnabled: s.roundRobinEnabled,
            roundRobinSkipAbsent: s.roundRobinSkipAbsent,
            requireOfficeLogin: s.requireOfficeLogin,
          }}
        />
      </div>
      <div className="mt-6">
        <BreakSettings types={breakTypes.map((t) => ({ id: t.id, name: t.name, allowedMinutes: t.allowedMinutes, isActive: t.isActive }))} />
      </div>
    </div>
  );
}
