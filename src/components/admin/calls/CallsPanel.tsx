import { PhoneIncoming, PhoneMissed, PhoneOutgoing, Phone } from "lucide-react";
import { db } from "@/lib/db";
import { getSession } from "@/lib/dal";
import { dialNumber, formatTalkTime, outcomeLabels, type CallOutcomeValue } from "@/lib/callLog";
import { formatDueIst, istDateInput, istStartOfDay } from "@/lib/followUps";
import LogCallForm from "@/components/admin/calls/LogCallForm";
import DeleteCallButton from "@/components/admin/calls/DeleteCallButton";

const outcomeStyle: Record<CallOutcomeValue, string> = {
  CONNECTED: "bg-emerald-50 text-emerald-700",
  NOT_PICKED: "bg-amber-50 text-amber-700",
  BUSY: "bg-amber-50 text-amber-700",
  SWITCHED_OFF: "bg-ink-100 text-ink-700",
  MISSED: "bg-red-50 text-red-700",
};

// The calls card on a lead's page: a button to call, the form to write a call
// down, and the history. The caller has already established that the user may
// open this lead.
export default async function CallsPanel({ leadId }: { leadId: string }) {
  const now = new Date();
  const [session, lead, calls] = await Promise.all([
    getSession(),
    db.lead.findUnique({ where: { id: leadId }, select: { phone: true } }),
    db.callLog.findMany({
      where: { leadId },
      orderBy: { startedAt: "desc" },
      take: 10,
      include: { user: { select: { name: true } } },
    }),
  ]);

  const dial = dialNumber(lead?.phone);
  const dayStart = istStartOfDay(now).getTime();
  const canRemove = (c: (typeof calls)[number]) =>
    session?.role === "ADMIN" || (c.userId === session?.userId && c.createdAt.getTime() >= dayStart);

  return (
    <div className="mt-4 rounded-2xl border border-ink-100 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-heading text-base font-bold text-ink-900">Calls</h2>
        {dial ? (
          <a
            href={`tel:${dial}`}
            className="flex items-center gap-1.5 rounded-full bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-brand transition hover:bg-brand-700"
          >
            <Phone className="h-4 w-4" />
            Call {lead?.phone}
          </a>
        ) : (
          <span className="text-sm text-ink-500">No phone number on this lead.</span>
        )}
      </div>

      {calls.length === 0 ? (
        <p className="mt-2 text-sm text-ink-500">No calls written down yet.</p>
      ) : (
        <ul className="mt-3 divide-y divide-ink-100">
          {calls.map((c) => {
            const Icon = c.outcome === "MISSED" ? PhoneMissed : c.direction === "INCOMING" ? PhoneIncoming : PhoneOutgoing;
            return (
              <li key={c.id} className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0">
                <Icon className="mt-1 h-4 w-4 shrink-0 text-ink-400" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${outcomeStyle[c.outcome]}`}>
                      {outcomeLabels[c.outcome]}
                    </span>
                    {c.durationSec ? <span className="font-semibold text-ink-900">{formatTalkTime(c.durationSec)}</span> : null}
                    <span className="text-ink-500">
                      {c.direction === "INCOMING" ? "They called" : "You called"} · {c.user.name} · {formatDueIst(c.startedAt)}
                    </span>
                  </p>
                  {c.note && <p className="mt-0.5 text-sm text-ink-600">{c.note}</p>}
                </div>
                {canRemove(c) && <DeleteCallButton callId={c.id} />}
              </li>
            );
          })}
        </ul>
      )}

      <LogCallForm leadId={leadId} minDate={istDateInput(now)} today={istDateInput(now)} />
    </div>
  );
}
