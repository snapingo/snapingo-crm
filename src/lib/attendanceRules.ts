// Attendance rules as pure functions (no database), so they can be tested.
// Ported from the reference CRM: haversine office check where a vague GPS
// reading is refused rather than excused, lateness counted from the shift start
// once the grace period is over, leave days that skip weekly offs and holidays.
// All days are India-time calendar dates written yyyy-mm-dd.

const IST_OFFSET_MS = 330 * 60_000;
const DAY_MS = 86_400_000;

export interface GeoPoint {
  lat: number;
  lng: number;
}
export interface LocationReading extends GeoPoint {
  /** Radius of uncertainty reported by the device, in metres. */
  accuracy: number;
}

const EARTH_RADIUS_M = 6_371_008.8;
const rad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance in metres. */
export function distanceMeters(a: GeoPoint, b: GeoPoint): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export interface OfficeSpot {
  lat: number | null;
  lng: number | null;
  radiusM: number;
  maxAccuracyM: number;
}

export type OfficeResult =
  | { ok: true; distanceM: number }
  | { ok: false; reason: "not_configured" | "no_reading" | "inaccurate" | "far"; distanceM?: number };

/**
 * Is this reading inside the office? An office with no position set refuses
 * everyone, so a missing setting can never open the door. The reading's own
 * uncertainty is not added to the allowed distance.
 */
export function checkOffice(office: OfficeSpot, reading: LocationReading | undefined): OfficeResult {
  if (office.lat === null || office.lng === null) return { ok: false, reason: "not_configured" };
  if (!reading || !Number.isFinite(reading.lat) || !Number.isFinite(reading.lng)) return { ok: false, reason: "no_reading" };
  if (!(reading.accuracy >= 0) || reading.accuracy > office.maxAccuracyM) return { ok: false, reason: "inaccurate" };
  const distanceM = Math.round(distanceMeters({ lat: office.lat, lng: office.lng }, reading));
  return distanceM <= office.radiusM ? { ok: true, distanceM } : { ok: false, reason: "far", distanceM };
}

export function officeProblemText(r: Extract<OfficeResult, { ok: false }>, office: OfficeSpot): string {
  switch (r.reason) {
    case "not_configured":
      return "The office location is not set yet. Ask a Super Admin to set it from the office.";
    case "no_reading":
      return "Could not read your location. Allow location access in the browser and try again.";
    case "inaccurate":
      return `Your location is too vague (needs to be within ${office.maxAccuracyM} m). Move near a window or turn on GPS, then try again.`;
    case "far":
      return `You are about ${r.distanceM} m from the office (allowed ${office.radiusM} m). To work from outside, ask for approval.`;
  }
}

/**
 * Why a check-in is flagged for the Super Admin, or null when it needs no flag. Only a plain
 * check-in qualifies (an office reading or an approved request is clean), and not the
 * records a Super Admin wrote by hand ("backfill-" / "manual-").
 */
export function locationNote(rec: { id: string; method: string; lat: number | null; distanceM: number | null }): string | null {
  if (rec.method !== "SELF_CHECK_IN" || rec.id.startsWith("backfill-") || rec.id.startsWith("manual-")) return null;
  if (rec.distanceM !== null) return `${rec.distanceM} m from the office`;
  return rec.lat === null ? "Location not shared" : "Office not confirmed";
}

/** Minutes after midnight, India time. */
export function istMinutesOfDay(instant: Date): number {
  const t = new Date(instant.getTime() + IST_OFFSET_MS);
  return t.getUTCHours() * 60 + t.getUTCMinutes();
}

export function istDate(instant: Date): string {
  return new Date(instant.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** "HH:MM" to minutes, or null if it is not a valid clock time. */
export function clockMinutes(value: string | null | undefined): number | null {
  const m = /^(\d{2}):(\d{2})$/.exec(value ?? "");
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : null;
}

/**
 * Late minutes: zero up to the end of the grace period; past it, the minutes
 * since the shift start (not since the end of grace). No shift set = never late.
 */
export function lateMinutes(shiftStart: string | null | undefined, graceMinutes: number, arrival: Date): number {
  const start = clockMinutes(shiftStart);
  if (start === null) return 0;
  const at = istMinutesOfDay(arrival);
  return at > start + graceMinutes ? at - start : 0;
}

const dayNumber = (date: string) => Math.floor(Date.parse(`${date}T00:00:00Z`) / DAY_MS);
const dateOf = (n: number) => new Date(n * DAY_MS).toISOString().slice(0, 10);
const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

export const isRealDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && dateOf(dayNumber(s)) === s;

export function isWorkingDay(date: string, weeklyOff: readonly number[], holidays: ReadonlySet<string>): boolean {
  return !weeklyOff.includes(weekdayOf(date)) && !holidays.has(date);
}

export function eachDay(from: string, to: string): string[] {
  const out: string[] = [];
  for (let n = dayNumber(from); n <= dayNumber(to); n++) out.push(dateOf(n));
  return out;
}

export type LeaveCount = { ok: true; days: number } | { ok: false; error: string };

/** Working days a leave uses: weekly offs and holidays do not count; a half day is 0.5 on a single day. */
export function countLeaveDays(input: { from: string; to: string; weeklyOff: readonly number[]; holidays: ReadonlySet<string>; halfDay: boolean }): LeaveCount {
  if (!isRealDate(input.from) || !isRealDate(input.to)) return { ok: false, error: "Choose real dates." };
  if (input.to < input.from) return { ok: false, error: "The last day cannot be before the first day." };
  if (input.from.slice(0, 4) !== input.to.slice(0, 4)) return { ok: false, error: "Split leave that runs into the next year into two requests." };
  if (input.halfDay && input.from !== input.to) return { ok: false, error: "A half day can be taken for one day only." };
  const days = eachDay(input.from, input.to).filter((d) => isWorkingDay(d, input.weeklyOff, input.holidays)).length;
  if (days === 0) return { ok: false, error: "Those days are all weekly offs or holidays, so no leave is needed." };
  return { ok: true, days: input.halfDay ? days * 0.5 : days };
}

export type DayStatus = "present" | "late" | "half_day" | "absent" | "leave" | "holiday" | "weekly_off" | "upcoming" | "not_tracked";

/**
 * What a day was for a person. A working day with no record and no approved
 * leave is absent, but only once the day is over: today is "upcoming" until
 * they check in, so nobody shows as absent at 9 am. Days before `trackingFrom`
 * (the day attendance went live) are "not_tracked": never absent.
 */
export function dayStatus(input: {
  date: string;
  today: string;
  weeklyOff: readonly number[];
  holidays: ReadonlySet<string>;
  onLeave: boolean;
  record?: { lateMinutes: number; workedMinutes: number } | null;
  halfDayBelowHours: number;
  trackingFrom?: string | null;
}): DayStatus {
  const { date, today, record } = input;
  if (record) {
    if (record.workedMinutes < input.halfDayBelowHours * 60 && date < today) return "half_day";
    return record.lateMinutes > 0 ? "late" : "present";
  }
  if (input.onLeave) return "leave";
  if (input.holidays.has(date)) return "holiday";
  if (input.weeklyOff.includes(weekdayOf(date))) return "weekly_off";
  if (input.trackingFrom && date < input.trackingFrom) return "not_tracked";
  return date < today ? "absent" : "upcoming";
}

/**
 * What opening the CRM should do about today's attendance. No record yet: check in.
 * Checked out and then signed in again: reopen the day. Checked out and still on the
 * same sign-in: leave it, or pressing "Check out" would be undone straight away.
 */
export function autoCheckInPlan(day: { checkOutAt: Date | null } | null, signedInAt: Date | null): "create" | "reopen" | "none" {
  if (!day) return "create";
  if (!day.checkOutAt || !signedInAt) return "none";
  return signedInAt > day.checkOutAt ? "reopen" : "none";
}

// ---------------------------------------------------------------- holidays file

export interface HolidayRow {
  date: string;
  name: string;
}

/** Accepts 2026-01-26, 26/01/2026, 26-01-2026 and 26.01.2026 (day first, as written in India). */
export function parseHolidayDate(raw: string): string | null {
  const t = raw.trim();
  if (isRealDate(t)) return t;
  const m = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/.exec(t);
  if (!m) return null;
  const s = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return isRealDate(s) ? s : null;
}

/** Reads a sheet of "date, name" rows (a heading row is skipped). Returns what can be saved and what cannot, with row numbers. */
export function parseHolidayGrid(grid: readonly (readonly string[])[]): { rows: HolidayRow[]; problems: { row: number; problem: string }[] } {
  const rows: HolidayRow[] = [];
  const problems: { row: number; problem: string }[] = [];
  const seen = new Set<string>();
  grid.forEach((cells, i) => {
    const [a = "", b = "", c = ""] = cells.map((x) => x.trim());
    if (!a && !b) return;
    const date = parseHolidayDate(a);
    if (!date) {
      if (i === 0) return; // heading row
      problems.push({ row: i + 1, problem: `"${a}" is not a date (use 26/01/2026 or 2026-01-26)` });
      return;
    }
    const name = b || c;
    if (!name) {
      problems.push({ row: i + 1, problem: "The holiday needs a name" });
      return;
    }
    if (seen.has(date)) return;
    seen.add(date);
    rows.push({ date, name: name.slice(0, 120) });
  });
  return { rows, problems };
}

// ---------------------------------------------------------------- sign-in rule

export type LoginGate = "allow" | "ask" | "waiting";

/**
 * Whether a staff member may sign in right now, given the "sign in from the
 * office" setting. Only STAFF accounts are held to it (admins and Super Admins
 * are not). Being in the office, or having been approved for today, lets them
 * in; otherwise they must ask, unless a request is already waiting.
 */
export function loginGate(input: {
  ruleOn: boolean;
  role: "ADMIN" | "STAFF";
  atOffice: boolean;
  approvedToday: boolean;
  requestWaiting: boolean;
  officeConfigured: boolean;
}): LoginGate {
  if (!input.ruleOn || input.role !== "STAFF") return "allow";
  // With no office position saved nobody could ever pass, so the rule cannot be applied: do not lock everyone out.
  if (!input.officeConfigured) return "allow";
  if (input.atOffice || input.approvedToday) return "allow";
  return input.requestWaiting ? "waiting" : "ask";
}
