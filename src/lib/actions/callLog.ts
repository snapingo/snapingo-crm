"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireStaffFeature } from "@/lib/dal";
import { canAccessLead } from "@/lib/leads";
import { logLeadActivity } from "@/lib/leadActivity";
import { FUTURE_SLACK_MS, dialNumber, formatTalkTime, logCallSchema, outcomeLabels } from "@/lib/callLog";
import { formatDueIst, istStartOfDay } from "@/lib/followUps";
import { statusLabels } from "@/components/admin/leads/statusStyles";
import type { FormState } from "@/lib/actions/admin-leads";

// Logging a call is part of working a lead, so it sits behind the "leads"
// permission like notes and follow-ups, and only on leads the person may open.
// The timeline entry reuses NOTE_ADDED because the website project still reads
// that table with a client that doesn't know any newer activity type.

function revalidateCalls(leadId?: string) {
  for (const base of ["/admin", "/staff", "/super-admin"]) {
    revalidatePath(`${base}/calls`);
    revalidatePath(base);
    if (leadId) revalidatePath(`${base}/leads/${leadId}`);
  }
}

export async function logCallAction(leadId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireStaffFeature("leads");
  if (!(await canAccessLead(session, leadId))) return { error: "This lead isn't assigned to you." };

  const parsed = logCallSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check the form." };
  const input = parsed.data;

  const startedAt = input.startedAt ?? new Date();
  if (startedAt.getTime() > Date.now() + FUTURE_SLACK_MS) return { error: "A call can't be in the future." };

  if (input.followUpAt && input.followUpAt.getTime() < Date.now()) return { error: "Pick a time in the future to call again." };

  const [lead, actor] = await Promise.all([
    db.lead.findUnique({ where: { id: leadId }, select: { phone: true, status: true } }),
    db.staffUser.findUnique({ where: { id: session.userId }, select: { name: true } }),
  ]);
  if (!lead) return { error: "This lead no longer exists." };

  await db.callLog.create({
    data: {
      leadId,
      userId: session.userId,
      direction: input.direction,
      counterparty: dialNumber(lead.phone) ?? lead.phone ?? "",
      outcome: input.outcome,
      durationSec: input.durationSec,
      startedAt,
      note: input.note,
    },
  });

  const talk = input.durationSec ? ` (${formatTalkTime(input.durationSec)})` : "";
  await logLeadActivity(
    leadId,
    "NOTE_ADDED",
    `${actor?.name ?? "Someone"} logged a call: ${outcomeLabels[input.outcome]}${talk}`,
  );

  // A closed, converted or cancelled lead is not reopened by logging a call.
  const open = ["NEW", "ASSIGNED", "CONTACTED", "QUOTED"].includes(lead.status);
  if (input.leadStatus && open && input.leadStatus !== lead.status) {
    await db.lead.update({ where: { id: leadId }, data: { status: input.leadStatus } });
    await logLeadActivity(leadId, "STATUS_CHANGED", `${actor?.name ?? "Someone"} changed status to ${statusLabels[input.leadStatus]}`);
  }
  if (input.followUpAt) {
    await db.leadFollowUp.create({ data: { leadId, createdById: session.userId, dueAt: input.followUpAt, note: input.note } });
    await logLeadActivity(leadId, "NOTE_ADDED", `${actor?.name ?? "Someone"} scheduled a follow-up for ${formatDueIst(input.followUpAt)}`);
    for (const base of ["/admin", "/staff", "/super-admin"]) revalidatePath(`${base}/follow-ups`);
  }

  revalidateCalls(leadId);
  return { success: "Call saved." };
}

/**
 * Removes a call entry. The person who wrote it can take it back on the same
 * India-time day (a wrong tap); an admin can remove any.
 */
export async function deleteCallLogAction(callId: string): Promise<void> {
  const session = await requireStaffFeature("leads");
  const call = await db.callLog.findUnique({ where: { id: callId } });
  if (!call) return;
  if (session.role !== "ADMIN") {
    const sameDay = call.createdAt.getTime() >= istStartOfDay(new Date()).getTime();
    if (call.userId !== session.userId || !sameDay) return;
  }
  await db.callLog.delete({ where: { id: call.id } });
  revalidateCalls(call.leadId ?? undefined);
}
