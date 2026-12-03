import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { getAttendanceSettings } from "@/lib/attendanceData";
import { closeAttendance } from "@/lib/attendanceClose";
import { breakExcusedUntil, idleCheckOutAt, minutesBetween } from "@/lib/breaks";

const BATCH = 500;

/**
 * What the page cannot be trusted to do, run every few minutes:
 * - a running break that brings the day's break time to the limit ends the day;
 * - someone quiet for the idle timeout (tab closed, laptop shut) is checked out at
 *   their last activity. A running break excuses them up to the break limit.
 * There is no check-out at the shift end: sales work late and that time counts.
 * Super Admins are not signed out for being quiet or for break time.
 */
export async function sweepAttendance(now: Date = new Date()): Promise<{ breakLimit: number; idle: number }> {
  const { idleTimeoutMinutes, breakHardLimitMinutes } = await getAttendanceSettings();
  const result = { breakLimit: 0, idle: 0 };

  const onBreak = await db.attendance.findMany({
    where: { checkOutAt: null, user: { isSuperAdmin: false }, breaks: { some: { endedAt: null } } },
    take: BATCH,
    select: { id: true, userId: true, breaks: { select: { startedAt: true, endedAt: true } } },
  });
  for (const day of onBreak) {
    const used = day.breaks.reduce((n, b) => n + minutesBetween(b.startedAt, b.endedAt ?? now), 0);
    if (used >= breakHardLimitMinutes && (await closeAttendance(day.id, now, "break_limit"))) {
      result.breakLimit++;
      await audit(day.userId, { action: "attendance.break_limit_signout", entity: "staff", entityId: day.userId, summary: `Signed out: break time reached the ${breakHardLimitMinutes} minute limit for the day` });
    }
  }

  if (idleTimeoutMinutes <= 0) return result;
  const cutoff = new Date(now.getTime() - idleTimeoutMinutes * 60_000);
  const quiet = await db.attendance.findMany({
    where: { checkOutAt: null, user: { isSuperAdmin: false }, OR: [{ lastSeenAt: { lt: cutoff } }, { lastSeenAt: null, checkInAt: { lt: cutoff } }] },
    take: BATCH,
    select: { id: true, userId: true, checkInAt: true, lastSeenAt: true, breaks: { where: { endedAt: null }, select: { startedAt: true } } },
  });
  for (const day of quiet) {
    const running = day.breaks[0];
    if (running && now.getTime() < breakExcusedUntil(running.startedAt, breakHardLimitMinutes)) continue;
    if (await closeAttendance(day.id, idleCheckOutAt(day.lastSeenAt ?? day.checkInAt, day.checkInAt, now), "idle")) {
      result.idle++;
      await audit(day.userId, { action: "attendance.idle_signout", entity: "staff", entityId: day.userId, summary: `Checked out after ${idleTimeoutMinutes} minutes without activity` });
    }
  }
  return result;
}
