import type { ReactNode } from "react";
import type { Metadata } from "next";
import { requireSession } from "@/lib/dal";
import { db } from "@/lib/db";
import { leadScope } from "@/lib/leads";
import { countFollowUpsDue } from "@/lib/followUpQueries";
import { hasFeature, type StaffFeature } from "@/lib/permissions";
import { getRolePermissions } from "@/lib/rolePermissions";
import PanelShell from "@/components/admin/PanelShell";
import { isBlobConfigured } from "@/lib/blob";
import { buildNav } from "@/lib/portals/buildNav";
import { getPortal, switcherLinks } from "@/lib/portals/registry";
import { getAttendanceSettings } from "@/lib/attendanceData";
import { breakExcusedUntil } from "@/lib/breaks";

export const metadata: Metadata = {
  title: "Staff | Snapingo",
  robots: { index: false, follow: false },
};

// The sidebar itself is defined in src/lib/portals/registry.ts (the Sales
// portal); this layout only decides which of its links this account sees.
export default async function StaffLayout({ children }: { children: ReactNode }) {
  const session = await requireSession(["ADMIN", "STAFF"], "/staff/login");
  const user = await db.staffUser.findUniqueOrThrow({ where: { id: session.userId } });

  // ADMIN accounts landing on /staff (e.g. testing) see everything; a real
  // STAFF account's nav is entirely driven by their jobRole's permissions -
  // admin-editable on /admin/permissions, see src/lib/rolePermissions.ts.
  // Read fresh on every request (not cached) so a permission an admin just
  // granted shows up in the nav immediately. This only controls what's
  // *shown*; every page/action re-checks via requireStaffFeature() regardless.
  const isAdmin = user.role === "ADMIN";
  const grantedFeatures = !isAdmin && user.jobRole ? await getRolePermissions(user.jobRole) : [];
  const can = (feature: StaffFeature) => isAdmin || hasFeature(grantedFeatures, feature);

  // Only the sidebar's badge: if the database can't answer this one count
  // (after the retries in db.ts), the page still opens, without the number.
  const newLeadCount = can("leads")
    ? await db.lead.count({ where: { ...leadScope(session), status: "NEW" } }).catch(() => 0)
    : 0;

  const followUpsDue = can("leads") ? await countFollowUpsDue(session).catch(() => 0) : 0;
  const portal = getPortal("sales");

  // Idle sign-out applies to staff accounts only. If the settings cannot be read the page still opens, without it.
  const idle = isAdmin
    ? undefined
    : await (async () => {
        const [settings, running] = await Promise.all([
          getAttendanceSettings(),
          db.breakLog.findFirst({ where: { endedAt: null, attendance: { userId: user.id, checkOutAt: null } }, select: { startedAt: true, breakType: { select: { allowedMinutes: true } } } }),
        ]);
        return { timeoutMinutes: settings.idleTimeoutMinutes, breakExcusedUntilMs: running ? breakExcusedUntil(running.startedAt, running.breakType.allowedMinutes) : null };
      })().catch(() => undefined);

  return (
    <PanelShell
      uploadsEnabled={isBlobConfigured()}
      title={portal.title}
      rootHref={portal.basePath}
      sections={buildNav(portal, { can, badges: { newLeads: newLeadCount, followUpsDue } })}
      switcher={switcherLinks("sales", { role: session.role as "ADMIN" | "STAFF", superAdmin: session.superAdmin })}
      idle={idle}
    >
      {children}
    </PanelShell>
  );
}
