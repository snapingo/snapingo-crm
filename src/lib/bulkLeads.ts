// Pure rules for acting on many leads at once (no DB, no server-only imports,
// so they can be unit-tested). The limits and the "only move what actually
// changes" rule follow the reference CRM's bulk assign.

/** Most leads one bulk action may touch - the same cap the reference CRM uses. */
export const MAX_BULK_LEADS = 1000;

/** The select value that means "take these leads off whoever holds them". */
export const UNASSIGN = "__unassign__";

export type LeadIdsResult = { ok: true; ids: string[] } | { ok: false; error: string };

/** Cleans the ticked lead ids from a form: strings only, no blanks, no duplicates, 1..MAX. */
export function parseLeadIds(raw: unknown[]): LeadIdsResult {
  const ids = [
    ...new Set(
      raw
        .filter((v): v is string => typeof v === "string")
        .map((v) => v.trim())
        .filter((v) => v.length > 0 && v.length <= 64),
    ),
  ];
  if (ids.length === 0) return { ok: false, error: "Tick at least one lead first." };
  if (ids.length > MAX_BULK_LEADS) {
    return { ok: false, error: `Choose at most ${MAX_BULK_LEADS} leads at a time.` };
  }
  return { ok: true, ids };
}

export type BulkLead = {
  id: string;
  status: string;
  assignedToId: string | null;
  assignedRole: string | null;
};

export type BulkAssignPlan = {
  /** Every lead whose owner actually changes - the only ones touched and logged. */
  moving: BulkLead[];
  /** NEW leads being given to someone: they become ASSIGNED (the only automatic status step). */
  becomeAssigned: string[];
  /** Everything else being assigned keeps its status (progress is never re-opened). */
  keepStatusOnAssign: string[];
  /** ASSIGNED leads being taken off their owner go back to NEW. */
  becomeNew: string[];
  /** Everything else being unassigned keeps its status. */
  keepStatusOnUnassign: string[];
};

/**
 * Works out what a bulk (un)assign should change. Leads that already belong to
 * the target are left out entirely - no write, no history line, no notification.
 * A lead still assigned to a whole team (an older role-based assignment) does
 * count as moving when it is given to a person.
 */
export function planBulkAssign(leads: BulkLead[], targetId: string | null): BulkAssignPlan {
  const moving = leads.filter((l) =>
    targetId ? l.assignedToId !== targetId || l.assignedRole !== null : l.assignedToId !== null || l.assignedRole !== null,
  );

  const plan: BulkAssignPlan = {
    moving,
    becomeAssigned: [],
    keepStatusOnAssign: [],
    becomeNew: [],
    keepStatusOnUnassign: [],
  };
  for (const lead of moving) {
    if (targetId) (lead.status === "NEW" ? plan.becomeAssigned : plan.keepStatusOnAssign).push(lead.id);
    else (lead.status === "ASSIGNED" ? plan.becomeNew : plan.keepStatusOnUnassign).push(lead.id);
  }
  return plan;
}
