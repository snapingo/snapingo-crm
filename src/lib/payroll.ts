// Payroll arithmetic as pure functions (no database), so every rule can be tested.
// Money is whole rupees.
//
// The rules (as the owner decided them):
// - One day's pay = monthly salary / the working days of that month (weekly offs
//   and holidays are not working days).
// - A working day with no attendance and no approved leave is absent: a whole
//   day is deducted. A day that ended as a half day (short hours) costs half a day.
// - Approved leave is paid, up to the yearly paid balance; leave beyond it is unpaid.
// - Days before the person's "from" date are not payable (they had not started).
// - Bonus and any other deduction are typed in by hand on top.

import { dayStatus, eachDay, isWorkingDay } from "@/lib/attendanceRules";

export interface PayslipInput {
  /** "2026-12" */
  month: string;
  /** Today in India time, yyyy-mm-dd. A day that is not over yet is never counted absent. */
  today: string;
  monthlySalary: number;
  /** yyyy-mm-dd: days before this are not payable. */
  effectiveFrom: string;
  /** Attendance went live on this day (yyyy-mm-dd). Earlier days are paid in full, never counted absent. */
  trackingFrom?: string | null;
  weeklyOff: readonly number[];
  holidays: ReadonlySet<string>;
  /** Days of approved leave. */
  leaveDays: ReadonlySet<string>;
  /** For leave days beyond the yearly paid balance, how much of that day is unpaid (0.5 or 1). */
  unpaidLeaveByDate: ReadonlyMap<string, number>;
  /** Attendance by yyyy-mm-dd. */
  records: ReadonlyMap<string, { lateMinutes: number; workedMinutes: number }>;
  halfDayBelowHours: number;
}

export interface PayslipFigures {
  monthWorkingDays: number;
  employedDays: number;
  absentDays: number;
  halfDays: number;
  leaveDays: number;
  /** The part of leaveDays that went beyond the yearly balance. */
  unpaidLeaveDays: number;
  /** absentDays + halfDays / 2 + unpaidLeaveDays */
  unpaidDays: number;
  /** What the person earns for the month before bonus and other deductions. */
  gross: number;
  /** monthlySalary - gross */
  deduction: number;
}

export function monthDays(month: string): string[] {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return eachDay(`${month}-01`, `${month}-${String(last).padStart(2, "0")}`);
}

export function computePayslip(input: PayslipInput): PayslipFigures {
  const working = monthDays(input.month).filter((d) => isWorkingDay(d, input.weeklyOff, input.holidays));
  let employed = 0;
  let absent = 0;
  let half = 0;
  let leave = 0;
  let unpaidLeave = 0;
  for (const date of working) {
    if (date < input.effectiveFrom) continue;
    employed++;
    if (input.trackingFrom && date < input.trackingFrom) continue;
    const status = dayStatus({
      date,
      today: input.today,
      weeklyOff: input.weeklyOff,
      holidays: input.holidays,
      onLeave: input.leaveDays.has(date),
      record: input.records.get(date) ?? null,
      halfDayBelowHours: input.halfDayBelowHours,
    });
    if (status === "absent") absent++;
    else if (status === "half_day") half++;
    else if (status === "leave") {
      leave++;
      unpaidLeave += input.unpaidLeaveByDate.get(date) ?? 0;
    }
  }
  const unpaid = absent + half / 2 + unpaidLeave;
  const perDay = working.length === 0 ? 0 : input.monthlySalary / working.length;
  const gross = Math.max(0, Math.round(perDay * (employed - unpaid)));
  return {
    monthWorkingDays: working.length,
    employedDays: employed,
    absentDays: absent,
    halfDays: half,
    leaveDays: leave,
    unpaidLeaveDays: unpaidLeave,
    unpaidDays: unpaid,
    gross,
    deduction: input.monthlySalary - gross,
  };
}

/** What lands in hand: earned salary plus bonus, less any other deduction, never below zero. */
export function netPay(gross: number, bonus: number, otherDeduction: number): number {
  return Math.max(0, gross + bonus - otherDeduction);
}

/** "₹12,345" in Indian digit grouping. */
export const rupees = (n: number): string => `₹${n.toLocaleString("en-IN")}`;
