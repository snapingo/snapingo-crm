import type { ReactNode } from "react";
import type { Metadata } from "next";
import { requireSession } from "@/lib/dal";
import { db } from "@/lib/db";
import { countFollowUpsDue } from "@/lib/followUpQueries";
import PanelShell from "@/components/admin/PanelShell";
import { isBlobConfigured } from "@/lib/blob";
import { buildNav } from "@/lib/portals/buildNav";
import { getPortal, switcherLinks } from "@/lib/portals/registry";
import { nonEmployeeIds } from "@/lib/attendanceData";
import { attendancePrompt } from "@/lib/attendancePrompt";
import { idleSettings } from "@/lib/idleSettings";

export const metadata: Metadata = {
  title: "Admin | Snapingo",
  robots: { index: false, follow: false },
};

// The sidebar itself is defined in src/lib/portals/registry.ts.
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const session = await requireSession(["ADMIN"]);
  // Only the sidebar's badge: if the database can't answer this one count
  // (after the retries in db.ts), the page still opens, without the number.
  const newLeadCount = await db.lead.count({ where: { status: "NEW" } }).catch(() => 0);
  const followUpsDue = await countFollowUpsDue(session).catch(() => 0);
  const portal = getPortal("admin");
  const hide = (await nonEmployeeIds().catch(() => [] as string[])).includes(session.userId) ? ["attendance", "payslips"] : [];

  const prompt = await attendancePrompt(session.userId);
  const idle = await idleSettings(session.userId);

  return (
    <PanelShell
      uploadsEnabled={isBlobConfigured()}
      title={portal.title}
      idle={idle}
      attendance={{ prompt, href: `${portal.basePath}/attendance` }}
      rootHref={portal.basePath}
      sections={buildNav(portal, { hide, badges: { newLeads: newLeadCount, followUpsDue } })}
      switcher={switcherLinks("admin", { role: session.role as "ADMIN" | "STAFF", superAdmin: session.superAdmin })}
    >
      {children}
    </PanelShell>
  );
}
