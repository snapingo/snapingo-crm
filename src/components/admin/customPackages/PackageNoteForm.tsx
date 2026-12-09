"use client";

import { keepOnSubmit } from "@/lib/useKeptForm";
import { useActionState, useState } from "react";
import { Plus } from "lucide-react";
import { addCustomPackageNoteAction, type NoteState } from "@/lib/actions/customPackages";

/** "Add note" on a quotation: closed behind a button, like the lead notes. */
export default function PackageNoteForm({ packageId }: { packageId: string }) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState<NoteState, FormData>(async (prev, formData) => {
    const result = await addCustomPackageNoteAction(packageId, prev, formData);
    if (result && "success" in result) setOpen(false);
    return result;
  }, undefined);

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-4 flex items-center gap-1.5 rounded-full bg-brand-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-brand-700">
        <Plus className="h-4 w-4" aria-hidden />
        Add note
      </button>
    );
  }
  return (
    <form onSubmit={keepOnSubmit(formAction)} className="mt-4 flex flex-col gap-3 rounded-xl border border-ink-100 bg-ink-50/40 p-4">
      <label className="text-xs font-bold uppercase tracking-wide text-ink-900" htmlFor="package-note">
        Note for the team (not printed)
      </label>
      <textarea
        id="package-note"
        name="body"
        rows={3}
        required
        maxLength={2000}
        autoFocus
        className="w-full rounded-xl border border-ink-200 bg-white px-3 py-2.5 text-sm text-ink-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
      />
      {state && "error" in state && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-600">{state.error}</p>}
      <div className="flex items-center justify-end gap-3">
        <button type="button" onClick={() => setOpen(false)} className="text-sm font-semibold text-ink-500 hover:text-ink-700">
          Cancel
        </button>
        <button type="submit" disabled={pending} className="rounded-full bg-brand-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60">
          {pending ? "Saving..." : "Save note"}
        </button>
      </div>
    </form>
  );
}
