import type { ReactNode } from "react";
import { BellRing } from "lucide-react";
import { followUpBucket, formatDueIst, istDateInput, istTimeInput, type FollowUpBucket } from "@/lib/followUps";
import {
  completeFollowUpAction,
  deleteFollowUpAction,
  rescheduleFollowUpAction,
} from "@/lib/actions/followUps";
import { FollowUpRowActions } from "@/components/admin/followups/FollowUpControls";

export const bucketStyles: Record<FollowUpBucket, { label: string; badge: string }> = {
  overdue: { label: "Overdue", badge: "bg-red-50 text-red-700" },
  today: { label: "Today", badge: "bg-amber-50 text-amber-700" },
  upcoming: { label: "Upcoming", badge: "bg-ink-50 text-ink-700" },
};

// One open follow-up with its Done / Move / Remove controls. `heading` lets
// the list page put the lead's name above it; on the lead page there's none.
export default function FollowUpRow({
  followUp,
  canRemove,
  now,
  heading,
}: {
  followUp: { id: string; dueAt: Date; note: string | null };
  canRemove: boolean;
  now: Date;
  heading?: ReactNode;
}) {
  const bucket = followUpBucket(followUp.dueAt, now);
  return (
    <div className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
      {heading}
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${bucketStyles[bucket].badge}`}>
          {bucketStyles[bucket].label}
        </span>
        <span className="flex items-center gap-1.5 text-sm font-semibold text-ink-900">
          <BellRing className="h-3.5 w-3.5 text-ink-400" aria-hidden />
          {formatDueIst(followUp.dueAt)}
        </span>
        {followUp.note && <span className="text-sm text-ink-600">· {followUp.note}</span>}
      </div>
      <FollowUpRowActions
        completeAction={completeFollowUpAction.bind(null, followUp.id)}
        rescheduleAction={rescheduleFollowUpAction.bind(null, followUp.id)}
        deleteAction={canRemove ? deleteFollowUpAction.bind(null, followUp.id) : undefined}
        minDate={istDateInput(now)}
        dueDate={istDateInput(followUp.dueAt)}
        dueTime={istTimeInput(followUp.dueAt)}
        note={followUp.note ?? ""}
      />
    </div>
  );
}
