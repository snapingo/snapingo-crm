import { z } from "zod";
import { parseDueInput } from "@/lib/followUps";

// A follow-up as typed into the form: a date and a time (India time) and an
// optional reminder note. The instant is worked out once here so the action
// never handles raw date strings.
export const followUpSchema = z
  .object({
    date: z.string().trim(),
    time: z.string().trim(),
    note: z.string().trim().max(500, "Keep the note under 500 characters").optional(),
  })
  .transform((v, ctx) => {
    const dueAt = parseDueInput(v.date, v.time);
    if (!dueAt) {
      ctx.addIssue({ code: "custom", message: "Pick a valid date and time" });
      return z.NEVER;
    }
    return { dueAt, note: v.note ? v.note : null };
  });

export type FollowUpInput = z.output<typeof followUpSchema>;

/** A follow-up cannot be set for a time that has already passed (a few minutes of slack for a slow form). */
export const PAST_SLACK_MS = 5 * 60_000;
