import "server-only";
import { db } from "@/lib/db";
import { autoCheckInPlan } from "@/lib/attendanceRules";
import { nonEmployeeIds } from "@/lib/attendanceData";
import { todaysAttendance } from "@/lib/attendanceCheckIn";
import { getSignedInAt } from "@/lib/session";

export interface AttendancePrompt {
  /** A Super Admin needs no location. */
  anywhere: boolean;
}

/** What the panel should do on opening: null when there is nothing to mark. A failure here never stops the page. */
export async function attendancePrompt(userId: string): Promise<AttendancePrompt | null> {
  try {
    const [day, signedInAt, user] = await Promise.all([
      todaysAttendance(userId),
      getSignedInAt(),
      db.staffUser.findUnique({ where: { id: userId }, select: { isSuperAdmin: true } }),
    ]);
    if ((await nonEmployeeIds()).includes(userId)) return null;
    return autoCheckInPlan(day, signedInAt) === "none" ? null : { anywhere: !!user?.isSuperAdmin };
  } catch {
    return null;
  }
}
