"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSession, requireSuperAdmin } from "@/lib/dal";
import { approvalRequestEmail } from "@/lib/emailTemplates";
import { appUrl } from "@/lib/appUrl";
import { asDate, expireStaleRemoteRequests, getAttendanceSettings, holidaySet } from "@/lib/attendanceData";
import {
  countLeaveDays,
  istDate,
  isRealDate,
  parseHolidayGrid,
  clockMinutes,
  autoCheckInPlan,
} from "@/lib/attendanceRules";
import { readGrid, ImportFileError } from "@/lib/leadImportFile";
import type { FormState } from "@/lib/actions/admin-leads";
import { audit } from "@/lib/audit";
import { askToWorkOutside, emailSuperAdmins, REMOTE_REQUEST_MINUTES } from "@/lib/remoteRequests";
import { reportError } from "@/lib/logger";
import { leaveForYear, pendingLeaveDays } from "@/lib/leaveData";
import { daysBeyondBalance, formatDays } from "@/lib/leaveBalance";
import { closeAttendance } from "@/lib/attendanceClose";
import { checkIn, recordCheckInFailure, todaysAttendance } from "@/lib/attendanceCheckIn";
import { getSignedInAt } from "@/lib/session";

// Anyone signed in can mark their own attendance; deciding on requests and
// changing the office or shift is for Super Admins only (requireSuperAdmin
// re-reads the flag from the database every time).


function refresh() {
  for (const base of ["/admin", "/staff", "/super-admin"]) {
    revalidatePath(`${base}/attendance`);
    revalidatePath(base);
  }
}

const num = (v: FormDataEntryValue | null) => {
  if (v === null || v === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
};

function readingFrom(fd: FormData) {
  const lat = num(fd.get("lat"));
  const lng = num(fd.get("lng"));
  const accuracy = num(fd.get("accuracy"));
  return lat !== undefined && lng !== undefined && accuracy !== undefined && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
    ? { lat, lng, accuracy }
    : undefined;
}

// ------------------------------------------------------------------ own day

/** The Check in button. The rules live in attendanceCheckIn.ts. */
export async function checkInAction(formData: FormData): Promise<FormState> {
  const session = await requireSession(["ADMIN", "STAFF"]);
  const result = await checkIn(session.userId, readingFrom(formData));
  if (!result.ok) {
    await recordCheckInFailure(session.userId, result.error);
    return { error: result.error };
  }
  refresh();
  return { success: result.message };
}

/**
 * Run by the panel when it opens: marks attendance without a button press. Whether
 * there is anything to do is decided here, not by the browser. `problem` is why the
 * browser could not read a location, kept so the failure can be explained later.
 */
export async function autoCheckInAction(formData: FormData): Promise<FormState> {
  const session = await requireSession(["ADMIN", "STAFF"]);
  const [day, signedInAt] = await Promise.all([todaysAttendance(session.userId), getSignedInAt()]);
  if (autoCheckInPlan(day, signedInAt) === "none") return undefined;

  const reading = readingFrom(formData);
  const result = await checkIn(session.userId, reading);
  if (!result.ok) {
    const problem = String(formData.get("problem") ?? "").trim().slice(0, 200);
    const error = !reading && problem ? problem : result.error;
    await recordCheckInFailure(session.userId, error);
    return { error };
  }
  refresh();
  return { success: result.message };
}

export async function checkOutAction(): Promise<FormState> {
  const session = await requireSession(["ADMIN", "STAFF"]);
  const today = istDate(new Date());
  const day = await db.attendance.findFirst({ where: { userId: session.userId, workDate: asDate(today), checkOutAt: null }, select: { id: true } });
  if (!day || !(await closeAttendance(day.id, new Date(), "manual"))) return { error: "You are not checked in." };
  refresh();
  return { success: "Checked out. See you tomorrow." };
}

/**
 * A Super Admin marks someone present for a day with no record: a person who could not
 * check in, or a day lost before check-ins stopped being refused. Written as a normal
 * shift (or, for today, an open day), clearly labelled as hand-made in the audit log.
 */
export async function markPresentAction(userId: string, date: string): Promise<FormState> {
  const session = await requireSuperAdmin();
  const today = istDate(new Date());
  if (!isRealDate(date) || date > today) return { error: "Choose a day that has started." };
  const [person, settings, existing] = await Promise.all([
    db.staffUser.findUnique({ where: { id: userId }, select: { name: true, isActive: true } }),
    getAttendanceSettings(),
    db.attendance.findUnique({ where: { userId_workDate: { userId, workDate: asDate(date) } }, select: { id: true } }),
  ]);
  if (!person?.isActive) return { error: "That account is not active." };
  if ((settings.nonEmployeeIds ?? []).includes(userId)) return { error: "Attendance is not kept for that account." };
  if (existing) return { error: `${person.name} already has attendance for that day.` };

  const start = clockMinutes(settings.shiftStart) !== null ? settings.shiftStart! : "10:00";
  const end = clockMinutes(settings.shiftEnd) !== null ? settings.shiftEnd! : "19:00";
  try {
    await db.attendance.create({
      data: {
        id: `manual-${userId}-${date}`,
        userId,
        workDate: asDate(date),
        checkInAt: new Date(`${date}T${start}:00+05:30`),
        checkOutAt: date === today ? null : new Date(`${date}T${end}:00+05:30`),
        checkOutReason: date === today ? null : "manual",
        lateMinutes: 0,
        method: "SELF_CHECK_IN",
      },
    });
  } catch (error) {
    if ((error as { code?: string }).code !== "P2002") throw error;
    return { error: `${person.name} already has attendance for that day.` };
  }
  await audit(session, { action: "attendance.mark_present", entity: "staff", entityId: userId, summary: `Marked ${person.name} present for ${date}` });
  refresh();
  return { success: `${person.name} is marked present for ${date}.` };
}

// ----------------------------------------------------- work from outside

/** Asks a Super Admin to let the person check in from outside the office today. Pressing it twice does not ask twice. */
export async function requestRemoteSigninAction(formData: FormData): Promise<FormState> {
  const session = await requireSession(["ADMIN", "STAFF"]);
  const reason = String(formData.get("reason") ?? "").trim();
  if (reason.length < 5) return { error: "Tell us why you need to work from outside (a few words)." };
  if (reason.length > 300) return { error: "Keep the reason under 300 characters." };
  const user = await db.staffUser.findUnique({ where: { id: session.userId }, select: { name: true, isSuperAdmin: true } });
  if (!user) return { error: "Account not found." };
  if (user.isSuperAdmin) return { error: "Super Admins can check in from anywhere." };

  const result = await askToWorkOutside({ userId: session.userId, userName: user.name, reason, reading: readingFrom(formData) });
  if (result.state === "approved") return { success: "Already approved for today. You can check in now." };
  if (result.state === "waiting") return { success: "Your request is already waiting for a Super Admin." };
  refresh();
  return { success: `Sent. A Super Admin has ${REMOTE_REQUEST_MINUTES} minutes to answer; this page updates when they do.` };
}

export async function decideRemoteAction(id: string, decision: "APPROVED" | "REJECTED"): Promise<FormState> {
  const session = await requireSuperAdmin();
  await expireStaleRemoteRequests();
  const request = await db.remoteSigninRequest.findUnique({ where: { id }, select: { userId: true, state: true } });
  if (!request) return { error: "Request not found." };
  if (request.userId === session.userId) return { error: "Another Super Admin must answer your own request." };
  if (request.state === "EXPIRED") return { error: "This request expired. The person can ask again." };
  if (request.state !== "PENDING") return { error: `This request was already ${request.state.toLowerCase()}.` };
  const changed = await db.remoteSigninRequest.updateMany({
    where: { id, state: "PENDING" },
    data: { state: decision, decidedById: session.userId, decidedAt: new Date() },
  });
  if (changed.count === 0) return { error: "Someone else just answered this." };
  const who = await db.staffUser.findUnique({ where: { id: request.userId }, select: { name: true } });
  await audit(session, { action: "attendance.remote_decide", entity: "staff", entityId: request.userId, summary: `${decision === "APPROVED" ? "Approved" : "Rejected"} ${who?.name ?? "a person"}'s request to check in from outside the office` });
  refresh();
  return { success: decision === "APPROVED" ? "Approved for today." : "Rejected." };
}

// ------------------------------------------------------------------- leave

const leaveSchema = z.object({
  fromDate: z.string().refine(isRealDate, "Choose the first day"),
  toDate: z.string().refine(isRealDate, "Choose the last day"),
  halfDay: z.boolean(),
  reason: z.string().trim().min(3, "Say why in a few words").max(300, "Keep the reason under 300 characters"),
});

export async function requestLeaveAction(formData: FormData): Promise<FormState> {
  const session = await requireSession(["ADMIN", "STAFF"]);
  const parsed = leaveSchema.safeParse({
    fromDate: String(formData.get("fromDate") ?? ""),
    toDate: String(formData.get("toDate") || formData.get("fromDate") || ""),
    halfDay: formData.get("halfDay") === "on",
    reason: String(formData.get("reason") ?? ""),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  const { fromDate, toDate, halfDay, reason } = parsed.data;
  if (toDate < istDate(new Date())) return { error: "That leave is already in the past. Ask a Super Admin to correct the record." };

  const settings = await getAttendanceSettings();
  const counted = countLeaveDays({ from: fromDate, to: toDate, weeklyOff: settings.weeklyOffDays, holidays: await holidaySet(fromDate, toDate), halfDay });
  if (!counted.ok) return { error: counted.error };

  // Leave beyond the yearly paid balance is allowed but unpaid; say so up front.
  const year = fromDate.slice(0, 4);
  const [{ byUser, annualDays }, pendingDays] = await Promise.all([leaveForYear(year, [session.userId]), pendingLeaveDays(session.userId, year)]);
  const beyond = daysBeyondBalance(annualDays, (byUser.get(session.userId)?.used ?? 0) + pendingDays, counted.days);

  const overlap = await db.leaveRequest.findFirst({
    where: { userId: session.userId, state: { in: ["PENDING", "APPROVED"] }, fromDate: { lte: asDate(toDate) }, toDate: { gte: asDate(fromDate) } },
    select: { id: true },
  });
  if (overlap) return { error: "You already have leave that overlaps these days." };

  const user = await db.staffUser.findUnique({ where: { id: session.userId }, select: { name: true } });
  await db.leaveRequest.create({
    data: { userId: session.userId, fromDate: asDate(fromDate), toDate: asDate(toDate), halfDay, days: counted.days, reason },
  });
  await emailSuperAdmins(
    (name) =>
      approvalRequestEmail({
        to: name,
        person: user?.name ?? "A team member",
        what: "Leave request",
        detail: `${fromDate === toDate ? fromDate : `${fromDate} to ${toDate}`}, ${counted.days} day${counted.days === 1 ? "" : "s"}${halfDay ? " (half day)" : ""}. Reason: ${reason}`,
        link: `${appUrl()}/super-admin/attendance`,
      }),
    session.userId,
  );
  refresh();
  const asked = `Leave requested for ${formatDays(counted.days)}.`;
  return { success: beyond > 0 ? `${asked} ${formatDays(beyond)} of it is beyond your ${annualDays} paid days this year, so it would be unpaid.` : asked };
}

export async function cancelLeaveAction(id: string): Promise<FormState> {
  const session = await requireSession(["ADMIN", "STAFF"]);
  const result = await db.leaveRequest.updateMany({ where: { id, userId: session.userId, state: "PENDING" }, data: { state: "CANCELLED" } });
  if (result.count === 0) return { error: "Only a leave that is still waiting can be withdrawn." };
  refresh();
  return { success: "Leave withdrawn." };
}

export async function decideLeaveAction(id: string, decision: "APPROVED" | "REJECTED", note?: string): Promise<FormState> {
  const session = await requireSuperAdmin();
  const leave = await db.leaveRequest.findUnique({ where: { id }, select: { userId: true, state: true } });
  if (!leave) return { error: "Request not found." };
  if (leave.userId === session.userId) return { error: "Another Super Admin must answer your own leave." };
  const changed = await db.leaveRequest.updateMany({
    where: { id, state: "PENDING" },
    data: { state: decision, decidedById: session.userId, decidedAt: new Date(), decisionNote: note?.trim().slice(0, 300) || null },
  });
  if (changed.count === 0) return { error: `This request was already ${leave.state.toLowerCase()}.` };
  const who = await db.staffUser.findUnique({ where: { id: leave.userId }, select: { name: true } });
  await audit(session, { action: "attendance.leave_decide", entity: "leave", entityId: id, summary: `${decision === "APPROVED" ? "Approved" : "Rejected"} the leave of ${who?.name ?? "a person"}` });
  refresh();
  return { success: decision === "APPROVED" ? "Leave approved." : "Leave rejected." };
}

// ---------------------------------------------------------------- settings

const settingsSchema = z.object({
  shiftStart: z.string().refine((v) => clockMinutes(v) !== null, "Shift start must be a time like 10:00"),
  shiftEnd: z.string().refine((v) => clockMinutes(v) !== null, "Shift end must be a time like 19:00"),
  graceMinutes: z.coerce.number().int().min(0).max(120),
  halfDayBelowHours: z.coerce.number().min(1).max(12),
  officeName: z.string().trim().min(2).max(80),
  officeAddress: z.string().trim().min(5).max(200),
  officeRadiusM: z.coerce.number().int().min(30).max(2000),
  maxAccuracyM: z.coerce.number().int().min(20).max(500),
  annualLeaveDays: z.coerce.number().int().min(0).max(60),
  breakHardLimitMinutes: z.coerce.number().int().min(10).max(480),
  idleTimeoutMinutes: z.coerce.number().int().min(0).max(240),
  trackingStartsOn: z.string().trim().refine((v) => v === "" || isRealDate(v), "Start date must be a real date"),
});

export async function saveAttendanceSettingsAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSuperAdmin();
  const parsed = settingsSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  if (clockMinutes(parsed.data.shiftEnd)! <= clockMinutes(parsed.data.shiftStart)!) return { error: "The shift must end after it starts." };
  const weeklyOffDays = formData.getAll("weeklyOff").map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
  await getAttendanceSettings();
  await db.attendanceSetting.update({
    where: { id: "default" },
    data: { ...parsed.data, trackingStartsOn: parsed.data.trackingStartsOn || null, weeklyOffDays: [...new Set(weeklyOffDays)] },
  });
  await audit(session, { action: "attendance.settings", entity: "settings", summary: `Changed the shift to ${parsed.data.shiftStart}-${parsed.data.shiftEnd}, grace ${parsed.data.graceMinutes} min, office radius ${parsed.data.officeRadiusM} m, idle sign-out ${parsed.data.idleTimeoutMinutes === 0 ? "off" : `${parsed.data.idleTimeoutMinutes} min`}` });
  refresh();
  return { success: "Saved." };
}

const breakTypeSchema = z.object({
  name: z.string().trim().min(2, "Give the break a name.").max(40, "Keep the name under 40 characters."),
  allowedMinutes: z.coerce.number().int("Enter whole minutes.").min(1, "Allow at least 1 minute.").max(480, "That is more than a working day."),
  isActive: z.boolean(),
});

/** Adds a kind of break (id empty) or changes one. A kind that has been used is switched off rather than deleted, so history stays. */
export async function saveBreakTypeAction(id: string | null, formData: FormData): Promise<FormState> {
  const session = await requireSuperAdmin();
  const parsed = breakTypeSchema.safeParse({ name: formData.get("name"), allowedMinutes: formData.get("allowedMinutes"), isActive: formData.get("isActive") === "on" });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the values." };

  if (id) {
    const result = await db.breakType.updateMany({ where: { id }, data: parsed.data });
    if (result.count === 0) return { error: "That break no longer exists." };
  } else {
    const last = await db.breakType.aggregate({ _max: { order: true } });
    await db.breakType.create({ data: { ...parsed.data, order: (last._max.order ?? -1) + 1 } });
  }
  await audit(session, { action: "attendance.break_type", entity: "settings", entityId: id ?? undefined, summary: `${id ? "Changed" : "Added"} the ${parsed.data.name} break (${parsed.data.allowedMinutes} minutes a day${parsed.data.isActive ? "" : ", switched off"})` });
  refresh();
  return { success: "Saved." };
}

/** Stores where the office is, from a Super Admin standing in it. */
export async function setOfficeLocationAction(formData: FormData): Promise<FormState> {
  const session = await requireSuperAdmin();
  const reading = readingFrom(formData);
  if (!reading) return { error: "Could not read your location. Allow location access and try again." };
  if (reading.accuracy > 50) return { error: `Your location is only accurate to ${Math.round(reading.accuracy)} m. Go near a window, wait a few seconds and try again (needs 50 m or better).` };
  await getAttendanceSettings();
  await db.attendanceSetting.update({ where: { id: "default" }, data: { officeLat: reading.lat, officeLng: reading.lng } });
  await audit(session, { action: "attendance.office_location", entity: "settings", summary: "Set the office location from their current position" });
  refresh();
  return { success: `Office location saved (accurate to ${Math.round(reading.accuracy)} m).` };
}

/** Switches the "staff must sign in from the office" rule on or off. It cannot be switched on before the office position is saved. */
export async function saveLoginRuleAction(formData: FormData): Promise<FormState> {
  const session = await requireSuperAdmin();
  const on = formData.get("requireOfficeLogin") === "on";
  const settings = await getAttendanceSettings();
  if (on && (settings.officeLat === null || settings.officeLng === null)) {
    return { error: "Save the office location first (use the button below from inside the office). Otherwise nobody could sign in." };
  }
  await db.attendanceSetting.update({ where: { id: "default" }, data: { requireOfficeLogin: on } });
  await audit(session, { action: "attendance.login_rule", entity: "settings", summary: on ? "Staff must now sign in from the office, or get a Super Admin's approval" : "Staff can sign in from anywhere again" });
  refresh();
  return { success: on ? "On. Staff outside the office now need approval to sign in." : "Off. Staff can sign in from anywhere." };
}

export async function saveAssignmentSettingsAction(formData: FormData): Promise<FormState> {
  const session = await requireSuperAdmin();
  await getAttendanceSettings();
  await db.attendanceSetting.update({
    where: { id: "default" },
    data: { roundRobinEnabled: formData.get("roundRobinEnabled") === "on", roundRobinSkipAbsent: formData.get("roundRobinSkipAbsent") === "on" },
  });
  await audit(session, { action: "assignment.round_robin", entity: "settings", summary: `Round robin ${formData.get("roundRobinEnabled") === "on" ? "switched on" : "switched off"}${formData.get("roundRobinSkipAbsent") === "on" ? ", skipping people who are absent or on leave" : ""}` });
  refresh();
  return { success: "Saved." };
}

// ---------------------------------------------------------------- holidays

export async function addHolidayAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSuperAdmin();
  const date = String(formData.get("date") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (!isRealDate(date)) return { error: "Choose the date." };
  if (name.length < 2) return { error: "Give the holiday a name." };
  await db.holiday.upsert({ where: { date: asDate(date) }, update: { name: name.slice(0, 120) }, create: { date: asDate(date), name: name.slice(0, 120) } });
  await audit(session, { action: "holiday.save", entity: "holiday", summary: `Saved the holiday ${name.slice(0, 120)} on ${date}` });
  refresh();
  return { success: "Holiday saved." };
}

export async function deleteHolidayAction(id: string): Promise<FormState> {
  const session = await requireSuperAdmin();
  const gone = await db.holiday.findUnique({ where: { id }, select: { name: true, date: true } });
  await db.holiday.deleteMany({ where: { id } });
  if (gone) await audit(session, { action: "holiday.delete", entity: "holiday", entityId: id, summary: `Removed the holiday ${gone.name} (${gone.date.toISOString().slice(0, 10)})` });
  refresh();
  return { success: "Holiday removed." };
}

/** CSV or Excel with "date, name" rows. Dates already in the list are updated, not doubled. */
export async function importHolidaysAction(formData: FormData): Promise<FormState> {
  const session = await requireSuperAdmin();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a CSV or Excel file." };
  if (file.size > 1024 * 1024) return { error: "The file is bigger than 1 MB." };
  try {
    const { rows, problems } = parseHolidayGrid(await readGrid(Buffer.from(await file.arrayBuffer())));
    if (rows.length === 0) return { error: problems[0] ? `Row ${problems[0].row}: ${problems[0].problem}` : "No holidays found in the file." };
    await db.$transaction(
      rows.map((r) => db.holiday.upsert({ where: { date: asDate(r.date) }, update: { name: r.name }, create: { date: asDate(r.date), name: r.name } })),
    );
    await audit(session, { action: "holiday.import", entity: "holiday", summary: `Imported ${rows.length} holiday${rows.length === 1 ? "" : "s"} from ${file.name}` });
    refresh();
    const skipped = problems.length ? ` ${problems.length} row(s) skipped (row ${problems[0].row}: ${problems[0].problem}).` : "";
    return { success: `${rows.length} holiday${rows.length === 1 ? "" : "s"} saved.${skipped}` };
  } catch (err) {
    if (err instanceof ImportFileError) return { error: err.message };
    reportError("importHolidaysAction failed", err);
    return { error: "The file could not be read." };
  }
}

