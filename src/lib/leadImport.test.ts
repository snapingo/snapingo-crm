import { describe, expect, it } from "vitest";
import { applyOverride, detailsOf, detectMapping, normalizePhone, planImport, problemsCsv } from "./leadImport";

describe("detectMapping", () => {
  it("finds columns by heading, ignoring case and symbols", () => {
    const { mapping, unmapped } = detectMapping(["Full Name", "Mobile No.", "E-mail", "Going to", "Source"]);
    expect(mapping).toEqual({ name: 0, phone: 1, email: 2, destination: 3 });
    expect(unmapped).toEqual(["Source"]);
  });
  it("uses a column only once", () => {
    const { mapping } = detectMapping(["Contact", "Mobile"]);
    expect(mapping.phone).toBe(0);
  });
});

describe("applyOverride", () => {
  it("sets, clears and ignores out-of-range choices", () => {
    const base = { name: 0, phone: 1 };
    expect(applyOverride(base, { phone: 2, name: -1, email: 9 }, 3)).toEqual({ phone: 2 });
  });
});

describe("normalizePhone", () => {
  it.each([
    ["98765 43210", "+919876543210"],
    ["09876543210", "+919876543210"],
    ["919876543210", "+919876543210"],
    ["+1 (415) 555-0100", "+14155550100"],
    ["00441234567890", "+441234567890"],
  ])("accepts %s", (raw, phone) => expect(normalizePhone(raw)).toEqual({ ok: true, phone }));
  it.each(["12345", "abc", "9.8765E+09", "+12"])("refuses %s", (raw) => expect(normalizePhone(raw).ok).toBe(false));
});

describe("planImport", () => {
  const header = ["Name", "Phone", "Email", "Note"];
  const mapping = { name: 0, phone: 1, email: 2 };
  const rows = [
    ["Asha Rao", "9876543210", "asha@example.com", "wants Goa"],
    ["Asha again", "98765 43210", "", ""],
    ["", "", "", ""],
    ["B", "9876500000", "", ""],
    ["Ravi", "12345", "", ""],
    ["Meena", "9123456789", "bad-email", ""],
    ["Old Customer", "9000000001", "", ""],
    ["Kiran", "9000000002", "", ""],
  ];
  const plan = planImport({ header, rows }, mapping, new Set(["+919000000001"]));
  it("files the good rows with sheet row numbers and details", () => {
    expect(plan.ready.map((r) => [r.row, r.phone])).toEqual([[2, "+919876543210"], [9, "+919000000002"]]);
    expect(plan.ready[0].details).toBe("Note: wants Goa");
  });
  it("counts repeats, existing leads and blanks apart from problems", () => {
    expect(plan.repeatsInFile).toBe(1);
    expect(plan.alreadyInCrm).toBe(1);
    expect(plan.blank).toBe(1);
  });
  it("explains each problem row", () => {
    expect(plan.problems.map((p) => p.row)).toEqual([5, 6, 7]);
  });
});

describe("helpers", () => {
  it("keeps unclaimed cells as details", () => {
    expect(detailsOf(["A", "B", "C"], ["1", "", "3"], { name: 0 })).toBe("C: 3");
  });
  it("escapes quotes in the problems file", () => {
    expect(problemsCsv([{ row: 2, name: 'A "B"', problem: "x" }])).toContain('"A ""B"""');
  });
});
