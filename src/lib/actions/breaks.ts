"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/dal";
import { deleteSession } from "@/lib/session";
import { audit } from "@/lib/audit";
import { asDate, getAttendanceSettings } from "@/lib/attendanceData";
import { istDate } from "@/lib/attendanceRules";
import { closeAttendance } from "@/lib/attendanceClose";
import { idleCheckOutAt, minutesBetween } from "@/lib/breaks";
import type { FormState } from "@/lib/actions/admin-leads";

// A person's own breaks, the heartbeat that says their browser is active, and the
// sign-out that follows too long without either. Everything here acts on the
// signed-in person's own open day, never on anyone else's.

const refresh = () => {
  for (const base of ["/admin", "/staff", "/super-admin"]) revalidatePath(`${base}/attendance`);
};

const openDay = async (userId: string) =>
  db.attendance.findFirst({ where: { userId, workDate: asDate(istDate(new Date())), checkOutAt: null }, select: { id: true, checkInAt: true } });

export async function startBreakAction(breakTypeId: string): Promise<FormState> {
  const session = await requireSession(["ADMIN", "STAFF"]);
  const day = await openDay(session.userId);
  if (!day) return { error: "Check in first." };
  const { breakHardLimitMinutes } = await getAttendanceSettings();
  const taken = await db.breakLog.findMany({ where: { attendanceId: day.id, endedAt: { not: null } }, select: { startedAt: true, endedAt: true } });
  if (taken.reduce((n, b) => n + minutesBetween(b.startedAt, b.endedAt!), 0) >= breakHardLimitMinutes) {
    return { error: `You have used all ${breakHardLimitMinutes} minutes of break time for today.` };
  }
  const type = await db.breakType.findFirst({ where: { id: breakTypeId, isActive: true }, select: { name: true } });
  if (!type) return { error: "That kind of break is not available." };
  if (await db.breakLog.findFirst({ where: { attendanceId: day.id, endedAt: null }, select: { id: true } })) {
    return { error: "You are already on a break. End it first." };
  }
  await db.breakLog.create({ data: { attendanceId: day.id, breakTypeId } });
  await db.attendance.update({ where: { id: day.id }, data: { lastSeenAt: new Date() } });
  refresh();
  return { success: `${type.name} break started.` };
}

export async function endBreakAction(): Promise<FormState> {
  const session = await requireSession(["ADMIN", "STAFF"]);
  const day = await openDay(session.userId);
  if (!day) return { error: "You are not checked in." };
  const running = await db.breakLog.findFirst({ where: { attendanceId: day.id, endedAt: null }, include: { breakType: true } });
  if (!running) return { error: "You are not on a break." };

  const endedAt = new Date();
  const minutes = minutesBetween(running.startedAt, endedAt);
  // Claim the break first: a second press (or a second tab) finds nothing to end and adds nothing.
  const claimed = await db.breakLog.updateMany({ where: { id: running.id, endedAt: null }, data: { endedAt } });
  if (claimed.count === 0) return { error: "You are not on a break." };
  await db.attendance.update({ where: { id: day.id }, data: { breakMinutes: { increment: minutes }, lastSeenAt: endedAt } });

  const usedToday = await db.breakLog.findMany({ where: { attendanceId: day.id, breakTypeId: running.breakTypeId, endedAt: { not: null } }, select: { startedAt: true, endedAt: true } });
  const used = usedToday.reduce((n, b) => n + minutesBetween(b.startedAt, b.endedAt!), 0);
  refresh();
  const over = used - running.breakType.allowedMinutes;
  if (over > 0) {
    // Recorded once a day, for the Super Admin's audit log.
    const first = await db.attendance.updateMany({ where: { id: day.id, breakWarnedAt: null }, data: { breakWarnedAt: endedAt } });
    if (first.count > 0) await audit(session, { action: "attendance.break_over", entity: "staff", entityId: session.userId, summary: `Went over the ${running.breakType.name} break: ${used} of ${running.breakType.allowedMinutes} minutes` });
  }
  return { success: over > 0 ? `Break ended. You have used ${used} of ${running.breakType.allowedMinutes} minutes of ${running.breakType.name}, ${over} over.` : `Break ended. ${used} of ${running.breakType.allowedMinutes} minutes of ${running.breakType.name} used.` };
}

/** Says "this person's browser is active". Cheap and idempotent; it is what lets the sweep check out people who closed the tab. */
export async function heartbeatAction(): Promise<void> {
  const session = await requireSession(["ADMIN", "STAFF"]);
  await db.attendance.updateMany({ where: { userId: session.userId, workDate: asDate(istDate(new Date())), checkOutAt: null }, data: { lastSeenAt: new Date() } });
}

/**
 * Signs the person out after the idle timeout and checks them out at their last activity.
 * The browser reports when that was; the time is clamped between check-in and now, so a
 * wrong value can only move the person's own check-out within their own day.
 */
export async function idleSignOutAction(lastActivityIso: string): Promise<void> {
  const session = await requireSession(["ADMIN", "STAFF"]);
  const settings = await getAttendanceSettings();
  const parsed = new Date(lastActivityIso);
  const lastActivity = Number.isNaN(parsed.getTime()) ? new Date() : parsed;

  const day = await openDay(session.userId);
  if (day) {
    await closeAttendance(day.id, idleCheckOutAt(lastActivity, day.checkInAt, new Date()), "idle");
    await audit(session, { action: "attendance.idle_signout", entity: "staff", entityId: session.userId, summary: `Signed out and checked out after ${settings.idleTimeoutMinutes} minutes without activity` });
  }
  await deleteSession();
  redirect(`/${session.role === "ADMIN" ? "admin" : "staff"}/login?idle=1`);
}
