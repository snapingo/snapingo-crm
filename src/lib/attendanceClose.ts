import "server-only";
import { db } from "@/lib/db";
import { minutesBetween } from "@/lib/breaks";

export type CheckOutReason = "manual" | "idle" | "break_limit";

/**
 * Ends a person's day at `at`: any break still running is closed at the same moment
 * and its minutes added to the day's break total, and the check-out is recorded. One
 * transaction, so the break total and the check-out always agree. Does nothing if the
 * day is already closed (a second caller loses the race harmlessly).
 */
export async function closeAttendance(attendanceId: string, at: Date, reason: CheckOutReason): Promise<boolean> {
  return db.$transaction(async (tx) => {
    const day = await tx.attendance.findUnique({ where: { id: attendanceId }, select: { checkOutAt: true } });
    if (!day || day.checkOutAt) return false;

    const running = await tx.breakLog.findMany({ where: { attendanceId, endedAt: null }, select: { id: true, startedAt: true } });
    let extra = 0;
    for (const b of running) {
      const endedAt = at > b.startedAt ? at : b.startedAt;
      extra += minutesBetween(b.startedAt, endedAt);
      await tx.breakLog.update({ where: { id: b.id }, data: { endedAt } });
    }
    await tx.attendance.update({ where: { id: attendanceId }, data: { checkOutAt: at, checkOutReason: reason, breakMinutes: { increment: extra } } });
    return true;
  });
}
