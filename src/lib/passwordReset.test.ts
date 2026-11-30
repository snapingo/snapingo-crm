import { describe, it, expect } from "vitest";
import {
  RESET_TTL_MINUTES,
  WELCOME_TTL_HOURS,
  expiryFor,
  hashFromToken,
  hashSecret,
  isUsable,
  newResetToken,
} from "./passwordReset";

describe("reset tokens", () => {
  it("gives a different token every time and stores only a hash of the secret", () => {
    const a = newResetToken();
    const b = newResetToken();
    expect(a.token).not.toBe(b.token);
    expect(a.token).toMatch(/^v1\.[A-Za-z0-9_-]{43}$/);
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(a.token).not.toContain(a.hash);
  });

  it("finds the same hash from the token in the link", () => {
    const { token, hash } = newResetToken();
    expect(hashFromToken(token)).toBe(hash);
    expect(hashFromToken(`  ${token}  `)).toBe(hash);
  });

  it("rejects anything that is not one of our tokens", () => {
    for (const bad of ["", "   ", "abc", "v2.xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx", "v1.short", undefined, null]) {
      expect(hashFromToken(bad as string | undefined | null)).toBeNull();
    }
    expect(hashFromToken(`v1.${"a".repeat(44)}`)).toBeNull();
  });

  it("hashes the secret, not the whole token", () => {
    const { token } = newResetToken();
    expect(hashFromToken(token)).toBe(hashSecret(token.slice(3)));
  });
});

describe("expiry and use", () => {
  const now = new Date("2026-12-05T10:00:00Z");

  it("a reset link lasts 30 minutes and a welcome link 48 hours", () => {
    expect(expiryFor("reset", now).getTime() - now.getTime()).toBe(RESET_TTL_MINUTES * 60_000);
    expect(expiryFor("welcome", now).getTime() - now.getTime()).toBe(WELCOME_TTL_HOURS * 3_600_000);
  });

  it("is usable only while unused and not expired", () => {
    const live = { usedAt: null, expiresAt: new Date("2026-12-05T10:30:00Z") };
    expect(isUsable(live, now)).toBe(true);
    expect(isUsable({ ...live, usedAt: new Date("2026-12-05T10:01:00Z") }, now)).toBe(false);
    expect(isUsable({ ...live, expiresAt: new Date("2026-12-05T09:59:59Z") }, now)).toBe(false);
    expect(isUsable({ ...live, expiresAt: now }, now)).toBe(false);
  });
});
