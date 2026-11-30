import { db } from "@/lib/db";
import { getSession } from "@/lib/dal";
import { formatDueIst, istDateInput } from "@/lib/followUps";
import { scheduleFollowUpAction } from "@/lib/actions/followUps";
import { ScheduleFollowUp } from "@/components/admin/followups/FollowUpControls";
import FollowUpRow from "@/components/admin/followups/FollowUpRow";

const DAY_MS = 24 * 60 * 60_000;

// The follow-ups card on a lead's page: what is still to do, a short trail of
// what was done, and a button to schedule the next call-back. The caller has
// already established that the user may open this lead.
export default async function FollowUpPanel({ leadId }: { leadId: string }) {
  const now = new Date();
  const [session, open, done] = await Promise.all([
    getSession(),
    db.leadFollowUp.findMany({ where: { leadId, doneAt: null }, orderBy: { dueAt: "asc" } }),
    db.leadFollowUp.findMany({ where: { leadId, doneAt: { not: null } }, orderBy: { doneAt: "desc" }, take: 3 }),
  ]);

  const canRemove = (createdById: string) => session?.role === "ADMIN" || createdById === session?.userId;

  return (
    <div className="mt-4 rounded-2xl border border-ink-100 bg-white p-5 shadow-sm">
      <h2 className="font-heading text-base font-bold text-ink-900">Follow-ups</h2>

      {open.length === 0 ? (
        <p className="mt-2 text-sm text-ink-500">Nothing scheduled.</p>
      ) : (
        <div className="mt-3 divide-y divide-ink-100">
          {open.map((f) => (
            <FollowUpRow key={f.id} followUp={f} canRemove={canRemove(f.createdById)} now={now} />
          ))}
        </div>
      )}

      {done.length > 0 && (
        <ul className="mt-4 space-y-1 border-t border-ink-100 pt-3">
          {done.map((f) => (
            <li key={f.id} className="text-xs text-ink-500">
              Done · was due {formatDueIst(f.dueAt)}
              {f.note ? ` · ${f.note}` : ""}
            </li>
          ))}
        </ul>
      )}

      <ScheduleFollowUp
        action={scheduleFollowUpAction.bind(null, leadId)}
        minDate={istDateInput(now)}
        defaultDate={istDateInput(new Date(now.getTime() + DAY_MS))}
      />
    </div>
  );
}
