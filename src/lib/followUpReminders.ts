import { formatDueIst } from "@/lib/followUps";

// Turning follow-ups that have just come due into notifications. Pure planning
// here (no database), so the rules can be tested; the database side is in
// followUpRemindersRun.ts.

/** Follow-ups that fell due longer ago than this are not reminded: they already show as overdue. */
export const REMINDER_LOOKBACK_MS = 36 * 60 * 60_000;

/** At this many due at once for one person, they get a single summary instead of a pile of pings. */
export const SUMMARY_THRESHOLD = 4;

export interface DueFollowUp {
  id: string;
  dueAt: Date;
  note: string | null;
  lead: { id: string; name: string | null; phone: string | null; assignee: { id: string; isActive: boolean } | null };
  creator: { id: string; isActive: boolean };
}

export interface PlannedReminder {
  recipientId: string;
  /** Set when the reminder is about one lead, so the bell can open it. */
  leadId?: string;
  message: string;
}

/** Whoever owns the lead; if that person is gone, whoever set the follow-up; if both are gone, nobody. */
export function recipientFor(f: DueFollowUp): string | null {
  if (f.lead.assignee?.isActive) return f.lead.assignee.id;
  return f.creator.isActive ? f.creator.id : null;
}

const who = (f: DueFollowUp) => f.lead.name || f.lead.phone || "a lead";

export function planReminders(due: readonly DueFollowUp[]): PlannedReminder[] {
  const byPerson = new Map<string, DueFollowUp[]>();
  for (const f of due) {
    const recipient = recipientFor(f);
    if (!recipient) continue;
    byPerson.set(recipient, [...(byPerson.get(recipient) ?? []), f]);
  }

  const plan: PlannedReminder[] = [];
  for (const [recipientId, items] of byPerson) {
    if (items.length >= SUMMARY_THRESHOLD) {
      plan.push({ recipientId, message: `${items.length} follow-ups are due now. Open Follow-ups to see them.` });
      continue;
    }
    for (const f of items) {
      plan.push({
        recipientId,
        leadId: f.lead.id,
        message: `Follow-up due ${formatDueIst(f.dueAt)}: call ${who(f)}${f.note ? ` (${f.note})` : ""}`,
      });
    }
  }
  return plan;
}
