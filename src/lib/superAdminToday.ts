import { db } from "@/lib/db";
import { approvedLeaveDays, asDate, countApprovalsPending, getAttendanceSettings, holidaySet, todayIst, trackedUsers } from "@/lib/attendanceData";
import { dayStatus, type DayStatus } from "@/lib/attendanceRules";
import { netWorkedMinutes } from "@/lib/breaks";
import { istEndOfToday, istStartOfDay } from "@/lib/followUps";
import { countByDay, lastDays, tallyToday } from "@/lib/todayBoard";

const DAY_MS = 86_400_000;
const WORKED = ["ASSIGNED", "CONTACTED", "QUOTED"] as const;
const OPEN = ["NEW", ...WORKED] as const;

export interface TeamRow {
  id: string;
  name: string;
  role: "ADMIN" | "STAFF";
  jobRole: string | null;
  status: DayStatus;
  checkedIn: boolean;
  checkInAt: Date | null;
  lateMinutes: number;
  openLeads: number;
  followUpsDue: number;
  calls: number;
  connected: number;
}

/** Everything the Super Admin home page shows, read in one pass. */
export async function loadTodayBoard() {
  const now = new Date();
  const today = todayIst();
  const dayStart = istStartOfDay(now);
  const weekStart = istStartOfDay(new Date(now.getTime() - 6 * DAY_MS));
  const days = lastDays(today, 7);

  const [settings, people, records, holidays, leaveDays, approvals, unassigned, overdue, openByOwner, dueFollowUps, newToday, bookingsToday, callsToday, weekLeads, weekCalls] = await Promise.all([
    getAttendanceSettings(),
    trackedUsers(),
    db.attendance.findMany({ where: { workDate: asDate(today) } }),
    holidaySet(today, today),
    approvedLeaveDays(today, today),
    countApprovalsPending(),
    db.lead.count({ where: { status: "NEW", assignedToId: null } }),
    db.leadFollowUp.count({ where: { doneAt: null, dueAt: { lt: now }, lead: { status: { in: [...OPEN] } } } }),
    db.lead.groupBy({ by: ["assignedToId"], where: { status: { in: [...WORKED] }, assignedToId: { not: null } }, _count: { _all: true } }),
    db.leadFollowUp.findMany({
      where: { doneAt: null, dueAt: { lt: istEndOfToday(now) }, lead: { status: { in: [...OPEN] }, assignedToId: { not: null } } },
      select: { lead: { select: { assignedToId: true } } },
    }),
    db.lead.count({ where: { createdAt: { gte: dayStart } } }),
    db.booking.count({ where: { deletedAt: null, createdAt: { gte: dayStart } } }),
    db.callLog.groupBy({ by: ["userId", "outcome"], where: { startedAt: { gte: dayStart } }, _count: { _all: true } }),
    db.lead.findMany({ where: { createdAt: { gte: weekStart } }, select: { createdAt: true } }),
    db.callLog.findMany({ where: { startedAt: { gte: weekStart } }, select: { startedAt: true } }),
  ]);

  const recordOf = new Map(records.map((r) => [r.userId, r]));
  const openOf = new Map(openByOwner.map((g) => [g.assignedToId, g._count._all]));
  const dueOf = new Map<string, number>();
  for (const f of dueFollowUps) {
    const owner = f.lead.assignedToId;
    if (owner) dueOf.set(owner, (dueOf.get(owner) ?? 0) + 1);
  }
  const callsOf = new Map<string, { all: number; connected: number }>();
  for (const c of callsToday) {
    const entry = callsOf.get(c.userId) ?? { all: 0, connected: 0 };
    entry.all += c._count._all;
    if (c.outcome === "CONNECTED") entry.connected += c._count._all;
    callsOf.set(c.userId, entry);
  }

  const team: TeamRow[] = people.map((p) => {
    const rec = recordOf.get(p.id);
    const status = dayStatus({
      date: today,
      today,
      weeklyOff: settings.weeklyOffDays,
      holidays,
      onLeave: leaveDays.get(p.id)?.has(today) ?? false,
      record: rec ? { lateMinutes: rec.lateMinutes, workedMinutes: netWorkedMinutes(rec, now) } : null,
      halfDayBelowHours: settings.halfDayBelowHours,
      trackingFrom: settings.trackingStartsOn,
    });
    const calls = callsOf.get(p.id);
    return {
      id: p.id,
      name: p.name,
      role: p.role,
      jobRole: p.jobRole,
      status,
      checkedIn: !!rec,
      checkInAt: rec?.checkInAt ?? null,
      lateMinutes: rec?.lateMinutes ?? 0,
      openLeads: openOf.get(p.id) ?? 0,
      followUpsDue: dueOf.get(p.id) ?? 0,
      calls: calls?.all ?? 0,
      connected: calls?.connected ?? 0,
    };
  });

  const nonWorking = team.length > 0 && team.every((t) => t.status === "holiday" || t.status === "weekly_off");
  const callTotals = [...callsOf.values()].reduce((n, c) => ({ all: n.all + c.all, connected: n.connected + c.connected }), { all: 0, connected: 0 });

  return {
    today,
    now,
    attention: { approvals, unassigned, overdue },
    attendance: { ...tallyToday(team), total: team.length, notStarted: !!settings.trackingStartsOn && today < settings.trackingStartsOn, startsOn: settings.trackingStartsOn, nonWorking },
    sales: { newLeads: newToday, calls: callTotals.all, connected: callTotals.connected, bookings: bookingsToday },
    team,
    trend: { days, leads: countByDay(weekLeads.map((l) => l.createdAt), days), calls: countByDay(weekCalls.map((c) => c.startedAt), days) },
  };
}

export type TodayBoard = Awaited<ReturnType<typeof loadTodayBoard>>;
