import "server-only";
import { db } from "@/lib/db";
import { approvedLeaveDays, asDate, getAttendanceSettings, holidaySet, todayIst, ymd } from "@/lib/attendanceData";
import { computePayslip, monthDays, type PayslipFigures } from "@/lib/payroll";
import { leaveForYear } from "@/lib/leaveData";
import { netWorkedMinutes } from "@/lib/breaks";

/** A valid "yyyy-mm" that is not in the future (India time). */
export function isPayableMonth(month: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(month) && month <= todayIst().slice(0, 7);
}

export const monthName = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });

/** The figures for each of these people for the month, worked out from attendance, holidays and approved leave. */
export async function figuresFor(
  month: string,
  profiles: { userId: string; monthlySalary: number; effectiveFrom: Date }[],
): Promise<Map<string, PayslipFigures>> {
  const days = monthDays(month);
  const from = days[0];
  const to = days[days.length - 1];
  const [settings, holidays, leave, yearLeave, records] = await Promise.all([
    getAttendanceSettings(),
    holidaySet(from, to),
    approvedLeaveDays(from, to),
    leaveForYear(month.slice(0, 4), profiles.map((p) => p.userId)),
    db.attendance.findMany({
      where: { userId: { in: profiles.map((p) => p.userId) }, workDate: { gte: asDate(from), lte: asDate(to) } },
      select: { userId: true, workDate: true, lateMinutes: true, checkInAt: true, checkOutAt: true, breakMinutes: true, awayMinutes: true },
    }),
  ]);
  const now = new Date();
  const byUser = new Map<string, Map<string, { lateMinutes: number; workedMinutes: number }>>();
  for (const r of records) {
    const m = byUser.get(r.userId) ?? new Map();
    m.set(ymd(r.workDate), { lateMinutes: r.lateMinutes, workedMinutes: netWorkedMinutes(r, now) });
    byUser.set(r.userId, m);
  }
  const out = new Map<string, PayslipFigures>();
  for (const p of profiles) {
    out.set(
      p.userId,
      computePayslip({
        month,
        today: todayIst(),
        monthlySalary: p.monthlySalary,
        effectiveFrom: ymd(p.effectiveFrom),
        trackingFrom: settings.trackingStartsOn,
        weeklyOff: settings.weeklyOffDays,
        holidays,
        leaveDays: leave.get(p.userId) ?? new Set(),
        unpaidLeaveByDate: yearLeave.byUser.get(p.userId)?.unpaidByDate ?? new Map(),
        records: byUser.get(p.userId) ?? new Map(),
        halfDayBelowHours: settings.halfDayBelowHours,
      }),
    );
  }
  return out;
}
