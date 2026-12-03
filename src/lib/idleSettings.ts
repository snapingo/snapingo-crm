import "server-only";
import { db } from "@/lib/db";
import { getAttendanceSettings, nonEmployeeIds } from "@/lib/attendanceData";
import { breakExcusedUntil } from "@/lib/breaks";

/** The idle sign-out for this account: none for a Super Admin. If it cannot be read the page still opens, without it. */
export async function idleSettings(userId: string) {
  try {
    const user = await db.staffUser.findUnique({ where: { id: userId }, select: { isSuperAdmin: true } });
    if (!user || user.isSuperAdmin || (await nonEmployeeIds()).includes(userId)) return undefined;
    const [settings, running] = await Promise.all([
      getAttendanceSettings(),
      db.breakLog.findFirst({ where: { endedAt: null, attendance: { userId, checkOutAt: null } }, select: { startedAt: true } }),
    ]);
    return { timeoutMinutes: settings.idleTimeoutMinutes, breakExcusedUntilMs: running ? breakExcusedUntil(running.startedAt, settings.breakHardLimitMinutes) : null };
  } catch {
    return undefined;
  }
}
