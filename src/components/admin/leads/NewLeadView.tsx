import Link from "next/link";
import { db } from "@/lib/db";
import { requireStaffFeature } from "@/lib/dal";
import ManualLeadForm from "@/components/admin/leads/ManualLeadForm";


/** The "Add lead" page, the same for every panel. */
export default async function NewLeadView({ basePath }: { basePath: string }) {
  const session = await requireStaffFeature("leads");
  const assignees =
    session.role === "ADMIN"
      ? await db.staffUser.findMany({
          where: { role: "STAFF", isActive: true, jobRole: { not: null } },
          select: { id: true, name: true },
          orderBy: { name: "asc" },
        })
      : undefined;
  return (
    <div>
      <Link href={`${basePath}/leads`} className="text-sm font-medium text-ink-500 hover:text-ink-900">
        Back to leads
      </Link>
      <h1 className="mt-2 font-heading text-2xl font-bold text-ink-900">Add lead</h1>
      <p className="mt-1 text-sm text-ink-500">Type in a lead yourself, for example one you bought. Name and phone are needed.</p>
      <div className="mt-6">
        <ManualLeadForm backHref={`${basePath}/leads`} assignees={assignees} />
      </div>
    </div>
  );
}
