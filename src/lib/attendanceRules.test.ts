import { autoCheckInPlan, locationNote } from "./attendanceRules";
import { describe, expect, it } from "vitest";
import {
  checkOffice,
  clockMinutes,
  countLeaveDays,
  dayStatus,
  distanceMeters,
  lateMinutes,
  loginGate,
  parseHolidayDate,
  parseHolidayGrid,
} from "./attendanceRules";

const office = { lat: 28.6, lng: 77.4, radiusM: 150, maxAccuracyM: 100 };
// 2026-12-01 is a Tuesday. 04:30 UTC = 10:00 IST.
const ist = (hhmm: string) => new Date(`2026-12-01T${hhmm}:00+05:30`);

describe("distance and office check", () => {
  it("measures about 111 m for 0.001 degree of latitude", () => {
    expect(Math.round(distanceMeters({ lat: 28.6, lng: 77.4 }, { lat: 28.601, lng: 77.4 }))).toBeGreaterThan(105);
  });
  it("accepts a close, accurate reading", () => {
    expect(checkOffice(office, { lat: 28.6005, lng: 77.4, accuracy: 20 }).ok).toBe(true);
  });
  it("refuses far, vague and missing readings, and an unset office", () => {
    expect(checkOffice(office, { lat: 28.62, lng: 77.4, accuracy: 20 })).toMatchObject({ ok: false, reason: "far" });
    expect(checkOffice(office, { lat: 28.6, lng: 77.4, accuracy: 500 })).toMatchObject({ ok: false, reason: "inaccurate" });
    expect(checkOffice(office, undefined)).toMatchObject({ ok: false, reason: "no_reading" });
    expect(checkOffice({ ...office, lat: null }, { lat: 28.6, lng: 77.4, accuracy: 5 })).toMatchObject({ ok: false, reason: "not_configured" });
  });
});

describe("lateMinutes", () => {
  it("is zero inside the grace period and counts from the shift start after it", () => {
    expect(lateMinutes("10:00", 15, ist("10:15"))).toBe(0);
    expect(lateMinutes("10:00", 15, ist("10:16"))).toBe(16);
    expect(lateMinutes("10:00", 15, ist("09:30"))).toBe(0);
  });
  it("never marks anyone late when no shift is set", () => {
    expect(lateMinutes(null, 15, ist("15:00"))).toBe(0);
    expect(clockMinutes("25:00")).toBeNull();
  });
});

describe("countLeaveDays", () => {
  const base = { weeklyOff: [0], holidays: new Set(["2026-12-03"]), halfDay: false };
  it("skips Sundays and holidays", () => {
    // Wed 2 Dec to Mon 7 Dec: Wed, Fri, Sat, Mon count (Thu is a holiday, Sun is off)
    expect(countLeaveDays({ ...base, from: "2026-12-02", to: "2026-12-07" })).toEqual({ ok: true, days: 4 });
  });
  it("handles half days and refuses bad ranges", () => {
    expect(countLeaveDays({ ...base, from: "2026-12-02", to: "2026-12-02", halfDay: true })).toEqual({ ok: true, days: 0.5 });
    expect(countLeaveDays({ ...base, from: "2026-12-02", to: "2026-12-04", halfDay: true }).ok).toBe(false);
    expect(countLeaveDays({ ...base, from: "2026-12-05", to: "2026-12-02" }).ok).toBe(false);
    expect(countLeaveDays({ ...base, from: "2026-12-06", to: "2026-12-06" }).ok).toBe(false);
    expect(countLeaveDays({ ...base, from: "2026-12-30", to: "2027-01-02" }).ok).toBe(false);
  });
});

describe("dayStatus", () => {
  const common = { today: "2026-12-01", weeklyOff: [0], holidays: new Set(["2026-11-26"]), halfDayBelowHours: 4 };
  it("tells the days apart", () => {
    expect(dayStatus({ ...common, date: "2026-11-30", onLeave: false })).toBe("absent");
    expect(dayStatus({ ...common, date: "2026-11-29", onLeave: false })).toBe("weekly_off");
    expect(dayStatus({ ...common, date: "2026-11-26", onLeave: false })).toBe("holiday");
    expect(dayStatus({ ...common, date: "2026-11-30", onLeave: true })).toBe("leave");
    expect(dayStatus({ ...common, date: "2026-12-01", onLeave: false })).toBe("upcoming");
    expect(dayStatus({ ...common, date: "2026-11-30", onLeave: false, record: { lateMinutes: 20, workedMinutes: 480 } })).toBe("late");
    expect(dayStatus({ ...common, date: "2026-11-30", onLeave: false, record: { lateMinutes: 0, workedMinutes: 120 } })).toBe("half_day");
    expect(dayStatus({ ...common, date: "2026-12-01", onLeave: false, record: { lateMinutes: 0, workedMinutes: 30 } })).toBe("present");
  });

  it("never marks a day before attendance went live as absent", () => {
    const live = { ...common, today: "2026-12-04", trackingFrom: "2026-12-02" };
    expect(dayStatus({ ...live, date: "2026-12-01", onLeave: false })).toBe("not_tracked");
    expect(dayStatus({ ...live, date: "2026-12-02", onLeave: false })).toBe("absent");
    // a record, leave, a holiday or a weekly off still show as what they are
    expect(dayStatus({ ...live, date: "2026-12-01", onLeave: false, record: { lateMinutes: 0, workedMinutes: 480 } })).toBe("present");
    expect(dayStatus({ ...live, date: "2026-12-01", onLeave: true })).toBe("leave");
    expect(dayStatus({ ...live, date: "2026-11-29", onLeave: false })).toBe("weekly_off");
  });

  it("counts every day when no start date is set", () => {
    expect(dayStatus({ ...common, date: "2026-11-30", onLeave: false, trackingFrom: null })).toBe("absent");
  });
});

describe("holiday file", () => {
  it("reads Indian and ISO dates", () => {
    expect(parseHolidayDate("26/01/2026")).toBe("2026-01-26");
    expect(parseHolidayDate("2026-08-15")).toBe("2026-08-15");
    expect(parseHolidayDate("31/02/2026")).toBeNull();
  });
  it("skips the heading, drops repeats and reports bad rows", () => {
    const out = parseHolidayGrid([["Date", "Holiday"], ["26/01/2026", "Republic Day"], ["26-01-2026", "Again"], ["xx", "Bad"], ["15/08/2026", ""]]);
    expect(out.rows).toEqual([{ date: "2026-01-26", name: "Republic Day" }]);
    expect(out.problems.map((p) => p.row)).toEqual([4, 5]);
  });
});

describe("loginGate", () => {
  const base = { ruleOn: true, role: "STAFF" as const, atOffice: false, approvedToday: false, requestWaiting: false, officeConfigured: true };
  it("lets everyone in while the rule is off, and never holds back admins", () => {
    expect(loginGate({ ...base, ruleOn: false })).toBe("allow");
    expect(loginGate({ ...base, role: "ADMIN" })).toBe("allow");
  });
  it("lets staff in from the office or with an approval for today", () => {
    expect(loginGate({ ...base, atOffice: true })).toBe("allow");
    expect(loginGate({ ...base, approvedToday: true })).toBe("allow");
  });
  it("makes staff outside the office ask, once", () => {
    expect(loginGate(base)).toBe("ask");
    expect(loginGate({ ...base, requestWaiting: true })).toBe("waiting");
  });
  it("does not lock everyone out when the office position is not saved", () => {
    expect(loginGate({ ...base, officeConfigured: false })).toBe("allow");
  });
});

describe("autoCheckInPlan", () => {
  const out = new Date("2026-12-04T08:00:00Z");
  it("checks in when there is no record yet", () => {
    expect(autoCheckInPlan(null, out)).toBe("create");
  });
  it("does not undo a check-out made during the same sign-in", () => {
    expect(autoCheckInPlan({ checkOutAt: out }, new Date("2026-12-04T05:00:00Z"))).toBe("none");
    expect(autoCheckInPlan({ checkOutAt: null }, out)).toBe("none");
  });
  it("reopens the day after signing in again", () => {
    expect(autoCheckInPlan({ checkOutAt: out }, new Date("2026-12-04T09:00:00Z"))).toBe("reopen");
  });
});

describe("location note on a check-in", () => {
  const base = { id: "a1", method: "SELF_CHECK_IN", lat: 28.6, distanceM: null as number | null };
  it("needs no flag for an office reading or an approved request", () => {
    expect(locationNote({ ...base, method: "OFFICE_CHECK", distanceM: 20 })).toBeNull();
    expect(locationNote({ ...base, method: "REMOTE_APPROVED", distanceM: 900 })).toBeNull();
  });
  it("says how far away, or why nothing is known", () => {
    expect(locationNote({ ...base, distanceM: 420 })).toBe("420 m from the office");
    expect(locationNote({ ...base, lat: null })).toBe("Location not shared");
    expect(locationNote(base)).toBe("Office not confirmed");
  });
  it("leaves records written by hand alone", () => {
    expect(locationNote({ ...base, id: "backfill-u-2026-12-01", lat: null })).toBeNull();
    expect(locationNote({ ...base, id: "manual-u-2026-12-05", lat: null })).toBeNull();
  });
});
