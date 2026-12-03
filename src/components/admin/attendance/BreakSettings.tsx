"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveBreakTypeAction } from "@/lib/actions/attendance";
import type { FormState } from "@/lib/actions/admin-leads";

const input = "w-full rounded-xl border border-ink-200 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100";
const button = "rounded-full bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-50";

export interface BreakTypeRow {
  id: string | null;
  name: string;
  allowedMinutes: number;
  isActive: boolean;
}

function Row({ row }: { row: BreakTypeRow }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [state, setState] = useState<FormState>();
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const fd = new FormData(form);
        start(async () => {
          try {
            const result = await saveBreakTypeAction(row.id, fd);
            setState(result);
            if (!row.id && result && "success" in result) form.reset();
            router.refresh();
          } catch {
            setState({ error: "Something went wrong. Try again." });
          }
        });
      }}
    >
      <label className="text-xs font-semibold text-ink-500">
        Name
        <input name="name" required maxLength={40} defaultValue={row.name} placeholder="Lunch" className={`${input} mt-1 w-40`} />
      </label>
      <label className="text-xs font-semibold text-ink-500">
        Minutes allowed a day
        <input name="allowedMinutes" type="number" min={1} max={480} required defaultValue={row.allowedMinutes || ""} className={`${input} mt-1 w-32`} />
      </label>
      <label className="flex items-center gap-2 pb-2 text-sm text-ink-700">
        <input type="checkbox" name="isActive" defaultChecked={row.isActive} className="h-4 w-4 rounded border-ink-300" />
        In use
      </label>
      <button type="submit" disabled={pending} className={button}>
        {pending ? "Saving..." : row.id ? "Save" : "Add"}
      </button>
      {state && "error" in state && <span className="pb-2 text-sm font-medium text-red-600">{state.error}</span>}
      {state && "success" in state && <span className="pb-2 text-sm font-medium text-emerald-700">{state.success}</span>}
    </form>
  );
}

/** The kinds of break and how long each is allowed per day. A new one is added with the empty row at the end. */
export default function BreakSettings({ types }: { types: BreakTypeRow[] }) {
  return (
    <section className="rounded-2xl border border-ink-100 bg-white p-5 shadow-sm">
      <h2 className="font-heading text-base font-bold text-ink-900">Breaks</h2>
      <p className="mt-1 text-sm text-ink-500">
        Break time is taken off a person&apos;s worked hours. Going over a break&apos;s allowance is shown on the team page and noted in the audit log. Reaching the day&apos;s break limit (set above) signs the person out.
      </p>
      <div className="mt-4 space-y-3">
        {types.map((t) => (
          <Row key={t.id} row={t} />
        ))}
        <div className="border-t border-ink-100 pt-3">
          <Row row={{ id: null, name: "", allowedMinutes: 0, isActive: true }} />
        </div>
      </div>
    </section>
  );
}
