import Link from "next/link";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/dal";
import { istStartOfDay } from "@/lib/followUps";
import { feedKinds, loadFeed, type FeedKind } from "@/lib/auditFeed";
import { parseReportRange, reportRanges } from "@/lib/reportStats";

export type AuditSearchParams = { kind?: string; person?: string; range?: string; before?: string };

const DAY_MS = 86_400_000;
const kindStyle: Record<string, string> = {
  changes: "bg-violet-50 text-violet-700",
  leads: "bg-sky-50 text-sky-700",
  notes: "bg-emerald-50 text-emerald-700",
  calls: "bg-amber-50 text-amber-700",
  attendance: "bg-ink-100 text-ink-600",
};
const kindName = Object.fromEntries(feedKinds.map((k) => [k.id, k.label]));

const when = (d: Date) =>
  d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/** Super Admin's "who did what": every change, lead action, note, call and check-in, newest first. */
export default async function AuditPage({ searchParams }: { searchParams: Promise<AuditSearchParams> }) {
  const [, params] = await Promise.all([requireSuperAdmin(), searchParams]);
  const kind: FeedKind = feedKinds.find((k) => k.id === params.kind)?.id ?? "all";
  const range = parseReportRange(params.range ?? "7d");
  const days = reportRanges.find((r) => r.id === range)!.days;
  const from = new Date(istStartOfDay(new Date()).getTime() - (days - 1) * DAY_MS);
  const before = params.before && !Number.isNaN(Date.parse(params.before)) ? new Date(params.before) : undefined;

  const people = await db.staffUser.findMany({ where: { isActive: true }, select: { id: true, name: true }, orderBy: { name: "asc" } });
  const personId = people.some((p) => p.id === params.person) ? params.person : undefined;
  const items = await loadFeed({ kind, personId, from, before });

  const link = (over: Partial<AuditSearchParams>) => {
    const q = new URLSearchParams();
    const merged = { kind, person: personId, range, ...over };
    for (const [k, v] of Object.entries(merged)) if (v) q.set(k, v);
    return `/super-admin/audit?${q.toString()}`;
  };
  const oldest = items.at(-1)?.at;

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <h1 className="font-heading text-2xl font-bold text-ink-900">Audit log</h1>
        <p className="mt-1 text-sm text-ink-500">Who did what, newest first. Times are India time.</p>
      </div>

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-2xl border border-ink-100 bg-white p-4 shadow-sm">
        <label className="text-sm">
          <span className="font-medium text-ink-700">Person</span>
          <select name="person" defaultValue={personId ?? ""} className="mt-1 block min-w-44 rounded-xl border border-ink-200 bg-white px-3 py-2 text-sm">
            <option value="">Everyone</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="font-medium text-ink-700">Type</span>
          <select name="kind" defaultValue={kind} className="mt-1 block rounded-xl border border-ink-200 bg-white px-3 py-2 text-sm">
            {feedKinds.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="font-medium text-ink-700">Period</span>
          <select name="range" defaultValue={range} className="mt-1 block rounded-xl border border-ink-200 bg-white px-3 py-2 text-sm">
            {reportRanges.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
        <button className="rounded-full bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700">Show</button>
      </form>

      <section className="rounded-2xl border border-ink-100 bg-white shadow-sm">
        {items.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-ink-500">Nothing recorded for this selection.</p>
        ) : (
          <ul className="divide-y divide-ink-100">
            {items.map((it) => (
              <li key={it.id} className="flex flex-wrap items-start gap-x-3 gap-y-1 px-5 py-3 text-sm">
                <span className="w-28 shrink-0 text-xs text-ink-500">{when(it.at)}</span>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${kindStyle[it.kind]}`}>{kindName[it.kind]}</span>
                <span className="min-w-0 flex-1 text-ink-700">
                  {it.person && <span className="font-semibold text-ink-900">{it.person} </span>}
                  {it.href ? (
                    <Link href={it.href} className="hover:text-brand-700 hover:underline">
                      {it.text}
                    </Link>
                  ) : (
                    it.text
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
        {items.length >= 100 && oldest && (
          <div className="border-t border-ink-100 px-5 py-3 text-center">
            <Link href={link({ before: oldest.toISOString() })} className="text-sm font-semibold text-brand-700 hover:underline">
              Older
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}
