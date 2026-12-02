import { describe, it, expect } from "vitest";
import { defaultRolePermissions, staffFeatures, type StaffFeature } from "@/lib/permissions";
import { buildNav } from "./buildNav";
import { accessiblePortals, getModule, getPortal, navModules, portals } from "./registry";

// The expected lists below are copied by hand from the admin and staff
// layouts as they were BEFORE the sidebar moved into the registry
// (src/app/admin/(panel)/layout.tsx and src/app/staff/(panel)/layout.tsx).
// They are deliberately literal, not derived from the registry: the point is
// to prove the registry renders the same sidebar the panels always had.

type Shape = { heading?: string; items: string[] }[];

function shape(sections: ReturnType<typeof buildNav>): Shape {
  return sections.map((s) => ({
    ...(s.heading ? { heading: s.heading } : {}),
    items: s.items.map((i) => `${i.label} | ${i.href}`),
  }));
}

const can = (granted: StaffFeature[]) => (f: StaffFeature) => granted.includes(f);

describe("Admin portal sidebar", () => {
  it("is exactly the sidebar the admin layout used to hard-code", () => {
    expect(shape(buildNav(getPortal("admin")))).toEqual([
      { items: ["Dashboard | /admin"] },
      {
        heading: "Content",
        items: [
          "Packages | /admin/cms/packages",
          "Destinations | /admin/cms/destinations",
          "Services | /admin/cms/services",
          "Blog | /admin/cms/blog",
          "FAQ | /admin/cms/faq",
          "Reviews | /admin/reviews",
          "Hotels | /admin/cms/hotels",
          "Flights | /admin/cms/flights",
          "Homepage Categories | /admin/cms/service-categories",
          "Trust Logos | /admin/cms/trust-logos",
          "Why Choose Us | /admin/cms/usps",
          "Our Team | /admin/cms/team",
          "Our Work | /admin/cms/our-work",
        ],
      },
      {
        heading: "Leads & Follow-ups",
        items: [
          "Leads | /admin/leads",
          "Follow-ups | /admin/follow-ups",
          "Calls | /admin/calls",
          "Lead Activities | /admin/activities",
          "Converted Leads | /admin/leads-converted",
          "Cancelled Leads | /admin/leads-cancelled",
        ],
      },
      {
        heading: "Bookings & Trips",
        items: [
          "Booking Management | /admin/bookings",
          "Ongoing Trips | /admin/trips-ongoing",
          "Upcoming Trips | /admin/trips-upcoming",
          "Complete Trips | /admin/trips",
          "Customized Packages | /admin/custom-packages",
          "Payments | /admin/payments",
          "Invoices | /admin/invoices",
        ],
      },
      {
        heading: "Insights",
        items: ["Lead Report | /admin/reports", "Call Export | /admin/call-export", "Performance | /admin/performance"],
      },
      {
        heading: "Admin",
        items: [
          "Staff Accounts | /admin/team",
          "Role Permissions | /admin/permissions",
          "Attendance | /admin/attendance",
          "My Payslips | /admin/payslips",
          "Settings | /admin/settings",
        ],
      },
    ]);
  });

  it("puts the new-lead count on the Leads link only", () => {
    const sections = buildNav(getPortal("admin"), { badges: { newLeads: 7 } });
    const withBadge = sections.flatMap((s) => s.items).filter((i) => i.badge !== undefined);
    expect(withBadge.map((i) => `${i.label}:${i.badge}`)).toEqual(["Leads:7"]);
  });
});

describe("Sales portal sidebar", () => {
  const sales = getPortal("sales");

  const leadsAll = [
    "Leads | /staff/leads",
    "Follow-ups | /staff/follow-ups",
    "Calls | /staff/calls",
    "Lead Activities | /staff/activities",
    "Converted Leads | /staff/leads-converted",
    "Cancelled Leads | /staff/leads-cancelled",
  ];
  const bookingsAll = [
    "Booking Management | /staff/bookings",
    "Invoices | /staff/invoices",
    "Ongoing Trips | /staff/trips-ongoing",
    "Upcoming Trips | /staff/trips-upcoming",
    "Complete Trips | /staff/trips",
    "Customized Packages | /staff/custom-packages",
  ];
  const settings = { items: ["Attendance | /staff/attendance", "My Payslips | /staff/payslips", "Settings | /staff/settings"] };
  const dashboard = { items: ["Dashboard | /staff"] };

  it("shows an ADMIN visiting /staff everything, with no reference section", () => {
    expect(shape(buildNav(sales, { can: () => true }))).toEqual([
      dashboard,
      { heading: "Leads & Follow-ups", items: leadsAll },
      { heading: "Bookings & Trips", items: bookingsAll },
      {
        heading: "Content",
        items: [
          "Packages | /staff/cms/packages",
          "Destinations | /staff/cms/destinations",
          "Hotels | /staff/cms/hotels",
          "Flights | /staff/cms/flights",
          "Services | /staff/cms/services",
          "FAQ | /staff/cms/faq",
          "Blog | /staff/cms/blog",
          "Reviews | /staff/reviews",
          "Homepage Categories | /staff/cms/service-categories",
          "Trust Logos | /staff/cms/trust-logos",
          "Why Choose Us | /staff/cms/usps",
          "Our Team | /staff/cms/team",
          "Our Work | /staff/cms/our-work",
        ],
      },
      settings,
    ]);
  });

  it("matches the BDE role's real default permissions", () => {
    expect(shape(buildNav(sales, { can: can(defaultRolePermissions.BDE) }))).toEqual([
      dashboard,
      {
        heading: "Leads & Follow-ups",
        items: [
          "Leads | /staff/leads",
    "Follow-ups | /staff/follow-ups",
    "Calls | /staff/calls",
          "Lead Activities | /staff/activities",
          "Converted Leads | /staff/leads-converted",
          "Cancelled Leads | /staff/leads-cancelled",
        ],
      },
      { heading: "Content", items: ["Our Team | /staff/cms/team", "Our Work | /staff/cms/our-work"] },
      {
        heading: "Reference",
        items: [
          "Packages | /staff/packages",
          "Destinations | /staff/destinations",
          "Hotels | /staff/hotels",
          "Flights | /staff/flights",
        ],
      },
      settings,
    ]);
  });

  it("matches the Social Media Executive role: content edit, no reference", () => {
    expect(shape(buildNav(sales, { can: can(defaultRolePermissions.SOCIAL_MEDIA_EXECUTIVE) }))).toEqual([
      dashboard,
      {
        heading: "Leads & Follow-ups",
        items: [
          "Leads | /staff/leads",
    "Follow-ups | /staff/follow-ups",
    "Calls | /staff/calls",
          "Lead Activities | /staff/activities",
          "Converted Leads | /staff/leads-converted",
          "Cancelled Leads | /staff/leads-cancelled",
        ],
      },
      {
        heading: "Content",
        items: [
          "Packages | /staff/cms/packages",
          "Destinations | /staff/cms/destinations",
          "Hotels | /staff/cms/hotels",
          "Flights | /staff/cms/flights",
          "Blog | /staff/cms/blog",
          "Reviews | /staff/reviews",
          "Our Team | /staff/cms/team",
          "Our Work | /staff/cms/our-work",
        ],
      },
      settings,
    ]);
  });

  it("matches the Travel Executive role: bookings and quotations, reference for the rest", () => {
    expect(shape(buildNav(sales, { can: can(defaultRolePermissions.TRAVEL_EXECUTIVE) }))).toEqual([
      dashboard,
      { heading: "Leads & Follow-ups", items: leadsAll },
      { heading: "Bookings & Trips", items: bookingsAll },
      { heading: "Content", items: ["Our Team | /staff/cms/team", "Our Work | /staff/cms/our-work"] },
      {
        heading: "Reference",
        items: [
          "Packages | /staff/packages",
          "Destinations | /staff/destinations",
          "Hotels | /staff/hotels",
          "Flights | /staff/flights",
        ],
      },
      settings,
    ]);
  });

  it("drops every dropdown a role has nothing in", () => {
    expect(shape(buildNav(sales, { can: () => false }))).toEqual([
      dashboard,
      {
        heading: "Reference",
        items: [
          "Packages | /staff/packages",
          "Destinations | /staff/destinations",
          "Hotels | /staff/hotels",
          "Flights | /staff/flights",
        ],
      },
      settings,
    ]);
  });

  it("hides the lead badge number when there is none", () => {
    const sections = buildNav(sales, { can: () => true, badges: { newLeads: 0 } });
    const leads = sections.flatMap((s) => s.items).find((i) => i.label === "Leads");
    expect(leads?.badge).toBe(0); // PanelNav renders a badge only when truthy
  });
});

describe("Super Admin portal sidebar", () => {
  it("lists the platform and access shortcuts", () => {
    expect(shape(buildNav(getPortal("super-admin")))).toEqual([
      { items: ["Dashboard | /super-admin"] },
      {
        heading: "Leads & Follow-ups",
        items: [
          "Leads | /super-admin/leads",
          "Follow-ups | /super-admin/follow-ups",
          "Calls | /super-admin/calls",
          "Lead Activities | /super-admin/activities",
          "Converted Leads | /super-admin/leads-converted",
          "Cancelled Leads | /super-admin/leads-cancelled",
        ],
      },
      {
        heading: "Bookings & Trips",
        items: [
          "Booking Management | /super-admin/bookings",
          "Payment Approvals | /super-admin/payment-approvals",
          "Invoices | /super-admin/invoices",
          "Payments | /super-admin/payments",
          "Ongoing Trips | /super-admin/trips-ongoing",
          "Upcoming Trips | /super-admin/trips-upcoming",
          "Complete Trips | /super-admin/trips",
          "Customized Packages | /super-admin/custom-packages",
        ],
      },
      {
        heading: "Team",
        items: [
          "Daily Team Report | /super-admin/daily-report",
          "Team Attendance | /super-admin/attendance",
          "Holidays | /super-admin/holidays",
          "Performance | /super-admin/performance",
          "Staff Accounts | /super-admin/team",
          "Role Permissions | /super-admin/permissions",
        ],
      },
      {
        heading: "Reports & Payroll",
        items: [
          "Reports | /super-admin/reports",
          "Payroll | /super-admin/payroll",
          "Audit Log | /super-admin/audit",
          "Call Export | /super-admin/call-export",
        ],
      },
      { heading: "Platform", items: ["Portals & Modules | /super-admin/portals"] },
    ]);
  });
});

describe("registry integrity", () => {
  it("has unique module ids", () => {
    const ids = navModules.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("only references modules that exist, never twice in one portal", () => {
    for (const portal of portals) {
      const used = portal.groups.flatMap((g) => g.moduleIds);
      for (const id of used) expect(() => getModule(id), `${portal.id}: ${id}`).not.toThrow();
      expect(new Set(used).size, `${portal.id} lists a module twice`).toBe(used.length);
    }
  });

  it("never links two entries of one portal to the same page", () => {
    for (const portal of portals) {
      const hrefs = buildNav(portal).flatMap((s) => s.items.map((i) => i.href));
      expect(new Set(hrefs).size, `${portal.id} has a duplicate link`).toBe(hrefs.length);
    }
  });

  it("only gates modules on permission features that exist", () => {
    for (const m of navModules) {
      if (m.feature) expect(staffFeatures).toContain(m.feature);
      if (m.showWhenLacks) expect(staffFeatures).toContain(m.showWhenLacks);
    }
  });

  it("gives every portal a distinct base path", () => {
    const bases = portals.map((p) => p.basePath);
    expect(new Set(bases).size).toBe(bases.length);
  });
});

describe("accessiblePortals", () => {
  const ids = (u: Parameters<typeof accessiblePortals>[0]) => accessiblePortals(u).map((p) => p.id);

  it("gives staff only the Sales portal", () => {
    expect(ids({ role: "STAFF" })).toEqual(["sales"]);
  });
  it("gives an admin Sales and Admin", () => {
    expect(ids({ role: "ADMIN" })).toEqual(["sales", "admin"]);
  });
  it("gives a Super Admin all three", () => {
    expect(ids({ role: "ADMIN", superAdmin: true })).toEqual(["sales", "admin", "super-admin"]);
  });
  it("never lets a STAFF account claim Super Admin", () => {
    expect(ids({ role: "STAFF", superAdmin: true })).toEqual(["sales"]);
  });
});
