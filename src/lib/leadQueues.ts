import type { Prisma } from "@/generated/prisma/client";
import { istEndOfToday } from "@/lib/followUps";

// Saved views on the leads inbox. They are filters computed from data that
// already exists (status, follow-ups, notes) - no new column, nothing stored -
// so they can't drift out of date and add nothing to migrate.
//
// "Open" means the lead is still being worked: it hasn't been converted,
// cancelled or closed.

export const leadQueues = [
  { id: "fresh", label: "Fresh", hint: "New or assigned, nobody has contacted them yet" },
  { id: "followups-due", label: "Follow-ups due", hint: "A follow-up is due today or already overdue" },
  { id: "needs-followup", label: "Needs a follow-up", hint: "Being worked, but nothing is scheduled" },
  { id: "quoted", label: "Quoted", hint: "A quotation has gone out" },
  { id: "hot", label: "Hot", hint: "Marked Hot on the lead, or \"My Hot\" in a note" },
] as const;

export type LeadQueueId = (typeof leadQueues)[number]["id"];

const OPEN_STATUSES = ["NEW", "ASSIGNED", "CONTACTED", "QUOTED"] as const;
// Open leads somebody is actually working (a brand-new, unowned lead has no
// one to schedule a follow-up for yet, so it belongs under Fresh instead).
const WORKED_STATUSES = ["ASSIGNED", "CONTACTED", "QUOTED"] as const;

export function parseQueue(value: string | undefined): LeadQueueId | undefined {
  return leadQueues.find((q) => q.id === value)?.id;
}

/** The lead filter for a queue. `now` is only used by the follow-up queue. */
export function queueWhere(id: LeadQueueId, now: Date): Prisma.LeadWhereInput {
  switch (id) {
    case "fresh":
      return { status: { in: ["NEW", "ASSIGNED"] } };
    case "followups-due":
      return {
        status: { in: [...OPEN_STATUSES] },
        followUps: { some: { doneAt: null, dueAt: { lt: istEndOfToday(now) } } },
      };
    case "needs-followup":
      return {
        status: { in: [...WORKED_STATUSES] },
        followUps: { none: { doneAt: null } },
      };
    case "quoted":
      return { status: "QUOTED" };
    case "hot":
      return {
        status: { in: [...OPEN_STATUSES] },
        OR: [{ intent: "HOT" }, { notes: { some: { status: "MY_HOT" } } }],
      };
  }
}
