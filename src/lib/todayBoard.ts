import { istDate, type DayStatus } from "@/lib/attendanceRules";

const DAY_MS = 86_400_000;

/** The last `count` India-time days, oldest first, ending with `today` (yyyy-mm-dd). */
export function lastDays(today: string, count: number): string[] {
  const end = new Date(`${today}T00:00:00Z`).getTime();
  return Array.from({ length: count }, (_, i) => new Date(end - (count - 1 - i) * DAY_MS).toISOString().slice(0, 10));
}

/** How many of the instants fall on each of the given India-time days. Instants outside the days are ignored. */
export function countByDay(instants: readonly Date[], days: readonly string[]): number[] {
  const index = new Map(days.map((d, i) => [d, i]));
  const counts = days.map(() => 0);
  for (const at of instants) {
    const i = index.get(istDate(at));
    if (i !== undefined) counts[i]++;
  }
  return counts;
}

export interface AttendanceTally {
  /** Checked in today, on time or late. */
  here: number;
  late: number;
  notInYet: number;
  onLeave: number;
}

/** Today's attendance in the four numbers a Super Admin scans first. */
export function tallyToday(rows: readonly { status: DayStatus; checkedIn: boolean }[]): AttendanceTally {
  const tally: AttendanceTally = { here: 0, late: 0, notInYet: 0, onLeave: 0 };
  for (const r of rows) {
    if (r.checkedIn) {
      tally.here++;
      if (r.status === "late") tally.late++;
    } else if (r.status === "leave") tally.onLeave++;
    else if (r.status === "upcoming") tally.notInYet++;
  }
  return tally;
}

/** Bar height as a whole percent of the tallest bar, never zero for a day that had something. */
export function barPercent(value: number, max: number): number {
  if (value <= 0 || max <= 0) return 0;
  return Math.max(6, Math.round((value / max) * 100));
}
