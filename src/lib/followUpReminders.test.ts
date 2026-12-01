import { describe, expect, it } from "vitest";
import { SUMMARY_THRESHOLD, planReminders, recipientFor, type DueFollowUp } from "./followUpReminders";

const person = (id: string, isActive = true) => ({ id, isActive });
const make = (id: string, over: Partial<DueFollowUp> = {}): DueFollowUp => ({
  id,
  dueAt: new Date("2026-12-01T09:00:00Z"),
  note: null,
  creator: person("creator"),
  lead: { id: `lead-${id}`, name: "Asha Rao", phone: "+919876543210", assignee: person("owner") },
  ...over,
});

describe("recipientFor", () => {
  it("is the lead's owner", () => {
    expect(recipientFor(make("1"))).toBe("owner");
  });
  it("falls back to whoever set the follow-up when the owner is gone or the lead has none", () => {
    expect(recipientFor(make("1", { lead: { id: "l", name: null, phone: null, assignee: person("owner", false) } }))).toBe("creator");
    expect(recipientFor(make("1", { lead: { id: "l", name: null, phone: null, assignee: null } }))).toBe("creator");
  });
  it("is nobody when both are gone", () => {
    expect(recipientFor(make("1", { creator: person("creator", false), lead: { id: "l", name: null, phone: null, assignee: null } }))).toBeNull();
  });
});

describe("planReminders", () => {
  it("writes one reminder per follow-up, naming the person and carrying the note", () => {
    const [r] = planReminders([make("1", { note: "send the quote" })]);
    expect(r).toMatchObject({ recipientId: "owner", leadId: "lead-1" });
    expect(r.message).toContain("call Asha Rao");
    expect(r.message).toContain("(send the quote)");
  });
  it("names a lead by phone when it has no name, and says 'a lead' when it has neither", () => {
    expect(planReminders([make("1", { lead: { id: "l", name: null, phone: "+911", assignee: person("o") } })])[0].message).toContain("call +911");
    expect(planReminders([make("1", { lead: { id: "l", name: null, phone: null, assignee: person("o") } })])[0].message).toContain("call a lead");
  });
  it("keeps each person's reminders to themselves", () => {
    const plan = planReminders([make("1"), make("2", { lead: { id: "l2", name: "B", phone: null, assignee: person("other") } })]);
    expect(plan.map((p) => p.recipientId).sort()).toEqual(["other", "owner"]);
  });
  it("sends one summary instead of a pile once someone has many due at once", () => {
    const many = Array.from({ length: SUMMARY_THRESHOLD }, (_, i) => make(String(i)));
    const plan = planReminders(many);
    expect(plan).toHaveLength(1);
    expect(plan[0].leadId).toBeUndefined();
    expect(plan[0].message).toContain(`${SUMMARY_THRESHOLD} follow-ups are due`);
  });
  it("skips follow-ups nobody can be told about", () => {
    expect(planReminders([make("1", { creator: person("c", false), lead: { id: "l", name: null, phone: null, assignee: null } })])).toEqual([]);
  });
});
