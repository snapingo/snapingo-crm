import { randomInt } from "node:crypto";
import { z } from "zod";
import { passwordSchema } from "@/lib/validation/password";

// Pure logic behind scripts/provision-staff.ts (no DB, no server-only
// imports), so the rules can be unit-tested. The script itself only reads the
// plan file, asks the database which emails already exist, and writes.

const jobRoles = ["TRAVEL_EXECUTIVE", "BDE", "SOCIAL_MEDIA_EXECUTIVE", "DIGITAL_MARKETING"] as const;

export const planEntrySchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    email: z.email().transform((e) => e.trim().toLowerCase()),
    role: z.enum(["ADMIN", "STAFF"]),
    jobRole: z.enum(jobRoles).optional(),
    // A Super Admin is an ADMIN account with the flag (see StaffUser.isSuperAdmin).
    superAdmin: z.boolean().optional(),
  })
  // Same rule as createStaffAction: STAFF must have a job role, ADMIN has none.
  .refine((e) => (e.role === "STAFF" ? Boolean(e.jobRole) : !e.jobRole), {
    message: "STAFF needs a jobRole; ADMIN must not have one",
    path: ["jobRole"],
  })
  .refine((e) => !e.superAdmin || e.role === "ADMIN", {
    message: "Only an ADMIN account can be a Super Admin",
    path: ["superAdmin"],
  });

export type PlanEntry = z.output<typeof planEntrySchema>;

export type ParsedPlan = { entries: PlanEntry[]; errors: string[] };

/** Validates a whole plan file. Reports every problem at once, including duplicate emails. */
export function parsePlan(raw: unknown): ParsedPlan {
  if (!Array.isArray(raw)) return { entries: [], errors: ["The plan must be a JSON array of accounts."] };

  const entries: PlanEntry[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();

  raw.forEach((item, i) => {
    const parsed = planEntrySchema.safeParse(item);
    if (!parsed.success) {
      const label = typeof item === "object" && item && "email" in item ? String((item as { email: unknown }).email) : `#${i + 1}`;
      errors.push(`${label}: ${parsed.error.issues.map((x) => x.message).join("; ")}`);
      return;
    }
    if (seen.has(parsed.data.email)) {
      errors.push(`${parsed.data.email}: listed more than once`);
      return;
    }
    seen.add(parsed.data.email);
    entries.push(parsed.data);
  });

  return { entries, errors };
}

/** Splits a plan into accounts to create and ones that already exist (never modified). */
export function decide(entries: PlanEntry[], existingEmails: Iterable<string>) {
  const existing = new Set([...existingEmails].map((e) => e.toLowerCase()));
  return {
    create: entries.filter((e) => !existing.has(e.email)),
    skip: entries.filter((e) => existing.has(e.email)),
  };
}

// No look-alike characters (0/O, 1/l/I) so a password read off a screen or
// out of a message is typed correctly the first time.
const LETTERS = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const ALL = LETTERS + DIGITS;

/** A random 16-character password that satisfies the app's password rule (letter + digit, 8+). */
export function generatePassword(length = 16): string {
  const pick = (set: string) => set[randomInt(set.length)];
  const chars = [pick(LETTERS), pick(DIGITS)];
  while (chars.length < length) chars.push(pick(ALL));
  // Fisher-Yates so the guaranteed letter/digit aren't always first.
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  const password = chars.join("");
  // Belt and braces: never hand out something the login form's own rule rejects.
  if (!passwordSchema.safeParse(password).success) throw new Error("Generated password failed the password rule");
  return password;
}
