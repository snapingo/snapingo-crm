"use client";

import { useState, useTransition } from "react";
import { updateLeadIntentAction } from "@/lib/actions/leadIntent";
import { INTENTS, intentLabels, type Intent } from "@/lib/leadIntent";
import type { FormState } from "@/lib/actions/admin-leads";

const selectedStyle: Record<Intent, string> = {
  HOT: "border-red-300 bg-red-50 text-red-700",
  WARM: "border-amber-300 bg-amber-50 text-amber-700",
  COLD: "border-sky-300 bg-sky-50 text-sky-700",
};

/** Hot / Warm / Cold buttons and the day the customer expects to book. Saves as soon as either changes. */
export default function LeadIntentControl({
  leadId,
  intent,
  expectedBookingDate,
}: {
  leadId: string;
  intent: Intent | null;
  expectedBookingDate: string | null;
}) {
  const [heat, setHeat] = useState<Intent | null>(intent);
  const [day, setDay] = useState(expectedBookingDate ?? "");
  const [pending, start] = useTransition();
  const [result, setResult] = useState<FormState>();

  const save = (nextHeat: Intent | null, nextDay: string) =>
    start(async () => {
      try {
        setResult(await updateLeadIntentAction(leadId, { intent: nextHeat, expectedBookingDate: nextDay || null }));
      } catch {
        setResult({ error: "Could not save. Try again." });
      }
    });

  return (
    <section className="mt-6 rounded-2xl border border-ink-100 bg-white p-4 shadow-sm" aria-label="How warm is this lead">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div>
          <p className="text-xs font-semibold text-ink-500">How warm</p>
          <div className="mt-1 flex gap-1.5" role="group" aria-label="How warm">
            {INTENTS.map((i) => (
              <button
                key={i}
                type="button"
                disabled={pending}
                aria-pressed={heat === i}
                onClick={() => {
                  const next = heat === i ? null : i;
                  setHeat(next);
                  save(next, day);
                }}
                className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition disabled:opacity-60 ${heat === i ? selectedStyle[i] : "border-ink-200 text-ink-600 hover:border-ink-300"}`}
              >
                {intentLabels[i]}
              </button>
            ))}
          </div>
        </div>
        <label className="text-sm">
          <span className="block text-xs font-semibold text-ink-500">Expects to book on</span>
          <input
            type="date"
            value={day}
            disabled={pending}
            onChange={(e) => {
              setDay(e.target.value);
              save(heat, e.target.value);
            }}
            className="mt-1 rounded-xl border border-ink-200 bg-white px-3 py-1.5 text-sm disabled:opacity-60"
          />
        </label>
        {result && "error" in result && (
          <p className="text-sm font-medium text-red-600" role="alert">
            {result.error}
          </p>
        )}
      </div>
    </section>
  );
}
