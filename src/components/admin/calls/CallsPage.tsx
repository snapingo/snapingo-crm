import { nonEmployeeIds } from "@/lib/attendanceData";
import Link from "next/link";
import { db } from "@/lib/db";
import { getSession } from "@/lib/dal";
import {
  callRanges,
  formatTalkTime,
  outcomeLabels,
  parseCallRange,
  summarizeCalls,
  type CallRange,
  type CallSummary,
} from "@/lib/callLog";
import { formatDueIst, istEndOfToday, istStartOfDay } from "@/lib/followUps";
import { AutoFilterSelect } from "@/components/admin/AutoFilter";

export type CallsSearchParams = { range?: string; staff?: string };

const DAY_MS = 24 * 60 * 60_000;

function Tile({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="rounded-2xl border border-ink-100 bg-white p-4 shadow-sm">
      <p className="text-xs font-semibold text-ink-500">{label}</p>
      <p className="mt-1 font-heading text-2xl font-extrabold text-ink-900">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-ink-500">{hint}</p>}
    </div>
  );
}

// "Calls today" for staff, and for an admin the same numbers for the whole team
// with a row for each person: how many calls each made, how many connected and
// for how long. Staff see only their own; an admin can narrow to one person.
export default async function CallsPage({
  basePath,
  searchParams,
}: {
  basePath: "/admin" | "/staff" | "/super-admin";
  searchParams: Promise<CallsSearchParams>;
}) {
  const params = await searchParams;
  const session = await getSession();
  const isAdmin = session?.role === "ADMIN";
  const range: CallRange = parseCallRange(params.range);
  const days = callRanges.find((r) => r.id === range)!.days;

  const now = new Date();
  const from = new Date(istStartOfDay(now).getTime() - (days - 1) * DAY_MS);
  const to = istEndOfToday(now);

  // Staff are always limited to their own calls; an admin may pick one person.
  const staffFilter = isAdmin ? params.staff || undefined : session?.userId;
  const where = { startedAt: { gte: from, lt: to }, ...(staffFilter ? { userId: staffFilter } : {}) };

  const [rows, recent, staff] = await Promise.all([
    db.callLog.findMany({ where, select: { userId: true, outcome: true, direction: true, durationSec: true } }),
    db.callLog.findMany({
      where,
      orderBy: { startedAt: "desc" },
      take: 50,
      include: { user: { select: { name: true } }, lead: { select: { id: true, name: true, phone: true } } },
    }),
    isAdmin
      ? db.staffUser.findMany({ where: { isActive: true, isSuperAdmin: false, id: { notIn: await nonEmployeeIds() } }, select: { id: true, name: true }, orderBy: { name: "asc" } })
      : Promise.resolve([] as { id: string; name: string }[]),
  ]);

  const total = summarizeCalls(rows);

  // One summary per person, busiest first. People with no calls in the range still show, as 0.
  const byPerson = new Map<string, typeof rows>();
  for (const r of rows) byPerson.set(r.userId, [...(byPerson.get(r.userId) ?? []), r]);
  const people: { id: string; name: string; summary: CallSummary }[] = staff
    .filter((s) => !staffFilter || s.id === staffFilter)
    .map((s) => ({ id: s.id, name: s.name, summary: summarizeCalls(byPerson.get(s.id) ?? []) }))
    .sort((a, b) => b.summary.total - a.summary.total || a.name.localeCompare(b.name));

  const tab = (id: CallRange, label: string) => {
    const qs = new URLSearchParams();
    if (id !== "today") qs.set("range", id);
    if (isAdmin && params.staff) qs.set("staff", params.staff);
    const href = `${basePath}/calls${qs.toString() ? `?${qs}` : ""}`;
    return (
      <Link
        key={id}
        href={href}
        className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
          range === id ? "bg-brand-50 text-brand-700" : "text-ink-600 hover:bg-ink-50"
        }`}
      >
        {label}
      </Link>
    );
  };

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="font-heading text-2xl font-bold text-ink-900">Calls</h1>
      <p className="mt-1 text-sm text-ink-500">
        {isAdmin ? "Calls the team has written down." : "Calls you have written down."} Times are India time. Log a call
        from the lead&apos;s page.
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <div className="flex gap-1">{callRanges.map((r) => tab(r.id, r.label))}</div>
        {isAdmin && (
          <div className="w-52">
            <AutoFilterSelect
              paramName="staff"
              placeholder="Everyone"
              options={[{ value: "", label: "Everyone" }, ...staff.map((s) => ({ value: s.id, label: s.name }))]}
            />
          </div>
        )}
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Tile label="Calls" value={total.total} hint={`${total.outgoing} made`} />
        <Tile label="Connected" value={total.connected} />
        <Tile label="Not picked" value={total.notPicked + total.busy + total.switchedOff} hint="not picked, busy, off" />
        <Tile label="Missed by us" value={total.missed} hint="they called, nobody got it" />
        <Tile label="Talk time" value={formatTalkTime(total.talkSeconds)} />
        <Tile label="Average talk" value={total.connected ? formatTalkTime(total.averageTalkSeconds) : "-"} />
      </div>

      {isAdmin && people.length > 0 && (
        <section className="mt-8">
          <h2 className="font-heading text-lg font-bold text-ink-900">By person</h2>
          <div className="mt-3 overflow-x-auto rounded-2xl border border-ink-100 bg-white shadow-sm">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-ink-100 text-xs font-bold uppercase tracking-wide text-ink-500">
                  <th className="px-4 py-3">Person</th>
                  <th className="px-4 py-3">Calls</th>
                  <th className="px-4 py-3">Connected</th>
                  <th className="px-4 py-3">Not reached</th>
                  <th className="px-4 py-3">Missed</th>
                  <th className="px-4 py-3">Talk time</th>
                </tr>
              </thead>
              <tbody>
                {people.map((p) => (
                  <tr key={p.id} className="border-b border-ink-50 last:border-0">
                    <td className="px-4 py-3 font-semibold text-ink-900">{p.name}</td>
                    <td className="px-4 py-3 text-ink-700">{p.summary.total}</td>
                    <td className="px-4 py-3 text-ink-700">{p.summary.connected}</td>
                    <td className="px-4 py-3 text-ink-700">{p.summary.notPicked + p.summary.busy + p.summary.switchedOff}</td>
                    <td className="px-4 py-3 text-ink-700">{p.summary.missed}</td>
                    <td className="px-4 py-3 text-ink-700">{formatTalkTime(p.summary.talkSeconds)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="mt-8">
        <h2 className="font-heading text-lg font-bold text-ink-900">Recent calls</h2>
        {recent.length === 0 ? (
          <p className="mt-3 rounded-2xl border border-dashed border-ink-200 bg-white p-8 text-center text-sm text-ink-500">
            No calls written down in this period. Open a lead and choose &quot;Log a call&quot; after you speak to them.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-2xl border border-ink-100 bg-white shadow-sm">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-ink-100 text-xs font-bold uppercase tracking-wide text-ink-500">
                  <th className="px-4 py-3">When</th>
                  {isAdmin && <th className="px-4 py-3">By</th>}
                  <th className="px-4 py-3">Lead</th>
                  <th className="px-4 py-3">Result</th>
                  <th className="px-4 py-3">Talk time</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((c) => (
                  <tr key={c.id} className="border-b border-ink-50 last:border-0">
                    <td className="whitespace-nowrap px-4 py-3 text-ink-500">{formatDueIst(c.startedAt)}</td>
                    {isAdmin && <td className="px-4 py-3 text-ink-700">{c.user.name}</td>}
                    <td className="px-4 py-3">
                      {c.lead ? (
                        <Link href={`${basePath}/leads/${c.lead.id}`} className="font-semibold text-brand-700 hover:underline">
                          {c.lead.name || c.lead.phone || "Lead"}
                        </Link>
                      ) : (
                        <span className="text-ink-500">{c.counterparty || "Unknown number"}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-ink-700">
                      {outcomeLabels[c.outcome]}
                      {c.direction === "INCOMING" ? " (they called)" : ""}
                    </td>
                    <td className="px-4 py-3 text-ink-700">{c.durationSec ? formatTalkTime(c.durationSec) : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
