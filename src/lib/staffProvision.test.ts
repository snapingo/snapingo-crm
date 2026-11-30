import { describe, it, expect } from "vitest";
import { passwordSchema } from "@/lib/validation/password";
import { decide, generatePassword, parsePlan } from "./staffProvision";

const sa = { name: "Sagar", email: "Sagar@Snapingo.com", role: "ADMIN", superAdmin: true };
const admin = { name: "Nitish", email: "nitish@snapingo.com", role: "ADMIN" };
const sales = { name: "Abhay", email: "abhay@snapingo.com", role: "STAFF", jobRole: "TRAVEL_EXECUTIVE" };

describe("parsePlan", () => {
  it("accepts a valid plan and lower-cases emails", () => {
    const { entries, errors } = parsePlan([sa, admin, sales]);
    expect(errors).toEqual([]);
    expect(entries.map((e) => e.email)).toEqual(["sagar@snapingo.com", "nitish@snapingo.com", "abhay@snapingo.com"]);
    expect(entries[0].superAdmin).toBe(true);
  });

  it("requires a job role for STAFF and forbids one on ADMIN", () => {
    expect(parsePlan([{ ...sales, jobRole: undefined }]).errors).toHaveLength(1);
    expect(parsePlan([{ ...admin, jobRole: "BDE" }]).errors).toHaveLength(1);
  });

  it("only lets an ADMIN be a Super Admin", () => {
    const r = parsePlan([{ ...sales, superAdmin: true }]);
    expect(r.entries).toHaveLength(0);
    expect(r.errors[0]).toMatch(/Super Admin/);
  });

  it("rejects bad emails, unknown job roles and duplicate emails, reporting all at once", () => {
    const r = parsePlan([
      { ...admin, email: "not-an-email" },
      { ...sales, jobRole: "CEO" },
      sales,
      { ...sales, email: "ABHAY@snapingo.com" },
    ]);
    expect(r.entries.map((e) => e.email)).toEqual(["abhay@snapingo.com"]);
    expect(r.errors).toHaveLength(3);
    expect(r.errors.some((e) => /more than once/.test(e))).toBe(true);
  });

  it("rejects a plan that is not an array", () => {
    expect(parsePlan({}).errors).toHaveLength(1);
  });
});

describe("decide", () => {
  it("creates only accounts that do not exist yet, matching emails case-insensitively", () => {
    const { entries } = parsePlan([sa, admin, sales]);
    const { create, skip } = decide(entries, ["NITISH@snapingo.com"]);
    expect(create.map((e) => e.name)).toEqual(["Sagar", "Abhay"]);
    expect(skip.map((e) => e.name)).toEqual(["Nitish"]);
  });
});

describe("generatePassword", () => {
  it("always satisfies the app's password rule, avoids look-alikes and differs each time", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const p = generatePassword();
      expect(p).toHaveLength(16);
      expect(passwordSchema.safeParse(p).success).toBe(true);
      expect(p).not.toMatch(/[0O1lI]/);
      seen.add(p);
    }
    expect(seen.size).toBe(200);
  });
});
