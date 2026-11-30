import { describe, it, expect } from "vitest";
import { MAX_BULK_LEADS, parseLeadIds, planBulkAssign, type BulkLead } from "./bulkLeads";

describe("parseLeadIds", () => {
  it("de-duplicates, trims and drops blanks and non-strings", () => {
    const r = parseLeadIds(["a", " b ", "a", "", "   ", 5, null, "c"]);
    expect(r).toEqual({ ok: true, ids: ["a", "b", "c"] });
  });

  it("asks for at least one lead", () => {
    expect(parseLeadIds([])).toEqual({ ok: false, error: "Tick at least one lead first." });
    expect(parseLeadIds(["", "  "]).ok).toBe(false);
  });

  it("caps one action at the reference CRM's limit", () => {
    const many = Array.from({ length: MAX_BULK_LEADS + 1 }, (_, i) => `id${i}`);
    expect(parseLeadIds(many).ok).toBe(false);
    expect(parseLeadIds(many.slice(0, MAX_BULK_LEADS)).ok).toBe(true);
  });

  it("ignores absurdly long ids rather than passing them to the database", () => {
    expect(parseLeadIds(["x".repeat(65)]).ok).toBe(false);
  });
});

const lead = (id: string, status: string, assignedToId: string | null, assignedRole: string | null = null): BulkLead => ({
  id,
  status,
  assignedToId,
  assignedRole,
});

describe("planBulkAssign - giving leads to a person", () => {
  const leads = [
    lead("new-unowned", "NEW", null),
    lead("new-other", "NEW", "p2"),
    lead("quoted-other", "QUOTED", "p2"),
    lead("already-mine", "CONTACTED", "p1"),
    lead("team-assigned", "ASSIGNED", null, "BDE"),
  ];
  const plan = planBulkAssign(leads, "p1");

  it("leaves a lead that already belongs to the target completely alone", () => {
    expect(plan.moving.map((l) => l.id)).not.toContain("already-mine");
  });

  it("moves the rest, including a lead held by a whole team", () => {
    expect(plan.moving.map((l) => l.id)).toEqual(["new-unowned", "new-other", "quoted-other", "team-assigned"]);
  });

  it("only NEW leads change status (to ASSIGNED); real progress is never re-opened", () => {
    expect(plan.becomeAssigned).toEqual(["new-unowned", "new-other"]);
    expect(plan.keepStatusOnAssign).toEqual(["quoted-other", "team-assigned"]);
    expect(plan.becomeNew).toEqual([]);
  });
});

describe("planBulkAssign - taking leads off their owner", () => {
  const leads = [
    lead("assigned", "ASSIGNED", "p1"),
    lead("quoted", "QUOTED", "p1"),
    lead("nobody", "NEW", null),
    lead("team", "ASSIGNED", null, "BDE"),
  ];
  const plan = planBulkAssign(leads, null);

  it("skips leads nobody holds", () => {
    expect(plan.moving.map((l) => l.id)).toEqual(["assigned", "quoted", "team"]);
  });

  it("sends only ASSIGNED leads back to NEW", () => {
    expect(plan.becomeNew).toEqual(["assigned", "team"]);
    expect(plan.keepStatusOnUnassign).toEqual(["quoted"]);
    expect(plan.becomeAssigned).toEqual([]);
  });
});
