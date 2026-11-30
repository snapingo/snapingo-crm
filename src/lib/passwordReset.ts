import { createHash, randomBytes } from "node:crypto";
import { RESET_TTL_MINUTES, WELCOME_TTL_HOURS } from "@/lib/passwordResetConfig";

export * from "@/lib/passwordResetConfig";

// Rules for one-time password links. They follow the reference CRM's reset:
// only a hash of the secret is stored, a link works once, and it expires.

const TOKEN = /^v1\.([A-Za-z0-9_-]{43})$/;

export const hashSecret = (secret: string) => createHash("sha256").update(secret).digest("hex");

/** A fresh link secret. `token` goes in the email; only `hash` is stored. */
export function newResetToken(): { token: string; hash: string } {
  const secret = randomBytes(32).toString("base64url");
  return { token: `v1.${secret}`, hash: hashSecret(secret) };
}

/** Pulls the hash out of the token in a link, or null if it isn't one of ours. */
export function hashFromToken(token: string | undefined | null): string | null {
  const match = TOKEN.exec((token ?? "").trim());
  return match ? hashSecret(match[1]) : null;
}

export function expiryFor(purpose: "reset" | "welcome", now = new Date()): Date {
  const ms = purpose === "welcome" ? WELCOME_TTL_HOURS * 3_600_000 : RESET_TTL_MINUTES * 60_000;
  return new Date(now.getTime() + ms);
}

/** Whether a stored token can still be used right now. */
export function isUsable(token: { usedAt: Date | null; expiresAt: Date }, now = new Date()): boolean {
  return token.usedAt === null && token.expiresAt.getTime() > now.getTime();
}

