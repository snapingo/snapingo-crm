import { describe, expect, it } from "vitest";
import { BREAK_GRACE_MINUTES, breakExcusedUntil, idleCheckOutAt, isIdle, minutesBetween, netWorkedMinutes, overAllowance, secondsUntilIdle, usedByType } from "./breaks";

const at = (hhmm: string) => new Date(`2026-12-01T${hhmm}:00Z`);
const MIN = 60_000;

describe("usedByType and overAllowance", () => {
  const lunch = { id: "lunch", name: "Lunch", allowedMinutes: 45 };
  const tea = { id: "tea", name: "Tea", allowedMinutes: 15 };
  it("adds up closed breaks and counts a running one up to now", () => {
    const used = usedByType(
      [
        { breakTypeId: "tea", startedAt: at("10:30"), endedAt: at("10:40") },
        { breakTypeId: "tea", startedAt: at("15:00"), endedAt: null },
        { breakTypeId: "lunch", startedAt: at("13:00"), endedAt: at("13:50") },
      ],
      at("15:12"),
    );
    expect(used.get("tea")).toBe(22);
    expect(used.get("lunch")).toBe(50);
  });
  it("reports only the types that went over, and by how much", () => {
    const over = overAllowance([lunch, tea], new Map([["lunch", 50], ["tea", 15]]));
    expect(over).toEqual([{ name: "Lunch", over: 5 }]);
  });
});

describe("netWorkedMinutes", () => {
  it("takes closed break time off the time present", () => {
    expect(netWorkedMinutes({ checkInAt: at("10:00"), checkOutAt: at("19:00"), breakMinutes: 60, awayMinutes: 0 }, at("20:00"))).toBe(480);
  });
  it("uses now while still checked in, and never goes below zero", () => {
    expect(netWorkedMinutes({ checkInAt: at("10:00"), checkOutAt: null, breakMinutes: 0, awayMinutes: 0 }, at("11:30"))).toBe(90);
    expect(netWorkedMinutes({ checkInAt: at("10:00"), checkOutAt: at("10:30"), breakMinutes: 60, awayMinutes: 0 }, at("12:00"))).toBe(0);
  });
  it("does not count time away between a check-out and coming back", () => {
    expect(netWorkedMinutes({ checkInAt: at("10:00"), checkOutAt: at("19:00"), breakMinutes: 0, awayMinutes: 120 }, at("20:00"))).toBe(420);
  });
  it("counts whole minutes", () => {
    expect(minutesBetween(at("10:00"), new Date(at("10:00").getTime() + 119_000))).toBe(1);
  });
});

describe("isIdle", () => {
  const base = { lastActivityMs: 1_000_000, timeoutMinutes: 30 };
  it("is idle only after the timeout", () => {
    expect(isIdle({ ...base, nowMs: base.lastActivityMs + 29 * MIN })).toBe(false);
    expect(isIdle({ ...base, nowMs: base.lastActivityMs + 30 * MIN })).toBe(true);
  });
  it("is never idle when the timeout is switched off", () => {
    expect(isIdle({ ...base, timeoutMinutes: 0, nowMs: base.lastActivityMs + 600 * MIN })).toBe(false);
  });
  it("excuses inactivity during a break until its allowance and grace have passed", () => {
    const started = new Date(base.lastActivityMs);
    const until = breakExcusedUntil(started, 45);
    expect(until).toBe(base.lastActivityMs + (45 + BREAK_GRACE_MINUTES) * MIN);
    expect(isIdle({ ...base, nowMs: base.lastActivityMs + 40 * MIN, breakExcusedUntilMs: until })).toBe(false);
    expect(isIdle({ ...base, nowMs: until, breakExcusedUntilMs: until })).toBe(true);
  });
});

describe("idleCheckOutAt", () => {
  it("is the last activity, but never before check-in or after now", () => {
    expect(idleCheckOutAt(at("12:00"), at("10:00"), at("13:00"))).toEqual(at("12:00"));
    expect(idleCheckOutAt(at("09:00"), at("10:00"), at("13:00"))).toEqual(at("10:00"));
    expect(idleCheckOutAt(at("15:00"), at("10:00"), at("13:00"))).toEqual(at("13:00"));
  });
});

describe("secondsUntilIdle", () => {
  it("counts down and stops at zero", () => {
    expect(secondsUntilIdle(0, 29 * MIN, 30)).toBe(60);
    expect(secondsUntilIdle(0, 31 * MIN, 30)).toBe(0);
  });
});
