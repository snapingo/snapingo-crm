import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { asDate, getAttendanceSettings, holidaySet, nonEmployeeIds } from "@/lib/attendanceData";
import { checkOffice, istDate, isWorkingDay, lateMinutes, type LocationReading } from "@/lib/attendanceRules";
import { minutesBetween } from "@/lib/breaks";

// The one place a day is started or reopened, used by the automatic check-in and the
// button alike, so both apply the same location rule.

export type CheckInResult = { ok: true; message: string } | { ok: false; error: string };

export const todaysAttendance = (userId: string, now = new Date()) =>
  db.attendance.findUnique({ where: { userId_workDate: { userId, workDate: asDate(istDate(now)) } } });

/**
 * Always records the day. At the office (inside the radius with a clear enough reading)
 * or with an approved work-from-outside request it is a clean check-in; otherwise it is
 * recorded as a plain check-in that the Super Admin sees flagged. A Super Admin may be
 * anywhere. Reopening a day
 * keeps the arrival time and late minutes, and counts the gap as time away.
 */
export async function checkIn(userId: string, reading: LocationReading | undefined): Promise<CheckInResult> {
  const now = new Date();
  const today = istDate(now);
  const user = await db.staffUser.findUnique({ where: { id: userId }, select: { isSuperAdmin: true, isActive: true } });
  if (!user?.isActive) return { ok: false, error: "Your account is not active." };

  if ((await nonEmployeeIds()).includes(userId)) return { ok: false, error: "Attendance is not kept for your account." };

  const existing = await todaysAttendance(userId, now);
  if (existing && !existing.checkOutAt) return { ok: false, error: "You are already checked in today." };

  const settings = await getAttendanceSettings();
  let method: "OFFICE_CHECK" | "REMOTE_APPROVED" | "SELF_CHECK_IN" = "SELF_CHECK_IN";
  let distanceM: number | undefined;

  // Location decides how the day is labelled, never whether it is recorded: a vague
  // reading, a blocked browser or an office position nobody has saved yet must not leave
  // a person unmarked. Anything but a confirmed office reading (or an approved request to
  // work outside) is shown to the Super Admin as "outside / not confirmed" (see locationNote).
  let flagged = false;
  if (!user.isSuperAdmin) {
    const office = { lat: settings.officeLat, lng: settings.officeLng, radiusM: settings.officeRadiusM, maxAccuracyM: settings.maxAccuracyM };
    const result = checkOffice(office, reading);
    if (result.ok) {
      method = "OFFICE_CHECK";
      distanceM = result.distanceM;
    } else {
      distanceM = result.distanceM;
      const approved = await db.remoteSigninRequest.findFirst({ where: { userId, workDate: asDate(today), state: "APPROVED" }, select: { id: true } });
      if (approved) method = "REMOTE_APPROVED";
      else flagged = true;
    }
  }

  if (existing) {
    // Matching on the old check-out means a second tab cannot add the time away twice.
    await db.attendance.updateMany({
      where: { id: existing.id, checkOutAt: existing.checkOutAt },
      data: { checkOutAt: null, checkOutReason: null, lastSeenAt: now, awayMinutes: { increment: minutesBetween(existing.checkOutAt!, now) } },
    });
    return { ok: true, message: "Welcome back. Your day is open again." };
  }

  // Nobody is late on a weekly off or a holiday.
  const working = isWorkingDay(today, settings.weeklyOffDays, await holidaySet(today, today));
  try {
    await db.attendance.create({
      data: {
        userId,
        workDate: asDate(today),
        checkInAt: now,
        method,
        lateMinutes: working ? lateMinutes(settings.shiftStart, settings.graceMinutes, now) : 0,
        lat: reading?.lat,
        lng: reading?.lng,
        accuracyM: reading ? Math.round(reading.accuracy) : undefined,
        distanceM,
        lastSeenAt: now,
      },
    });
  } catch (error) {
    // Only a second tab winning the race means the day is recorded; anything else is a real failure.
    if ((error as { code?: string }).code !== "P2002") throw error;
    return { ok: true, message: "Your attendance is marked." };
  }
  if (method === "REMOTE_APPROVED") return { ok: true, message: "Attendance marked (approved work from outside)." };
  return { ok: true, message: flagged ? "Attendance marked. Your location could not be confirmed at the office, so your Super Admin will see it as outside." : "Attendance marked." };
}

/** Keeps the reason a check-in was refused, once a day per reason, so a Super Admin can see why someone is not marked. */
export async function recordCheckInFailure(userId: string, reason: string): Promise<void> {
  // Distances differ by a few metres on every try; compare without the digits.
  const kind = (text: string) => text.replace(/\d+/g, "");
  const summary = `Check-in not recorded: ${reason}`.slice(0, 300);
  const since = new Date(`${istDate(new Date())}T00:00:00+05:30`);
  const earlier = await db.auditLog.findMany({ where: { actorId: userId, action: "attendance.check_in_failed", createdAt: { gte: since } }, select: { summary: true } });
  if (earlier.some((e) => kind(e.summary) === kind(summary))) return;
  await audit(userId, { action: "attendance.check_in_failed", entity: "staff", entityId: userId, summary });
}
