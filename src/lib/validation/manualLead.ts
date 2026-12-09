import { z } from "zod";
import { normalizePhone } from "@/lib/leadImport";

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep this under ${max} characters`)
    .optional()
    .transform((v) => (v ? v : null));

const count = z
  .string()
  .trim()
  .optional()
  .transform((v, ctx) => {
    if (!v) return null;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0 || n > 99) {
      ctx.addIssue({ code: "custom", message: "Travellers must be a whole number from 0 to 99" });
      return z.NEVER;
    }
    return n;
  });

const date = z
  .string()
  .trim()
  .optional()
  .transform((v, ctx) => {
    if (!v) return null;
    const d = new Date(`${v}T00:00:00Z`);
    if (Number.isNaN(d.getTime())) {
      ctx.addIssue({ code: "custom", message: "Choose a real date" });
      return z.NEVER;
    }
    return d;
  });

/**
 * A lead typed in by hand. Name and phone are required (a lead with no way to reach the
 * person is not a lead); the phone is stored in the same "+digits" shape the importer writes,
 * so the same number cannot be added twice.
 */
export const manualLeadSchema = z
  .object({
    name: z.string().trim().min(1, "Enter the customer's name").max(200),
    phone: z
      .string()
      .trim()
      .min(1, "Enter the phone number")
      .transform((v, ctx) => {
        const result = normalizePhone(v);
        if (!result.ok) {
          ctx.addIssue({ code: "custom", message: result.problem });
          return z.NEVER;
        }
        return result.phone;
      }),
    email: z
      .string()
      .trim()
      .max(200)
      .optional()
      .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "That email address does not look right")
      .transform((v) => (v ? v : null)),
    tripType: z.enum(["domestic", "international", ""]).optional().transform((v) => v || null),
    destinationName: text(200),
    fromCityName: text(120),
    startDate: date,
    endDate: date,
    month: text(40),
    days: text(40),
    adults: count,
    children: count,
    boughtFrom: text(120),
    message: text(2000),
    assigneeId: z.string().trim().optional(),
  })
  .refine((d) => !d.startDate || !d.endDate || d.endDate >= d.startDate, { message: "The end date cannot be before the start date", path: ["endDate"] });

export type ManualLeadInput = z.infer<typeof manualLeadSchema>;
