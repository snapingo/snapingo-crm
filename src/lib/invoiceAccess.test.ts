import { describe, expect, it } from "vitest";
import { canEditInvoice } from "./invoiceAccess";

describe("who may edit an invoice", () => {
  it("lets anyone create the first one", () => {
    expect(canEditInvoice("u1", null)).toBe(true);
    expect(canEditInvoice("u1", undefined)).toBe(true);
  });
  it("lets only the creator change an existing one", () => {
    expect(canEditInvoice("u1", { createdById: "u1" })).toBe(true);
    expect(canEditInvoice("u2", { createdById: "u1" })).toBe(false);
  });
});
