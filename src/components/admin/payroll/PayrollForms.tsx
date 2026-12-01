"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createRunAction, deleteDraftRunAction, finalizeRunAction, recalculateRunAction, saveAdjustmentsAction, saveSalaryAction } from "@/lib/actions/payroll";
import type { FormState } from "@/lib/actions/admin-leads";

const input = "w-full rounded-xl border border-ink-200 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100";
const primary = "rounded-full bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-50";
const quiet = "rounded-full border border-ink-200 px-4 py-2 text-sm font-semibold text-ink-700 transition hover:border-brand-400 disabled:opacity-50";

function Notice({ state }: { state: FormState }) {
  if (!state) return null;
  return "error" in state ? (
    <span className="text-sm font-medium text-red-600" role="alert">
      {state.error}
    </span>
  ) : (
    <span className="text-sm font-medium text-emerald-700" role="status">
      {state.success}
    </span>
  );
}

function useRun() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [state, setState] = useState<FormState>();
  const run = (job: () => Promise<FormState>) =>
    start(async () => {
      try {
        setState(await job());
        router.refresh();
      } catch {
        setState({ error: "Something went wrong. Try again." });
      }
    });
  return { pending, state, run };
}

/** One person's monthly salary and the day it starts from. */
export function SalaryForm({ userId, name, salary, from, today }: { userId: string; name: string; salary: number | null; from: string; today: string }) {
  const { pending, state, run } = useRun();
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        run(() => saveSalaryAction(userId, fd));
      }}
    >
      <label className="text-xs font-semibold text-ink-500">
        <span className="sr-only">Monthly salary of {name}</span>
        Monthly salary (₹)
        <input name="monthlySalary" type="number" min={0} step={1} required defaultValue={salary ?? ""} className={`${input} mt-1 w-36`} />
      </label>
      <label className="text-xs font-semibold text-ink-500">
        From
        <input name="effectiveFrom" type="date" required defaultValue={from || today} className={`${input} mt-1 w-40`} />
      </label>
      <button type="submit" disabled={pending} className={primary}>
        {pending ? "Saving..." : salary === null ? "Set" : "Update"}
      </button>
      <Notice state={state} />
    </form>
  );
}

export function CreateRunForm({ defaultMonth, maxMonth }: { defaultMonth: string; maxMonth: string }) {
  const { pending, state, run } = useRun();
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        run(() => createRunAction(fd));
      }}
    >
      <label className="text-sm font-medium text-ink-700">
        Month
        <input name="month" type="month" required defaultValue={defaultMonth} max={maxMonth} className={`${input} mt-1 w-48`} />
      </label>
      <button type="submit" disabled={pending} className={primary}>
        {pending ? "Creating..." : "Create draft"}
      </button>
      <Notice state={state} />
    </form>
  );
}

export function RunButtons({ runId, draft }: { runId: string; draft: boolean }) {
  const { pending, state, run } = useRun();
  if (!draft) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" disabled={pending} className={quiet} onClick={() => run(() => recalculateRunAction(runId))}>
        Recalculate from attendance
      </button>
      <button
        type="button"
        disabled={pending}
        className={primary}
        onClick={() => {
          if (window.confirm("Finalize this payroll? Staff will see their payslips and nothing in it can be changed afterwards.")) run(() => finalizeRunAction(runId));
        }}
      >
        Finalize
      </button>
      <button
        type="button"
        disabled={pending}
        className="rounded-full px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
        onClick={() => {
          if (window.confirm("Delete this draft? Nothing has been paid or shown to staff.")) run(() => deleteDraftRunAction(runId));
        }}
      >
        Delete draft
      </button>
      <Notice state={state} />
    </div>
  );
}

/** Bonus and any other deduction for one payslip, typed in by hand. */
export function AdjustForm({ slipId, bonus, otherDeduction, note }: { slipId: string; bonus: number; otherDeduction: number; note: string }) {
  const { pending, state, run } = useRun();
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        run(() => saveAdjustmentsAction(slipId, fd));
      }}
    >
      <input name="bonus" type="number" min={0} step={1} defaultValue={bonus} aria-label="Bonus" placeholder="Bonus" className={`${input} w-24`} />
      <input name="otherDeduction" type="number" min={0} step={1} defaultValue={otherDeduction} aria-label="Other deduction" placeholder="Deduct" className={`${input} w-24`} />
      <input name="note" maxLength={200} defaultValue={note} aria-label="Note" placeholder="Note (optional)" className={`${input} w-44`} />
      <button type="submit" disabled={pending} className={quiet}>
        {pending ? "..." : "Save"}
      </button>
      <Notice state={state} />
    </form>
  );
}
