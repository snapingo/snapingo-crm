import "server-only";
import { db } from "@/lib/db";
import { REMINDER_LOOKBACK_MS, planReminders, type DueFollowUp } from "@/lib/followUpReminders";

const BATCH = 500;

/**
 * Notifies the owner of every follow-up that has just come due, once. A follow-up is
 * claimed (remindedAt set) and its notification written in the same transaction, so
 * two overlapping runs can never remind twice and a failure never loses a reminder.
 */
export async function runFollowUpReminders(now: Date = new Date()): Promise<{ claimed: number; notified: number }> {
  return db.$transaction(async (tx) => {
    const rows = await tx.leadFollowUp.findMany({
      where: { doneAt: null, remindedAt: null, dueAt: { lte: now, gte: new Date(now.getTime() - REMINDER_LOOKBACK_MS) } },
      orderBy: { dueAt: "asc" },
      take: BATCH,
      select: {
        id: true,
        dueAt: true,
        note: true,
        createdBy: { select: { id: true, isActive: true } },
        lead: { select: { id: true, name: true, phone: true, assignedTo: { select: { id: true, isActive: true } } } },
      },
    });
    if (rows.length === 0) return { claimed: 0, notified: 0 };

    // Only what this run actually claimed is reminded, even if another run got there first.
    const claimedIds = new Set(
      (await tx.leadFollowUp.updateManyAndReturn({ where: { id: { in: rows.map((r) => r.id) }, remindedAt: null }, data: { remindedAt: now }, select: { id: true } })).map((r) => r.id),
    );
    const due: DueFollowUp[] = rows
      .filter((r) => claimedIds.has(r.id))
      .map((r) => ({
        id: r.id,
        dueAt: r.dueAt,
        note: r.note,
        creator: r.createdBy,
        lead: { id: r.lead.id, name: r.lead.name, phone: r.lead.phone, assignee: r.lead.assignedTo },
      }));

    const plan = planReminders(due);
    if (plan.length > 0) {
      await tx.notification.createMany({ data: plan.map((p) => ({ recipientId: p.recipientId, leadId: p.leadId, type: "LEAD_FOLLOWUP" as const, message: p.message })) });
    }
    return { claimed: claimedIds.size, notified: plan.length };
  });
}
