import { describe, it, expect } from "vitest";
import { followUpSchema } from "./followUp";

describe("followUpSchema", () => {
  it("turns date + time into an India-time instant and trims the note", () => {
    const r = followUpSchema.safeParse({ date: "2026-12-05", time: "15:30", note: "  ask about visa  " });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.dueAt.toISOString()).toBe("2026-12-05T10:00:00.000Z");
      expect(r.data.note).toBe("ask about visa");
    }
  });

  it("stores an empty note as null", () => {
    const r = followUpSchema.safeParse({ date: "2026-12-05", time: "15:30", note: "   " });
    expect(r.success && r.data.note).toBeNull();
    const r2 = followUpSchema.safeParse({ date: "2026-12-05", time: "15:30" });
    expect(r2.success && r2.data.note).toBeNull();
  });

  it("rejects an impossible date or time", () => {
    expect(followUpSchema.safeParse({ date: "2026-02-31", time: "10:00" }).success).toBe(false);
    expect(followUpSchema.safeParse({ date: "2026-12-05", time: "" }).success).toBe(false);
  });

  it("rejects an over-long note", () => {
    expect(followUpSchema.safeParse({ date: "2026-12-05", time: "10:00", note: "x".repeat(501) }).success).toBe(false);
  });
});
