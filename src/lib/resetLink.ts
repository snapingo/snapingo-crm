import "server-only";
import { db } from "@/lib/db";
import { hashFromToken, isUsable } from "@/lib/passwordReset";

/**
 * Who a reset link is for, if it can still be used: so the page can say "set a
 * password for abhay@..." and run the same checks the server will, and turn
 * away an expired link before anyone types anything. Null for a link that is
 * not valid, expired, already used, or for an account that is switched off.
 */
export async function resetLinkAccount(token: string | undefined): Promise<{ email: string; name: string } | null> {
  const hash = hashFromToken(token);
  if (!hash) return null;
  const row = await db.passwordResetToken.findUnique({
    where: { tokenHash: hash },
    select: { usedAt: true, expiresAt: true, staffUser: { select: { email: true, name: true, isActive: true } } },
  });
  if (!row || !isUsable(row) || !row.staffUser.isActive) return null;
  return { email: row.staffUser.email, name: row.staffUser.name };
}
