import "server-only";
import { db } from "@/lib/db";
import { getAttendanceSettings } from "@/lib/attendanceData";
import { closeAttendance } from "@/lib/attendanceClose";
import { breakExcusedUntil, idleCheckOutAt } from "@/lib/breaks";

const BATCH = 500;

/**
 * Checks out staff whose browser has been quiet for the idle timeout: people who closed
 * the tab or shut the laptop, so nothing in the page could do it. The check-out is
 * recorded at their last activity, not at the time of the sweep. Someone on a break is
 * left alone until the break's allowance and a short grace have passed.
 */
export async function sweepIdle(now: Date = new Date()): Promise<{ closed: number }> {
  const { idleTimeoutMinutes } = await getAttendanceSettings();
  if (idleTimeoutMinutes <= 0) return { closed: 0 };

  const cutoff = new Date(now.getTime() - idleTimeoutMinutes * 60_000);
  const quiet = await db.attendance.findMany({
    where: { checkOutAt: null, user: { role: "STAFF" }, OR: [{ lastSeenAt: { lt: cutoff } }, { lastSeenAt: null, checkInAt: { lt: cutoff } }] },
    take: BATCH,
    select: {
      id: true,
      checkInAt: true,
      lastSeenAt: true,
      breaks: { where: { endedAt: null }, select: { startedAt: true, breakType: { select: { allowedMinutes: true } } } },
    },
  });

  let closed = 0;
  for (const day of quiet) {
    const onBreak = day.breaks[0];
    if (onBreak && now.getTime() < breakExcusedUntil(onBreak.startedAt, onBreak.breakType.allowedMinutes)) continue;
    if (await closeAttendance(day.id, idleCheckOutAt(day.lastSeenAt ?? day.checkInAt, day.checkInAt, now))) closed++;
  }
  return { closed };
}
