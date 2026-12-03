import Link from "next/link";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/dal";
import { todayIst, asDate, nonEmployeeIds } from "@/lib/attendanceData";
import { formatTalkTime, outcomeLabels, summarizeCalls } from "@/lib/callLog";
import { netWorkedMinutes } from "@/lib/breaks";
import { jobRoleLabels } from "@/lib/permissions";
import { noteStatusLabels } from "@/components/admin/leads/statusStyles";
import { dayBounds, nowLabels, nowState, pickDay, shiftDay, type NowState } from "@/lib/teamDay";
import AutoRefresh from "@/components/admin/AutoRefresh";

const time = (d: Date) => d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const hours = (minutes: number) => `${Math.floor(minutes / 60)}h ${String(Math.round(minutes % 60)).padStart(2, "0")}m`;
const leadName = (l: { name: string | null; phone: string | null } | null) => l?.name || l?.phone || "a lead";

const nowStyle: Record<NowState, string> = {
  online: "bg-emerald-50 text-emerald-700",
  on_break: "bg-amber-50 text-amber-800",
  idle: "bg-ink-100 text-ink-600",
  checked_out: "bg-ink-50 text-ink-500",
  not_checked_in: "bg-red-50 text-red-700",
};

type Entry = { at: Date; kind: string; text: string; detail?: string | null; leadId?: string | null };

// The whole team's day on one screen, and each person's day entry by entry.
export default async function DailyReportPage({ searchParams }: { searchParams: Promise<{ date?: string; person?: string }> }) {
  const [, params] = await Promise.all([requireSuperAdmin(), searchParams]);
  const today = todayIst();
  const day = pickDay(params.date, today);
  const isToday = day === today;
  const { from, to } = dayBounds(day);
  const when = { gte: from, lt: to };
  const now = new Date();
  const lead = { select: { id: true, name: true, phone: true } };

  const exempt = await nonEmployeeIds();
  const [users, records, calls, notes, followUps, payments] = await Promise.all([
    db.staffUser.findMany({ where: { id: { notIn: exempt } }, select: { id: true, name: true, role: true, jobRole: true, isSuperAdmin: true, isActive: true }, orderBy: { name: "asc" } }),
    db.attendance.findMany({ where: { workDate: asDate(day) }, include: { breaks: { include: { breakType: { select: { name: true } } } } } }),
    db.callLog.findMany({ where: { startedAt: when }, include: { lead } }),
    db.leadNote.findMany({ where: { createdAt: when }, include: { lead } }),
    db.leadFollowUp.findMany({ where: { createdAt: when }, include: { lead } }),
    db.payment.findMany({ where: { createdAt: when, booking: { deletedAt: null } }, include: { booking: { select: { id: true, travelerName: true } } } }),
  ]);

  const recordOf = new Map(records.map((r) => [r.userId, r]));
  const rows = users
    .map((u) => {
      const record = recordOf.get(u.id) ?? null;
      const mine = calls.filter((c) => c.userId === u.id);
      const myNotes = notes.filter((n) => n.authorId === u.id);
      const myFollowUps = followUps.filter((f) => f.createdById === u.id);
      const myPayments = payments.filter((p) => p.recordedById === u.id);
      const leadsWorked = new Set([...mine, ...myNotes, ...myFollowUps].map((x) => x.leadId).filter(Boolean)).size;
      return {
        ...u,
        record,
        state: nowState(record && { ...record, onBreak: record.breaks.some((b) => !b.endedAt) }, now),
        summary: summarizeCalls(mine),
        mine,
        myNotes,
        myFollowUps,
        myPayments,
        leadsWorked,
        collected: myPayments.reduce((sum, p) => sum + p.amount, 0),
        active: Boolean(record || mine.length || myNotes.length || myFollowUps.length || myPayments.length),
      };
    })
    // Super Admins, and accounts since switched off, are listed only on a day they did something.
    .filter((r) => r.active || (r.isActive && !r.isSuperAdmin));

  const chosen = rows.find((r) => r.id === params.person);
  const timeline: Entry[] = [];
  if (chosen) {
    const r = chosen.record;
    if (r) {
      timeline.push({ at: r.checkInAt, kind: "Check in", text: r.lateMinutes > 0 ? `Checked in, ${r.lateMinutes} min late` : "Checked in" });
      for (const b of r.breaks) {
        timeline.push({ at: b.startedAt, kind: "Break", text: `${b.breakType.name} break ${b.endedAt ? `till ${time(b.endedAt)}` : "(still on it)"}` });
      }
      if (r.checkOutAt) timeline.push({ at: r.checkOutAt, kind: "Check out", text: "Checked out" });
    }
    for (const c of chosen.mine) {
      timeline.push({
        at: c.startedAt,
        kind: "Call",
        text: `${c.direction === "OUTGOING" ? "Called" : "Call from"} ${c.lead ? leadName(c.lead) : c.counterparty}: ${outcomeLabels[c.outcome]}${c.durationSec ? `, ${formatTalkTime(c.durationSec)}` : ""}`,
        detail: c.note,
        leadId: c.leadId,
      });
    }
    for (const n of chosen.myNotes) {
      timeline.push({ at: n.createdAt, kind: "Note", text: `${leadName(n.lead)}${n.status ? ` · ${noteStatusLabels[n.status]}` : ""}`, detail: n.body, leadId: n.leadId });
    }
    for (const f of chosen.myFollowUps) {
      timeline.push({
        at: f.createdAt,
        kind: "Follow-up",
        text: `Will call ${leadName(f.lead)} on ${f.dueAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}, ${time(f.dueAt)}`,
        detail: f.note,
        leadId: f.leadId,
      });
    }
    for (const p of chosen.myPayments) {
      timeline.push({ at: p.createdAt, kind: "Payment", text: `Recorded ₹${p.amount.toLocaleString("en-IN")} from ${p.booking.travelerName} (${p.mode})` });
    }
    timeline.sort((a, b) => a.at.getTime() - b.at.getTime());
  }

  const href = (d: string, person?: string) => {
    const qs = new URLSearchParams();
    if (d !== today) qs.set("date", d);
    if (person) qs.set("person", person);
    return `/super-admin/daily-report${qs.size ? `?${qs}` : ""}`;
  };
  const total = summarizeCalls(calls);
  const th = "px-3 py-3";
  const td = "px-3 py-3 text-ink-700";

  return (
    <div className="mx-auto max-w-6xl">
      {isToday && <AutoRefresh />}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-ink-900">Daily Team Report</h1>
          <p className="mt-1 text-sm text-ink-500">
            {from.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" })} · {total.total} calls,{" "}
            {total.connected} connected, {formatTalkTime(total.talkSeconds)} talk time
          </p>
        </div>
        <form className="flex flex-wrap items-center gap-2 text-sm" action="/super-admin/daily-report" data-no-draft>
          <Link href={href(shiftDay(day, -1), chosen?.id)} className="rounded-full border border-ink-200 px-3 py-1.5 font-semibold text-ink-700">
            ← Previous
          </Link>
          <input key={day} type="date" name="date" defaultValue={day} max={today} aria-label="Report date" className="rounded-xl border border-ink-200 px-3 py-1.5" />
          {chosen && <input type="hidden" name="person" value={chosen.id} />}
          <button type="submit" className="rounded-full bg-brand-600 px-4 py-1.5 font-semibold text-white">
            Show
          </button>
          {!isToday && (
            <Link href={href(shiftDay(day, 1), chosen?.id)} className="rounded-full border border-ink-200 px-3 py-1.5 font-semibold text-ink-700">
              Next →
            </Link>
          )}
        </form>
      </div>

      <div className="mt-5 overflow-x-auto rounded-2xl border border-ink-100 bg-white shadow-sm">
        <table className="w-full min-w-[980px] text-left text-sm">
          <thead>
            <tr className="border-b border-ink-100 text-xs font-bold uppercase tracking-wide text-ink-500">
              <th className={th}>Person</th>
              {isToday && <th className={th}>Now</th>}
              <th className={th}>In / Out</th>
              <th className={th}>Worked</th>
              <th className={th}>Calls</th>
              <th className={th}>Connected</th>
              <th className={th}>Not reached</th>
              <th className={th}>Talk time</th>
              <th className={th}>Leads worked</th>
              <th className={th}>Notes</th>
              <th className={th}>Follow-ups set</th>
              <th className={th}>Payments</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={`border-b border-ink-50 last:border-0 ${r.id === chosen?.id ? "bg-brand-50/60" : "hover:bg-ink-50/60"}`}>
                <td className={th}>
                  <Link href={href(day, r.id)} className="font-semibold text-brand-700 hover:underline">
                    {r.name}
                  </Link>
                  <p className="text-xs text-ink-500">{r.jobRole ? jobRoleLabels[r.jobRole] : "Admin"}</p>
                </td>
                {isToday && (
                  <td className={th}>
                    <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold ${nowStyle[r.state]}`}>{nowLabels[r.state]}</span>
                  </td>
                )}
                <td className={`${td} whitespace-nowrap`}>
                  {r.record ? `${time(r.record.checkInAt)} / ${r.record.checkOutAt ? time(r.record.checkOutAt) : "-"}` : "No check-in"}
                </td>
                <td className={td}>{r.record && (r.record.checkOutAt || isToday) ? hours(netWorkedMinutes(r.record, now) ?? 0) : "-"}</td>
                <td className={`${td} font-semibold`}>{r.summary.total}</td>
                <td className={td}>{r.summary.connected}</td>
                <td className={td}>{r.summary.notPicked + r.summary.busy + r.summary.switchedOff}</td>
                <td className={td}>{formatTalkTime(r.summary.talkSeconds)}</td>
                <td className={td}>{r.leadsWorked}</td>
                <td className={td}>{r.myNotes.length}</td>
                <td className={td}>{r.myFollowUps.length}</td>
                <td className={td}>{r.collected ? `₹${r.collected.toLocaleString("en-IN")}` : "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!chosen ? (
        <p className="mt-4 text-sm text-ink-500">Click a name to see everything that person did on this day.</p>
      ) : (
        <section className="mt-8">
          <h2 className="font-heading text-lg font-bold text-ink-900">{chosen.name}: the day in order</h2>
          {timeline.length === 0 ? (
            <p className="mt-3 rounded-2xl border border-dashed border-ink-200 bg-white p-6 text-center text-sm text-ink-500">Nothing recorded on this day.</p>
          ) : (
            <ol className="mt-3 divide-y divide-ink-100 rounded-2xl border border-ink-100 bg-white shadow-sm">
              {timeline.map((e, i) => (
                <li key={i} className="flex gap-3 px-4 py-3 text-sm">
                  <span className="w-20 shrink-0 tabular-nums text-ink-500">{time(e.at)}</span>
                  <span className="w-20 shrink-0 text-xs font-bold uppercase text-ink-400">{e.kind}</span>
                  <div className="min-w-0">
                    {e.leadId ? (
                      <Link href={`/super-admin/leads/${e.leadId}`} className="text-ink-900 hover:text-brand-700 hover:underline">
                        {e.text}
                      </Link>
                    ) : (
                      <p className="text-ink-900">{e.text}</p>
                    )}
                    {e.detail && <p className="mt-0.5 whitespace-pre-line text-ink-600">{e.detail}</p>}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
    </div>
  );
}
