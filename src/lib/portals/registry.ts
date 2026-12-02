import type { NavModule, Portal, PortalId } from "./types";

// ---------------------------------------------------------------------------
// The single source of truth for what the CRM sidebars contain.
//
// To add a new module to a portal's sidebar:
//   1. Add it to `navModules` below (label, icon, path, and - for the Sales
//      portal - the permission feature that gates it).
//   2. Add its id to a group of every portal that should list it.
//   3. Build the page at <portal basePath><module path>.
// Nothing else (layout, nav component, switcher) needs to change. To add a
// new dropdown, add a group with a `heading`. To add a whole new portal, add
// it to `portals` and give it a layout under src/app/.
//
// Everything below the Admin and Sales portals reproduces, label for label
// and in the same order, what the layouts used to hard-code; registry.test.ts
// pins that so the move into the registry cannot silently drop or reorder a
// link.
// ---------------------------------------------------------------------------

export const navModules: NavModule[] = [
  { id: "dashboard", label: "Dashboard", icon: "dashboard", path: "" },

  // Content (CMS)
  { id: "packages", label: "Packages", icon: "package", path: "/cms/packages", feature: "packagesEdit" },
  { id: "destinations", label: "Destinations", icon: "map-pin", path: "/cms/destinations", feature: "destinationsEdit" },
  { id: "hotels", label: "Hotels", icon: "bed", path: "/cms/hotels", feature: "hotelsEdit" },
  { id: "flights", label: "Flights", icon: "plane", path: "/cms/flights", feature: "flightsEdit" },
  { id: "services", label: "Services", icon: "wrench", path: "/cms/services", feature: "contentEdit" },
  { id: "faq", label: "FAQ", icon: "help", path: "/cms/faq", feature: "contentEdit" },
  { id: "blog", label: "Blog", icon: "newspaper", path: "/cms/blog", feature: "blogEdit" },
  { id: "reviews", label: "Reviews", icon: "star", path: "/reviews", feature: "reviewsEdit" },
  { id: "service-categories", label: "Homepage Categories", icon: "layout-grid", path: "/cms/service-categories", feature: "contentEdit" },
  { id: "trust-logos", label: "Trust Logos", icon: "award", path: "/cms/trust-logos", feature: "contentEdit" },
  { id: "usps", label: "Why Choose Us", icon: "sparkles", path: "/cms/usps", feature: "contentEdit" },
  { id: "site-team", label: "Our Team", icon: "users", path: "/cms/team", feature: "teamEdit" },
  { id: "site-work", label: "Our Work", icon: "images", path: "/cms/our-work", feature: "workEdit" },

  // Leads & bookings
  { id: "leads", label: "Leads", icon: "inbox", path: "/leads", feature: "leads", badge: "newLeads" },
  { id: "follow-ups", label: "Follow-ups", icon: "alarm-clock", path: "/follow-ups", feature: "leads", badge: "followUpsDue" },
  { id: "calls", label: "Calls", icon: "phone", path: "/calls", feature: "leads" },
  { id: "attendance", label: "Attendance", icon: "clock", path: "/attendance" },
  { id: "payslips", label: "My Payslips", icon: "receipt", path: "/payslips" },
  { id: "lead-activities", label: "Lead Activities", icon: "activity", path: "/activities", feature: "leadActivities" },
  { id: "leads-converted", label: "Converted Leads", icon: "check-circle", path: "/leads-converted", feature: "leads" },
  { id: "leads-cancelled", label: "Cancelled Leads", icon: "x-circle", path: "/leads-cancelled", feature: "leads" },
  { id: "bookings", label: "Booking Management", icon: "calendar-check", path: "/bookings", feature: "bookings" },
  { id: "trips-ongoing", label: "Ongoing Trips", icon: "plane-takeoff", path: "/trips-ongoing", feature: "bookings" },
  { id: "trips-upcoming", label: "Upcoming Trips", icon: "calendar-clock", path: "/trips-upcoming", feature: "bookings" },
  { id: "trips", label: "Complete Trips", icon: "check-circle", path: "/trips", feature: "completeTrips" },
  { id: "custom-packages", label: "Customized Packages", icon: "file-text", path: "/custom-packages", feature: "customPackages" },
  { id: "payments", label: "Payments", icon: "wallet", path: "/payments" },
  { id: "invoices", label: "Invoices", icon: "receipt", path: "/invoices", feature: "bookings" },

  // Insights (admin)
  { id: "reports", label: "Lead Report", icon: "bar-chart", path: "/reports" },
  { id: "call-export", label: "Call Export", icon: "download", path: "/call-export" },
  { id: "performance", label: "Performance", icon: "trending-up", path: "/performance" },

  // Administration
  { id: "team", label: "Staff Accounts", icon: "users", path: "/team" },
  { id: "permissions", label: "Role Permissions", icon: "shield-check", path: "/permissions" },
  { id: "settings", label: "Settings", icon: "settings", path: "/settings" },

  // Sales portal: read-only reference browse, shown to roles that cannot
  // edit the matching CMS section (see `showWhenLacks`).
  { id: "ref-packages", label: "Packages", icon: "package", path: "/packages", showWhenLacks: "packagesEdit" },
  { id: "ref-destinations", label: "Destinations", icon: "map-pin", path: "/destinations", showWhenLacks: "destinationsEdit" },
  { id: "ref-hotels", label: "Hotels", icon: "bed", path: "/hotels", showWhenLacks: "hotelsEdit" },
  { id: "ref-flights", label: "Flights", icon: "plane", path: "/flights", showWhenLacks: "flightsEdit" },

  // Super Admin portal
  { id: "sa-portals", label: "Portals & Modules", icon: "layers", path: "/portals" },
  { id: "sa-staff", label: "Staff Accounts", icon: "users", path: "/team" },
  { id: "sa-daily", label: "Daily Team Report", icon: "activity", path: "/daily-report" },
  { id: "sa-payment-approvals", label: "Payment Approvals", icon: "check-circle", path: "/payment-approvals", badge: "paymentsPending" },
  { id: "sa-reports", label: "Reports", icon: "bar-chart-big", path: "/reports" },
  { id: "sa-payroll", label: "Payroll", icon: "wallet", path: "/payroll" },
  { id: "sa-audit", label: "Audit Log", icon: "scroll-text", path: "/audit" },
  { id: "sa-attendance", label: "Team Attendance", icon: "user-check", path: "/attendance", badge: "approvalsPending" },
  { id: "sa-holidays", label: "Holidays", icon: "calendar-off", path: "/holidays" },
  { id: "sa-access", label: "Role Permissions", icon: "shield-check", path: "/permissions" },
];

export const portals: Portal[] = [
  {
    id: "sales",
    label: "Sales Portal",
    title: "Staff Panel",
    basePath: "/staff",
    loginPath: "/staff/login",
    groups: [
      { id: "home", moduleIds: ["dashboard"] },
      {
        id: "leads",
        heading: "Leads & Follow-ups",
        moduleIds: ["leads", "follow-ups", "calls", "lead-activities", "leads-converted", "leads-cancelled"],
      },
      {
        id: "bookings",
        heading: "Bookings & Trips",
        moduleIds: [
          "bookings",
          "invoices",
          "trips-ongoing",
          "trips-upcoming",
          "trips",
          "custom-packages",
        ],
      },
      {
        id: "content",
        heading: "Content",
        moduleIds: [
          "packages",
          "destinations",
          "hotels",
          "flights",
          "services",
          "faq",
          "blog",
          "reviews",
          "service-categories",
          "trust-logos",
          "usps",
          "site-team",
          "site-work",
        ],
      },
      {
        id: "reference",
        heading: "Reference",
        moduleIds: ["ref-packages", "ref-destinations", "ref-hotels", "ref-flights"],
      },
      { id: "account", moduleIds: ["attendance", "payslips", "settings"] },
    ],
  },
  {
    id: "admin",
    label: "Admin Portal",
    title: "Admin Panel",
    basePath: "/admin",
    loginPath: "/admin/login",
    groups: [
      { id: "home", moduleIds: ["dashboard"] },
      {
        id: "content",
        heading: "Content",
        moduleIds: [
          "packages",
          "destinations",
          "services",
          "blog",
          "faq",
          "reviews",
          "hotels",
          "flights",
          "service-categories",
          "trust-logos",
          "usps",
          "site-team",
          "site-work",
        ],
      },
      {
        id: "leads",
        heading: "Leads & Follow-ups",
        moduleIds: ["leads", "follow-ups", "calls", "lead-activities", "leads-converted", "leads-cancelled"],
      },
      {
        id: "bookings",
        heading: "Bookings & Trips",
        moduleIds: [
          "bookings",
          "trips-ongoing",
          "trips-upcoming",
          "trips",
          "custom-packages",
          "payments",
          "invoices",
        ],
      },
      { id: "insights", heading: "Insights", moduleIds: ["reports", "call-export", "performance"] },
      { id: "administration", heading: "Admin", moduleIds: ["team", "permissions", "attendance", "payslips", "settings"] },
    ],
  },
  {
    id: "super-admin",
    label: "Super Admin Portal",
    title: "Super Admin Panel",
    basePath: "/super-admin",
    loginPath: "/admin/login",
    groups: [
      { id: "home", moduleIds: ["dashboard"] },
      {
        id: "sales",
        heading: "Leads & Follow-ups",
        moduleIds: ["leads", "follow-ups", "calls", "lead-activities", "leads-converted", "leads-cancelled"],
      },
      {
        id: "bookings",
        heading: "Bookings & Trips",
        moduleIds: ["bookings", "sa-payment-approvals", "invoices", "payments", "trips-ongoing", "trips-upcoming", "trips", "custom-packages"],
      },
      {
        id: "team",
        heading: "Team",
        moduleIds: ["sa-daily", "sa-attendance", "sa-holidays", "performance", "sa-staff", "sa-access"],
      },
      {
        id: "money",
        heading: "Reports & Payroll",
        moduleIds: ["sa-reports", "sa-payroll", "sa-audit", "call-export"],
      },
      { id: "platform", heading: "Platform", moduleIds: ["sa-portals"] },
    ],
  },
];

const modulesById = new Map(navModules.map((m) => [m.id, m]));

export function getModule(id: string): NavModule {
  const found = modulesById.get(id);
  if (!found) throw new Error(`Unknown nav module "${id}"`);
  return found;
}

export function getPortal(id: PortalId): Portal {
  const found = portals.find((p) => p.id === id);
  if (!found) throw new Error(`Unknown portal "${id}"`);
  return found;
}

export function moduleHref(portal: Portal, module: NavModule): string {
  return module.absolutePath ?? `${portal.basePath}${module.path}`;
}

// The links for a portal's "Switch portal" list: every portal the account may
// open except the one it is already in.
export function switcherLinks(
  current: PortalId,
  user: { role: "ADMIN" | "STAFF"; superAdmin?: boolean },
): { label: string; href: string }[] {
  return accessiblePortals(user)
    .filter((p) => p.id !== current)
    .map((p) => ({ label: p.label, href: p.basePath }));
}

// Which portals a signed-in account may open. Mirrors the access rules that
// proxy.ts and the layouts actually enforce - this only decides what the
// portal switcher offers, it grants nothing by itself.
export function accessiblePortals(user: { role: "ADMIN" | "STAFF"; superAdmin?: boolean }): Portal[] {
  return portals.filter((p) => {
    if (p.id === "sales") return true; // ADMIN may open /staff, as before
    if (p.id === "admin") return user.role === "ADMIN";
    return user.role === "ADMIN" && user.superAdmin === true;
  });
}
