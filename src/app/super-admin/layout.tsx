import type { ReactNode } from "react";
import type { Metadata } from "next";
import { requireSuperAdmin } from "@/lib/dal";
import PanelShell from "@/components/admin/PanelShell";
import { isBlobConfigured } from "@/lib/blob";
import { buildNav } from "@/lib/portals/buildNav";
import { getPortal, switcherLinks } from "@/lib/portals/registry";
import { countApprovalsPending } from "@/lib/attendanceData";

export const metadata: Metadata = {
  title: "Super Admin | Snapingo",
  robots: { index: false, follow: false },
};

// Super Admin = an ADMIN account with StaffUser.isSuperAdmin set. There is no
// separate login: they sign in at /admin/login and switch portals from the
// sidebar. requireSuperAdmin re-reads the flag from the DB on every request.
export default async function SuperAdminLayout({ children }: { children: ReactNode }) {
  const session = await requireSuperAdmin();
  const portal = getPortal("super-admin");
  // Only the sidebar badge: the page still opens if this one count fails.
  const approvalsPending = await countApprovalsPending().catch(() => 0);

  return (
    <PanelShell
      uploadsEnabled={isBlobConfigured()}
      title={portal.title}
      rootHref={portal.basePath}
      sections={buildNav(portal, { badges: { approvalsPending } })}
      switcher={switcherLinks("super-admin", { role: "ADMIN", superAdmin: session.superAdmin })}
      // This portal has no leads pages; the notification bell opens them in the Admin portal.
      leadsBasePath="/admin/leads"
    >
      {children}
    </PanelShell>
  );
}
