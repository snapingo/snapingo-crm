import { z } from "zod";
import { parseDueInput } from "@/lib/followUps";

// Calls made or received on a staff member's own phone, written down after the
// call (the reference CRM does the same where there is no calling provider).
// Pure rules, no database, so they can be tested.

// Where the lead stands after the call. Only forward steps staff take on a call;
// converting and cancelling keep their own screens.
export const callLeadStatuses = ["CONTACTED", "QUOTED"] as const;
export const callDirections = ["OUTGOING", "INCOMING"] as const;
export const callOutcomes = ["CONNECTED", "NOT_PICKED", "BUSY", "SWITCHED_OFF", "MISSED"] as const;
export type CallDirectionValue = (typeof callDirections)[number];
export type CallOutcomeValue = (typeof callOutcomes)[number];

export const directionLabels: Record<CallDirectionValue, string> = {
  OUTGOING: "I called them",
  INCOMING: "They called me",
};

export const outcomeLabels: Record<CallOutcomeValue, string> = {
  CONNECTED: "Connected",
  NOT_PICKED: "Not picked",
  BUSY: "Busy",
  SWITCHED_OFF: "Switched off",
  MISSED: "Missed call from them",
};

/** Which results make sense for each direction. A call you made can't be "missed"; a missed call is always theirs. */
export function outcomesFor(direction: CallDirectionValue): CallOutcomeValue[] {
  return direction === "OUTGOING"
    ? ["CONNECTED", "NOT_PICKED", "BUSY", "SWITCHED_OFF"]
    : ["CONNECTED", "MISSED"];
}

const MAX_TALK_SECONDS = 4 * 60 * 60;
/** A call can be written down a few minutes after it happened, but not ahead of time. */
export const FUTURE_SLACK_MS = 5 * 60_000;

const whole = (max: number) => z.coerce.number().int().min(0).max(max);

export const logCallSchema = z
  .object({
    direction: z.enum(callDirections),
    outcome: z.enum(callOutcomes),
    minutes: whole(240).optional().default(0),
    seconds: whole(59).optional().default(0),
    // India time, like follow-ups. Empty = just now (handled by the caller).
    date: z.string().trim().optional().default(""),
    time: z.string().trim().optional().default(""),
    note: z.string().trim().max(500, "Keep the note under 500 characters").optional(),
    leadStatus: z.enum(callLeadStatuses).or(z.literal("")).optional(),
    // "Call again on": makes a follow-up.
    followDate: z.string().trim().optional().default(""),
    followTime: z.string().trim().optional().default(""),
  })
  .superRefine((v, ctx) => {
    if (!outcomesFor(v.direction).includes(v.outcome)) {
      ctx.addIssue({ code: "custom", path: ["outcome"], message: "That result doesn't fit this kind of call." });
    }
    const talk = v.minutes * 60 + v.seconds;
    if (v.outcome === "CONNECTED" && talk === 0) {
      ctx.addIssue({ code: "custom", path: ["minutes"], message: "Add how long you talked." });
    }
    if (talk > MAX_TALK_SECONDS) {
      ctx.addIssue({ code: "custom", path: ["minutes"], message: "That call length looks too long." });
    }
    if ((v.date && !v.time) || (!v.date && v.time)) {
      ctx.addIssue({ code: "custom", path: ["date"], message: "Give both the date and the time, or leave both empty." });
    } else if (v.date && v.time && !parseDueInput(v.date, v.time)) {
      ctx.addIssue({ code: "custom", path: ["date"], message: "Pick a valid date and time." });
    }
    if (Boolean(v.followDate) !== Boolean(v.followTime)) {
      ctx.addIssue({ code: "custom", path: ["followDate"], message: "For calling again, give both the date and the time." });
    } else if (v.followDate && !parseDueInput(v.followDate, v.followTime)) {
      ctx.addIssue({ code: "custom", path: ["followDate"], message: "Pick a valid date and time to call again." });
    }
  })
  .transform((v) => {
    const talk = v.minutes * 60 + v.seconds;
    return {
      direction: v.direction,
      outcome: v.outcome,
      // Talk time only means something for a call that connected.
      durationSec: v.outcome === "CONNECTED" ? talk : null,
      startedAt: v.date && v.time ? parseDueInput(v.date, v.time) : null,
      note: v.note ? v.note : null,
      leadStatus: v.leadStatus || null,
      followUpAt: v.followDate && v.followTime ? parseDueInput(v.followDate, v.followTime) : null,
    };
  });

export type LogCallInput = z.output<typeof logCallSchema>;

/** The number as someone would dial it: spaces, dashes and brackets removed, a leading + kept. */
export function dialNumber(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const cleaned = phone.trim().replace(/[^\d+]/g, "");
  const digits = cleaned.replace(/\D/g, "");
  if (digits.length < 6) return null;
  return cleaned.startsWith("+") ? `+${digits}` : digits;
}

export type CallRow = { outcome: CallOutcomeValue; direction: CallDirectionValue; durationSec: number | null };

export type CallSummary = {
  total: number;
  outgoing: number;
  connected: number;
  notPicked: number;
  busy: number;
  switchedOff: number;
  missed: number;
  talkSeconds: number;
  /** Average talk time of the calls that connected, in seconds (0 if none). */
  averageTalkSeconds: number;
};

export function summarizeCalls(rows: CallRow[]): CallSummary {
  const s: CallSummary = {
    total: rows.length,
    outgoing: 0,
    connected: 0,
    notPicked: 0,
    busy: 0,
    switchedOff: 0,
    missed: 0,
    talkSeconds: 0,
    averageTalkSeconds: 0,
  };
  for (const r of rows) {
    if (r.direction === "OUTGOING") s.outgoing++;
    if (r.outcome === "CONNECTED") {
      s.connected++;
      s.talkSeconds += r.durationSec ?? 0;
    } else if (r.outcome === "NOT_PICKED") s.notPicked++;
    else if (r.outcome === "BUSY") s.busy++;
    else if (r.outcome === "SWITCHED_OFF") s.switchedOff++;
    else if (r.outcome === "MISSED") s.missed++;
  }
  s.averageTalkSeconds = s.connected > 0 ? Math.round(s.talkSeconds / s.connected) : 0;
  return s;
}

/** "3 min 20 s", "45 s", "1 h 05 min". */
export function formatTalkTime(totalSeconds: number): string {
  const sec = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h} h ${String(m).padStart(2, "0")} min`;
  if (m > 0) return s > 0 ? `${m} min ${s} s` : `${m} min`;
  return `${s} s`;
}

export type CallRange = "today" | "7d" | "30d";
export const callRanges: { id: CallRange; label: string; days: number }[] = [
  { id: "today", label: "Today", days: 1 },
  { id: "7d", label: "Last 7 days", days: 7 },
  { id: "30d", label: "Last 30 days", days: 30 },
];

export function parseCallRange(value: string | undefined): CallRange {
  return callRanges.find((r) => r.id === value)?.id ?? "today";
}
