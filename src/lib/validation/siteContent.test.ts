import { describe, expect, it } from "vitest";
import { formValues, teamMemberSchema, workStorySchema } from "./siteContent";

const photo = "https://images.unsplash.com/photo-1.jpg";

function form(entries: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(entries)) fd.set(k, v);
  return fd;
}

describe("team member", () => {
  it("accepts a person with the required fields and reads the tick box", () => {
    const r = teamMemberSchema.safeParse(formValues(form({ name: "Riya Sharma", role: "Travel Expert", photo, isPublished: "on", order: "" })));
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.isPublished).toBe(true);
  });
  it("treats an unticked box as hidden and an empty position as 'at the end'", () => {
    const r = teamMemberSchema.safeParse(formValues(form({ name: "Riya", role: "Expert", photo, order: "" })));
    expect(r.success && r.data.isPublished).toBe(false);
    expect(r.success && r.data.order).toBeUndefined();
  });
  it("refuses a missing name, a photo from an unknown host, and a long intro", () => {
    expect(teamMemberSchema.safeParse(formValues(form({ name: "", role: "Expert", photo }))).success).toBe(false);
    expect(teamMemberSchema.safeParse(formValues(form({ name: "Riya", role: "Expert", photo: "https://evil.example/p.jpg" }))).success).toBe(false);
    expect(teamMemberSchema.safeParse(formValues(form({ name: "Riya", role: "Expert", photo, bio: "x".repeat(401) }))).success).toBe(false);
  });
});

describe("work story", () => {
  const base = { title: "A family week in Goa", description: "Twelve of them, four days, one very happy aunt.", photo };
  it("accepts a story with or without destination and date", () => {
    expect(workStorySchema.safeParse(formValues(form({ ...base }))).success).toBe(true);
    expect(workStorySchema.safeParse(formValues(form({ ...base, destination: "Goa", tripDate: "2026-12-05" }))).success).toBe(true);
  });
  it("refuses a short description and an impossible date", () => {
    expect(workStorySchema.safeParse(formValues(form({ ...base, description: "short" }))).success).toBe(false);
    expect(workStorySchema.safeParse(formValues(form({ ...base, tripDate: "2026-02-31" }))).success).toBe(false);
  });
});
