import { describe, expect, it } from "vitest";
import { daysBeyondBalance, formatDays, leaveWeights, leftThisYear, splitPaid } from "./leaveBalance";

const none = new Set<string>();

describe("leaveWeights", () => {
  it("counts working days only, so a long weekend does not spend leave on the Sunday or the holiday", () => {
    // Wed 2 Dec to Mon 7 Dec 2026; Thu 3 Dec is a holiday; Sunday 6 Dec is the weekly off
    const w = leaveWeights([{ fromDate: "2026-12-02", toDate: "2026-12-07", halfDay: false }], [0], new Set(["2026-12-03"]));
    expect([...w.keys()]).toEqual(["2026-12-02", "2026-12-04", "2026-12-05", "2026-12-07"]);
  });
  it("counts a half day as 0.5", () => {
    expect(leaveWeights([{ fromDate: "2026-12-02", toDate: "2026-12-02", halfDay: true }], [0], none).get("2026-12-02")).toBe(0.5);
  });
});

describe("splitPaid", () => {
  const days = (dates: string[]) => new Map(dates.map((d) => [d, 1]));
  it("pays leave up to the yearly balance and leaves nothing unpaid inside it", () => {
    const r = splitPaid(days(["2026-01-05", "2026-01-06", "2026-01-07"]), 12);
    expect(r).toMatchObject({ used: 3, paid: 3 });
    expect(r.unpaidByDate.size).toBe(0);
  });
  it("makes the days beyond the balance unpaid, in date order", () => {
    const r = splitPaid(days(["2026-03-02", "2026-03-03", "2026-03-04", "2026-03-05"]), 2);
    expect(r).toMatchObject({ used: 4, paid: 2 });
    expect([...r.unpaidByDate.entries()]).toEqual([["2026-03-04", 1], ["2026-03-05", 1]]);
  });
  it("splits a day that straddles the balance", () => {
    const r = splitPaid(new Map([["2026-03-02", 1], ["2026-03-03", 0.5]]), 1.25);
    expect(r.unpaidByDate.get("2026-03-03")).toBe(0.25);
  });
  it("spends the balance in date order, whatever order the days arrive in", () => {
    const r = splitPaid(new Map([["2026-06-02", 1], ["2026-01-05", 1]]), 1);
    expect([...r.unpaidByDate.keys()]).toEqual(["2026-06-02"]);
  });
});

describe("balance helpers", () => {
  it("never reports a negative balance", () => {
    expect(leftThisYear(12, 4.5)).toBe(7.5);
    expect(leftThisYear(12, 15)).toBe(0);
  });
  it("says how many of a request's days would be unpaid", () => {
    expect(daysBeyondBalance(12, 10, 2)).toBe(0);
    expect(daysBeyondBalance(12, 10, 5)).toBe(3);
    expect(daysBeyondBalance(12, 14, 2)).toBe(2);
  });
  it("writes days plainly", () => {
    expect(formatDays(1)).toBe("1 day");
    expect(formatDays(2.5)).toBe("2.5 days");
    expect(formatDays(0)).toBe("0 days");
  });
});
