import { z } from "zod";

// How warm a lead is, and when the customer expects to book. Set by whoever is
// working the lead, both optional.

export const INTENTS = ["HOT", "WARM", "COLD"] as const;
export type Intent = (typeof INTENTS)[number];

export const intentLabels: Record<Intent, string> = { HOT: "Hot", WARM: "Warm", COLD: "Cold" };

export const intentStyles: Record<Intent, string> = {
  HOT: "bg-red-50 text-red-700",
  WARM: "bg-amber-50 text-amber-700",
  COLD: "bg-sky-50 text-sky-700",
};

export const parseIntent = (value: string | null | undefined): Intent | undefined => INTENTS.find((i) => i === value);

const isRealDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

/** What the control sends: a heat (or none) and a day (or none). */
export const intentInputSchema = z.object({
  intent: z.enum(INTENTS).nullable(),
  expectedBookingDate: z.string().refine(isRealDate, "Choose a real date").nullable(),
});
export type IntentInput = z.output<typeof intentInputSchema>;

/** "marked this lead Hot, expecting to book on 12 Jan 2027" for the lead's history line. */
export function describeIntent(input: IntentInput): string {
  const day = input.expectedBookingDate
    ? new Date(`${input.expectedBookingDate}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
    : null;
  if (!input.intent && !day) return "cleared how warm this lead is";
  const heat = input.intent ? `marked this lead ${intentLabels[input.intent]}` : "updated this lead";
  return day ? `${heat}, expecting to book on ${day}` : heat;
}
