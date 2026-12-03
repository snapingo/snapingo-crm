// Breaks and idle time as pure functions (no database), so the rules can be tested.
//
// - A break takes time off the day's worked hours.
// - Going over a break's allowance is shown, never blocked.
// - After the idle timeout without activity a person is signed out and checked
//   out at the moment of their last activity. A running break pauses that, until
//   the break's allowance plus a short grace has passed.

export const BREAK_GRACE_MINUTES = 5;

const MIN = 60_000;

/** Whole minutes between two instants (never negative). */
export function minutesBetween(from: Date, to: Date): number {
  return Math.max(0, Math.floor((to.getTime() - from.getTime()) / MIN));
}

export interface BreakTypeInfo {
  id: string;
  name: string;
  allowedMinutes: number;
}

export interface BreakSpan {
  breakTypeId: string;
  startedAt: Date;
  /** Empty while running. */
  endedAt: Date | null;
}

/** Minutes used per break type (a running break counts up to `now`). */
export function usedByType(spans: readonly BreakSpan[], now: Date): Map<string, number> {
  const used = new Map<string, number>();
  for (const s of spans) used.set(s.breakTypeId, (used.get(s.breakTypeId) ?? 0) + minutesBetween(s.startedAt, s.endedAt ?? now));
  return used;
}

/** The break types a person has gone over today, and by how much. */
export function overAllowance(types: readonly BreakTypeInfo[], used: ReadonlyMap<string, number>): { name: string; over: number }[] {
  return types
    .map((t) => ({ name: t.name, over: (used.get(t.id) ?? 0) - t.allowedMinutes }))
    .filter((t) => t.over > 0);
}

/** Minutes at work: time present minus closed breaks and time away between a check-out and coming back, never negative. */
export function netWorkedMinutes(record: { checkInAt: Date; checkOutAt: Date | null; breakMinutes: number; awayMinutes: number }, now: Date): number {
  return Math.max(0, minutesBetween(record.checkInAt, record.checkOutAt ?? now) - record.breakMinutes - record.awayMinutes);
}

export interface IdleInput {
  /** Epoch ms of the last activity. */
  lastActivityMs: number;
  nowMs: number;
  /** 0 = idle sign-out is off. */
  timeoutMinutes: number;
  /** While on a break: when the break stops excusing inactivity (epoch ms). */
  breakExcusedUntilMs?: number | null;
}

export function isIdle(input: IdleInput): boolean {
  if (input.timeoutMinutes <= 0) return false;
  if (input.nowMs - input.lastActivityMs < input.timeoutMinutes * MIN) return false;
  return input.breakExcusedUntilMs == null || input.nowMs >= input.breakExcusedUntilMs;
}

/** When a running break stops excusing inactivity: its start plus the allowance and a short grace. */
export const breakExcusedUntil = (startedAt: Date, allowedMinutes: number): number => startedAt.getTime() + (allowedMinutes + BREAK_GRACE_MINUTES) * MIN;

/** The moment to record as check-out for an idle person: their last activity, but never before they checked in or after now. */
export function idleCheckOutAt(lastActivity: Date, checkInAt: Date, now: Date): Date {
  const at = Math.min(Math.max(lastActivity.getTime(), checkInAt.getTime()), now.getTime());
  return new Date(at);
}

/** Seconds until a person would be signed out for being idle (never negative). */
export function secondsUntilIdle(lastActivityMs: number, nowMs: number, timeoutMinutes: number): number {
  return Math.max(0, Math.ceil((lastActivityMs + timeoutMinutes * MIN - nowMs) / 1000));
}
