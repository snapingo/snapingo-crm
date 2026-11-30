"use server";

import { headers } from "next/headers";
import { after } from "next/server";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { passwordSchema } from "@/lib/validation/password";
import { passwordProblem } from "@/lib/passwordPolicy";
import { checkRateLimit, clientIpFrom } from "@/lib/rateLimit";
import { sendEmail } from "@/lib/email";
import { passwordResetEmail } from "@/lib/emailTemplates";
import { appUrl } from "@/lib/appUrl";
import {
  IP_WINDOW_MINUTES,
  INVALID_LINK_MESSAGE,
  MAX_ATTEMPTS_PER_LINK,
  MAX_LINK_ATTEMPTS_PER_IP,
  MAX_REQUESTS_PER_IP,
  RESEND_AFTER_SECONDS,
  RESET_TTL_MINUTES,
  expiryFor,
  hashFromToken,
  isUsable,
  newResetToken,
} from "@/lib/passwordReset";

export type ResetState =
  | { done: true; portal?: "ADMIN" | "STAFF"; email?: string }
  | { error: string }
  | undefined;

const WINDOW_MS = IP_WINDOW_MINUTES * 60_000;
const TRY_LATER = "Too many attempts. Try again in a few minutes.";

/**
 * "Forgot password". The answer is the same whether or not the email has an
 * account, so the form cannot be used to find out who does. Nothing is sent
 * if the person asked less than two minutes ago.
 */
export async function requestPasswordResetAction(_prev: ResetState, formData: FormData): Promise<ResetState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!email.includes("@")) return { error: "Enter your email address." };

  const ip = clientIpFrom(await headers());
  // Two limits: one that counts across servers (the database) and one that
  // also covers addresses that don't exist (which never create a row). Both are
  // high because a whole office shares one address.
  if (!checkRateLimit(`reset-request:${ip}`, MAX_REQUESTS_PER_IP, WINDOW_MS)) return { error: TRY_LATER };
  const recentFromIp = await db.passwordResetToken.count({
    where: { requestedIp: ip, createdAt: { gte: new Date(Date.now() - WINDOW_MS) } },
  });
  if (recentFromIp >= MAX_REQUESTS_PER_IP) return { error: TRY_LATER };

  const user = await db.staffUser.findUnique({ where: { email }, select: { id: true, name: true, email: true, isActive: true } });
  if (!user?.isActive) return { done: true };

  const justAsked = await db.passwordResetToken.findFirst({
    where: { staffUserId: user.id, createdAt: { gte: new Date(Date.now() - RESEND_AFTER_SECONDS * 1000) } },
    select: { id: true },
  });
  if (justAsked) return { done: true };

  const { token, hash } = newResetToken();
  await db.passwordResetToken.create({
    data: { staffUserId: user.id, tokenHash: hash, purpose: "reset", expiresAt: expiryFor("reset"), requestedIp: ip },
  });

  const link = `${appUrl()}/reset-password?token=${encodeURIComponent(token)}`;
  const mail = passwordResetEmail({ name: user.name, link, minutes: RESET_TTL_MINUTES });
  // Sent after the reply goes out, so asking for a link for a real account
  // doesn't take noticeably longer than asking for one that doesn't exist.
  after(() => sendEmail({ to: user.email, ...mail, kind: "CUSTOM", sentById: user.id }));

  return { done: true };
}

/** Sets a new password from a link. The link works once. */
export async function resetPasswordAction(_prev: ResetState, formData: FormData): Promise<ResetState> {
  const hash = hashFromToken(String(formData.get("token") ?? ""));
  if (!hash) return { error: INVALID_LINK_MESSAGE };

  // Limited per link, and per address only loosely, so one colleague's wrong
  // guesses never use up the others' attempts on a shared office connection.
  const ip = clientIpFrom(await headers());
  if (!checkRateLimit(`reset-link:${hash}`, MAX_ATTEMPTS_PER_LINK, WINDOW_MS)) return { error: TRY_LATER };
  if (!checkRateLimit(`reset-ip:${ip}`, MAX_LINK_ATTEMPTS_PER_IP, WINDOW_MS)) return { error: TRY_LATER };

  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  const token = await db.passwordResetToken.findUnique({
    where: { tokenHash: hash },
    select: {
      id: true,
      usedAt: true,
      expiresAt: true,
      staffUser: { select: { id: true, email: true, role: true, isActive: true } },
    },
  });
  if (!token || !isUsable(token) || !token.staffUser.isActive) return { error: INVALID_LINK_MESSAGE };

  if (password !== confirm) return { error: "The two passwords don't match." };
  const parsed = passwordSchema.safeParse(password);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Choose a stronger password." };
  const problem = passwordProblem(password, token.staffUser.email);
  if (problem) return { error: problem };

  const passwordHash = await hashPassword(password);
  const now = new Date();
  const applied = await db.$transaction(async (tx) => {
    // The guard on usedAt/expiresAt means two people opening the same link at once can't both use it.
    const claimed = await tx.passwordResetToken.updateMany({
      where: { id: token.id, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (claimed.count === 0) return false;
    // A new password ends every session signed in with the old one (see sessionVersion.ts).
    await tx.staffUser.update({
      where: { id: token.staffUser.id },
      data: { passwordHash, failedLoginAttempts: 0, lockedUntil: null },
    });
    // Any other link for this person stops working too.
    await tx.passwordResetToken.updateMany({
      where: { staffUserId: token.staffUser.id, usedAt: null },
      data: { usedAt: now },
    });
    return true;
  });

  return applied
    ? { done: true, portal: token.staffUser.role === "ADMIN" ? "ADMIN" : "STAFF", email: token.staffUser.email }
    : { error: INVALID_LINK_MESSAGE };
}
