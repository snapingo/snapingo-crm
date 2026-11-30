// Follow-up date maths. Pure functions, no DB: a follow-up's `dueAt` is stored
// as an instant (UTC) but the team works in India time, and the server runs in
// UTC, so every "today" / "9:30 am" has to be converted explicitly here
// instead of trusting the machine's timezone. India has no daylight saving,
// so a fixed +05:30 offset is exact.

const IST_OFFSET_MS = 330 * 60_000;
const DAY_MS = 24 * 60 * 60_000;

export type FollowUpBucket = "overdue" | "today" | "upcoming";

/** Midnight (start) of the India-time calendar day containing `instant`, as an instant. */
export function istStartOfDay(instant: Date): Date {
  const shifted = instant.getTime() + IST_OFFSET_MS;
  const dayStartShifted = Math.floor(shifted / DAY_MS) * DAY_MS;
  return new Date(dayStartShifted - IST_OFFSET_MS);
}

/** yyyy-mm-dd of the India-time day containing `instant` (the value an <input type="date"> wants). */
export function istDateInput(instant: Date): string {
  return new Date(instant.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** HH:MM of `instant` in India time (the value an <input type="time"> wants). */
export function istTimeInput(instant: Date): string {
  return new Date(instant.getTime() + IST_OFFSET_MS).toISOString().slice(11, 16);
}

/**
 * Turns the date and time a person typed (India time) into an instant.
 * Returns null for anything that is not a real calendar date and clock time
 * (2026-02-31, 25:00, empty), so callers cannot store a silently-rolled-over date.
 */
export function parseDueInput(date: string, time: string): Date | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  const t = /^(\d{2}):(\d{2})$/.exec(time.trim());
  if (!d || !t) return null;
  const [year, month, day] = [Number(d[1]), Number(d[2]), Number(d[3])];
  const [hour, minute] = [Number(t[1]), Number(t[2])];
  if (hour > 23 || minute > 59) return null;
  const utc = new Date(Date.UTC(year, month - 1, day, hour, minute));
  // Date.UTC rolls 31 Feb over to March; a round trip catches that.
  if (utc.getUTCFullYear() !== year || utc.getUTCMonth() !== month - 1 || utc.getUTCDate() !== day) return null;
  return new Date(utc.getTime() - IST_OFFSET_MS);
}

/**
 * Where an open follow-up sits relative to now: already past, due later today
 * (India time), or on a later day. "Overdue" is any time already gone, even
 * earlier today - that is what someone needs to act on first.
 */
export function followUpBucket(dueAt: Date, now: Date): FollowUpBucket {
  if (dueAt.getTime() < now.getTime()) return "overdue";
  const endOfToday = istStartOfDay(now).getTime() + DAY_MS;
  return dueAt.getTime() < endOfToday ? "today" : "upcoming";
}

/** "5 Dec, 3:30 pm" in India time, regardless of the server's timezone. */
export function formatDueIst(dueAt: Date): string {
  return dueAt.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

/** The instant a day ends (exclusive upper bound for "due today"), for DB queries. */
export function istEndOfToday(now: Date): Date {
  return new Date(istStartOfDay(now).getTime() + DAY_MS);
}
