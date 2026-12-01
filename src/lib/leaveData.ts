import "server-only";
import { db } from "@/lib/db";
import { asDate, getAttendanceSettings, holidaySet, ymd } from "@/lib/attendanceData";
import { leaveWeights, splitPaid, type PaidSplit } from "@/lib/leaveBalance";

export interface YearLeave {
  annualDays: number;
  /** Approved leave this year, per person, split into paid and unpaid. People with no leave are absent from the map. */
  byUser: Map<string, PaidSplit>;
}

/** Approved leave in a calendar year, spent against the yearly paid balance. One batch of queries for everyone asked about. */
export async function leaveForYear(year: string, userIds?: readonly string[]): Promise<YearLeave> {
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;
  const [settings, holidays, leaves] = await Promise.all([
    getAttendanceSettings(),
    holidaySet(from, to),
    db.leaveRequest.findMany({
      where: { state: "APPROVED", fromDate: { gte: asDate(from) }, toDate: { lte: asDate(to) }, ...(userIds && { userId: { in: [...userIds] } }) },
      select: { userId: true, fromDate: true, toDate: true, halfDay: true },
    }),
  ]);

  const spansByUser = new Map<string, { fromDate: string; toDate: string; halfDay: boolean }[]>();
  for (const l of leaves) {
    const spans = spansByUser.get(l.userId) ?? [];
    spans.push({ fromDate: ymd(l.fromDate), toDate: ymd(l.toDate), halfDay: l.halfDay });
    spansByUser.set(l.userId, spans);
  }
  const byUser = new Map<string, PaidSplit>();
  for (const [userId, spans] of spansByUser) byUser.set(userId, splitPaid(leaveWeights(spans, settings.weeklyOffDays, holidays), settings.annualLeaveDays));
  return { annualDays: settings.annualLeaveDays, byUser };
}

/** Days of a person's leave still waiting for a decision this year (their other pending requests). */
export async function pendingLeaveDays(userId: string, year: string): Promise<number> {
  const pending = await db.leaveRequest.aggregate({
    where: { userId, state: "PENDING", fromDate: { gte: asDate(`${year}-01-01`) }, toDate: { lte: asDate(`${year}-12-31`) } },
    _sum: { days: true },
  });
  return pending._sum.days ?? 0;
}
