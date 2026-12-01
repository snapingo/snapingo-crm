import Link from "next/link";
import { db } from "@/lib/db";
import { getSession } from "@/lib/dal";
import { followUpScope } from "@/lib/followUpQueries";
import { followUpBucket, formatDueIst, type FollowUpBucket } from "@/lib/followUps";
import { jobRoleLabels } from "@/lib/permissions";
import FollowUpRow, { bucketStyles } from "@/components/admin/followups/FollowUpRow";

export type FollowUpsSearchParams = { view?: string };

const MAX_ROWS = 300;
const bucketOrder: FollowUpBucket[] = ["overdue", "today", "upcoming"];

// "My follow-ups" for staff and "all follow-ups" for an admin: the same page
// at /staff/follow-ups and /admin/follow-ups. What each can see is decided by
// followUpScope (the same rule as the leads themselves), not by this page.
export default async function FollowUpsPage({
  basePath,
  searchParams,
}: {
  basePath: "/admin" | "/staff" | "/super-admin";
  searchParams: Promise<FollowUpsSearchParams>;
}) {
  const { view } = await searchParams;
  const showDone = view === "done";
  const session = await getSession();
  const isAdmin = session?.role === "ADMIN";
  const now = new Date();

  const rows = await db.leadFollowUp.findMany({
    where: { ...followUpScope(session), doneAt: showDone ? { not: null } : null },
    orderBy: showDone ? { doneAt: "desc" } : { dueAt: "asc" },
    take: showDone ? 100 : MAX_ROWS,
    include: {
      lead: {
        select: {
          id: true,
          name: true,
          phone: true,
          destinationName: true,
          assignedRole: true,
          assignedTo: { select: { name: true } },
        },
      },
    },
  });

  const leadHeading = (f: (typeof rows)[number]) => {
    const owner = f.lead.assignedRole ? jobRoleLabels[f.lead.assignedRole] : f.lead.assignedTo?.name;
    return (
      <div className="flex flex-wrap items-baseline gap-x-3">
        <Link href={`${basePath}/leads/${f.lead.id}`} className="font-semibold text-brand-700 hover:underline">
          {f.lead.name || f.lead.phone || "Anonymous lead"}
        </Link>
        <span className="text-xs text-ink-500">
          {[f.lead.phone, f.lead.destinationName].filter(Boolean).join(" · ")}
          {isAdmin && owner ? ` · ${owner}` : ""}
        </span>
      </div>
    );
  };

  const tab = (href: string, label: string, active: boolean) => (
    <Link
      href={href}
      className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
        active ? "bg-brand-50 text-brand-700" : "text-ink-600 hover:bg-ink-50"
      }`}
    >
      {label}
    </Link>
  );

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="font-heading text-2xl font-bold text-ink-900">Follow-ups</h1>
      <p className="mt-1 text-sm text-ink-500">
        {isAdmin ? "Every scheduled call-back across the team." : "Your scheduled call-backs."} Times are India time.
      </p>

      <div className="mt-4 flex gap-1">
        {tab(`${basePath}/follow-ups`, "Open", !showDone)}
        {tab(`${basePath}/follow-ups?view=done`, "Done", showDone)}
      </div>

      {rows.length === 0 && (
        <p className="mt-8 rounded-2xl border border-dashed border-ink-200 bg-white p-8 text-center text-sm text-ink-500">
          {showDone ? "Nothing completed yet." : "No open follow-ups. Schedule one from a lead's page."}
        </p>
      )}

      {showDone && rows.length > 0 && (
        <ul className="mt-5 divide-y divide-ink-100 rounded-2xl border border-ink-100 bg-white px-5 shadow-sm">
          {rows.map((f) => (
            <li key={f.id} className="py-3">
              {leadHeading(f)}
              <p className="mt-0.5 text-xs text-ink-500">
                Was due {formatDueIst(f.dueAt)}
                {f.note ? ` · ${f.note}` : ""}
              </p>
            </li>
          ))}
        </ul>
      )}

      {!showDone &&
        bucketOrder.map((bucket) => {
          const inBucket = rows.filter((f) => followUpBucket(f.dueAt, now) === bucket);
          if (inBucket.length === 0) return null;
          return (
            <section key={bucket} className="mt-6">
              <h2 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-ink-500">
                <span className={`rounded-full px-2.5 py-0.5 ${bucketStyles[bucket].badge}`}>
                  {bucketStyles[bucket].label}
                </span>
                {inBucket.length}
              </h2>
              <div className="divide-y divide-ink-100 rounded-2xl border border-ink-100 bg-white px-5 shadow-sm">
                {inBucket.map((f) => (
                  <FollowUpRow
                    key={f.id}
                    followUp={f}
                    now={now}
                    canRemove={isAdmin || f.createdById === session?.userId}
                    heading={leadHeading(f)}
                  />
                ))}
              </div>
            </section>
          );
        })}

      {!showDone && rows.length === MAX_ROWS && (
        <p className="mt-4 text-xs text-ink-500">Showing the first {MAX_ROWS} by due time.</p>
      )}
    </div>
  );
}
