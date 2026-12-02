import { describe, expect, it } from "vitest";
import { z } from "zod";
import { fieldError } from "./fieldError";

const schema = z.object({ title: z.string().min(1), id: z.string().regex(/^[a-z0-9-]+$/, "Use lowercase letters.") });
const messageFor = (input: unknown) => {
  const result = schema.safeParse(input);
  return result.success ? "" : fieldError(result.error);
};

describe("fieldError", () => {
  it("names the box", () => {
    expect(messageFor({ title: "A", id: "Bad Id" })).toBe("ID: Use lowercase letters.");
  });
  it("says an empty box needs filling", () => {
    expect(messageFor({ title: "", id: "ok" })).toBe("Title: please fill this in.");
  });
});
