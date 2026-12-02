import { describe, expect, it } from "vitest";
import { dayBounds, nowState, pickDay, shiftDay } from "./teamDay";

const now = new Date("2026-12-03T06:00:00Z");
const base = { checkInAt: new Date("2026-12-03T04:00:00Z"), checkOutAt: null, lastSeenAt: now, onBreak: false };

describe("teamDay", () => {
  it("says what someone is doing now", () => {
    expect(nowState(null, now)).toBe("not_checked_in");
    expect(nowState(base, now)).toBe("online");
    expect(nowState({ ...base, onBreak: true }, now)).toBe("on_break");
    expect(nowState({ ...base, lastSeenAt: new Date("2026-12-03T05:00:00Z") }, now)).toBe("idle");
    expect(nowState({ ...base, checkOutAt: now }, now)).toBe("checked_out");
  });
  it("never shows a future or made-up day", () => {
    expect(pickDay("2026-12-01", "2026-12-03")).toBe("2026-12-01");
    expect(pickDay("2026-12-09", "2026-12-03")).toBe("2026-12-03");
    expect(pickDay("2026-02-31", "2026-12-03")).toBe("2026-12-03");
    expect(pickDay("junk", "2026-12-03")).toBe("2026-12-03");
  });
  it("uses India's day", () => {
    expect(shiftDay("2026-12-01", -1)).toBe("2026-11-30");
    expect(dayBounds("2026-12-03").from.toISOString()).toBe("2026-12-02T18:30:00.000Z");
  });
});
