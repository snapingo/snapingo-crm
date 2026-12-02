"use client";

import { keepOnSubmit } from "@/lib/useKeptForm";
import { useActionState } from "react";
import { saveWorkStoryAction, type FormState } from "@/lib/actions/siteContent";
import ImageUrlField from "@/components/admin/cms/ImageUrlField";

const inputClass =
  "w-full rounded-xl border border-ink-200 bg-white px-4 py-2.5 text-sm text-ink-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100";
const labelClass = "mb-1.5 block text-xs font-bold uppercase tracking-wide text-ink-900";

export type WorkStoryDefaults = {
  id?: string;
  title?: string;
  destination?: string | null;
  description?: string;
  photo?: string;
  tripDate?: string;
  order?: number;
  isPublished?: boolean;
};

export default function WorkStoryForm({ defaults }: { defaults?: WorkStoryDefaults }) {
  const id = defaults?.id ?? null;
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    (prev, formData) => saveWorkStoryAction(id, prev, formData),
    undefined
  );

  return (
    <form onSubmit={keepOnSubmit(formAction)} className="mt-6 max-w-xl space-y-5 rounded-2xl border border-ink-100 bg-white p-6 shadow-sm">
      <div>
        <label className={labelClass} htmlFor="title">Title</label>
        <input id="title" name="title" required maxLength={120} defaultValue={defaults?.title} placeholder="A family week in Goa" className={inputClass} />
      </div>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div>
          <label className={labelClass} htmlFor="destination">Destination (optional)</label>
          <input id="destination" name="destination" maxLength={80} defaultValue={defaults?.destination ?? ""} placeholder="Goa" className={inputClass} />
        </div>
        <div>
          <label className={labelClass} htmlFor="tripDate">When it happened (optional)</label>
          <input id="tripDate" name="tripDate" type="date" defaultValue={defaults?.tripDate} className={inputClass} />
        </div>
      </div>
      <div>
        <label className={labelClass} htmlFor="description">What we did</label>
        <textarea id="description" name="description" required rows={5} maxLength={800} defaultValue={defaults?.description} placeholder="Who travelled, what we arranged, and how it went." className={inputClass} />
      </div>
      <ImageUrlField name="photo" label="Photo" defaultValue={defaults?.photo} required />
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div>
          <label className={labelClass} htmlFor="order">Position (lowest shows first)</label>
          <input id="order" name="order" type="number" min={0} max={9999} defaultValue={defaults?.order} placeholder="Leave empty to add at the end" className={inputClass} />
        </div>
        <label className="flex items-center gap-2 pt-7 text-sm font-medium text-ink-700">
          <input type="checkbox" name="isPublished" defaultChecked={defaults?.isPublished ?? true} className="h-4 w-4 rounded border-ink-300 text-brand-600" />
          Show on the website
        </label>
      </div>

      {state?.error && <p className="rounded-lg bg-red-50 px-4 py-2.5 text-sm font-medium text-red-600">{state.error}</p>}

      <button
        type="submit"
        disabled={pending}
        className="rounded-full bg-brand-600 px-6 py-3 text-sm font-semibold text-white shadow-brand transition hover:bg-brand-700 disabled:opacity-60"
      >
        {pending ? "Saving..." : id ? "Save Changes" : "Add Story"}
      </button>
    </form>
  );
}
