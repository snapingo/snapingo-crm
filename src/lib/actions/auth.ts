"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import type { StaffRole } from "@/generated/prisma/client";
import { verifyPassword } from "@/lib/password";
import { createSession, deleteSession, getSessionPayload } from "@/lib/session";
import { sessionVersion } from "@/lib/sessionVersion";
import { checkRateLimit, clientIpFrom } from "@/lib/rateLimit";
import { audit } from "@/lib/audit";

export type LoginState = { error: string } | undefined;

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes

// Per-IP throttle in front of the per-account lockout above: the lockout
// only kicks in once one *account* has failed 5 times, so without this an
// attacker spraying one guess per email across many staff accounts (or just
// hammering the DB with lookups) pays no cost at all.
//
// An office shares one address, so the limit is per email as well as per
// address: one person mistyping cannot lock out colleagues, and the address
// limit is high enough for a whole team signing in at 9am.
const LOGIN_LIMIT_PER_EMAIL = 10;
const LOGIN_LIMIT_PER_IP = 60;
const LOGIN_WINDOW_MS = 60_000;

// A bcrypt hash of an arbitrary, unknown password - not any real user's
// hash. Compared against on a nonexistent email so verifyPassword still
// does a full bcrypt comparison either way; skipping it entirely when
// `user` is null would make "no such account" respond measurably faster
// than "wrong password for a real account", letting a caller enumerate
// which emails have staff accounts.
const DUMMY_HASH = "$2b$12$0MLFGGTcw4y8.ivrYPmmLeCQTfW3dCNeCxkmKD5Ko/C4FR99mhCM2";

export async function loginAction(portal: StaffRole, _prevState: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "Enter your email and password." };
  }

  const ip = clientIpFrom(await headers());
  if (
    !checkRateLimit(`login:${ip}`, LOGIN_LIMIT_PER_IP, LOGIN_WINDOW_MS) ||
    !checkRateLimit(`login:${ip}:${email}`, LOGIN_LIMIT_PER_EMAIL, LOGIN_WINDOW_MS)
  ) {
    return { error: "Too many login attempts. Please wait a minute and try again." };
  }

  const user = await db.staffUser.findUnique({ where: { email } });

  if (user?.lockedUntil && user.lockedUntil > new Date()) {
    const minutes = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
    return { error: `Too many failed attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.` };
  }

  const passwordOk = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
  // An admin's own credentials on the staff login form (or the reverse)
  // must fail exactly like a wrong password - the account is real and the
  // password is right, but not for the portal that was actually submitted.
  const portalOk = user ? user.role === portal : true;

  // Same generic message whether the email doesn't exist, the password is
  // wrong, or it's the right password for the other portal — never confirm
  // which one to an unauthenticated caller.
  if (!user || !user.isActive || !passwordOk || !portalOk) {
    if (user && user.isActive) {
      const attempts = user.failedLoginAttempts + 1;
      if (attempts >= MAX_FAILED_ATTEMPTS) await audit(user.id, { action: "auth.locked", entity: "staff", entityId: user.id, summary: `Account locked after ${MAX_FAILED_ATTEMPTS} wrong passwords (from ${ip})` });
      await db.staffUser.update({
        where: { id: user.id },
        data:
          attempts >= MAX_FAILED_ATTEMPTS
            ? { failedLoginAttempts: 0, lockedUntil: new Date(Date.now() + LOCKOUT_MS) }
            : { failedLoginAttempts: attempts },
      });
    }
    return { error: "Invalid email or password." };
  }

  if (user.failedLoginAttempts > 0 || user.lockedUntil) {
    await db.staffUser.update({ where: { id: user.id }, data: { failedLoginAttempts: 0, lockedUntil: null } });
  }

  await createSession(user.id, user.role, user.jobRole, user.isSuperAdmin, sessionVersion(user.passwordHash));
  await audit(user.id, { action: "auth.login", entity: "staff", entityId: user.id, summary: `Signed in to the ${user.role === "ADMIN" ? "admin" : "staff"} portal from ${ip}` });
  redirect(user.role === "ADMIN" ? "/admin" : "/staff");
}

export async function logoutAction(): Promise<void> {
  const session = await getSessionPayload();
  await deleteSession();
  redirect(session?.role === "ADMIN" ? "/admin/login" : "/staff/login");
}
