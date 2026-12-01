"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireStaffFeature } from "@/lib/dal";
import { canAccessLead } from "@/lib/leads";
import { logLeadActivity } from "@/lib/leadActivity";
import { formatDueIst } from "@/lib/followUps";
import { PAST_SLACK_MS, followUpSchema } from "@/lib/validation/followUp";
import type { FormState } from "@/lib/actions/admin-leads";

// Follow-ups are reached through the "leads" permission, exactly like notes:
// anyone who can work a lead can schedule a call-back on it, and (via
// canAccessLead) only on leads they may open. A new permission would silently
// hide the feature from every role an admin has already customised.
//
// Timeline entries reuse the existing NOTE_ADDED activity type with a
// "Follow-up" message rather than adding an enum value: the website project
// still reads this same table with an older client that cannot decode a value
// it doesn't know.

function revalidateFollowUps(leadId: string) {
  for (const base of ["/admin", "/staff", "/super-admin"]) {
    revalidatePath(`${base}/follow-ups`);
    revalidatePath(`${base}/leads/${leadId}`);
    revalidatePath(base);
  }
  revalidatePath("/admin/activities");
  revalidatePath("/super-admin/activities");
}

async function actorName(userId: string): Promise<string> {
  const actor = await db.staffUser.findUnique({ where: { id: userId }, select: { name: true } });
  return actor?.name ?? "Someone";
}

const notInFuture = (dueAt: Date) => dueAt.getTime() < Date.now() - PAST_SLACK_MS;

export async function scheduleFollowUpAction(
  leadId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await requireStaffFeature("leads");
  if (!(await canAccessLead(session, leadId))) return { error: "This lead isn't assigned to you." };

  const parsed = followUpSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check the form." };
  const { dueAt, note } = parsed.data;
  if (notInFuture(dueAt)) return { error: "Pick a time in the future." };

  await db.leadFollowUp.create({ data: { leadId, createdById: session.userId, dueAt, note } });
  await logLeadActivity(
    leadId,
    "NOTE_ADDED",
    `${await actorName(session.userId)} scheduled a follow-up for ${formatDueIst(dueAt)}${note ? `: ${note}` : ""}`,
  );

  revalidateFollowUps(leadId);
  return { success: "Follow-up scheduled." };
}

/** Loads an open or done follow-up the caller may act on, or null. */
async function accessibleFollowUp(followUpId: string, session: Awaited<ReturnType<typeof requireStaffFeature>>) {
  const followUp = await db.leadFollowUp.findUnique({ where: { id: followUpId } });
  if (!followUp) return null;
  if (!(await canAccessLead(session, followUp.leadId))) return null;
  return followUp;
}

export async function completeFollowUpAction(followUpId: string): Promise<void> {
  const session = await requireStaffFeature("leads");
  const followUp = await accessibleFollowUp(followUpId, session);
  if (!followUp || followUp.doneAt) return;

  // updateMany with the doneAt: null guard so two people clicking Done at once
  // log one completion, not two.
  const { count } = await db.leadFollowUp.updateMany({
    where: { id: followUp.id, doneAt: null },
    data: { doneAt: new Date() },
  });
  if (count === 0) return;

  await logLeadActivity(
    followUp.leadId,
    "NOTE_ADDED",
    `${await actorName(session.userId)} completed the follow-up due ${formatDueIst(followUp.dueAt)}`,
  );
  revalidateFollowUps(followUp.leadId);
}

export async function rescheduleFollowUpAction(
  followUpId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await requireStaffFeature("leads");
  const followUp = await accessibleFollowUp(followUpId, session);
  if (!followUp) return { error: "This follow-up no longer exists." };
  if (followUp.doneAt) return { error: "This follow-up is already done." };

  const parsed = followUpSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check the form." };
  const { dueAt, note } = parsed.data;
  if (notInFuture(dueAt)) return { error: "Pick a time in the future." };

  // remindedAt is cleared: a moved follow-up is reminded again for its new time.
  await db.leadFollowUp.update({
    where: { id: followUp.id },
    data: { dueAt, note: note ?? followUp.note, remindedAt: null },
  });
  await logLeadActivity(
    followUp.leadId,
    "NOTE_ADDED",
    `${await actorName(session.userId)} moved a follow-up from ${formatDueIst(followUp.dueAt)} to ${formatDueIst(dueAt)}`,
  );

  revalidateFollowUps(followUp.leadId);
  return { success: "Follow-up moved." };
}

/** Removes an open follow-up. Whoever created it, or an admin; a done one stays as history. */
export async function deleteFollowUpAction(followUpId: string): Promise<void> {
  const session = await requireStaffFeature("leads");
  const followUp = await accessibleFollowUp(followUpId, session);
  if (!followUp || followUp.doneAt) return;
  if (session.role !== "ADMIN" && followUp.createdById !== session.userId) return;

  await db.leadFollowUp.delete({ where: { id: followUp.id } });
  await logLeadActivity(
    followUp.leadId,
    "NOTE_ADDED",
    `${await actorName(session.userId)} removed the follow-up due ${formatDueIst(followUp.dueAt)}`,
  );
  revalidateFollowUps(followUp.leadId);
}
