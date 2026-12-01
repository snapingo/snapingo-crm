import { describe, expect, it } from "vitest";
import { computePayslip, monthDays, netPay, rupees, type PayslipInput } from "./payroll";

// December 2026: 31 days, Sundays are 6, 13, 20, 27. With Sunday off that is 27 working days.
// One holiday on Fri 25 Dec leaves 26 working days.
const base: PayslipInput = {
  month: "2026-12",
  today: "2027-01-05",
  monthlySalary: 26000,
  effectiveFrom: "2026-01-01",
  weeklyOff: [0],
  holidays: new Set(["2026-12-25"]),
  leaveDays: new Set(),
  unpaidLeaveByDate: new Map(),
  records: new Map(),
  halfDayBelowHours: 4,
};

const present = (dates: string[], extra: Partial<{ lateMinutes: number; workedMinutes: number }> = {}) =>
  new Map(dates.map((d) => [d, { lateMinutes: 0, workedMinutes: 480, ...extra }]));

// every working day of the month, as a map of full-day attendance
const everyDay = () => {
  const working = monthDays("2026-12").filter((d) => {
    const wd = new Date(`${d}T00:00:00Z`).getUTCDay();
    return wd !== 0 && d !== "2026-12-25";
  });
  return { working, records: present(working) };
};

describe("monthDays", () => {
  it("lists every day of the month", () => {
    expect(monthDays("2026-12")).toHaveLength(31);
    expect(monthDays("2027-02")).toHaveLength(28);
  });
});

describe("computePayslip", () => {
  it("pays the full salary when every working day was attended", () => {
    const { records } = everyDay();
    const r = computePayslip({ ...base, records });
    expect(r).toMatchObject({ monthWorkingDays: 26, employedDays: 26, absentDays: 0, halfDays: 0, unpaidDays: 0, gross: 26000, deduction: 0 });
  });

  it("takes a whole day for each absence (salary / working days)", () => {
    const { working, records } = everyDay();
    records.delete(working[0]);
    records.delete(working[1]);
    const r = computePayslip({ ...base, records });
    expect(r.absentDays).toBe(2);
    expect(r.gross).toBe(24000);
    expect(r.deduction).toBe(2000);
  });

  it("takes half a day for a half day", () => {
    const { working, records } = everyDay();
    records.set(working[3], { lateMinutes: 0, workedMinutes: 120 });
    const r = computePayslip({ ...base, records });
    expect(r.halfDays).toBe(1);
    expect(r.unpaidDays).toBe(0.5);
    expect(r.gross).toBe(25500);
  });

  it("pays approved leave", () => {
    const { working, records } = everyDay();
    records.delete(working[5]);
    const r = computePayslip({ ...base, records, leaveDays: new Set([working[5]]) });
    expect(r.absentDays).toBe(0);
    expect(r.leaveDays).toBe(1);
    expect(r.gross).toBe(26000);
  });

  it("deducts leave that went beyond the yearly paid balance", () => {
    const { working, records } = everyDay();
    records.delete(working[5]);
    records.delete(working[6]);
    const r = computePayslip({
      ...base,
      records,
      leaveDays: new Set([working[5], working[6]]),
      unpaidLeaveByDate: new Map([[working[6], 1]]),
    });
    expect(r).toMatchObject({ leaveDays: 2, unpaidLeaveDays: 1, unpaidDays: 1, gross: 25000, deduction: 1000 });
  });

  it("deducts only the unpaid part of a half-day leave", () => {
    const { working, records } = everyDay();
    records.delete(working[5]);
    const r = computePayslip({ ...base, records, leaveDays: new Set([working[5]]), unpaidLeaveByDate: new Map([[working[5], 0.5]]) });
    expect(r.unpaidLeaveDays).toBe(0.5);
    expect(r.gross).toBe(25500);
  });

  it("does not count weekly offs or holidays as absences", () => {
    const r = computePayslip({ ...base, records: new Map() });
    expect(r.monthWorkingDays).toBe(26);
    expect(r.absentDays).toBe(26);
    expect(r.gross).toBe(0);
  });

  it("does not pay for days before the person started", () => {
    const { records } = everyDay();
    const r = computePayslip({ ...base, records, effectiveFrom: "2026-12-16" });
    // working days from 16 Dec: 16,17,18,19,21,22,23,24,26,28,29,30,31 = 13
    expect(r.employedDays).toBe(13);
    expect(r.gross).toBe(13000);
    expect(r.deduction).toBe(13000);
  });

  it("does not call a day that is not over yet absent", () => {
    const r = computePayslip({ ...base, today: "2026-12-10", records: new Map() });
    // 1..9 Dec working days not attended are absent: 1,2,3,4,5,7,8,9 = 8
    expect(r.absentDays).toBe(8);
    expect(r.employedDays).toBe(26);
  });

  it("copes with a month with no working days", () => {
    const r = computePayslip({ ...base, weeklyOff: [0, 1, 2, 3, 4, 5, 6] });
    expect(r.monthWorkingDays).toBe(0);
    expect(r.gross).toBe(0);
  });
});

describe("computePayslip before attendance went live", () => {
  it("pays the days before the start date in full instead of counting them absent", () => {
    // attendance starts on Wed 2 Dec; the person attended every working day from then on
    const { working } = everyDay();
    const records = present(working.filter((d) => d >= "2026-12-02"));
    const r = computePayslip({ ...base, records, trackingFrom: "2026-12-02" });
    expect(r).toMatchObject({ absentDays: 0, unpaidDays: 0, gross: 26000, deduction: 0 });
  });

  it("still takes absences from the start date onward", () => {
    const { working } = everyDay();
    const records = present(working.filter((d) => d >= "2026-12-02" && d !== "2026-12-10"));
    const r = computePayslip({ ...base, records, trackingFrom: "2026-12-02" });
    expect(r).toMatchObject({ absentDays: 1, gross: 25000, deduction: 1000 });
  });

  it("counts every day when there is no start date", () => {
    const { working } = everyDay();
    const records = present(working.filter((d) => d >= "2026-12-02"));
    expect(computePayslip({ ...base, records }).absentDays).toBe(1);
  });
});

describe("netPay and rupees", () => {
  it("adds the bonus, takes the other deduction, never goes below zero", () => {
    expect(netPay(24000, 1000, 500)).toBe(24500);
    expect(netPay(100, 0, 500)).toBe(0);
  });
  it("writes rupees in Indian grouping", () => {
    expect(rupees(1234567)).toBe("₹12,34,567");
    expect(rupees(900)).toBe("₹900");
  });
});
