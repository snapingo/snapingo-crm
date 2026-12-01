import { eachDay, isWorkingDay } from "@/lib/attendanceRules";

// Yearly paid leave, as pure functions. Each person gets a fixed number of paid
// days per calendar year; approved leave is spent in date order, and whatever
// goes beyond the number is unpaid (payroll deducts it). Weekly offs and
// holidays inside a leave are not leave days, and a half day is 0.5.

export interface LeaveSpan {
  /** yyyy-mm-dd */
  fromDate: string;
  toDate: string;
  halfDay: boolean;
}

/** The working days each leave covers, as date -> weight (1, or 0.5 for a half day). */
export function leaveWeights(spans: readonly LeaveSpan[], weeklyOff: readonly number[], holidays: ReadonlySet<string>): Map<string, number> {
  const weights = new Map<string, number>();
  for (const span of spans) {
    for (const date of eachDay(span.fromDate, span.toDate)) {
      if (!isWorkingDay(date, weeklyOff, holidays)) continue;
      weights.set(date, Math.min(1, (weights.get(date) ?? 0) + (span.halfDay ? 0.5 : 1)));
    }
  }
  return weights;
}

export interface PaidSplit {
  /** All leave taken, paid and unpaid. */
  used: number;
  /** The part of it that fits in the yearly balance. */
  paid: number;
  /** For each date, how much of its weight went beyond the balance. */
  unpaidByDate: Map<string, number>;
}

/** Spends the yearly balance on leave in date order; whatever is left over is unpaid. */
export function splitPaid(weights: ReadonlyMap<string, number>, annualDays: number): PaidSplit {
  const unpaidByDate = new Map<string, number>();
  let used = 0;
  for (const date of [...weights.keys()].sort()) {
    const weight = weights.get(date)!;
    const room = Math.max(0, annualDays - used);
    const unpaid = weight - Math.min(weight, room);
    if (unpaid > 0) unpaidByDate.set(date, unpaid);
    used += weight;
  }
  return { used, paid: Math.min(used, annualDays), unpaidByDate };
}

/** Paid days still available this year (never negative). */
export const leftThisYear = (annualDays: number, used: number): number => Math.max(0, annualDays - used);

/**
 * How many of a new request's days would fall beyond the balance, counting leave already
 * taken and leave still waiting for a decision (so two pending requests cannot both
 * claim the same last days).
 */
export function daysBeyondBalance(annualDays: number, committed: number, requested: number): number {
  return Math.max(0, committed + requested - annualDays) - Math.max(0, committed - annualDays);
}

export const formatDays = (n: number): string => `${Number.isInteger(n) ? n : n.toFixed(1)} day${n === 1 ? "" : "s"}`;
