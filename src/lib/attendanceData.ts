import "server-only";
import { db } from "@/lib/db";
import { eachDay, istDate } from "@/lib/attendanceRules";

export const ymd = (d: Date) => d.toISOString().slice(0, 10);
export const asDate = (s: string) => new Date(`${s}T00:00:00Z`);

/** The one settings row, created on first use if it is somehow missing. */
export async function getAttendanceSettings() {
  return (
    (await db.attendanceSetting.findUnique({ where: { id: "default" } })) ??
    (await db.attendanceSetting.create({ data: { id: "default" } }))
  );
}

export async function holidaySet(from: string, to: string): Promise<Set<string>> {
  const rows = await db.holiday.findMany({ where: { date: { gte: asDate(from), lte: asDate(to) } }, select: { date: true } });
  return new Set(rows.map((r) => ymd(r.date)));
}

/** Days each person has approved leave, within a window, as "yyyy-mm-dd" sets keyed by user (half days count as leave days too). */
export async function approvedLeaveDays(from: string, to: string, userId?: string): Promise<Map<string, Set<string>>> {
  const leaves = await db.leaveRequest.findMany({
    where: { state: "APPROVED", fromDate: { lte: asDate(to) }, toDate: { gte: asDate(from) }, ...(userId && { userId }) },
    select: { userId: true, fromDate: true, toDate: true },
  });
  const out = new Map<string, Set<string>>();
  for (const l of leaves) {
    const set = out.get(l.userId) ?? new Set<string>();
    for (const d of eachDay(ymd(l.fromDate) < from ? from : ymd(l.fromDate), ymd(l.toDate) > to ? to : ymd(l.toDate))) set.add(d);
    out.set(l.userId, set);
  }
  return out;
}

/** Marks requests nobody answered in time. Cheap, so every page that lists them calls it first. */
export async function expireStaleRemoteRequests() {
  await db.remoteSigninRequest.updateMany({ where: { state: "PENDING", expiresAt: { lt: new Date() } }, data: { state: "EXPIRED" } });
}

/** Things waiting for a Super Admin: sign-in-from-outside requests and leave. */
export async function countApprovalsPending(): Promise<number> {
  await expireStaleRemoteRequests();
  const [remote, leave] = await Promise.all([
    db.remoteSigninRequest.count({ where: { state: "PENDING" } }),
    db.leaveRequest.count({ where: { state: "PENDING" } }),
  ]);
  return remote + leave;
}

export const todayIst = () => istDate(new Date());

/** Senior people who sign in to the CRM but are not employees. */
export async function nonEmployeeIds(): Promise<string[]> {
  return (await getAttendanceSettings()).nonEmployeeIds ?? [];
}

/** People whose attendance is watched: active staff and admins (Super Admins can check in but are not listed as absent). */
export async function trackedUsers() {
  return db.staffUser.findMany({
    where: { isActive: true, isSuperAdmin: false, id: { notIn: await nonEmployeeIds() } },
    select: { id: true, name: true, role: true, jobRole: true },
    orderBy: { name: "asc" },
  });
}
