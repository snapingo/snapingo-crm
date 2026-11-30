import { createHash } from "node:crypto";

// A sign-in session is only good while the account behind it still exists, is
// active, has the same role, and still has the password it was created with.
// The "version" is a short fingerprint of the stored password hash: it is put
// in the session at sign-in, so changing the password (a reset, a change, or an
// admin setting a new one) ends every older session for that person.

export function sessionVersion(passwordHash: string): string {
  return createHash("sha256").update(passwordHash).digest("hex").slice(0, 16);
}

type SessionClaims = { role: string; pv?: string };
type Account = { isActive: boolean; role: string; passwordHash: string };

export function sessionStillValid(claims: SessionClaims, account: Account | null): boolean {
  if (!account || !account.isActive) return false;
  if (account.role !== claims.role) return false;
  return claims.pv === sessionVersion(account.passwordHash);
}
