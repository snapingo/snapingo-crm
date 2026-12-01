import "server-only";
import { db } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { approvalRequestEmail } from "@/lib/emailTemplates";
import { appUrl } from "@/lib/appUrl";
import { asDate, expireStaleRemoteRequests, getAttendanceSettings } from "@/lib/attendanceData";
import { distanceMeters, istDate } from "@/lib/attendanceRules";

// Asking a Super Admin to let someone work from outside the office today. Shared
// by the Attendance page's "Ask a Super Admin to approve" and by sign-in when the
// "sign in from the office" rule is on, so both create the same kind of request.

export const REMOTE_REQUEST_MINUTES = 10;

export type AskResult =
  | { state: "approved" }
  | { state: "waiting" }
  | { state: "created"; distanceM?: number };

export async function emailSuperAdmins(build: (name: string) => { subject: string; html: string }, sentById: string) {
  const admins = await db.staffUser.findMany({ where: { isSuperAdmin: true, isActive: true }, select: { name: true, email: true } });
  // Email is a courtesy: the request is already waiting on the Approvals page and in the sidebar badge.
  await Promise.allSettled(
    admins.map((a) => {
      const mail = build(a.name);
      return sendEmail({ to: a.email, subject: mail.subject, html: mail.html, kind: "CUSTOM", sentById });
    }),
  );
}

/** Today's request state for a person: already approved, one waiting, or none. Pressing the button twice never asks twice. */
export async function todaysRemoteState(userId: string): Promise<"approved" | "waiting" | "none"> {
  await expireStaleRemoteRequests();
  const open = await db.remoteSigninRequest.findFirst({
    where: { userId, workDate: asDate(istDate(new Date())), state: { in: ["PENDING", "APPROVED"] } },
    select: { state: true },
    orderBy: { createdAt: "desc" },
  });
  return !open ? "none" : open.state === "APPROVED" ? "approved" : "waiting";
}

export async function askToWorkOutside(input: {
  userId: string;
  userName: string;
  reason: string;
  reading?: { lat: number; lng: number; accuracy: number };
}): Promise<AskResult> {
  const existing = await todaysRemoteState(input.userId);
  if (existing === "approved") return { state: "approved" };
  if (existing === "waiting") return { state: "waiting" };

  const settings = await getAttendanceSettings();
  const distanceM =
    input.reading && settings.officeLat !== null && settings.officeLng !== null
      ? Math.round(distanceMeters({ lat: settings.officeLat, lng: settings.officeLng }, input.reading))
      : undefined;
  await db.remoteSigninRequest.create({
    data: {
      userId: input.userId,
      workDate: asDate(istDate(new Date())),
      reason: input.reason,
      lat: input.reading?.lat,
      lng: input.reading?.lng,
      distanceM,
      expiresAt: new Date(Date.now() + REMOTE_REQUEST_MINUTES * 60_000),
    },
  });
  await emailSuperAdmins(
    (name) =>
      approvalRequestEmail({
        to: name,
        person: input.userName,
        what: "Work from outside the office",
        detail: `Reason: ${input.reason}${distanceM !== undefined ? ` (about ${distanceM} m from the office)` : ""}. The request waits ${REMOTE_REQUEST_MINUTES} minutes.`,
        link: `${appUrl()}/super-admin/attendance`,
      }),
    input.userId,
  );
  return { state: "created", distanceM };
}
