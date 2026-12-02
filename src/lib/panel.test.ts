import { describe, expect, it } from "vitest";
import { homePanel, panelFrom } from "./panel";

const boss = { role: "ADMIN" as const, superAdmin: true };
const admin = { role: "ADMIN" as const };
const staff = { role: "STAFF" as const };

describe("panel", () => {
  it("opens each account's own panel at sign-in", () => {
    expect([homePanel(boss), homePanel(admin), homePanel(staff)]).toEqual(["/super-admin", "/admin", "/staff"]);
  });
  it("keeps people in the panel they are working in", () => {
    expect(panelFrom("https://crm.snapingo.com/super-admin/bookings/new", boss)).toBe("/super-admin");
    expect(panelFrom("https://crm.snapingo.com/staff/cms/blog/new", boss)).toBe("/staff");
    expect(panelFrom("https://crm.snapingo.com/admin/bookings/1", boss)).toBe("/admin");
  });
  it("never sends someone to a panel they cannot open", () => {
    expect(panelFrom("https://crm.snapingo.com/super-admin/x", admin)).toBe("/admin");
    expect(panelFrom("https://crm.snapingo.com/admin/x", staff)).toBe("/staff");
    expect(panelFrom("not a url", boss)).toBe("/super-admin");
    expect(panelFrom(null, staff)).toBe("/staff");
  });
});
