import "server-only";
import { db } from "@/lib/db";
import { outcomeLabels, formatTalkTime } from "@/lib/callLog";

// One time-ordered feed of "who did what", stitched together from every place
// the CRM already records it: the audit log (settings, accounts, content,
// bookings and so on), each lead's history, notes, calls and check-ins. Lead
// history lines already name the person in their text, so a person filter on
// them matches that name.

export const feedKinds = [
  { id: "all", label: "Everything" },
  { id: "changes", label: "Changes and settings" },
  { id: "leads", label: "Lead history" },
  { id: "notes", label: "Notes" },
  { id: "calls", label: "Calls" },
  { id: "attendance", label: "Check-ins" },
] as const;
export type FeedKind = (typeof feedKinds)[number]["id"];

export type FeedItem = {
  id: string;
  at: Date;
  kind: Exclude<FeedKind, "all">;
  person: string;
  text: string;
  /** Where to look at the thing, if it has a page. */
  href?: string;
};

const PER_SOURCE = 120;

export async function loadFeed(input: { kind: FeedKind; personId?: string; from: Date; before?: Date }): Promise<FeedItem[]> {
  const { kind, personId, from } = input;
  const to = input.before ?? new Date(Date.now() + 60_000);
  const when = { gte: from, lt: to };
  const want = (k: Exclude<FeedKind, "all">) => kind === "all" || kind === k;
  const person = personId ? await db.staffUser.findUnique({ where: { id: personId }, select: { name: true } }) : null;

  const [changes, activities, notes, calls, checkIns] = await Promise.all([
    want("changes")
      ? db.auditLog.findMany({ where: { createdAt: when, ...(personId && { actorId: personId }) }, orderBy: { createdAt: "desc" }, take: PER_SOURCE })
      : [],
    want("leads")
      ? db.leadActivity.findMany({
          where: { createdAt: when, ...(person && { message: { contains: person.name } }) },
          orderBy: { createdAt: "desc" },
          take: PER_SOURCE,
          include: { lead: { select: { id: true, name: true, phone: true } } },
        })
      : [],
    want("notes")
      ? db.leadNote.findMany({
          where: { createdAt: when, ...(personId && { authorId: personId }) },
          orderBy: { createdAt: "desc" },
          take: PER_SOURCE,
          include: { author: { select: { name: true } }, lead: { select: { id: true, name: true, phone: true } } },
        })
      : [],
    want("calls")
      ? db.callLog.findMany({
          where: { startedAt: when, ...(personId && { userId: personId }) },
          orderBy: { startedAt: "desc" },
          take: PER_SOURCE,
          include: { user: { select: { name: true } }, lead: { select: { id: true, name: true, phone: true } } },
        })
      : [],
    want("attendance")
      ? db.attendance.findMany({
          where: { checkInAt: when, ...(personId && { userId: personId }) },
          orderBy: { checkInAt: "desc" },
          take: PER_SOURCE,
          include: { user: { select: { name: true } } },
        })
      : [],
  ]);

  const leadName = (l: { name: string | null; phone: string | null } | null) => l?.name || l?.phone || "a lead";
  const items: FeedItem[] = [
    ...changes.map((a) => ({ id: `a${a.id}`, at: a.createdAt, kind: "changes" as const, person: a.actorName, text: a.summary })),
    ...activities.map((a) => ({
      id: `l${a.id}`,
      at: a.createdAt,
      kind: "leads" as const,
      person: "",
      text: `${a.message} (${leadName(a.lead)})`,
      href: `/super-admin/leads/${a.lead.id}`,
    })),
    ...notes.map((n) => ({
      id: `n${n.id}`,
      at: n.createdAt,
      kind: "notes" as const,
      person: n.author.name,
      text: `Wrote a note on ${leadName(n.lead)}: ${n.body.length > 140 ? `${n.body.slice(0, 140)}…` : n.body}`,
      href: `/super-admin/leads/${n.lead.id}`,
    })),
    ...calls.map((c) => ({
      id: `c${c.id}`,
      at: c.startedAt,
      kind: "calls" as const,
      person: c.user.name,
      text: `${c.direction === "OUTGOING" ? "Called" : "Took a call from"} ${c.lead ? leadName(c.lead) : c.counterparty}: ${outcomeLabels[c.outcome]}${c.durationSec ? `, ${formatTalkTime(c.durationSec)}` : ""}`,
      href: c.lead ? `/super-admin/leads/${c.lead.id}` : undefined,
    })),
    ...checkIns.map((a) => ({
      id: `k${a.id}`,
      at: a.checkInAt,
      kind: "attendance" as const,
      person: a.user.name,
      text: `Checked in${a.lateMinutes > 0 ? `, ${a.lateMinutes} min late` : ""} (${a.method === "OFFICE_CHECK" ? "from the office" : a.method === "REMOTE_APPROVED" ? "approved from outside" : "button"})`,
    })),
  ];
  return items.sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, 100);
}
