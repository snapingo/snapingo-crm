import Link from "next/link";
import { ArrowRight, CalendarCheck, CheckCircle2, PhoneCall, UserPlus, Wallet } from "lucide-react";
import { statusLabel, statusStyle } from "@/components/admin/attendance/status";
import { jobRoleLabels } from "@/lib/permissions";
import { barPercent } from "@/lib/todayBoard";
import type { TodayBoard as Board } from "@/lib/superAdminToday";
import { portals } from "@/lib/portals/registry";

const clock = (at: Date) => at.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });
const longDate = (now: Date) => now.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long", year: "numeric" });
const dayText = (ymd: string) => new Date(`${ymd}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" });
const shortDay = (ymd: string) => new Date(`${ymd}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", weekday: "short" });

function Attention({ href, count, label, hint }: { href: string; count: number; label: string; hint: string }) {
  const clear = count === 0;
  return (
    <Link
      href={href}
      className={`group flex items-start justify-between gap-3 rounded-2xl border p-4 transition hover:shadow-sm ${clear ? "border-ink-100 bg-white" : "border-amber-200 bg-amber-50"}`}
    >
      <div>
        <p className={`font-heading text-3xl font-bold ${clear ? "text-emerald-600" : "text-amber-700"}`}>{count}</p>
        <p className="mt-1 text-sm font-semibold text-ink-900">{label}</p>
        <p className="mt-0.5 text-xs text-ink-500">{clear ? "All clear" : hint}</p>
      </div>
      {clear ? <CheckCircle2 className="mt-1 h-5 w-5 shrink-0 text-emerald-500" aria-hidden /> : <ArrowRight className="mt-1 h-5 w-5 shrink-0 text-amber-700 transition group-hover:translate-x-0.5" aria-hidden />}
    </Link>
  );
}

function Tile({ value, label, tone = "text-ink-900" }: { value: number; label: string; tone?: string }) {
  return (
    <div className="rounded-xl bg-ink-50/70 px-4 py-3">
      <p className={`font-heading text-2xl font-bold ${tone}`}>{value}</p>
      <p className="text-xs text-ink-500">{label}</p>
    </div>
  );
}

function Bars({ title, days, values, color }: { title: string; days: string[]; values: number[]; color: string }) {
  const max = Math.max(...values, 0);
  return (
    <div>
      <p className="text-sm font-semibold text-ink-900">
        {title} <span className="font-normal text-ink-500">({values.reduce((n, v) => n + v, 0)} in 7 days)</span>
      </p>
      <div className="mt-3 flex h-28 items-end gap-2" role="img" aria-label={`${title}: ${days.map((d, i) => `${shortDay(d)} ${values[i]}`).join(", ")}`}>
        {values.map((v, i) => (
          <div key={days[i]} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
            <span className="text-xs font-semibold text-ink-700">{v}</span>
            <div className={`w-full rounded-t ${color}`} style={{ height: `${barPercent(v, max)}%` }} />
            <span className="text-[11px] text-ink-500">{shortDay(days[i])}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function TodayBoard({ board }: { board: Board }) {
  const { attention, attendance, sales, team, trend } = board;
  const roleOf = (t: Board["team"][number]) => (t.role === "ADMIN" ? "Admin" : t.jobRole ? jobRoleLabels[t.jobRole as keyof typeof jobRoleLabels] : "Staff");

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-ink-900">Today</h1>
        <p className="mt-1 text-sm text-ink-500">{longDate(board.now)}</p>
      </div>

      <section aria-label="Needs your attention" className="grid gap-3 sm:grid-cols-3">
        <Attention href="/super-admin/attendance" count={attention.approvals} label="Approvals waiting" hint="Leave and sign-in-from-outside requests" />
        <Attention href="/super-admin/leads?status=NEW" count={attention.unassigned} label="New leads, nobody assigned" hint="Give them to someone" />
        <Attention href="/super-admin/follow-ups" count={attention.overdue} label="Follow-ups overdue" hint="The time passed and they are not done" />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-ink-100 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-heading text-base font-bold text-ink-900">
              <CalendarCheck className="h-4 w-4 text-brand-600" aria-hidden />
              Attendance today
            </h2>
            <Link href="/super-admin/attendance" className="text-sm font-semibold text-brand-700 hover:underline">
              Open
            </Link>
          </div>
          {attendance.notStarted ? (
            <p className="mt-3 rounded-xl bg-ink-50/70 p-4 text-sm text-ink-600">Attendance starts on {dayText(attendance.startsOn!)}. Nobody is marked absent before that.</p>
          ) : attendance.nonWorking ? (
            <p className="mt-3 rounded-xl bg-ink-50/70 p-4 text-sm text-ink-600">Today is a day off.</p>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Tile value={attendance.here} label={`Checked in of ${attendance.total}`} tone="text-emerald-600" />
              <Tile value={attendance.late} label="Late" tone={attendance.late > 0 ? "text-amber-700" : undefined} />
              <Tile value={attendance.notInYet} label="Not in yet" />
              <Tile value={attendance.onLeave} label="On leave" />
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-ink-100 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 font-heading text-base font-bold text-ink-900">
            <Wallet className="h-4 w-4 text-brand-600" aria-hidden />
            Sales today
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Tile value={sales.newLeads} label="New leads" />
            <Tile value={sales.calls} label={`Calls (${sales.connected} connected)`} />
            <Tile value={sales.bookings} label="Bookings made" />
          </div>
        </section>
      </div>

      <section className="rounded-2xl border border-ink-100 bg-white shadow-sm">
        <div className="flex items-center justify-between gap-2 p-5 pb-3">
          <h2 className="font-heading text-base font-bold text-ink-900">Team</h2>
          <Link href="/super-admin/reports?tab=team" className="text-sm font-semibold text-brand-700 hover:underline">
            Full report
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-ink-50 text-xs text-ink-500">
              <tr>
                <th className="px-4 py-2 font-semibold">Person</th>
                <th className="px-3 py-2 font-semibold">Today</th>
                <th className="px-3 py-2 font-semibold">Checked in</th>
                <th className="px-3 py-2 font-semibold">Open leads</th>
                <th className="px-3 py-2 font-semibold">Follow-ups due</th>
                <th className="px-3 py-2 font-semibold">Calls today</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {team.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-ink-500">
                    No staff accounts yet.
                  </td>
                </tr>
              )}
              {team.map((t) => (
                <tr key={t.id}>
                  <td className="px-4 py-2">
                    <p className="font-semibold text-ink-900">{t.name}</p>
                    <p className="text-xs text-ink-500">{roleOf(t)}</p>
                  </td>
                  <td className="px-3 py-2">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusStyle[t.status]}`}>{t.status === "upcoming" ? "Not in yet" : statusLabel[t.status]}</span>
                  </td>
                  <td className="px-3 py-2 text-ink-600">
                    {t.checkInAt ? clock(t.checkInAt) : "-"}
                    {t.lateMinutes > 0 && <span className="block text-xs text-amber-700">{t.lateMinutes} min late</span>}
                  </td>
                  <td className="px-3 py-2 text-ink-700">{t.openLeads}</td>
                  <td className={`px-3 py-2 ${t.followUpsDue > 0 ? "font-semibold text-amber-700" : "text-ink-700"}`}>{t.followUpsDue}</td>
                  <td className="px-3 py-2 text-ink-700">
                    {t.calls}
                    {t.calls > 0 && <span className="text-xs text-ink-500"> ({t.connected} connected)</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl border border-ink-100 bg-white p-5 shadow-sm">
        <h2 className="flex items-center gap-2 font-heading text-base font-bold text-ink-900">
          <UserPlus className="h-4 w-4 text-brand-600" aria-hidden />
          <PhoneCall className="-ml-1 h-4 w-4 text-brand-600" aria-hidden />
          Last 7 days
        </h2>
        <div className="mt-4 grid gap-8 sm:grid-cols-2">
          <Bars title="New leads" days={trend.days} values={trend.leads} color="bg-brand-500" />
          <Bars title="Calls made" days={trend.days} values={trend.calls} color="bg-emerald-500" />
        </div>
      </section>

      <nav aria-label="Portals" className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        <span className="text-ink-500">Open a portal:</span>
        {portals.map((p) => (
          <Link key={p.id} href={p.basePath} className="font-semibold text-brand-700 hover:underline">
            {p.label}
          </Link>
        ))}
        <Link href="/super-admin/portals" className="font-semibold text-brand-700 hover:underline">
          Portals &amp; Modules
        </Link>
      </nav>
    </div>
  );
}
