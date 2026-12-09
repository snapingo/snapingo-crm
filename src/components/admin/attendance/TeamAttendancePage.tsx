import Link from "next/link";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/dal";
import { asDate, approvedLeaveDays, expireStaleRemoteRequests, getAttendanceSettings, holidaySet, todayIst, trackedUsers, ymd } from "@/lib/attendanceData";
import { dayStatus, eachDay, isRealDate, locationNote, type DayStatus } from "@/lib/attendanceRules";
import { jobRoleLabels } from "@/lib/permissions";
import { DecisionButtons, MarkPresentButton } from "./Forms";
import { leaveForYear } from "@/lib/leaveData";
import { daysBeyondBalance, formatDays, leftThisYear } from "@/lib/leaveBalance";
import { fmtDay, fmtTime, monthRange, monthTitle, shiftMonth, statusLabel, statusStyle } from "./status";
import { netWorkedMinutes, overAllowance, usedByType } from "@/lib/breaks";

// One letter per day in the month grid. A day still to come, today before check-in, and days before tracking stay empty.
const cell: Partial<Record<DayStatus, string>> = { present: "P", late: "L", half_day: "H", leave: "V", holiday: "O", weekly_off: "O", absent: "A" };
const legend: [string, string, DayStatus][] = [["P", "Present", "present"], ["L", "Late", "late"], ["H", "Half day", "half_day"], ["V", "On leave", "leave"], ["O", "Off or holiday", "weekly_off"], ["A", "Absent", "absent"]];

const methodText = { OFFICE_CHECK: "Office", REMOTE_APPROVED: "Approved outside", SELF_CHECK_IN: "Button" } as const;

/** Super Admin's view: requests waiting, who is in today, and a month summary per person. */
export default async function TeamAttendancePage({ searchParams }: { searchParams: Promise<{ d?: string; m?: string }> }) {
  const [, params] = await Promise.all([requireSuperAdmin(), searchParams]);
  const today = todayIst();
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(params.m ?? "") && params.m! <= today.slice(0, 7) ? params.m! : today.slice(0, 7);
  const { from, to } = monthRange(month);
  const date = params.d && isRealDate(params.d) && params.d <= today ? params.d : to < today ? to : today;
  await expireStaleRemoteRequests();

  const now = new Date();
  const [settings, people, remote, leaves, dayRecords, monthRecords, holidays, leaveDays, yearLeave, breakTypes, dayBreaks] = await Promise.all([
    getAttendanceSettings(),
    trackedUsers(),
    db.remoteSigninRequest.findMany({ where: { state: "PENDING" }, include: { user: { select: { name: true } } }, orderBy: { createdAt: "asc" } }),
    db.leaveRequest.findMany({ where: { state: "PENDING" }, include: { user: { select: { name: true } } }, orderBy: { createdAt: "asc" } }),
    db.attendance.findMany({ where: { workDate: asDate(date) } }),
    db.attendance.findMany({ where: { workDate: { gte: asDate(from), lte: asDate(to < today ? to : today) } } }),
    holidaySet(from < date ? from : date, to > date ? to : date),
    approvedLeaveDays(from < date ? from : date, to > date ? to : date),
    leaveForYear(today.slice(0, 4)),
    db.breakType.findMany({ where: { isActive: true }, orderBy: { order: "asc" } }),
    db.breakLog.findMany({ where: { attendance: { workDate: asDate(date) } }, select: { breakTypeId: true, startedAt: true, endedAt: true, attendance: { select: { userId: true } } } }),
  ]);

  // What each waiting leave would cost against the person's paid balance (their other waiting requests count too).
  const pendingByUser = new Map<string, number>();
  for (const l of leaves) pendingByUser.set(l.userId, (pendingByUser.get(l.userId) ?? 0) + l.days);
  const unpaidIfApproved = (l: (typeof leaves)[number]) =>
    daysBeyondBalance(yearLeave.annualDays, (yearLeave.byUser.get(l.userId)?.used ?? 0) + (pendingByUser.get(l.userId) ?? 0) - l.days, l.days);

  const common = { today, weeklyOff: settings.weeklyOffDays, holidays, halfDayBelowHours: settings.halfDayBelowHours, trackingFrom: settings.trackingStartsOn };
  const dayByUser = new Map(dayRecords.map((r) => [r.userId, r]));
  const breaksByUser = new Map<string, typeof dayBreaks>();
  for (const b of dayBreaks) breaksByUser.set(b.attendance.userId, [...(breaksByUser.get(b.attendance.userId) ?? []), b]);
  const board = people.map((p) => {
    const rec = dayByUser.get(p.id);
    const status: DayStatus = dayStatus({
      ...common,
      date,
      onLeave: leaveDays.get(p.id)?.has(date) ?? false,
      record: rec ? { lateMinutes: rec.lateMinutes, workedMinutes: netWorkedMinutes(rec, now) } : null,
    });
    const used = usedByType(breaksByUser.get(p.id) ?? [], now);
    return { person: p, rec, status, breakTotal: [...used.values()].reduce((n, m) => n + m, 0), overBreaks: overAllowance(breakTypes, used) };
  });
  const tally = (s: DayStatus) => board.filter((b) => b.status === s).length;
  const here = board.filter((b) => b.rec).length;

  // Month summary: every working day up to today, per person.
  const recsByUser = new Map<string, Map<string, (typeof monthRecords)[number]>>();
  for (const r of monthRecords) {
    const m = recsByUser.get(r.userId) ?? new Map();
    m.set(ymd(r.workDate), r);
    recsByUser.set(r.userId, m);
  }
  const days = eachDay(from, to < today ? to : today);
  const summary = people.map((p) => {
    const counts: Record<string, number> = {};
    const byDay = new Map<string, DayStatus>();
    let late = 0;
    for (const d of days) {
      const rec = recsByUser.get(p.id)?.get(d);
      const s = dayStatus({
        ...common,
        date: d,
        onLeave: leaveDays.get(p.id)?.has(d) ?? false,
        record: rec ? { lateMinutes: rec.lateMinutes, workedMinutes: netWorkedMinutes(rec, now) } : null,
      });
      counts[s] = (counts[s] ?? 0) + 1;
      byDay.set(d, s);
      if (rec) late += rec.lateMinutes;
    }
    return { person: p, counts, late, byDay };
  });

  const monthDays = eachDay(from, to);
  const waiting = remote.length + leaves.length;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-ink-900">Team attendance</h1>
          <p className="mt-1 text-sm text-ink-500">Who is in, who is late, and what is waiting for you. Super Admins are not listed as absent; they can check in from their own Attendance page.</p>
        </div>
        <div className="flex gap-2 text-sm font-semibold">
          <Link href="/super-admin/attendance/settings" className="rounded-full border border-ink-200 px-4 py-2 text-ink-700 hover:border-brand-400">
            Shift and office
          </Link>
          <Link href="/super-admin/holidays" className="rounded-full border border-ink-200 px-4 py-2 text-ink-700 hover:border-brand-400">
            Holidays
          </Link>
        </div>
      </div>

      {(!settings.shiftStart || settings.officeLat === null) && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          {!settings.shiftStart && <p>The shift time is not set, so nobody is marked late. </p>}
          {settings.officeLat === null && <p>The office location is not saved, so check-ins cannot be confirmed at the office. They are still marked present. </p>}
          <Link href="/super-admin/attendance/settings" className="mt-1 inline-block font-semibold underline">
            Set them now
          </Link>
        </div>
      )}

      <section className="rounded-2xl border border-ink-100 bg-white shadow-sm">
        <h2 className="border-b border-ink-100 px-5 py-4 font-heading text-base font-bold text-ink-900">
          Waiting for you <span className="ml-1 rounded-full bg-ink-100 px-2 text-xs font-bold text-ink-600">{waiting}</span>
        </h2>
        {waiting === 0 ? (
          <p className="px-5 py-6 text-sm text-ink-500">Nothing is waiting.</p>
        ) : (
          <ul className="divide-y divide-ink-100">
            {remote.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
                <div>
                  <p className="font-semibold text-ink-900">
                    {r.user.name} <span className="font-normal text-ink-500">wants to check in from outside</span>
                  </p>
                  <p className="text-ink-600">
                    {r.reason}
                    {r.distanceM !== null && <span className="text-ink-500"> · about {r.distanceM} m from the office</span>}
                    <span className="text-ink-500"> · answer by {fmtTime(r.expiresAt)}</span>
                  </p>
                </div>
                <DecisionButtons kind="remote" id={r.id} />
              </li>
            ))}
            {leaves.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
                <div>
                  <p className="font-semibold text-ink-900">
                    {l.user.name} <span className="font-normal text-ink-500">asks for leave</span>
                  </p>
                  <p className="text-ink-600">
                    {ymd(l.fromDate) === ymd(l.toDate) ? fmtDay(ymd(l.fromDate)) : `${fmtDay(ymd(l.fromDate))} to ${fmtDay(ymd(l.toDate))}`} · {l.days} day{l.days === 1 ? "" : "s"}
                    {l.halfDay ? " (half)" : ""} · {l.reason}
                  </p>
                  <p className={`text-xs ${unpaidIfApproved(l) > 0 ? "font-semibold text-red-600" : "text-ink-500"}`}>
                    {unpaidIfApproved(l) > 0
                      ? `${formatDays(unpaidIfApproved(l))} of this is beyond their ${yearLeave.annualDays} paid days, so it would be unpaid`
                      : `${formatDays(leftThisYear(yearLeave.annualDays, yearLeave.byUser.get(l.userId)?.used ?? 0))} of paid leave left this year`}
                  </p>
                </div>
                <DecisionButtons kind="leave" id={l.id} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-ink-100 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-100 px-5 py-4">
          <h2 className="font-heading text-base font-bold text-ink-900">{monthTitle(month)}, day by day</h2>
          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
            <Link href={`/super-admin/attendance?m=${shiftMonth(month, -1)}`} className="rounded-full border border-ink-200 px-3 py-1.5 text-ink-700 hover:border-brand-400">
              Previous
            </Link>
            <form className="flex items-center gap-2" method="get">
              <input key={month} type="month" name="m" defaultValue={month} max={today.slice(0, 7)} className="rounded-xl border border-ink-200 px-3 py-1.5" aria-label="Month" />
              <button className="rounded-full border border-ink-200 px-3 py-1.5 text-ink-700 hover:border-brand-400">Show</button>
            </form>
            {month < today.slice(0, 7) && (
              <Link href={`/super-admin/attendance?m=${shiftMonth(month, 1)}`} className="rounded-full border border-ink-200 px-3 py-1.5 text-ink-700 hover:border-brand-400">
                Next
              </Link>
            )}
          </div>
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 border-b border-ink-100 px-5 py-3 text-xs text-ink-500">
          {legend.map(([letter, label, status]) => (
            <li key={letter} className="flex items-center gap-1.5">
              <span className={`grid h-5 w-5 place-items-center rounded text-[11px] font-bold ${statusStyle[status]}`}>{letter}</span>
              {label}
            </li>
          ))}
          <li>Click a date or a letter to see that day&apos;s times.</li>
        </ul>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead className="bg-ink-50 text-xs font-semibold text-ink-500">
              <tr>
                <th className="sticky left-0 z-10 bg-ink-50 px-5 py-2 text-left">Person</th>
                {monthDays.map((d) => (
                  <th key={d} className={`min-w-8 px-0.5 py-2 text-center ${d === date ? "bg-brand-100 text-brand-700" : ""}`}>
                    {d <= today ? (
                      <Link href={`/super-admin/attendance?m=${month}&d=${d}#day`} title={fmtDay(d)} className="block hover:text-brand-700">
                        {Number(d.slice(8))}
                      </Link>
                    ) : (
                      Number(d.slice(8))
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {summary.map(({ person, byDay }) => (
                <tr key={person.id}>
                  <td className="sticky left-0 z-10 whitespace-nowrap bg-white px-5 py-1.5 font-medium text-ink-900">{person.name}</td>
                  {monthDays.map((d) => {
                    const status = byDay.get(d);
                    const letter = status && cell[status];
                    return (
                      <td key={d} className="px-0.5 py-1 text-center">
                        {status && letter ? (
                          <Link href={`/super-admin/attendance?m=${month}&d=${d}#day`} title={`${person.name}, ${fmtDay(d)}: ${statusLabel[status]}`} className={`mx-auto grid h-7 w-7 place-items-center rounded text-xs font-bold ${statusStyle[status]}`}>
                            {letter}
                          </Link>
                        ) : null}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section id="day" className="rounded-2xl border border-ink-100 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-100 px-5 py-4">
          <h2 className="font-heading text-base font-bold text-ink-900">{date === today ? "Today" : fmtDay(date)}</h2>
          <form className="flex items-center gap-2 text-sm" method="get">
            <input type="hidden" name="m" value={month} />
            <input type="date" name="d" defaultValue={date} max={today} className="rounded-xl border border-ink-200 px-3 py-1.5" aria-label="Day" />
            <button className="rounded-full border border-ink-200 px-3 py-1.5 font-semibold text-ink-700 hover:border-brand-400">Show</button>
          </form>
        </div>
        <p className="border-b border-ink-100 px-5 py-3 text-sm text-ink-600">
          {here} in · {tally("late")} late · {tally("absent")} absent · {tally("leave")} on leave
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead className="bg-ink-50 text-xs font-semibold text-ink-500">
              <tr>
                <th className="px-5 py-2">Person</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">In</th>
                <th className="px-3 py-2">Out</th>
                <th className="px-3 py-2">Late</th>
                <th className="px-3 py-2">Breaks</th>
                <th className="px-3 py-2">How</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {board.map(({ person, rec, status, breakTotal, overBreaks }) => (
                <tr key={person.id}>
                  <td className="px-5 py-2">
                    <p className="font-medium text-ink-900">{person.name}</p>
                    <p className="text-xs text-ink-500">{person.jobRole ? jobRoleLabels[person.jobRole] : "Admin"}</p>
                  </td>
                  <td className="px-3 py-2">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusStyle[status]}`}>{status === "upcoming" ? "Not in yet" : statusLabel[status]}</span>
                  </td>
                  <td className="px-3 py-2 text-ink-600">
                    {rec ? fmtTime(rec.checkInAt) : status === "leave" || status === "holiday" || status === "weekly_off" ? "-" : <MarkPresentButton userId={person.id} date={date} />}
                  </td>
                  <td className="px-3 py-2 text-ink-600">{rec?.checkOutAt ? fmtTime(rec.checkOutAt) : "-"}</td>
                  <td className="px-3 py-2 text-ink-600">{rec && rec.lateMinutes > 0 ? `${rec.lateMinutes} min` : "-"}</td>
                  <td className={`px-3 py-2 ${overBreaks.length > 0 ? "font-semibold text-red-600" : "text-ink-600"}`}>
                    {breakTotal > 0 ? `${breakTotal} min` : "-"}
                    {overBreaks.map((o) => (
                      <span key={o.name} className="block text-xs font-normal">
                        {o.name} {o.over} min over
                      </span>
                    ))}
                  </td>
                  <td className="px-3 py-2 text-ink-600">
                    {rec ? methodText[rec.method] : "-"}
                    {rec && locationNote(rec) && <span className="block text-xs font-semibold text-amber-700">{locationNote(rec)}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl border border-ink-100 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-100 px-5 py-4">
          <h2 className="font-heading text-base font-bold text-ink-900">{monthTitle(month)}, person by person</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead className="bg-ink-50 text-xs font-semibold text-ink-500">
              <tr>
                <th className="px-5 py-2">Person</th>
                <th className="px-3 py-2">Present</th>
                <th className="px-3 py-2">Late</th>
                <th className="px-3 py-2">Half day</th>
                <th className="px-3 py-2">Absent</th>
                <th className="px-3 py-2">Leave</th>
                <th className="px-3 py-2">Minutes late</th>
                <th className="px-3 py-2">Paid leave left</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {summary.map(({ person, counts, late }) => (
                <tr key={person.id}>
                  <td className="px-5 py-2 font-medium text-ink-900">{person.name}</td>
                  <td className="px-3 py-2 text-ink-600">{counts.present ?? 0}</td>
                  <td className="px-3 py-2 text-ink-600">{counts.late ?? 0}</td>
                  <td className="px-3 py-2 text-ink-600">{counts.half_day ?? 0}</td>
                  <td className={`px-3 py-2 ${(counts.absent ?? 0) > 0 ? "font-semibold text-red-600" : "text-ink-600"}`}>{counts.absent ?? 0}</td>
                  <td className="px-3 py-2 text-ink-600">{counts.leave ?? 0}</td>
                  <td className="px-3 py-2 text-ink-600">{late}</td>
                  <td className="px-3 py-2 text-ink-600">{leftThisYear(yearLeave.annualDays, yearLeave.byUser.get(person.id)?.used ?? 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
