import { describe, it, expect } from "vitest";
import { sessionStillValid, sessionVersion } from "./sessionVersion";

const account = { isActive: true, role: "STAFF", passwordHash: "$2b$12$abcdefghijklmnopqrstuv" };

describe("sessionVersion", () => {
  it("is short, stable and changes with the password hash", () => {
    expect(sessionVersion("hash-one")).toMatch(/^[0-9a-f]{16}$/);
    expect(sessionVersion("hash-one")).toBe(sessionVersion("hash-one"));
    expect(sessionVersion("hash-one")).not.toBe(sessionVersion("hash-two"));
  });
});

describe("sessionStillValid", () => {
  const claims = { role: "STAFF", pv: sessionVersion(account.passwordHash) };

  it("accepts a session for an active account with the same role and password", () => {
    expect(sessionStillValid(claims, account)).toBe(true);
  });

  it("rejects a deleted account", () => {
    expect(sessionStillValid(claims, null)).toBe(false);
  });

  it("rejects a deactivated account", () => {
    expect(sessionStillValid(claims, { ...account, isActive: false })).toBe(false);
  });

  it("rejects a session after the password changed", () => {
    expect(sessionStillValid(claims, { ...account, passwordHash: "$2b$12$a-different-hash-entirely" })).toBe(false);
  });

  it("rejects a session whose role no longer matches", () => {
    expect(sessionStillValid(claims, { ...account, role: "ADMIN" })).toBe(false);
  });

  it("rejects an older session that carries no version at all", () => {
    expect(sessionStillValid({ role: "STAFF" }, account)).toBe(false);
  });
});
