// Pure maths for the Super Admin reports. No database here, so each rule can be tested.

export type ReportRange = "today" | "7d" | "30d";
export const reportRanges: { id: ReportRange; label: string; days: number }[] = [
  { id: "today", label: "Today", days: 1 },
  { id: "7d", label: "Last 7 days", days: 7 },
  { id: "30d", label: "Last 30 days", days: 30 },
];
export const parseReportRange = (v: string | undefined): ReportRange => reportRanges.find((r) => r.id === v)?.id ?? "7d";

export const median = (values: readonly number[]): number | null => {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
};

export const average = (values: readonly number[]): number | null =>
  values.length === 0 ? null : Math.round(values.reduce((a, b) => a + b, 0) / values.length);

const MIN = 60_000;

export const delayBuckets = [
  { id: "15m", label: "Within 15 minutes", maxMs: 15 * MIN },
  { id: "1h", label: "15 minutes to 1 hour", maxMs: 60 * MIN },
  { id: "4h", label: "1 to 4 hours", maxMs: 4 * 60 * MIN },
  { id: "24h", label: "4 to 24 hours", maxMs: 24 * 60 * MIN },
  { id: "later", label: "More than a day", maxMs: Infinity },
] as const;

/**
 * Time from a lead arriving to the first call attempt on it (any outcome: it
 * counts when someone tried). A call written down before the lead existed
 * (clock slip) counts as zero rather than negative.
 */
export function firstCallDelayMs(leadCreatedAt: Date, firstCallAt: Date | undefined): number | null {
  if (!firstCallAt) return null;
  return Math.max(0, firstCallAt.getTime() - leadCreatedAt.getTime());
}

export interface DelaySummary {
  called: number;
  notCalled: number;
  medianMs: number | null;
  averageMs: number | null;
  buckets: { id: string; label: string; count: number }[];
}

export function summarizeDelays(delays: readonly (number | null)[]): DelaySummary {
  const called = delays.filter((d): d is number => d !== null);
  return {
    called: called.length,
    notCalled: delays.length - called.length,
    medianMs: median(called),
    averageMs: average(called),
    buckets: delayBuckets.map((b, i) => {
      const min = i === 0 ? -1 : delayBuckets[i - 1].maxMs;
      return { id: b.id, label: b.label, count: called.filter((d) => d > min && d <= b.maxMs).length };
    }),
  };
}

/** "12 min", "2 h 05 min", "3 days". Null = no data. */
export function formatDelay(ms: number | null): string {
  if (ms === null) return "-";
  const minutes = Math.round(ms / MIN);
  if (minutes < 1) return "under 1 min";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ${String(minutes % 60).padStart(2, "0")} min`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"}`;
}

export const percent = (part: number, whole: number): string => (whole === 0 ? "0%" : `${Math.round((part / whole) * 100)}%`);
