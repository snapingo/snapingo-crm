import type { ReactNode } from "react";
import type { Metadata } from "next";
import { requireSuperAdmin } from "@/lib/dal";
import PanelShell from "@/components/admin/PanelShell";
import { isBlobConfigured } from "@/lib/blob";
import { buildNav } from "@/lib/portals/buildNav";
import { getPortal, switcherLinks } from "@/lib/portals/registry";
import { countApprovalsPending } from "@/lib/attendanceData";
import { countProofsPending } from "@/lib/paymentProofs";
import { countFollowUpsDue } from "@/lib/followUpQueries";
import { db } from "@/lib/db";
import { attendancePrompt } from "@/lib/attendancePrompt";
import { idleSettings } from "@/lib/idleSettings";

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
  const [approvalsPending, newLeads, followUpsDue, paymentsPending] = await Promise.all([
    countApprovalsPending().catch(() => 0),
    db.lead.count({ where: { status: "NEW" } }).catch(() => 0),
    countFollowUpsDue(session).catch(() => 0),
    countProofsPending(),
  ]);

  const prompt = await attendancePrompt(session.userId);
  const idle = await idleSettings(session.userId);

  return (
    <PanelShell
      uploadsEnabled={isBlobConfigured()}
      title={portal.title}
      idle={idle}
      attendance={{ prompt, href: "/admin/attendance" }}
      rootHref={portal.basePath}
      sections={buildNav(portal, { badges: { approvalsPending, newLeads, followUpsDue, paymentsPending } })}
      switcher={switcherLinks("super-admin", { role: "ADMIN", superAdmin: session.superAdmin })}
    >
      {children}
    </PanelShell>
  );
}
