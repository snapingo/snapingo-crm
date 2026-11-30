"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { UserRoundCheck } from "lucide-react";
import { bulkAssignLeadsAction } from "@/lib/actions/bulkLeads";
import { UNASSIGN } from "@/lib/bulkLeads";
import type { FormState } from "@/lib/actions/admin-leads";

export const BULK_FORM_ID = "bulk-assign-form";
const TICKED = `input[name="leadId"][form="${BULK_FORM_ID}"]:checked`;
const ALL = `input[name="leadId"][form="${BULK_FORM_ID}"]`;

/** The tick box in the table header: ticks or clears every lead on this page. */
export function SelectAllLeads() {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <input
      ref={ref}
      type="checkbox"
      aria-label="Select all leads on this page"
      className="h-4 w-4 rounded border-ink-300 text-brand-600"
      onChange={(e) => {
        document.querySelectorAll<HTMLInputElement>(ALL).forEach((box) => {
          box.checked = e.target.checked;
        });
        // The bar below counts ticks by listening for change events.
        e.target.dispatchEvent(new Event("change", { bubbles: true }));
      }}
    />
  );
}

/** Give the ticked leads to one person, or take them off whoever holds them. Admin only (the action enforces it). */
export default function BulkAssignBar({ staff }: { staff: { id: string; name: string; role: string }[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(bulkAssignLeadsAction, undefined);
  const [count, setCount] = useState(0);

  useEffect(() => {
    // Counts the ticks whenever any tick box changes (the boxes live in the table, outside this component).
    const update = () => setCount(document.querySelectorAll(TICKED).length);
    document.addEventListener("change", update);
    return () => document.removeEventListener("change", update);
  }, []);

  // After a result comes back, clear every tick (and the header box) so the bar and the table agree again.
  useEffect(() => {
    if (!state) return;
    document.querySelectorAll<HTMLInputElement>(ALL).forEach((box) => {
      box.checked = false;
    });
    const header = document.querySelector<HTMLInputElement>('input[aria-label="Select all leads on this page"]');
    if (header) header.checked = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- mirrors the DOM ticks that were just cleared
    setCount(0);
  }, [state]);

  return (
    <form
      id={BULK_FORM_ID}
      action={action}
      className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-ink-100 bg-white px-4 py-3 shadow-sm"
    >
      <span className="flex items-center gap-2 text-sm font-semibold text-ink-900" aria-live="polite">
        <UserRoundCheck className="h-4 w-4 text-ink-400" aria-hidden />
        {count === 0 ? "Tick leads below to give them to someone" : `${count} selected`}
      </span>

      <select
        name="staffId"
        defaultValue=""
        aria-label="Give the selected leads to"
        className="min-w-48 rounded-xl border border-ink-200 bg-white px-3 py-2 text-sm text-ink-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
      >
        <option value="" disabled>
          Give to...
        </option>
        {staff.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name} ({s.role})
          </option>
        ))}
        <option value={UNASSIGN}>Take off whoever holds them</option>
      </select>

      <button
        type="submit"
        disabled={pending || count === 0}
        className="rounded-full bg-brand-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-50"
      >
        {pending ? "Saving..." : "Apply"}
      </button>

      {state && "error" in state && (
        <span className="text-sm font-medium text-red-600" role="alert">
          {state.error}
        </span>
      )}
      {state && "success" in state && (
        <span className="text-sm font-medium text-emerald-700" role="status">
          {state.success}
        </span>
      )}
    </form>
  );
}
