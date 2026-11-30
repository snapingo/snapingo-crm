import { describe, it, expect } from "vitest";
import {
  dialNumber,
  formatTalkTime,
  logCallSchema,
  outcomesFor,
  parseCallRange,
  summarizeCalls,
  type CallRow,
} from "./callLog";

const ok = (input: Record<string, unknown>) => logCallSchema.safeParse({ direction: "OUTGOING", outcome: "CONNECTED", minutes: 2, seconds: 10, ...input });

describe("logCallSchema", () => {
  it("accepts a connected outgoing call and keeps its talk time", () => {
    const r = ok({});
    expect(r.success && r.data.durationSec).toBe(130);
    expect(r.success && r.data.startedAt).toBeNull(); // "just now" is filled in by the caller
  });

  it("needs talk time when the call connected", () => {
    const r = ok({ minutes: 0, seconds: 0 });
    expect(r.success).toBe(false);
    expect(!r.success && r.error.issues[0].message).toMatch(/how long/);
  });

  it("drops any talk time typed for a call that did not connect", () => {
    const r = ok({ outcome: "NOT_PICKED", minutes: 5, seconds: 0 });
    expect(r.success && r.data.durationSec).toBeNull();
  });

  it("a call you made cannot be 'missed', and an incoming one cannot be 'busy'", () => {
    expect(ok({ outcome: "MISSED" }).success).toBe(false);
    expect(ok({ direction: "INCOMING", outcome: "BUSY" }).success).toBe(false);
    expect(ok({ direction: "INCOMING", outcome: "MISSED", minutes: 0, seconds: 0 }).success).toBe(true);
  });

  it("reads a typed date and time as India time", () => {
    const r = ok({ date: "2026-12-05", time: "15:30" });
    expect(r.success && r.data.startedAt?.toISOString()).toBe("2026-12-05T10:00:00.000Z");
  });

  it("wants both the date and the time, and a real one", () => {
    expect(ok({ date: "2026-12-05" }).success).toBe(false);
    expect(ok({ time: "10:00" }).success).toBe(false);
    expect(ok({ date: "2026-02-31", time: "10:00" }).success).toBe(false);
  });

  it("rejects an impossible length and an over-long note", () => {
    expect(ok({ minutes: 241 }).success).toBe(false);
    expect(ok({ seconds: 60 }).success).toBe(false);
    expect(ok({ note: "x".repeat(501) }).success).toBe(false);
  });

  it("stores an empty note as null", () => {
    const r = ok({ note: "   " });
    expect(r.success && r.data.note).toBeNull();
  });
});

describe("outcomesFor", () => {
  it("offers sensible results per direction", () => {
    expect(outcomesFor("OUTGOING")).toEqual(["CONNECTED", "NOT_PICKED", "BUSY", "SWITCHED_OFF"]);
    expect(outcomesFor("INCOMING")).toEqual(["CONNECTED", "MISSED"]);
  });
});

describe("dialNumber", () => {
  it("cleans a number for a tel: link and keeps a leading +", () => {
    expect(dialNumber("98765 43210")).toBe("9876543210");
    expect(dialNumber("+91 (98765) 43-210")).toBe("+919876543210");
  });
  it("returns null when there is nothing dialable", () => {
    expect(dialNumber(null)).toBeNull();
    expect(dialNumber("")).toBeNull();
    expect(dialNumber("12")).toBeNull();
    expect(dialNumber("n/a")).toBeNull();
  });
});

describe("summarizeCalls", () => {
  const rows: CallRow[] = [
    { direction: "OUTGOING", outcome: "CONNECTED", durationSec: 120 },
    { direction: "OUTGOING", outcome: "CONNECTED", durationSec: 60 },
    { direction: "OUTGOING", outcome: "NOT_PICKED", durationSec: null },
    { direction: "OUTGOING", outcome: "BUSY", durationSec: null },
    { direction: "OUTGOING", outcome: "SWITCHED_OFF", durationSec: null },
    { direction: "INCOMING", outcome: "MISSED", durationSec: null },
    { direction: "INCOMING", outcome: "CONNECTED", durationSec: 30 },
  ];

  it("counts every result and adds up talk time", () => {
    expect(summarizeCalls(rows)).toEqual({
      total: 7,
      outgoing: 5,
      connected: 3,
      notPicked: 1,
      busy: 1,
      switchedOff: 1,
      missed: 1,
      talkSeconds: 210,
      averageTalkSeconds: 70,
    });
  });

  it("handles no calls without dividing by zero", () => {
    expect(summarizeCalls([])).toMatchObject({ total: 0, connected: 0, talkSeconds: 0, averageTalkSeconds: 0 });
  });
});

describe("formatTalkTime", () => {
  it("reads naturally", () => {
    expect(formatTalkTime(0)).toBe("0 s");
    expect(formatTalkTime(45)).toBe("45 s");
    expect(formatTalkTime(120)).toBe("2 min");
    expect(formatTalkTime(200)).toBe("3 min 20 s");
    expect(formatTalkTime(3900)).toBe("1 h 05 min");
  });
});

describe("parseCallRange", () => {
  it("accepts the known ranges and falls back to today", () => {
    expect(parseCallRange("7d")).toBe("7d");
    expect(parseCallRange("30d")).toBe("30d");
    expect(parseCallRange("nope")).toBe("today");
    expect(parseCallRange(undefined)).toBe("today");
  });
});
