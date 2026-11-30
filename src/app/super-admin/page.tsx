import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { portals } from "@/lib/portals/registry";

export default function SuperAdminDashboard() {
  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="font-heading text-2xl font-bold text-ink-900">Super Admin</h1>
      <p className="mt-1 text-sm text-ink-500">
        Every portal of the CRM in one place. Open one, or see exactly which modules each portal contains.
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {portals.map((portal) => {
          const moduleCount = portal.groups.reduce((n, g) => n + g.moduleIds.length, 0);
          return (
            <Link
              key={portal.id}
              href={portal.basePath}
              className="group rounded-2xl border border-ink-100 bg-white p-5 transition hover:border-brand-200 hover:shadow-sm"
            >
              <p className="font-heading text-lg font-bold text-ink-900">{portal.label}</p>
              <p className="mt-0.5 font-mono text-xs text-ink-400">{portal.basePath}</p>
              <p className="mt-3 text-sm text-ink-500">
                {portal.groups.filter((g) => g.heading).length} dropdowns · {moduleCount} modules
              </p>
              <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700">
                Open
                <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" aria-hidden />
              </span>
            </Link>
          );
        })}
      </div>

      <Link
        href="/super-admin/portals"
        className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline"
      >
        Portals &amp; Modules
        <ArrowRight className="h-4 w-4" aria-hidden />
      </Link>
    </div>
  );
}
