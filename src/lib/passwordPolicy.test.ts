import { describe, it, expect } from "vitest";
import { passwordProblem } from "./passwordPolicy";

const email = "rahul.sharma@snapingo.com";

describe("passwordProblem", () => {
  it("accepts a normal strong password", () => {
    expect(passwordProblem("plum-kettle-orbit-47", email)).toBeNull();
    expect(passwordProblem("Xk9#mWq2vLpz", email)).toBeNull();
  });

  it("turns down a password containing the email name (4+ letters)", () => {
    expect(passwordProblem("Rahul.Sharma-2026", email)).toMatch(/email name/);
    expect(passwordProblem("xx-rahul.sharma-yy", email)).toMatch(/email name/);
  });

  it("checks the email name only when it is 4 letters or longer", () => {
    expect(passwordProblem("abcdefg-raj-9X", "raj@snapingo.com")).toBeNull();
    expect(passwordProblem("abcdefg-ravi-9X", "ravi@snapingo.com")).toMatch(/email name/);
  });

  it("turns down common words wrapped in digits and symbols, including look-alike swaps", () => {
    for (const bad of ["Password123", "P@ssw0rd2026", "Welcome@123", "India@1234", "Qwerty12345", "Admin#2026"]) {
      expect(passwordProblem(bad, email), bad).toMatch(/too easy/);
    }
  });

  it("turns down the business name, since staff would guess it first", () => {
    expect(passwordProblem("Snapingo2026", email)).toMatch(/too easy/);
    expect(passwordProblem("Travel@2026", email)).toMatch(/too easy/);
  });

  it("turns down one character repeated and passwords with almost no letters", () => {
    expect(passwordProblem("aaaaaaaa", email)).toMatch(/too easy/);
    expect(passwordProblem("11111111", email)).toMatch(/too easy/);
    expect(passwordProblem("1234567890a", email)).toMatch(/too easy/);
  });
});
