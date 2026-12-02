"use client";

import { keepOnSubmit } from "@/lib/useKeptForm";
import { useActionState, useId, useState, useTransition } from "react";
import { BellPlus, Check, Pencil, Trash2 } from "lucide-react";
import type { FormState } from "@/lib/actions/admin-leads";

type FormAction = (prev: FormState, formData: FormData) => Promise<FormState>;

const inputClass =
  "w-full rounded-xl border border-ink-200 bg-white px-3 py-2 text-sm text-ink-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100";
const labelClass = "mb-1 block text-xs font-bold uppercase tracking-wide text-ink-900";

// Date + time (India time) + optional note. Shared by "schedule" and "move".
function FollowUpForm({
  action,
  minDate,
  defaultDate,
  defaultTime,
  defaultNote = "",
  submitLabel,
  onSaved,
  onCancel,
}: {
  action: FormAction;
  minDate: string;
  defaultDate: string;
  defaultTime: string;
  defaultNote?: string;
  submitLabel: string;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const uid = useId();
  const [state, formAction, pending] = useActionState<FormState, FormData>(async (prev, formData) => {
    const result = await action(prev, formData);
    if (result && "success" in result) onSaved();
    return result;
  }, undefined);

  return (
    <form onSubmit={keepOnSubmit(formAction)} className="mt-3 flex flex-col gap-3 rounded-xl border border-ink-100 bg-ink-50/40 p-4">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelClass} htmlFor={`${uid}-date`}>
            Date
          </label>
          <input id={`${uid}-date`} name="date" type="date" required min={minDate} defaultValue={defaultDate} className={inputClass} />
        </div>
        <div>
          <label className={labelClass} htmlFor={`${uid}-time`}>
            Time
          </label>
          <input id={`${uid}-time`} name="time" type="time" required defaultValue={defaultTime} className={inputClass} />
        </div>
      </div>
      <div>
        <label className={labelClass} htmlFor={`${uid}-note`}>
          Note
        </label>
        <input
          id={`${uid}-note`}
          name="note"
          type="text"
          maxLength={500}
          defaultValue={defaultNote}
          placeholder="What to talk about (optional)"
          className={inputClass}
        />
      </div>
      {state && "error" in state && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-600">{state.error}</p>
      )}
      <div className="flex items-center justify-end gap-3">
        <button type="button" onClick={onCancel} className="text-sm font-semibold text-ink-500 hover:text-ink-700">
          Cancel
        </button>
        <button
          type="submit"
          disabled={pending}
          className="rounded-full bg-brand-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60"
        >
          {pending ? "Saving..." : submitLabel}
        </button>
      </div>
    </form>
  );
}

/** "Add follow-up" button that unfolds the form (same feel as the note form). */
export function ScheduleFollowUp({
  action,
  minDate,
  defaultDate,
}: {
  action: FormAction;
  minDate: string;
  defaultDate: string;
}) {
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-3 flex items-center gap-1.5 rounded-full bg-brand-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-brand-700"
      >
        <BellPlus className="h-4 w-4" />
        Add follow-up
      </button>
    );
  }
  return (
    <FollowUpForm
      action={action}
      minDate={minDate}
      defaultDate={defaultDate}
      defaultTime="10:00"
      submitLabel="Save follow-up"
      onSaved={() => setOpen(false)}
      onCancel={() => setOpen(false)}
    />
  );
}

/** Done / move / remove for one open follow-up. */
export function FollowUpRowActions({
  completeAction,
  rescheduleAction,
  deleteAction,
  minDate,
  dueDate,
  dueTime,
  note,
}: {
  completeAction: () => Promise<void>;
  rescheduleAction: FormAction;
  /** Omitted when the signed-in user may not remove this follow-up. */
  deleteAction?: () => Promise<void>;
  minDate: string;
  dueDate: string;
  dueTime: string;
  note: string;
}) {
  const [moving, setMoving] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [pending, startTransition] = useTransition();

  const btn =
    "flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold transition disabled:opacity-60";

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() => startTransition(() => completeAction())}
          className={`${btn} border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100`}
        >
          <Check className="h-3.5 w-3.5" />
          Done
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => setMoving((v) => !v)}
          className={`${btn} border-ink-200 text-ink-700 hover:border-brand-400 hover:text-brand-600`}
        >
          <Pencil className="h-3.5 w-3.5" />
          Move
        </button>
        {deleteAction &&
          (confirmRemove ? (
            <button
              type="button"
              disabled={pending}
              onClick={() => startTransition(() => deleteAction())}
              className={`${btn} border-red-200 bg-red-50 text-red-700 hover:bg-red-100`}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Sure? Remove
            </button>
          ) : (
            <button
              type="button"
              disabled={pending}
              onClick={() => setConfirmRemove(true)}
              className={`${btn} border-ink-200 text-ink-500 hover:text-red-600`}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove
            </button>
          ))}
      </div>
      {moving && (
        <FollowUpForm
          action={rescheduleAction}
          minDate={minDate}
          defaultDate={dueDate}
          defaultTime={dueTime}
          defaultNote={note}
          submitLabel="Move follow-up"
          onSaved={() => setMoving(false)}
          onCancel={() => setMoving(false)}
        />
      )}
    </div>
  );
}
