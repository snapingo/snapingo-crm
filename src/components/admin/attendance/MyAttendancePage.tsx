import Link from "next/link";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/dal";
import { asDate, approvedLeaveDays, expireStaleRemoteRequests, getAttendanceSettings, holidaySet, nonEmployeeIds, todayIst, ymd } from "@/lib/attendanceData";
import { dayStatus, eachDay } from "@/lib/attendanceRules";
import MyDayCard, { type MyDay } from "./MyDayCard";
import { LeaveForm, WithdrawLeave } from "./Forms";
import { leaveForYear, pendingLeaveDays } from "@/lib/leaveData";
import { formatDays, leftThisYear } from "@/lib/leaveBalance";
import { fmtDay, fmtTime, monthRange, monthTitle, shiftMonth, statusLabel, statusStyle } from "./status";
import { netWorkedMinutes, usedByType } from "@/lib/breaks";

const leaveStateStyle = {
  PENDING: "bg-amber-50 text-amber-700",
  APPROVED: "bg-emerald-50 text-emerald-700",
  REJECTED: "bg-red-50 text-red-700",
  CANCELLED: "bg-ink-50 text-ink-500",
  EXPIRED: "bg-ink-50 text-ink-500",
} as const;

/** One person's own attendance: today's check-in, this month day by day, and their leave. */
export default async function MyAttendancePage({ basePath, searchParams }: { basePath: string; searchParams: Promise<{ m?: string }> }) {
  const [session, params] = await Promise.all([requireSession(["ADMIN", "STAFF"]), searchParams]);
  if ((await nonEmployeeIds()).includes(session.userId)) {
    return <p className="mx-auto max-w-4xl text-sm text-ink-500">Attendance is not kept for your account.</p>;
  }
  const today = todayIst();
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(params.m ?? "") ? params.m! : today.slice(0, 7);
  const { from, to } = monthRange(month);
  await expireStaleRemoteRequests();

  const [user, settings, records, holidays, leaveDays, leaves, request, yearLeave, pendingDays, breakTypes] = await Promise.all([
    db.staffUser.findUnique({ where: { id: session.userId }, select: { isSuperAdmin: true } }),
    getAttendanceSettings(),
    db.attendance.findMany({ where: { userId: session.userId, workDate: { gte: asDate(from), lte: asDate(to) } } }),
    holidaySet(from, to),
    approvedLeaveDays(from, to, session.userId),
    db.leaveRequest.findMany({ where: { userId: session.userId }, orderBy: { createdAt: "desc" }, take: 8 }),
    db.remoteSigninRequest.findFirst({ where: { userId: session.userId, workDate: asDate(today) }, orderBy: { createdAt: "desc" } }),
    leaveForYear(today.slice(0, 4), [session.userId]),
    pendingLeaveDays(session.userId, today.slice(0, 4)),
    db.breakType.findMany({ where: { isActive: true }, orderBy: { order: "asc" } }),
  ]);
  const used = yearLeave.byUser.get(session.userId)?.used ?? 0;

  const now = new Date();
  const byDate = new Map(records.map((r) => [ymd(r.workDate), r]));
  const todayRecord = byDate.get(today) ?? (await db.attendance.findUnique({ where: { userId_workDate: { userId: session.userId, workDate: asDate(today) } } }));
  const myLeave = leaveDays.get(session.userId) ?? new Set<string>();

  const todaysBreaks = todayRecord ? await db.breakLog.findMany({ where: { attendanceId: todayRecord.id }, select: { breakTypeId: true, startedAt: true, endedAt: true } }) : [];
  const usedToday = usedByType(todaysBreaks, now);
  const running = todaysBreaks.find((b) => b.endedAt === null);
  const runningType = running ? breakTypes.find((t) => t.id === running.breakTypeId) : undefined;

  const day: MyDay = {
    checkInAt: todayRecord?.checkInAt.toISOString() ?? null,
    checkOutAt: todayRecord?.checkOutAt?.toISOString() ?? null,
    lateMinutes: todayRecord?.lateMinutes ?? 0,
    method: todayRecord?.method ?? null,
    anywhere: !!user?.isSuperAdmin,
    remote: !request ? "none" : request.state === "PENDING" ? "pending" : request.state === "APPROVED" ? "approved" : request.state === "REJECTED" ? "rejected" : "none",
    shift: settings.shiftStart && settings.shiftEnd ? `${settings.shiftStart} to ${settings.shiftEnd}` : null,
    officeSet: settings.officeLat !== null && settings.officeLng !== null,
    breaks: {
      types: breakTypes.map((t) => ({ id: t.id, name: t.name, allowed: t.allowedMinutes, used: usedToday.get(t.id) ?? 0 })),
      running: running && runningType ? { typeName: runningType.name, startedAtIso: running.startedAt.toISOString(), allowed: runningType.allowedMinutes, used: usedToday.get(runningType.id) ?? 0 } : null,
    },
  };

  const lastDay = to < today ? to : today;
  const days = month > today.slice(0, 7) ? [] : eachDay(from, lastDay).reverse();
  const rows = days.map((date) => {
    const rec = byDate.get(date);
    const status = dayStatus({
      date,
      today,
      weeklyOff: settings.weeklyOffDays,
      holidays,
      onLeave: myLeave.has(date),
      record: rec ? { lateMinutes: rec.lateMinutes, workedMinutes: netWorkedMinutes(rec, now) } : null,
      halfDayBelowHours: settings.halfDayBelowHours,
      trackingFrom: settings.trackingStartsOn,
    });
    return { date, rec, status };
  });
  const count = (s: string) => rows.filter((r) => r.status === s).length;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-ink-900">Attendance</h1>
        <p className="mt-1 text-sm text-ink-500">Check in, see your month, and ask for leave. Times are India time.</p>
      </div>

      <MyDayCard day={day} />

      <section className="rounded-2xl border border-ink-100 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-100 px-5 py-4">
          <h2 className="font-heading text-base font-bold text-ink-900">{monthTitle(month)}</h2>
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Link href={`${basePath}/attendance?m=${shiftMonth(month, -1)}`} className="rounded-full border border-ink-200 px-3 py-1 text-ink-700 hover:border-brand-400">
              Previous
            </Link>
            {month < today.slice(0, 7) && (
              <Link href={`${basePath}/attendance?m=${shiftMonth(month, 1)}`} className="rounded-full border border-ink-200 px-3 py-1 text-ink-700 hover:border-brand-400">
                Next
              </Link>
            )}
          </div>
        </div>
        <p className="border-b border-ink-100 px-5 py-3 text-sm text-ink-600">
          {count("present")} present · {count("late")} late · {count("half_day")} half day · {count("absent")} absent · {count("leave")} on leave
        </p>
        {rows.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-ink-500">Nothing to show for this month yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[30rem] text-left text-sm">
              <thead className="bg-ink-50 text-xs font-semibold text-ink-500">
                <tr>
                  <th className="px-5 py-2">Day</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">In</th>
                  <th className="px-3 py-2">Out</th>
                  <th className="px-3 py-2">Late</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {rows.map(({ date, rec, status }) => (
                  <tr key={date}>
                    <td className="px-5 py-2 text-ink-900">{fmtDay(date)}</td>
                    <td className="px-3 py-2">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusStyle[status]}`}>{statusLabel[status]}</span>
                    </td>
                    <td className="px-3 py-2 text-ink-600">{rec ? fmtTime(rec.checkInAt) : "-"}</td>
                    <td className="px-3 py-2 text-ink-600">{rec?.checkOutAt ? fmtTime(rec.checkOutAt) : "-"}</td>
                    <td className="px-3 py-2 text-ink-600">{rec && rec.lateMinutes > 0 ? `${rec.lateMinutes} min` : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-ink-100 bg-white p-5 shadow-sm">
          <h2 className="font-heading text-base font-bold text-ink-900">Ask for leave</h2>
          <p className="mt-1 text-sm font-semibold text-ink-900">
            {formatDays(leftThisYear(yearLeave.annualDays, used))} paid leave left this year
            <span className="font-normal text-ink-500"> (of {yearLeave.annualDays}; {formatDays(used)} taken{pendingDays > 0 ? `, ${formatDays(pendingDays)} waiting` : ""})</span>
          </p>
          <p className="mb-3 mt-1 text-sm text-ink-500">Weekly offs and holidays are not counted. Leave beyond your paid days can still be asked for, but it is unpaid. A Super Admin answers it.</p>
          <LeaveForm today={today} />
        </section>
        <section className="rounded-2xl border border-ink-100 bg-white p-5 shadow-sm">
          <h2 className="font-heading text-base font-bold text-ink-900">Your leave</h2>
          {leaves.length === 0 ? (
            <p className="mt-3 text-sm text-ink-500">No leave requests yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-ink-100">
              {leaves.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                  <div>
                    <p className="font-medium text-ink-900">
                      {ymd(l.fromDate) === ymd(l.toDate) ? fmtDay(ymd(l.fromDate)) : `${fmtDay(ymd(l.fromDate))} to ${fmtDay(ymd(l.toDate))}`}
                      <span className="ml-2 text-ink-500">
                        {l.days} day{l.days === 1 ? "" : "s"}
                        {l.halfDay ? " (half)" : ""}
                      </span>
                    </p>
                    <p className="text-xs text-ink-500">{l.decisionNote ? `${l.reason}. Note: ${l.decisionNote}` : l.reason}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${leaveStateStyle[l.state]}`}>{l.state.charAt(0) + l.state.slice(1).toLowerCase()}</span>
                    {l.state === "PENDING" && <WithdrawLeave id={l.id} />}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
