import { describe, expect, it } from "vitest";
import { average, firstCallDelayMs, formatDelay, median, parseReportRange, percent, summarizeDelays } from "./reportStats";

const MIN = 60_000;

describe("median and average", () => {
  it("handles odd, even and empty lists", () => {
    expect(median([5, 1, 3])).toBe(3);
    expect(median([1, 2, 3, 10])).toBe(3);
    expect(median([])).toBeNull();
    expect(average([1, 2, 4])).toBe(2);
  });
});

describe("firstCallDelayMs", () => {
  const created = new Date("2026-12-01T10:00:00Z");
  it("measures the gap and never goes negative", () => {
    expect(firstCallDelayMs(created, new Date("2026-12-01T10:12:00Z"))).toBe(12 * MIN);
    expect(firstCallDelayMs(created, new Date("2026-12-01T09:59:00Z"))).toBe(0);
    expect(firstCallDelayMs(created, undefined)).toBeNull();
  });
});

describe("summarizeDelays", () => {
  const s = summarizeDelays([5 * MIN, 15 * MIN, 16 * MIN, 3 * 60 * MIN, 30 * 60 * MIN, null, null]);
  it("counts called and not called", () => {
    expect(s.called).toBe(5);
    expect(s.notCalled).toBe(2);
  });
  it("puts each delay in exactly one bucket (the upper edge belongs to the lower bucket)", () => {
    expect(s.buckets.map((b) => b.count)).toEqual([2, 1, 1, 0, 1]);
    expect(s.buckets.reduce((n, b) => n + b.count, 0)).toBe(s.called);
  });
  it("finds the typical wait", () => {
    expect(s.medianMs).toBe(16 * MIN);
  });
});

describe("formatting", () => {
  it("writes delays plainly", () => {
    expect(formatDelay(null)).toBe("-");
    expect(formatDelay(20_000)).toBe("under 1 min");
    expect(formatDelay(12 * MIN)).toBe("12 min");
    expect(formatDelay(125 * MIN)).toBe("2 h 05 min");
    expect(formatDelay(49 * 60 * MIN)).toBe("2 days");
  });
  it("gives percentages and a default range", () => {
    expect(percent(1, 4)).toBe("25%");
    expect(percent(0, 0)).toBe("0%");
    expect(parseReportRange("zzz")).toBe("7d");
    expect(parseReportRange("today")).toBe("today");
  });
});
