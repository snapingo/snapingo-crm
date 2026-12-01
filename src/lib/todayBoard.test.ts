import { describe, expect, it } from "vitest";
import { barPercent, countByDay, lastDays, tallyToday } from "./todayBoard";

describe("lastDays", () => {
  it("ends with today and runs oldest first", () => {
    expect(lastDays("2026-12-01", 3)).toEqual(["2026-11-29", "2026-11-30", "2026-12-01"]);
  });
  it("crosses a year boundary", () => {
    expect(lastDays("2027-01-02", 4)).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
  });
});

describe("countByDay", () => {
  const days = ["2026-11-30", "2026-12-01"];
  it("counts by India-time day, not UTC day", () => {
    // 20:00 UTC on 30 Nov is 01:30 on 1 Dec in India
    const counts = countByDay([new Date("2026-11-30T20:00:00Z"), new Date("2026-11-30T05:00:00Z"), new Date("2026-12-01T06:00:00Z")], days);
    expect(counts).toEqual([1, 2]);
  });
  it("ignores instants outside the window", () => {
    expect(countByDay([new Date("2026-10-01T06:00:00Z")], days)).toEqual([0, 0]);
  });
});

describe("tallyToday", () => {
  it("counts who is in, who is late, who has not come and who is on leave", () => {
    const rows = [
      { status: "present" as const, checkedIn: true },
      { status: "late" as const, checkedIn: true },
      { status: "upcoming" as const, checkedIn: false },
      { status: "upcoming" as const, checkedIn: false },
      { status: "leave" as const, checkedIn: false },
      { status: "weekly_off" as const, checkedIn: false },
    ];
    expect(tallyToday(rows)).toEqual({ here: 2, late: 1, notInYet: 2, onLeave: 1 });
  });
});

describe("barPercent", () => {
  it("scales against the tallest bar and keeps small non-zero bars visible", () => {
    expect(barPercent(10, 10)).toBe(100);
    expect(barPercent(5, 10)).toBe(50);
    expect(barPercent(1, 100)).toBe(6);
    expect(barPercent(0, 10)).toBe(0);
    expect(barPercent(3, 0)).toBe(0);
  });
});
