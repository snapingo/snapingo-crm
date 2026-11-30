import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import type { SessionPayload } from "@/lib/session";
import { leadScope } from "@/lib/leads";
import { istEndOfToday } from "@/lib/followUps";

/**
 * Which follow-ups a signed-in user may see: the same rule as the leads
 * themselves (a staff member sees only follow-ups on leads assigned to them,
 * an admin sees all), so "hidden from the list" and "can't be opened by URL"
 * stay one rule. Follow-ups carry no owner of their own - see the schema.
 */
export function followUpScope(
  session: Pick<SessionPayload, "role" | "userId"> | null,
): Prisma.LeadFollowUpWhereInput {
  return { lead: leadScope(session) };
}

/** Open follow-ups that are already due or fall later today (India time): the sidebar badge. */
export function countFollowUpsDue(
  session: Pick<SessionPayload, "role" | "userId"> | null,
  now = new Date(),
): Promise<number> {
  return db.leadFollowUp.count({
    where: { ...followUpScope(session), doneAt: null, dueAt: { lt: istEndOfToday(now) } },
  });
}
