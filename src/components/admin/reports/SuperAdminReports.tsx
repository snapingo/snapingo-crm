import { nonEmployeeIds } from "@/lib/attendanceData";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/dal";
import { formatTalkTime, summarizeCalls } from "@/lib/callLog";
import { istDateInput, istEndOfToday, istStartOfDay } from "@/lib/followUps";
import { jobRoleLabels } from "@/lib/permissions";
import { sourceLabels, statusLabels } from "@/components/admin/leads/statusStyles";
import { approvedLeaveDays, asDate, getAttendanceSettings, holidaySet, todayIst, ymd } from "@/lib/attendanceData";
import { dayStatus, eachDay } from "@/lib/attendanceRules";
import { statusLabel as dayLabel, statusStyle as dayStyle } from "@/components/admin/attendance/status";
import { average, firstCallDelayMs, formatDelay, median, parseReportRange, percent, reportRanges, summarizeDelays } from "@/lib/reportStats";
import { netWorkedMinutes } from "@/lib/breaks";

export type ReportsSearchParams = { tab?: string; range?: string };

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "team", label: "Team" },
  { id: "first-call", label: "Time to first call" },
  { id: "calls", label: "Calls per day" },
  { id: "leads", label: "Leads" },
] as const;
type Tab = (typeof TABS)[number]["id"];

const DAY_MS = 86_400_000;
const LEAD_CAP = 3000;
const OPEN_STATUSES = ["NEW", "ASSIGNED", "CONTACTED", "QUOTED"] as const;

function Tile({ label, value, hint, tone }: { label: string; value: string | number; hint?: string; tone?: string }) {
  return (
    <div className="rounded-2xl border border-ink-100 bg-white p-4 shadow-sm">
      <p className="text-xs font-semibold text-ink-500">{label}</p>
      <p className={`mt-1 font-heading text-2xl font-extrabold ${tone ?? "text-ink-900"}`}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-ink-500">{hint}</p>}
    </div>
  );
}

function Card({ title, children, note }: { title: string; children: React.ReactNode; note?: string }) {
  return (
    <section className="rounded-2xl border border-ink-100 bg-white shadow-sm">
      <div className="border-b border-ink-100 px-5 py-4">
        <h2 className="font-heading text-base font-bold text-ink-900">{title}</h2>
        {note && <p className="mt-0.5 text-xs text-ink-500">{note}</p>}
      </div>
      {children}
    </section>
  );
}

const th = "px-3 py-2";
const td = "px-3 py-2 text-ink-700";

/** Super Admin reports. One page, tabs by `?tab=`, a date range by `?range=`. Times are India time. */
export default async function SuperAdminReports({ searchParams }: { searchParams: Promise<ReportsSearchParams> }) {
  const [, params] = await Promise.all([requireSuperAdmin(), searchParams]);
  const tab: Tab = TABS.find((t) => t.id === params.tab)?.id ?? "overview";
  const range = parseReportRange(params.range);
  const days = reportRanges.find((r) => r.id === range)!.days;
  const now = new Date();
  const from = new Date(istStartOfDay(now).getTime() - (days - 1) * DAY_MS);
  const to = istEndOfToday(now);
  const today = todayIst();

  const staff = await db.staffUser.findMany({
    where: { isActive: true, isSuperAdmin: false, id: { notIn: await nonEmployeeIds() } },
    select: { id: true, name: true, jobRole: true },
    orderBy: { name: "asc" },
  });

  // Leads that arrived in the range, and the first call attempt on each (one query for all of them).
  const rangeLeads = await db.lead.findMany({
    where: { createdAt: { gte: from, lt: to } },
    select: { id: true, createdAt: true, assignedToId: true, status: true, source: true },
    orderBy: { createdAt: "desc" },
    take: LEAD_CAP,
  });
  const firstCalls = rangeLeads.length
    ? await db.callLog.groupBy({
        by: ["leadId"],
        where: { direction: "OUTGOING", leadId: { in: rangeLeads.map((l) => l.id) } },
        _min: { startedAt: true },
      })
    : [];
  const firstCallAt = new Map(firstCalls.map((c) => [c.leadId, c._min.startedAt ?? undefined]));
  const delayOf = new Map(rangeLeads.map((l) => [l.id, firstCallDelayMs(l.createdAt, firstCallAt.get(l.id))]));
  const overall = summarizeDelays([...delayOf.values()]);

  const calls = await db.callLog.findMany({
    where: { startedAt: { gte: from, lt: to } },
    select: { userId: true, outcome: true, direction: true, durationSec: true, startedAt: true },
  });
  const callTotals = summarizeCalls(calls);

  const tabLink = (id: string, r = range) => `/super-admin/reports?tab=${id}&range=${r}`;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-ink-900">Reports</h1>
          <p className="mt-1 text-sm text-ink-500">
            The whole team in one place. For source and destination charts see{" "}
            <Link href="/super-admin/lead-report" className="font-semibold text-brand-700 hover:underline">
              Lead Report
            </Link>
            ; for attendance see{" "}
            <Link href="/super-admin/attendance" className="font-semibold text-brand-700 hover:underline">
              Team attendance
            </Link>
            .
          </p>
        </div>
        <div className="flex gap-1 rounded-full bg-ink-50 p-1 text-sm font-semibold">
          {reportRanges.map((r) => (
            <Link key={r.id} href={tabLink(tab, r.id)} className={`rounded-full px-4 py-1.5 transition ${r.id === range ? "bg-white text-brand-700 shadow-sm" : "text-ink-600 hover:text-ink-900"}`}>
              {r.label}
            </Link>
          ))}
        </div>
      </div>

      <nav className="flex flex-wrap gap-1" aria-label="Report sections">
        {TABS.map((t) => (
          <Link key={t.id} href={tabLink(t.id)} className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${t.id === tab ? "bg-brand-50 text-brand-700" : "text-ink-600 hover:bg-ink-50"}`}>
            {t.label}
          </Link>
        ))}
      </nav>

      {tab === "overview" && <Overview {...{ rangeLeads, overall, callTotals, today, now }} />}
      {tab === "team" && <Team {...{ staff, rangeLeads, delayOf, calls, from, to, today, now }} />}
      {tab === "first-call" && <FirstCall {...{ staff, rangeLeads, delayOf, overall }} />}
      {tab === "calls" && <CallsPerDay {...{ staff, calls, from, days }} />}
      {tab === "leads" && <LeadsTab {...{ rangeLeads, now }} />}
    </div>
  );
}

type RangeLead = { id: string; createdAt: Date; assignedToId: string | null; status: string; source: string };
type StaffRow = { id: string; name: string; jobRole: keyof typeof jobRoleLabels | null };
type CallRow = { userId: string; outcome: "CONNECTED" | "NOT_PICKED" | "BUSY" | "SWITCHED_OFF" | "MISSED"; direction: "OUTGOING" | "INCOMING"; durationSec: number | null; startedAt: Date };

// ------------------------------------------------------------------ overview

async function Overview({ rangeLeads, overall, callTotals, today, now }: { rangeLeads: RangeLead[]; overall: ReturnType<typeof summarizeDelays>; callTotals: ReturnType<typeof summarizeCalls>; today: string; now: Date }) {
  const [settings, tracked, here, remote, leave, overdue, unassigned] = await Promise.all([
    getAttendanceSettings(),
    db.staffUser.count({ where: { isActive: true, isSuperAdmin: false } }),
    db.attendance.count({ where: { workDate: asDate(today), user: { isActive: true, isSuperAdmin: false } } }),
    db.remoteSigninRequest.count({ where: { state: "PENDING", expiresAt: { gt: now } } }),
    db.leaveRequest.count({ where: { state: "PENDING" } }),
    db.leadFollowUp.count({ where: { doneAt: null, dueAt: { lt: now } } }),
    db.lead.count({ where: { assignedToId: null, assignedRole: null, status: { in: ["NEW", "ASSIGNED"] } } }),
  ]);
  const converted = rangeLeads.filter((l) => l.status === "CONVERTED").length;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Leads received" value={rangeLeads.length} hint={`${converted} converted so far`} />
        <Tile label="Conversion" value={percent(converted, rangeLeads.length)} hint="of leads received in this period" />
        <Tile label="Typical wait for a first call" value={formatDelay(overall.medianMs)} hint={`${overall.notCalled} not called yet`} tone={overall.notCalled > 0 ? "text-amber-700" : undefined} />
        <Tile label="Calls written down" value={callTotals.total} hint={`${callTotals.connected} connected · ${formatTalkTime(callTotals.talkSeconds)} talk`} />
        <Tile label="Checked in today" value={`${here} of ${tracked}`} hint={settings.shiftStart ? `Shift ${settings.shiftStart} to ${settings.shiftEnd}` : "Shift not set"} />
        <Tile label="Waiting for you" value={remote + leave} hint={`${remote} sign-in, ${leave} leave`} tone={remote + leave > 0 ? "text-amber-700" : undefined} />
        <Tile label="Follow-ups overdue" value={overdue} tone={overdue > 0 ? "text-red-600" : undefined} />
        <Tile label="Leads with no owner" value={unassigned} hint="New or assigned status, nobody holding" tone={unassigned > 0 ? "text-amber-700" : undefined} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------- team

async function Team({ staff, rangeLeads, delayOf, calls, from, to, today, now }: { staff: StaffRow[]; rangeLeads: RangeLead[]; delayOf: Map<string, number | null>; calls: CallRow[]; from: Date; to: Date; today: string; now: Date }) {
  const [openByPerson, assignedInRange, followUps, attendance, settings, holidays, leave] = await Promise.all([
    db.lead.groupBy({ by: ["assignedToId"], where: { assignedToId: { not: null }, status: { in: [...OPEN_STATUSES] } }, _count: { _all: true } }),
    db.lead.groupBy({ by: ["assignedToId"], where: { assignedToId: { not: null }, assignedAt: { gte: from, lt: to } }, _count: { _all: true } }),
    db.leadFollowUp.findMany({ where: { doneAt: null, dueAt: { lt: now } }, select: { lead: { select: { assignedToId: true } } } }),
    db.attendance.findMany({ where: { workDate: asDate(today) } }),
    getAttendanceSettings(),
    holidaySet(today, today),
    approvedLeaveDays(today, today),
  ]);
  const count = (rows: { assignedToId: string | null; _count: { _all: number } }[], id: string) => rows.find((r) => r.assignedToId === id)?._count._all ?? 0;
  const overdueBy = new Map<string, number>();
  for (const f of followUps) if (f.lead.assignedToId) overdueBy.set(f.lead.assignedToId, (overdueBy.get(f.lead.assignedToId) ?? 0) + 1);

  return (
    <Card title="Team status" note="Today's attendance, plus the work in the selected period.">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[60rem] text-left text-sm">
          <thead className="bg-ink-50 text-xs font-semibold text-ink-500">
            <tr>
              <th className="px-5 py-2">Person</th>
              <th className={th}>Today</th>
              <th className={th}>Leads held</th>
              <th className={th}>Given in period</th>
              <th className={th}>Converted</th>
              <th className={th}>Calls</th>
              <th className={th}>Connected</th>
              <th className={th}>Talk time</th>
              <th className={th}>Typical first call</th>
              <th className={th}>Follow-ups overdue</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-100">
            {staff.map((p) => {
              const rec = attendance.find((a) => a.userId === p.id);
              const status = dayStatus({
                date: today,
                today,
                weeklyOff: settings.weeklyOffDays,
                holidays,
                onLeave: leave.get(p.id)?.has(today) ?? false,
                record: rec ? { lateMinutes: rec.lateMinutes, workedMinutes: netWorkedMinutes(rec, now) } : null,
                halfDayBelowHours: settings.halfDayBelowHours,
                trackingFrom: settings.trackingStartsOn,
              });
              const mine = rangeLeads.filter((l) => l.assignedToId === p.id);
              const c = summarizeCalls(calls.filter((x) => x.userId === p.id));
              const delays = mine.map((l) => delayOf.get(l.id)).filter((d): d is number => d != null);
              return (
                <tr key={p.id}>
                  <td className="px-5 py-2">
                    <p className="font-medium text-ink-900">{p.name}</p>
                    <p className="text-xs text-ink-500">{p.jobRole ? jobRoleLabels[p.jobRole] : "Admin"}</p>
                  </td>
                  <td className={td}>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${dayStyle[status]}`}>{status === "upcoming" ? "Not in yet" : dayLabel[status]}</span>
                  </td>
                  <td className={td}>{count(openByPerson, p.id)}</td>
                  <td className={td}>{count(assignedInRange, p.id)}</td>
                  <td className={td}>{mine.filter((l) => l.status === "CONVERTED").length}</td>
                  <td className={td}>{c.total}</td>
                  <td className={td}>{c.connected}</td>
                  <td className={td}>{formatTalkTime(c.talkSeconds)}</td>
                  <td className={td}>{formatDelay(median(delays))}</td>
                  <td className={`${td} ${(overdueBy.get(p.id) ?? 0) > 0 ? "font-semibold text-red-600" : ""}`}>{overdueBy.get(p.id) ?? 0}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

// ------------------------------------------------------------ time to first call

function FirstCall({ staff, rangeLeads, delayOf, overall }: { staff: StaffRow[]; rangeLeads: RangeLead[]; delayOf: Map<string, number | null>; overall: ReturnType<typeof summarizeDelays> }) {
  const max = Math.max(1, ...overall.buckets.map((b) => b.count), overall.notCalled);
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Leads in period" value={rangeLeads.length} />
        <Tile label="Typical wait (median)" value={formatDelay(overall.medianMs)} />
        <Tile label="Average wait" value={formatDelay(overall.averageMs)} />
        <Tile label="Not called yet" value={overall.notCalled} tone={overall.notCalled > 0 ? "text-amber-700" : undefined} />
      </div>
      <Card title="How quickly leads get their first call" note="From the lead arriving to the first call attempt written down on it (any outcome).">
        <ul className="space-y-2 px-5 py-4">
          {[...overall.buckets, { id: "none", label: "No call yet", count: overall.notCalled }].map((b) => (
            <li key={b.id} className="grid grid-cols-[10rem_1fr_3rem] items-center gap-3 text-sm">
              <span className="text-ink-700">{b.label}</span>
              <span className="h-2.5 rounded-full bg-ink-50">
                <span className={`block h-2.5 rounded-full ${b.id === "none" ? "bg-amber-400" : "bg-brand-500"}`} style={{ width: `${(b.count / max) * 100}%` }} />
              </span>
              <span className="text-right font-semibold text-ink-900">{b.count}</span>
            </li>
          ))}
        </ul>
      </Card>
      <Card title="By person" note="Leads currently held by each person that arrived in this period.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] text-left text-sm">
            <thead className="bg-ink-50 text-xs font-semibold text-ink-500">
              <tr>
                <th className="px-5 py-2">Person</th>
                <th className={th}>Leads</th>
                <th className={th}>Called</th>
                <th className={th}>Not called</th>
                <th className={th}>Typical wait</th>
                <th className={th}>Average wait</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {staff.map((p) => {
                const mine = rangeLeads.filter((l) => l.assignedToId === p.id);
                const delays = mine.map((l) => delayOf.get(l.id)).filter((d): d is number => d != null);
                return (
                  <tr key={p.id}>
                    <td className="px-5 py-2 font-medium text-ink-900">{p.name}</td>
                    <td className={td}>{mine.length}</td>
                    <td className={td}>{delays.length}</td>
                    <td className={td}>{mine.length - delays.length}</td>
                    <td className={td}>{formatDelay(median(delays))}</td>
                    <td className={td}>{formatDelay(average(delays))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

// ------------------------------------------------------------- calls per day

function CallsPerDay({ staff, calls, from, days }: { staff: StaffRow[]; calls: CallRow[]; from: Date; days: number }) {
  const dates = eachDay(istDateInput(from), istDateInput(new Date(from.getTime() + (days - 1) * DAY_MS))).reverse();
  const perCell = new Map<string, number>();
  for (const c of calls) {
    const key = `${c.userId}|${istDateInput(c.startedAt)}`;
    perCell.set(key, (perCell.get(key) ?? 0) + 1);
  }
  const short = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <Card title="Calls written down, per person per day" note="Every call a person logged, any outcome. A dash means none.">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-ink-50 text-xs font-semibold text-ink-500">
            <tr>
              <th className="sticky left-0 bg-ink-50 px-5 py-2">Person</th>
              {dates.map((d) => (
                <th key={d} className={`${th} whitespace-nowrap`}>
                  {short(d)}
                </th>
              ))}
              <th className={th}>Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-100">
            {staff.map((p) => (
              <tr key={p.id}>
                <td className="sticky left-0 bg-white px-5 py-2 font-medium text-ink-900">{p.name}</td>
                {dates.map((d) => {
                  const n = perCell.get(`${p.id}|${d}`) ?? 0;
                  return (
                    <td key={d} className={`${td} ${n ? "font-semibold" : "text-ink-300"}`}>
                      {n || "-"}
                    </td>
                  );
                })}
                <td className="px-3 py-2 font-bold text-ink-900">{calls.filter((c) => c.userId === p.id).length}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

// --------------------------------------------------------------------- leads

async function LeadsTab({ rangeLeads, now }: { rangeLeads: RangeLead[]; now: Date }) {
  const [byStatus, untouched, untouchedCount] = await Promise.all([
    db.lead.groupBy({ by: ["status"], _count: { _all: true } }),
    db.lead.findMany({
      where: { status: { in: ["NEW", "ASSIGNED"] }, createdAt: { lt: new Date(now.getTime() - 60 * 60_000) }, callLogs: { none: { direction: "OUTGOING" } } },
      orderBy: { createdAt: "desc" },
      take: 25,
      select: { id: true, name: true, phone: true, source: true, createdAt: true, assignedTo: { select: { name: true } } },
    }),
    db.lead.count({ where: { status: { in: ["NEW", "ASSIGNED"] }, createdAt: { lt: new Date(now.getTime() - 60 * 60_000) }, callLogs: { none: { direction: "OUTGOING" } } } }),
  ]);
  const bySource = new Map<string, number>();
  for (const l of rangeLeads) bySource.set(l.source, (bySource.get(l.source) ?? 0) + 1);
  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="All leads by status" note="Everything in the CRM, not just this period.">
          <ul className="divide-y divide-ink-100">
            {byStatus.map((s) => (
              <li key={s.status} className="flex justify-between px-5 py-2.5 text-sm">
                <span className="text-ink-700">{statusLabels[s.status]}</span>
                <span className="font-semibold text-ink-900">{s._count._all}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Received in this period, by source">
          {bySource.size === 0 ? (
            <p className="px-5 py-6 text-sm text-ink-500">No leads in this period.</p>
          ) : (
            <ul className="divide-y divide-ink-100">
              {[...bySource.entries()].sort((a, b) => b[1] - a[1]).map(([source, n]) => (
                <li key={source} className="flex justify-between px-5 py-2.5 text-sm">
                  <span className="text-ink-700">{sourceLabels[source as keyof typeof sourceLabels] ?? source}</span>
                  <span className="font-semibold text-ink-900">{n}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <Card title={`Leads nobody has called (${untouchedCount})`} note="New or assigned for over an hour with no call attempt written down. The newest 25.">
        {untouched.length === 0 ? (
          <p className="px-5 py-6 text-sm text-ink-500">Every lead has had a call attempt.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[34rem] text-left text-sm">
              <thead className="bg-ink-50 text-xs font-semibold text-ink-500">
                <tr>
                  <th className="px-5 py-2">Lead</th>
                  <th className={th}>Source</th>
                  <th className={th}>Arrived</th>
                  <th className={th}>Held by</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {untouched.map((l) => (
                  <tr key={l.id}>
                    <td className="px-5 py-2">
                      <Link href={`/super-admin/leads/${l.id}`} className="font-medium text-brand-700 hover:underline">
                        {l.name || l.phone || "Lead"}
                      </Link>
                    </td>
                    <td className={td}>{sourceLabels[l.source]}</td>
                    <td className={td}>{ymd(l.createdAt)}</td>
                    <td className={td}>{l.assignedTo?.name ?? "Nobody"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
