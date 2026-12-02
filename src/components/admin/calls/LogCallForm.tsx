"use client";

import { useState, useTransition, type FormEvent } from "react";
import { PhoneCall } from "lucide-react";
import { logCallAction } from "@/lib/actions/callLog";
import {
  callDirections,
  directionLabels,
  outcomeLabels,
  outcomesFor,
  type CallDirectionValue,
  type CallOutcomeValue,
} from "@/lib/callLog";

const fieldClass =
  "w-full rounded-xl border border-ink-200 bg-white px-3 py-2 text-sm text-ink-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100";
const labelClass = "mb-1 block text-xs font-bold uppercase tracking-wide text-ink-900";

// Written after a call on the person's own phone. Not a <form action>: React
// clears a form's fields after each submit, and a mistake shouldn't make
// someone retype everything.
export default function LogCallForm({ leadId, minDate, today }: { leadId: string; minDate: string; today: string }) {
  const [open, setOpen] = useState(false);
  const [direction, setDirection] = useState<CallDirectionValue>("OUTGOING");
  const [outcome, setOutcome] = useState<CallOutcomeValue>("CONNECTED");
  const [minutes, setMinutes] = useState("");
  const [seconds, setSeconds] = useState("");
  const [note, setNote] = useState("");
  const [leadStatus, setLeadStatus] = useState("");
  const [followDate, setFollowDate] = useState("");
  const [followTime, setFollowTime] = useState("");
  const [earlier, setEarlier] = useState(false);
  const [date, setDate] = useState(today);
  const [time, setTime] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  function reset() {
    setDirection("OUTGOING");
    setOutcome("CONNECTED");
    setMinutes("");
    setSeconds("");
    setNote("");
    setLeadStatus("");
    setFollowDate("");
    setFollowTime("");
    setEarlier(false);
    setDate(today);
    setTime("");
    setError(null);
  }

  function chooseDirection(next: CallDirectionValue) {
    setDirection(next);
    // Keep the result if it still fits, otherwise fall back to the first one that does.
    if (!outcomesFor(next).includes(outcome)) setOutcome(outcomesFor(next)[0]);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    setError(null);
    startTransition(async () => {
      const data = new FormData();
      data.set("direction", direction);
      data.set("outcome", outcome);
      if (outcome === "CONNECTED") {
        data.set("minutes", minutes || "0");
        data.set("seconds", seconds || "0");
      }
      if (earlier) {
        data.set("date", date);
        data.set("time", time);
      }
      data.set("note", note);
      data.set("leadStatus", leadStatus);
      data.set("followDate", followDate);
      data.set("followTime", followTime);
      const result = await logCallAction(leadId, undefined, data);
      if (result && "success" in result) {
        reset();
        setOpen(false);
        setSaved(true);
      } else setError(result && "error" in result ? result.error : "Something went wrong. Please try again.");
    });
  }

  if (!open) {
    return (
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => {
            setSaved(false);
            setOpen(true);
          }}
          className="flex items-center gap-1.5 rounded-full border border-ink-200 px-4 py-2 text-sm font-semibold text-ink-700 transition hover:border-brand-400 hover:text-brand-600"
        >
          <PhoneCall className="h-4 w-4" />
          Log a call
        </button>
        {saved && (
          <span className="text-sm font-medium text-emerald-700" role="status">
            Call saved.
          </span>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mt-3 flex flex-col gap-4 rounded-xl border border-ink-100 bg-ink-50/40 p-4">
      <fieldset>
        <legend className={labelClass}>Who called</legend>
        <div className="flex flex-wrap gap-2">
          {callDirections.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => chooseDirection(d)}
              aria-pressed={direction === d}
              className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition ${
                direction === d
                  ? "border-brand-600 bg-brand-50 text-brand-700"
                  : "border-ink-200 bg-white text-ink-700 hover:border-brand-300"
              }`}
            >
              {directionLabels[d]}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className={labelClass}>What happened</legend>
        <div className="flex flex-wrap gap-2">
          {outcomesFor(direction).map((o) => (
            <button
              key={o}
              type="button"
              onClick={() => setOutcome(o)}
              aria-pressed={outcome === o}
              className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition ${
                outcome === o
                  ? "border-brand-600 bg-brand-50 text-brand-700"
                  : "border-ink-200 bg-white text-ink-700 hover:border-brand-300"
              }`}
            >
              {outcomeLabels[o]}
            </button>
          ))}
        </div>
      </fieldset>

      {outcome === "CONNECTED" && (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="call-min" className={labelClass}>
              Minutes
            </label>
            <input id="call-min" type="number" min={0} max={240} inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} className={fieldClass} placeholder="0" />
          </div>
          <div>
            <label htmlFor="call-sec" className={labelClass}>
              Seconds
            </label>
            <input id="call-sec" type="number" min={0} max={59} inputMode="numeric" value={seconds} onChange={(e) => setSeconds(e.target.value)} className={fieldClass} placeholder="0" />
          </div>
        </div>
      )}

      <div>
        <label htmlFor="call-note" className={labelClass}>
          Note
        </label>
        <input id="call-note" type="text" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} className={fieldClass} placeholder="What was said (optional)" />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="call-status" className={labelClass}>
            Lead status now
          </label>
          <select id="call-status" value={leadStatus} onChange={(e) => setLeadStatus(e.target.value)} className={fieldClass}>
            <option value="">No change</option>
            <option value="CONTACTED">Contacted</option>
            <option value="QUOTED">Quoted</option>
          </select>
        </div>
        <div>
          <label htmlFor="call-follow-date" className={labelClass}>
            Call again on
          </label>
          <input id="call-follow-date" type="date" min={today} value={followDate} onChange={(e) => setFollowDate(e.target.value)} className={fieldClass} />
        </div>
        <div>
          <label htmlFor="call-follow-time" className={labelClass}>
            At
          </label>
          <input id="call-follow-time" type="time" value={followTime} onChange={(e) => setFollowTime(e.target.value)} className={fieldClass} />
        </div>
      </div>

      <div>
        <label className="flex items-center gap-2 text-sm text-ink-700">
          <input type="checkbox" checked={earlier} onChange={(e) => setEarlier(e.target.checked)} className="h-4 w-4 rounded border-ink-300 text-brand-600" />
          This call was earlier, not just now
        </label>
        {earlier && (
          <div className="mt-2 grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="call-date" className={labelClass}>
                Date
              </label>
              <input id="call-date" type="date" max={minDate} value={date} onChange={(e) => setDate(e.target.value)} className={fieldClass} />
            </div>
            <div>
              <label htmlFor="call-time" className={labelClass}>
                Time
              </label>
              <input id="call-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} className={fieldClass} />
            </div>
          </div>
        )}
      </div>

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-600" role="alert">
          {error}
        </p>
      )}

      <div className="flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={() => {
            reset();
            setOpen(false);
          }}
          className="text-sm font-semibold text-ink-500 hover:text-ink-700"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={pending}
          className="rounded-full bg-brand-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60"
        >
          {pending ? "Saving..." : "Save call"}
        </button>
      </div>
    </form>
  );
}
