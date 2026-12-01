import { describe, expect, it } from "vitest";
import { describeIntent, intentInputSchema, parseIntent } from "./leadIntent";

describe("intent input", () => {
  it("accepts a heat and a real day, or neither", () => {
    expect(intentInputSchema.safeParse({ intent: "HOT", expectedBookingDate: "2027-01-12" }).success).toBe(true);
    expect(intentInputSchema.safeParse({ intent: null, expectedBookingDate: null }).success).toBe(true);
  });
  it("refuses an unknown heat or an impossible day", () => {
    expect(intentInputSchema.safeParse({ intent: "LUKEWARM", expectedBookingDate: null }).success).toBe(false);
    expect(intentInputSchema.safeParse({ intent: "HOT", expectedBookingDate: "2027-02-31" }).success).toBe(false);
  });
  it("reads a stored value back, ignoring anything else", () => {
    expect(parseIntent("WARM")).toBe("WARM");
    expect(parseIntent("warm")).toBeUndefined();
    expect(parseIntent(null)).toBeUndefined();
  });
});

describe("describeIntent", () => {
  it("writes a plain history line", () => {
    expect(describeIntent({ intent: "HOT", expectedBookingDate: "2027-01-12" })).toBe("marked this lead Hot, expecting to book on 12 Jan 2027");
    expect(describeIntent({ intent: "COLD", expectedBookingDate: null })).toBe("marked this lead Cold");
    expect(describeIntent({ intent: null, expectedBookingDate: "2027-01-12" })).toBe("updated this lead, expecting to book on 12 Jan 2027");
    expect(describeIntent({ intent: null, expectedBookingDate: null })).toBe("cleared how warm this lead is");
  });
});
