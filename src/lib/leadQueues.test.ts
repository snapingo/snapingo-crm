import { describe, it, expect } from "vitest";
import { leadQueues, parseQueue, queueWhere } from "./leadQueues";

const now = new Date("2026-12-05T10:00:00Z"); // 15:30 IST on the 5th; India's day ends 2026-12-05T18:30Z

describe("parseQueue", () => {
  it("accepts every defined queue and nothing else", () => {
    for (const q of leadQueues) expect(parseQueue(q.id)).toBe(q.id);
    expect(parseQueue("nope")).toBeUndefined();
    expect(parseQueue("")).toBeUndefined();
    expect(parseQueue(undefined)).toBeUndefined();
  });
});

describe("queueWhere", () => {
  it("fresh = new or assigned", () => {
    expect(queueWhere("fresh", now)).toEqual({ status: { in: ["NEW", "ASSIGNED"] } });
  });

  it("follow-ups due = open lead with an open follow-up due before the end of today (India time)", () => {
    expect(queueWhere("followups-due", now)).toEqual({
      status: { in: ["NEW", "ASSIGNED", "CONTACTED", "QUOTED"] },
      followUps: { some: { doneAt: null, dueAt: { lt: new Date("2026-12-05T18:30:00.000Z") } } },
    });
  });

  it("needs a follow-up = worked lead with no open follow-up; never a new/closed one", () => {
    const where = queueWhere("needs-followup", now);
    expect(where).toEqual({
      status: { in: ["ASSIGNED", "CONTACTED", "QUOTED"] },
      followUps: { none: { doneAt: null } },
    });
    expect(JSON.stringify(where)).not.toMatch(/NEW|CONVERTED|CANCELLED|CLOSED/);
  });

  it("quoted and hot", () => {
    expect(queueWhere("quoted", now)).toEqual({ status: "QUOTED" });
    // Hot is one idea with two ways to say it: marked Hot on the lead, or the older "My Hot" note.
    expect(queueWhere("hot", now)).toEqual({
      status: { in: ["NEW", "ASSIGNED", "CONTACTED", "QUOTED"] },
      OR: [{ intent: "HOT" }, { notes: { some: { status: "MY_HOT" } } }],
    });
  });

  it("never includes converted, cancelled or closed leads in an action queue", () => {
    for (const id of ["followups-due", "needs-followup", "hot"] as const) {
      expect(JSON.stringify(queueWhere(id, now)), id).not.toMatch(/CONVERTED|CANCELLED|CLOSED/);
    }
  });
});
