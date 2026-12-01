import { z } from "zod";
import { isAllowedImageSource, imageSourceMessage } from "@/lib/imageHosts";

// The website's "Our Team" and "Our Work" pages. One entry is saved at a time
// (not a whole list), so several people can add entries without overwriting
// each other.

const photo = z.string().trim().min(1, "Add a photo.").refine(isAllowedImageSource, imageSourceMessage);
const position = z.coerce.number().int("Position must be a whole number.").min(0).max(9999);

const isRealDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

export const teamMemberSchema = z.object({
  name: z.string().trim().min(2, "Enter the name.").max(80, "Keep the name under 80 characters."),
  role: z.string().trim().min(2, "Enter the designation.").max(80, "Keep the designation under 80 characters."),
  bio: z.string().trim().max(400, "Keep the intro under 400 characters.").optional(),
  photo,
  order: position.optional(),
  isPublished: z.boolean(),
});
export type TeamMemberInput = z.output<typeof teamMemberSchema>;

export const workStorySchema = z.object({
  title: z.string().trim().min(3, "Enter a title.").max(120, "Keep the title under 120 characters."),
  destination: z.string().trim().max(80, "Keep the destination under 80 characters.").optional(),
  description: z.string().trim().min(10, "Write a few lines about the trip.").max(800, "Keep the description under 800 characters."),
  photo,
  tripDate: z.string().trim().refine((v) => v === "" || isRealDate(v), "Choose a real date.").optional(),
  order: position.optional(),
  isPublished: z.boolean(),
});
export type WorkStoryInput = z.output<typeof workStorySchema>;

/** Reads a submitted form: text fields as typed, the tick box as true/false. */
export function formValues(formData: FormData): Record<string, unknown> {
  const values: Record<string, unknown> = Object.fromEntries(formData.entries());
  values.isPublished = formData.get("isPublished") === "on";
  if (values.order === "") delete values.order;
  return values;
}
