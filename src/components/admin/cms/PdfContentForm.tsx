"use client";

import { keepOnSubmit } from "@/lib/useKeptForm";
import { useActionState } from "react";
import { savePdfContentAction, type FormState } from "@/lib/actions/pdfContent";

const inputClass =
  "w-full rounded-xl border border-ink-200 bg-white px-4 py-2.5 text-sm text-ink-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100";
const labelClass = "mb-1.5 block text-xs font-bold uppercase tracking-wide text-ink-900";

export default function PdfContentForm({
  settings,
  settingFields,
}: {
  settings: Record<string, string>;
  settingFields: { key: string; label: string; help: string }[];
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    savePdfContentAction,
    undefined
  );

  return (
    <form onSubmit={keepOnSubmit(formAction)} className="mt-6 space-y-6">
      <div className="rounded-2xl border border-ink-100 bg-white p-6 shadow-sm">
        <h2 className="font-heading text-base font-bold text-ink-900">Contact & rates</h2>
        <p className="mt-1 text-sm text-ink-500">
          Used on generated documents and when calculating GST.
        </p>
        <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2">
          {settingFields.map((field) => (
            <div key={field.key}>
              <label className={labelClass} htmlFor={field.key}>
                {field.label}
              </label>
              <input
                id={field.key}
                name={`setting.${field.key}`}
                defaultValue={settings[field.key] ?? ""}
                className={inputClass}
              />
              {field.help && <p className="mt-1 text-xs text-ink-500">{field.help}</p>}
            </div>
          ))}
        </div>
      </div>

      {state && "error" in state && (
        <p className="rounded-lg bg-red-50 px-4 py-2.5 text-sm font-medium text-red-600">{state.error}</p>
      )}
      {state && "success" in state && (
        <p className="rounded-lg bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-700">
          {state.success}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="rounded-full bg-brand-600 px-6 py-3 text-sm font-semibold text-white shadow-brand transition hover:bg-brand-700 disabled:opacity-60"
      >
        {pending ? "Saving..." : "Save Changes"}
      </button>
    </form>
  );
}
