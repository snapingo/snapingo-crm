// One day of one person, for the Super Admin's daily report. Pure rules.

export type NowState = "online" | "on_break" | "idle" | "checked_out" | "not_checked_in";

/** No activity from the browser for this long reads as idle. */
export const IDLE_AFTER_MS = 10 * 60_000;

export const nowLabels: Record<NowState, string> = {
  online: "Online",
  on_break: "On a break",
  idle: "Idle",
  checked_out: "Checked out",
  not_checked_in: "Not checked in",
};

export function nowState(
  record: { checkInAt: Date; checkOutAt: Date | null; lastSeenAt: Date | null; onBreak: boolean } | null,
  now: Date,
): NowState {
  if (!record) return "not_checked_in";
  if (record.checkOutAt) return "checked_out";
  if (record.onBreak) return "on_break";
  const seen = record.lastSeenAt ?? record.checkInAt;
  return now.getTime() - seen.getTime() > IDLE_AFTER_MS ? "idle" : "online";
}

/** The India-time day asked for (YYYY-MM-DD), never a future or invalid one. */
export function pickDay(value: string | undefined, today: string): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return today;
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) return today;
  return value > today ? today : value;
}

export function shiftDay(day: string, by: number): string {
  return new Date(new Date(`${day}T00:00:00Z`).getTime() + by * 86_400_000).toISOString().slice(0, 10);
}

/** When an India-time day starts and ends. */
export function dayBounds(day: string): { from: Date; to: Date } {
  const from = new Date(`${day}T00:00:00+05:30`);
  return { from, to: new Date(from.getTime() + 86_400_000) };
}
