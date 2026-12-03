import "server-only";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import type { StaffRole } from "@/generated/prisma/client";
import type { StaffJobRole } from "@/generated/prisma/enums";

const SESSION_COOKIE = "snapingo_session";
const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const secretKey = process.env.SESSION_SECRET;
if (!secretKey) {
  throw new Error("SESSION_SECRET env var is not set");
}
const encodedKey = new TextEncoder().encode(secretKey);

export type SessionPayload = {
  userId: string;
  role: StaffRole;
  // Baked into the token (not looked up per-request) so proxy.ts knows which
  // job role a request belongs to without decoding a DB round-trip just to
  // find that out. If an admin reassigns a staff member to a different
  // jobRole, it takes effect on their next login (or session expiry) -
  // requireStaffFeature() in dal.ts re-checks the DB directly for Server
  // Actions, which aren't affected by this at all. The *permissions* that
  // jobRole grants are a separate, always-fresh DB read in both proxy.ts and
  // dal.ts (see src/lib/rolePermissions.ts) - an admin granting a role new
  // access on /admin/permissions takes effect immediately, with no re-login
  // needed, since only the role-to-permissions mapping changed, not this
  // session's jobRole itself.
  jobRole: StaffJobRole | null;
  // Only present (as true) for a Super Admin. Like jobRole it's a snapshot
  // taken at login, good enough for proxy.ts's optimistic route check; the
  // /super-admin layout and every Super Admin action re-read the flag from
  // the DB (requireSuperAdmin in dal.ts), so a demotion takes effect at once
  // there. Omitted rather than false so tokens/sessions for everyone else
  // are byte-for-byte what they were before this field existed.
  superAdmin?: true;
  // Fingerprint of the password the session was created with (see sessionVersion.ts).
  pv?: string;
};

async function encrypt(payload: SessionPayload, expiresAt: Date): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
    .sign(encodedKey);
}

// Exported (not just used internally) so proxy.ts can do its optimistic,
// cookie-only check via `req.cookies.get(...)` without importing
// `next/headers`'s request-scoped `cookies()` helper.
export async function decrypt(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, encodedKey, { algorithms: ["HS256"] });
    if (typeof payload.userId !== "string" || typeof payload.role !== "string") return null;
    const jobRole = typeof payload.jobRole === "string" ? (payload.jobRole as StaffJobRole) : null;
    return {
      userId: payload.userId,
      role: payload.role as StaffRole,
      jobRole,
      ...(payload.superAdmin === true ? { superAdmin: true as const } : {}),
      ...(typeof payload.pv === "string" ? { pv: payload.pv } : {}),
    };
  } catch {
    return null;
  }
}

export async function createSession(
  userId: string,
  role: StaffRole,
  jobRole: StaffJobRole | null,
  superAdmin = false,
  passwordVersion?: string,
): Promise<void> {
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);
  const session = await encrypt(
    {
      userId,
      role,
      jobRole,
      ...(superAdmin && role === "ADMIN" ? { superAdmin: true as const } : {}),
      ...(passwordVersion ? { pv: passwordVersion } : {}),
    },
    expiresAt,
  );
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, session, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    expires: expiresAt,
    sameSite: "lax",
    path: "/",
  });
}

export async function deleteSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
}

export async function getSessionPayload(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  return decrypt(cookieStore.get(SESSION_COOKIE)?.value);
}

/** When the current sign-in happened (to the second), or null without a valid session. */
export async function getSignedInAt(): Promise<Date | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, encodedKey, { algorithms: ["HS256"] });
    return typeof payload.iat === "number" ? new Date(payload.iat * 1000) : null;
  } catch {
    return null;
  }
}

export { SESSION_COOKIE };
