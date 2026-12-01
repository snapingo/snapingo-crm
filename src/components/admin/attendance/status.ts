import type { DayStatus } from "@/lib/attendanceRules";

export const statusLabel: Record<DayStatus, string> = {
  present: "Present",
  late: "Late",
  half_day: "Half day",
  absent: "Absent",
  leave: "On leave",
  holiday: "Holiday",
  weekly_off: "Weekly off",
  upcoming: "Today",
  not_tracked: "Before start",
};

export const statusStyle: Record<DayStatus, string> = {
  present: "bg-emerald-50 text-emerald-700",
  late: "bg-amber-50 text-amber-700",
  half_day: "bg-orange-50 text-orange-700",
  absent: "bg-red-50 text-red-700",
  leave: "bg-sky-50 text-sky-700",
  holiday: "bg-violet-50 text-violet-700",
  weekly_off: "bg-ink-50 text-ink-500",
  upcoming: "bg-ink-50 text-ink-600",
  not_tracked: "bg-ink-50 text-ink-500",
};

export const fmtTime = (d: Date) =>
  d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/** "Tue, 1 Dec" for a yyyy-mm-dd day. */
export const fmtDay = (ymd: string) =>
  new Date(`${ymd}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export const monthOf = (ymd: string) => ymd.slice(0, 7);

/** First and last yyyy-mm-dd of a yyyy-mm month. */
export function monthRange(month: string): { from: string; to: string } {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` };
}

export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export const monthTitle = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
