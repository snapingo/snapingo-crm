"use client";

import { keepOnSubmit } from "@/lib/useKeptForm";
import { useActionState } from "react";
import Link from "next/link";
import { createManualLeadAction, type ManualLeadState } from "@/lib/actions/manualLead";

const inputClass =
  "w-full rounded-xl border border-ink-200 bg-white px-3 py-2 text-sm text-ink-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100";
const labelClass = "mb-1 block text-xs font-bold uppercase tracking-wide text-black";

function Field({ label, required, hint, children }: { label: string; required?: boolean; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className={labelClass}>
        {label} {required && <span className="text-red-600">*</span>}
      </label>
      {children}
      {hint && <p className="mt-1 text-xs text-ink-500">{hint}</p>}
    </div>
  );
}

/** "Add lead": the details of a lead the person types in themselves. */
export default function ManualLeadForm({ backHref, assignees }: { backHref: string; assignees?: { id: string; name: string }[] }) {
  const [state, formAction, pending] = useActionState<ManualLeadState, FormData>(createManualLeadAction, undefined);
  return (
    <form onSubmit={keepOnSubmit(formAction)} className="max-w-3xl space-y-6 rounded-2xl border border-ink-100 bg-white p-6 shadow-sm">
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field label="Customer name" required>
          <input name="name" required maxLength={200} autoComplete="off" className={inputClass} />
        </Field>
        <Field label="Phone" required hint="10 digits, or with a country code like +971…">
          <input name="phone" type="tel" required maxLength={40} autoComplete="off" className={inputClass} />
        </Field>
        <Field label="Email">
          <input name="email" type="email" maxLength={200} autoComplete="off" className={inputClass} />
        </Field>
        <Field label="Bought from" hint="Where you got this lead (optional)">
          <input name="boughtFrom" maxLength={120} autoComplete="off" className={inputClass} />
        </Field>
        <Field label="Trip type">
          <select name="tripType" defaultValue="" className={inputClass}>
            <option value="">Not known</option>
            <option value="domestic">Domestic</option>
            <option value="international">International</option>
          </select>
        </Field>
        <Field label="Destination">
          <input name="destinationName" maxLength={200} className={inputClass} />
        </Field>
        <Field label="Travelling from">
          <input name="fromCityName" maxLength={120} className={inputClass} />
        </Field>
        <Field label="Duration" hint="For example 5 nights 6 days">
          <input name="days" maxLength={40} className={inputClass} />
        </Field>
        <Field label="Start date">
          <input name="startDate" type="date" className={inputClass} />
        </Field>
        <Field label="End date">
          <input name="endDate" type="date" className={inputClass} />
        </Field>
        <Field label="Travel month" hint="If the dates are not fixed">
          <input name="month" maxLength={40} className={inputClass} />
        </Field>
        <div className="grid grid-cols-2 gap-5">
          <Field label="Adults">
            <input name="adults" type="number" min={0} max={99} className={inputClass} />
          </Field>
          <Field label="Children">
            <input name="children" type="number" min={0} max={99} className={inputClass} />
          </Field>
        </div>
      </div>

      <Field label="Details / note">
        <textarea name="message" rows={4} maxLength={2000} className={inputClass} placeholder="Anything the customer told you: budget, hotel type, special requests…" />
      </Field>

      {assignees ? (
        <Field label="Give to" hint="Leave empty to assign it later from the leads list">
          <select name="assigneeId" defaultValue="" className={inputClass}>
            <option value="">Not assigned yet</option>
            {assignees.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </Field>
      ) : (
        <p className="text-sm text-ink-500">This lead will be assigned to you.</p>
      )}

      {state?.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-600">
          {state.error}
        </p>
      )}

      <div className="flex items-center justify-end gap-3">
        <Link href={backHref} className="text-sm font-semibold text-ink-500 hover:text-ink-700">
          Cancel
        </Link>
        <button type="submit" disabled={pending} className="rounded-full bg-brand-600 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60">
          {pending ? "Saving..." : "Add lead"}
        </button>
      </div>
    </form>
  );
}
