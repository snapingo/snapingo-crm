import type { StaffFeature } from "@/lib/permissions";

// The three portals of the CRM. "sales" is the existing /staff panel and
// "admin" the existing /admin panel - their URLs stay exactly as they were.
export type PortalId = "sales" | "admin" | "super-admin";

// Icons are referenced by name so the registry stays plain data; the actual
// lucide components live in icons.ts.
export type IconName =
  | "dashboard"
  | "package"
  | "map-pin"
  | "wrench"
  | "newspaper"
  | "help"
  | "star"
  | "bed"
  | "plane"
  | "layout-grid"
  | "award"
  | "sparkles"
  | "inbox"
  | "activity"
  | "check-circle"
  | "x-circle"
  | "calendar-check"
  | "plane-takeoff"
  | "calendar-clock"
  | "file-text"
  | "wallet"
  | "receipt"
  | "bar-chart"
  | "download"
  | "trending-up"
  | "users"
  | "shield-check"
  | "settings"
  | "layers"
  | "crown"
  | "alarm-clock"
  | "phone"
  | "clock"
  | "calendar-off"
  | "user-check"
  | "bar-chart-big"
  | "scroll-text"
  | "images";

// Live numbers a module can show as a badge. A portal's layout supplies the
// values (it's the one place that knows what the signed-in user may count).
export type BadgeKey = "newLeads" | "followUpsDue" | "approvalsPending" | "paymentsPending";

export type NavModule = {
  /** Unique across the whole registry. Stable: other code may refer to it. */
  id: string;
  label: string;
  icon: IconName;
  /**
   * Path under the portal that lists this module ("" = the portal's own
   * root, i.e. its dashboard). Ignored when `absolutePath` is set.
   */
  path: string;
  /** Link straight to a page of another portal (e.g. a Super Admin shortcut). */
  absolutePath?: string;
  /** Sales portal only: shown when the role holds this feature (admins always do). */
  feature?: StaffFeature;
  /** Sales portal only: shown when the role does NOT hold this feature (read-only reference pages). */
  showWhenLacks?: StaffFeature;
  badge?: BadgeKey;
};

// One sidebar dropdown. No `heading` = a plain link row (Dashboard,
// Settings) that is not collapsible.
export type NavGroup = {
  id: string;
  heading?: string;
  moduleIds: string[];
};

export type Portal = {
  id: PortalId;
  /** Name used in switchers and overviews. */
  label: string;
  /** Title shown at the top of the sidebar. */
  title: string;
  /** The portal's URL prefix; its dashboard lives here. */
  basePath: string;
  /** Where a signed-out visitor to this portal is sent. */
  loginPath: "/admin/login" | "/staff/login";
  groups: NavGroup[];
};
