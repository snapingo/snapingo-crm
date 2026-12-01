import Link from "next/link";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/dal";
import { jobRoleLabels } from "@/lib/permissions";
import LeadImportForm from "@/components/admin/leads/LeadImportForm";

export const metadata = { title: "Import leads" };

export default async function SuperAdminImportLeadsPage() {
  await requireSession(["ADMIN"]);
  const staff = await db.staffUser.findMany({
    where: { role: "STAFF", isActive: true, jobRole: { not: null } },
    select: { id: true, name: true, jobRole: true },
    orderBy: { name: "asc" },
  });
  return (
    <div>
      <Link href="/super-admin/leads" className="text-sm font-medium text-ink-500 hover:text-ink-900">
        Back to leads
      </Link>
      <h1 className="mt-2 font-heading text-2xl font-bold text-ink-900">Import leads</h1>
      <p className="mt-1 text-sm text-ink-500">Add leads from a CSV or Excel file. You see what will happen before anything is saved.</p>
      <div className="mt-6">
        <LeadImportForm staff={staff.map((s) => ({ id: s.id, name: s.name, role: jobRoleLabels[s.jobRole!] }))} backHref="/super-admin/leads" />
      </div>
    </div>
  );
}
