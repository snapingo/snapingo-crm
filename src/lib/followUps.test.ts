import { describe, it, expect } from "vitest";
import {
  followUpBucket,
  formatDueIst,
  istDateInput,
  istEndOfToday,
  istStartOfDay,
  istTimeInput,
  parseDueInput,
} from "./followUps";

// All instants below are written in UTC; India is UTC+5:30, so
// 2026-12-05T18:29:59Z is 23:59:59 IST on the 5th and 18:30:00Z is already the 6th.

describe("istStartOfDay / istDateInput", () => {
  it("finds the India-time day boundary, not the UTC one", () => {
    expect(istStartOfDay(new Date("2026-12-05T10:00:00Z")).toISOString()).toBe("2026-12-04T18:30:00.000Z");
    expect(istStartOfDay(new Date("2026-12-05T18:29:59Z")).toISOString()).toBe("2026-12-04T18:30:00.000Z");
    expect(istStartOfDay(new Date("2026-12-05T18:30:00Z")).toISOString()).toBe("2026-12-05T18:30:00.000Z");
  });

  it("names the India-time date for a date input", () => {
    expect(istDateInput(new Date("2026-12-05T18:29:59Z"))).toBe("2026-12-05");
    expect(istDateInput(new Date("2026-12-05T18:30:00Z"))).toBe("2026-12-06");
  });

  it("ends today exactly 24h after it started", () => {
    expect(istEndOfToday(new Date("2026-12-05T10:00:00Z")).toISOString()).toBe("2026-12-05T18:30:00.000Z");
  });
});

describe("parseDueInput", () => {
  it("reads typed date + time as India time", () => {
    expect(parseDueInput("2026-12-05", "15:30")?.toISOString()).toBe("2026-12-05T10:00:00.000Z");
    expect(parseDueInput("2026-12-05", "00:00")?.toISOString()).toBe("2026-12-04T18:30:00.000Z");
  });

  it("rejects things that are not real dates or times", () => {
    for (const [d, t] of [
      ["2026-02-31", "10:00"],
      ["2026-13-01", "10:00"],
      ["2026-12-05", "24:00"],
      ["2026-12-05", "10:60"],
      ["2026-12-05", ""],
      ["", "10:00"],
      ["05-12-2026", "10:00"],
      ["2026-12-05", "9:30"],
    ]) {
      expect(parseDueInput(d, t), `${d} ${t}`).toBeNull();
    }
  });

  it("accepts a leap day only in a leap year", () => {
    expect(parseDueInput("2028-02-29", "10:00")).not.toBeNull();
    expect(parseDueInput("2027-02-29", "10:00")).toBeNull();
  });

  it("round-trips with istDateInput and istTimeInput", () => {
    const due = parseDueInput("2026-12-31", "23:59")!;
    expect(istDateInput(due)).toBe("2026-12-31");
    expect(istTimeInput(due)).toBe("23:59");
    expect(istTimeInput(parseDueInput("2026-12-05", "00:05")!)).toBe("00:05");
  });
});

describe("followUpBucket", () => {
  const now = new Date("2026-12-05T10:00:00Z"); // 15:30 IST on the 5th

  it("is overdue once the time has passed, even earlier today", () => {
    expect(followUpBucket(new Date("2026-12-05T09:59:59Z"), now)).toBe("overdue");
    expect(followUpBucket(new Date("2026-12-01T00:00:00Z"), now)).toBe("overdue");
  });

  it("is today for the rest of the India-time day", () => {
    expect(followUpBucket(new Date("2026-12-05T10:00:00Z"), now)).toBe("today");
    expect(followUpBucket(new Date("2026-12-05T18:29:59Z"), now)).toBe("today");
  });

  it("is upcoming from the next India-time midnight", () => {
    expect(followUpBucket(new Date("2026-12-05T18:30:00Z"), now)).toBe("upcoming");
    expect(followUpBucket(new Date("2027-01-01T00:00:00Z"), now)).toBe("upcoming");
  });
});

describe("formatDueIst", () => {
  it("shows India time whatever the server's timezone", () => {
    expect(formatDueIst(new Date("2026-12-05T10:00:00Z"))).toMatch(/5 Dec.*3:30\s?pm/i);
  });
});
