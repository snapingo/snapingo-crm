"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireStaffFeature } from "@/lib/dal";
import { canAccessLead } from "@/lib/leads";
import { logLeadActivity } from "@/lib/leadActivity";
import { describeIntent, intentInputSchema } from "@/lib/leadIntent";
import type { FormState } from "@/lib/actions/admin-leads";

// Sets how warm a lead is and when they expect to book. Same rule as notes and
// calls: behind the "leads" permission, and only on a lead the person may open.
// The history line reuses NOTE_ADDED because the website project still reads
// that table with a client that does not know any newer activity type.
export async function updateLeadIntentAction(leadId: string, input: unknown): Promise<FormState> {
  const session = await requireStaffFeature("leads");
  if (!(await canAccessLead(session, leadId))) return { error: "This lead isn't assigned to you." };

  const parsed = intentInputSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the values." };
  const { intent, expectedBookingDate } = parsed.data;

  const current = await db.lead.findUnique({ where: { id: leadId }, select: { intent: true, expectedBookingDate: true } });
  if (!current) return { error: "This lead no longer exists." };
  const sameDay = (current.expectedBookingDate?.toISOString().slice(0, 10) ?? null) === expectedBookingDate;
  if (current.intent === intent && sameDay) return { success: "Saved." };

  await db.lead.update({
    where: { id: leadId },
    data: { intent, expectedBookingDate: expectedBookingDate ? new Date(`${expectedBookingDate}T00:00:00Z`) : null },
  });
  const actor = (await db.staffUser.findUnique({ where: { id: session.userId }, select: { name: true } }))?.name ?? "Someone";
  await logLeadActivity(leadId, "NOTE_ADDED", `${actor} ${describeIntent(parsed.data)}`);

  for (const base of ["/admin", "/staff"]) {
    revalidatePath(`${base}/leads`);
    revalidatePath(`${base}/leads/${leadId}`);
  }
  return { success: "Saved." };
}
