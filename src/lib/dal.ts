import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { getSessionPayload, getSignedInAt, type SessionPayload } from "@/lib/session";
import { istDate } from "@/lib/attendanceRules";
import { sessionStillValid } from "@/lib/sessionVersion";
import type { StaffRole } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { hasFeature, type StaffFeature } from "@/lib/permissions";
import { getRolePermissions } from "@/lib/rolePermissions";

// Memoized per request so multiple calls (layout + page + nested components)
// only decrypt the cookie once. Returns null rather than redirecting — use
// requireSession() below wherever an unauthenticated visitor must be bounced.
export const getSession = cache(async (): Promise<SessionPayload | null> => {
  const payload = await getSessionPayload();
  if (!payload) return null;
  // The cookie alone is not enough: the account must still exist, be active, keep
  // its role, and still have the password the session was made with. Otherwise a
  // deleted or deactivated person (or someone whose password was just reset)
  // would stay signed in until the cookie expired.
  const account = await db.staffUser.findUnique({
    where: { id: payload.userId },
    select: { isActive: true, role: true, passwordHash: true, isSuperAdmin: true },
  });
  if (!sessionStillValid(payload, account)) return null;
  if (account && !account.isSuperAdmin && (await signedOutByAttendance(payload.userId)) !== null) return null;
  return payload;
});

// Checked out for being idle, or for reaching the break limit, also means signed
// out: the sign-in made before that check-out stops working, and signing in again
// reopens the day.
async function signedOutByAttendance(userId: string): Promise<"idle" | "break_limit" | null> {
  const day = await db.attendance.findUnique({
    where: { userId_workDate: { userId, workDate: new Date(`${istDate(new Date())}T00:00:00Z`) } },
    select: { checkOutAt: true, checkOutReason: true },
  });
  const reason = day?.checkOutReason;
  if (!day?.checkOutAt || (reason !== "idle" && reason !== "break_limit")) return null;
  const signedInAt = await getSignedInAt();
  return signedInAt && signedInAt <= day.checkOutAt ? reason : null;
}

// The authoritative check for Server Actions (proxy.ts can't run for those).
// For pages, proxy.ts's route-based redirect is what's actually guaranteed
// to reach non-JS clients (see the comment there) - this is still called in
// every admin/staff layout as defense in depth for the browser case.
export async function requireSession(
  allowedRoles?: StaffRole[],
  loginPath?: "/admin/login" | "/staff/login"
): Promise<SessionPayload> {
  const session = await getSession();

  if (!session) {
    const payload = await getSessionPayload();
    const path = loginPath ?? (payload?.role === "STAFF" ? "/staff/login" : "/admin/login");
    // Say why, when it was attendance that signed them out.
    const why = payload ? await signedOutByAttendance(payload.userId) : null;
    redirect(why === "idle" ? `${path}?idle=1` : why === "break_limit" ? `${path}?idle=break` : path);
  }

  if (allowedRoles && !allowedRoles.includes(session.role)) {
    redirect(session.role === "ADMIN" ? "/admin" : "/staff");
  }

  return session;
}

// Gate for the /super-admin portal and everything a Super Admin alone may do.
// A Super Admin is an ADMIN account with StaffUser.isSuperAdmin set. The flag
// is read from the DB on every call (not trusted from the JWT) so demoting
// someone, or deactivating their account, locks them out of this portal
// immediately instead of when their session expires.
export async function requireSuperAdmin(): Promise<SessionPayload> {
  const session = await requireSession(["ADMIN"]);
  const user = await db.staffUser.findUnique({
    where: { id: session.userId },
    select: { isSuperAdmin: true, isActive: true },
  });
  if (!user?.isActive || !user.isSuperAdmin) redirect("/admin");
  return session;
}

// Feature-level gate for the staff panel's role-restricted sections (leads,
// bookings, CMS edit screens, etc). ADMIN always passes - only STAFF accounts
// are checked against their jobRole's permissions (admin-editable on
// /admin/permissions, see src/lib/rolePermissions.ts). Queries the DB
// directly (not the JWT's cached jobRole, and not a cached permission
// snapshot) so both a role change and a permission grant an admin just made
// are honored immediately - this is what every gated Server Action calls to
// actually enforce a mutation; see proxy.ts for why the page-level story is
// different.
/**
 * Whether the signed-in user may use a feature, without redirecting - for
 * pages that show a control only to those who can act on it. Not a security
 * check: the Server Action behind the control still calls requireStaffFeature.
 */
export async function canUseStaffFeature(feature: StaffFeature): Promise<boolean> {
  const session = await getSession();
  if (!session) return false;
  if (session.role === "ADMIN") return true;

  const user = await db.staffUser.findUnique({ where: { id: session.userId }, select: { jobRole: true } });
  const features = user?.jobRole ? await getRolePermissions(user.jobRole) : [];
  return hasFeature(features, feature);
}

export async function requireStaffFeature(feature: StaffFeature): Promise<SessionPayload> {
  const session = await requireSession(["ADMIN", "STAFF"], "/staff/login");
  if (session.role === "ADMIN") return session;

  const user = await db.staffUser.findUnique({ where: { id: session.userId }, select: { jobRole: true } });
  const features = user?.jobRole ? await getRolePermissions(user.jobRole) : [];
  if (!hasFeature(features, feature)) {
    redirect("/staff");
  }
  return session;
}
