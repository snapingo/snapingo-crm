"use client";

import { keepOnSubmit } from "@/lib/useKeptForm";
import { useActionState, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { MapPin } from "lucide-react";
import {
  addHolidayAction,
  cancelLeaveAction,
  decideLeaveAction,
  decideRemoteAction,
  deleteHolidayAction,
  importHolidaysAction,
  markPresentAction,
  requestLeaveAction,
  saveAssignmentSettingsAction,
  saveLoginRuleAction,
  saveAttendanceSettingsAction,
  setOfficeLocationAction,
} from "@/lib/actions/attendance";
import type { FormState } from "@/lib/actions/admin-leads";
import { positionForm, readPosition } from "./geo";

const input = "mt-1 w-full rounded-xl border border-ink-200 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100";
const primary = "rounded-full bg-brand-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-50";

function Notice({ state }: { state: FormState }) {
  if (!state) return null;
  return "error" in state ? (
    <p className="text-sm font-medium text-red-600" role="alert">
      {state.error}
    </p>
  ) : (
    <p className="text-sm font-medium text-emerald-700" role="status">
      {state.success}
    </p>
  );
}

/** Runs a server action from a button and refreshes the page with its answer shown next to it. */
function useRun() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [state, setState] = useState<FormState>();
  const run = (job: () => Promise<FormState>) =>
    start(async () => {
      try {
        setState(await job());
        router.refresh();
      } catch (e) {
        setState({ error: e instanceof Error ? e.message : "Something went wrong. Try again." });
      }
    });
  return { pending, state, run };
}

export function LeaveForm({ today }: { today: string }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState<FormState, FormData>(async (_p, fd) => {
    const result = await requestLeaveAction(fd);
    if (result && "success" in result) formRef.current?.reset();
    return result;
  }, undefined);
  return (
    <form ref={formRef} onSubmit={keepOnSubmit(action)} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">
          <span className="font-medium text-ink-700">From</span>
          <input type="date" name="fromDate" min={today} required className={input} />
        </label>
        <label className="text-sm">
          <span className="font-medium text-ink-700">To (same day if one day)</span>
          <input type="date" name="toDate" min={today} className={input} />
        </label>
      </div>
      <label className="flex items-center gap-2 text-sm text-ink-700">
        <input type="checkbox" name="halfDay" className="h-4 w-4 rounded border-ink-300" /> Half day (one day only)
      </label>
      <label className="block text-sm">
        <span className="font-medium text-ink-700">Reason</span>
        <textarea name="reason" rows={2} maxLength={300} required className={input} />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={primary}>
          {pending ? "Sending..." : "Ask for leave"}
        </button>
        <Notice state={state} />
      </div>
    </form>
  );
}

export function WithdrawLeave({ id }: { id: string }) {
  const { pending, state, run } = useRun();
  return (
    <span className="inline-flex items-center gap-2">
      <button type="button" disabled={pending} onClick={() => run(() => cancelLeaveAction(id))} className="text-xs font-semibold text-red-600 hover:underline disabled:opacity-50">
        Withdraw
      </button>
      {state && "error" in state && <span className="text-xs text-red-600">{state.error}</span>}
    </span>
  );
}

/** Approve / Reject for a work-from-outside request or a leave request. */
/** Super Admin: records a person present for a day they have no attendance for. */
export function MarkPresentButton({ userId, date }: { userId: string; date: string }) {
  const { pending, state, run } = useRun();
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button type="button" disabled={pending} onClick={() => run(() => markPresentAction(userId, date))} className="rounded-full border border-ink-200 px-3 py-1 text-xs font-semibold text-ink-700 hover:border-brand-400 disabled:opacity-50">
        {pending ? "Saving..." : "Mark present"}
      </button>
      {state && "error" in state && <span className="text-xs text-red-600">{state.error}</span>}
    </span>
  );
}

export function DecisionButtons({ kind, id }: { kind: "remote" | "leave"; id: string }) {
  const { pending, state, run } = useRun();
  const decide = (d: "APPROVED" | "REJECTED") => run(() => (kind === "remote" ? decideRemoteAction(id, d) : decideLeaveAction(id, d)));
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" disabled={pending} onClick={() => decide("APPROVED")} className="rounded-full bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
        Approve
      </button>
      <button type="button" disabled={pending} onClick={() => decide("REJECTED")} className="rounded-full border border-red-200 px-4 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50">
        Reject
      </button>
      {state && "error" in state && <span className="text-xs text-red-600">{state.error}</span>}
    </div>
  );
}

export interface SettingsValues {
  shiftStart: string;
  shiftEnd: string;
  graceMinutes: number;
  halfDayBelowHours: number;
  weeklyOffDays: number[];
  officeName: string;
  officeAddress: string;
  officeRadiusM: number;
  maxAccuracyM: number;
  annualLeaveDays: number;
  idleTimeoutMinutes: number;
  breakHardLimitMinutes: number;
  trackingStartsOn: string;
  officeLat: number | null;
  officeLng: number | null;
  roundRobinEnabled: boolean;
  roundRobinSkipAbsent: boolean;
  requireOfficeLogin: boolean;
}

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function SettingsForm({ values }: { values: SettingsValues }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveAttendanceSettingsAction, undefined);
  const where = useRun();
  const rr = useRun();
  const rule = useRun();
  return (
    <div className="space-y-6">
      <form onSubmit={keepOnSubmit(action)} className="space-y-5 rounded-2xl border border-ink-100 bg-white p-5 shadow-sm">
        <h2 className="font-heading text-base font-bold text-ink-900">Shift and office</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm">
            <span className="font-medium text-ink-700">Shift starts</span>
            <input type="time" name="shiftStart" defaultValue={values.shiftStart} required className={input} />
          </label>
          <label className="text-sm">
            <span className="font-medium text-ink-700">Shift ends</span>
            <input type="time" name="shiftEnd" defaultValue={values.shiftEnd} required className={input} />
          </label>
          <label className="text-sm">
            <span className="font-medium text-ink-700">Grace (minutes)</span>
            <input type="number" name="graceMinutes" min={0} max={120} defaultValue={values.graceMinutes} className={input} />
          </label>
          <label className="text-sm">
            <span className="font-medium text-ink-700">Paid leave per year (days)</span>
            <input type="number" name="annualLeaveDays" min={0} max={60} defaultValue={values.annualLeaveDays} className={input} />
          </label>
          <label className="text-sm">
            <span className="font-medium text-ink-700">Sign staff out after idle (minutes, 0 = never)</span>
            <input type="number" name="idleTimeoutMinutes" min={0} max={240} defaultValue={values.idleTimeoutMinutes} className={input} />
          </label>
          <label className="text-sm">
            <span className="font-medium text-ink-700">Break limit a day (minutes, all breaks together)</span>
            <input type="number" name="breakHardLimitMinutes" min={10} max={480} required defaultValue={values.breakHardLimitMinutes} className={input} />
          </label>
          <label className="text-sm">
            <span className="font-medium text-ink-700">Attendance counts from (date)</span>
            <input type="date" name="trackingStartsOn" defaultValue={values.trackingStartsOn} className={input} />
            <span className="mt-1 block text-xs text-ink-500">Days before this are never marked absent and are paid in full. Leave empty to count every day.</span>
          </label>
          <label className="text-sm">
            <span className="font-medium text-ink-700">Half day if under (hours)</span>
            <input type="number" name="halfDayBelowHours" min={1} max={12} step="0.5" defaultValue={values.halfDayBelowHours} className={input} />
          </label>
        </div>
        <fieldset>
          <legend className="text-sm font-medium text-ink-700">Weekly off</legend>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
            {DAYS.map((d, i) => (
              <label key={d} className="flex items-center gap-2 text-sm text-ink-700">
                <input type="checkbox" name="weeklyOff" value={i} defaultChecked={values.weeklyOffDays.includes(i)} className="h-4 w-4 rounded border-ink-300" />
                {d}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">
            <span className="font-medium text-ink-700">Office name</span>
            <input name="officeName" defaultValue={values.officeName} required className={input} />
          </label>
          <label className="text-sm">
            <span className="font-medium text-ink-700">Office address</span>
            <input name="officeAddress" defaultValue={values.officeAddress} required className={input} />
          </label>
          <label className="text-sm">
            <span className="font-medium text-ink-700">Allowed distance from the office (metres)</span>
            <input type="number" name="officeRadiusM" min={30} max={2000} defaultValue={values.officeRadiusM} className={input} />
          </label>
          <label className="text-sm">
            <span className="font-medium text-ink-700">Reject GPS readings vaguer than (metres)</span>
            <input type="number" name="maxAccuracyM" min={20} max={500} defaultValue={values.maxAccuracyM} className={input} />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={pending} className={primary}>
            {pending ? "Saving..." : "Save"}
          </button>
          <Notice state={state} />
        </div>
      </form>

      <section className="rounded-2xl border border-ink-100 bg-white p-5 shadow-sm">
        <h2 className="font-heading text-base font-bold text-ink-900">Office location</h2>
        <p className="mt-1 text-sm text-ink-500">
          {values.officeLat !== null && values.officeLng !== null
            ? `Saved: ${values.officeLat.toFixed(5)}, ${values.officeLng.toFixed(5)}. Press the button again from inside the office to replace it.`
            : "Not set. Stand inside the office, near a window, and press the button. Until it is set, nobody can check in from the office."}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={where.pending}
            onClick={() => where.run(async () => setOfficeLocationAction(positionForm(await readPosition())))}
            className={`${primary} flex items-center gap-2`}
          >
            <MapPin className="h-4 w-4" aria-hidden />
            {where.pending ? "Reading location..." : "Use my current location"}
          </button>
          <Notice state={where.state} />
        </div>
      </section>

      <section className="rounded-2xl border border-ink-100 bg-white p-5 shadow-sm">
        <h2 className="font-heading text-base font-bold text-ink-900">Sign in from the office</h2>
        <p className="mt-1 text-sm text-ink-500">
          When on, staff accounts must be at the office to sign in. Anyone outside gets a request sent to the Super Admins, and can sign in once one approves (valid for that day). Admins and Super Admins are not affected. Off by default, and it cannot be switched on before the office location is saved.
        </p>
        <p className="mt-1 text-sm text-amber-700">
          Computers often report a vague location. If people at the office are asked for approval, raise &ldquo;Reject GPS readings vaguer than&rdquo; above or leave this off.
        </p>
        <form
          className="mt-3 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            rule.run(() => saveLoginRuleAction(fd));
          }}
        >
          <label className="flex items-center gap-2 text-sm text-ink-700">
            <input type="checkbox" name="requireOfficeLogin" defaultChecked={values.requireOfficeLogin} className="h-4 w-4 rounded border-ink-300" />
            Staff must sign in from the office
          </label>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button type="submit" disabled={rule.pending} className={primary}>
              {rule.pending ? "Saving..." : "Save"}
            </button>
            <Notice state={rule.state} />
          </div>
        </form>
      </section>

      <section className="rounded-2xl border border-ink-100 bg-white p-5 shadow-sm">
        <h2 className="font-heading text-base font-bold text-ink-900">Lead hand-out</h2>
        <p className="mt-1 text-sm text-ink-500">
          Saved here for the round-robin hand-out of new leads. It takes effect only after the website&apos;s assign step is switched to read it.
        </p>
        <form
          className="mt-3 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            rr.run(() => saveAssignmentSettingsAction(fd));
          }}
        >
          <label className="flex items-center gap-2 text-sm text-ink-700">
            <input type="checkbox" name="roundRobinEnabled" defaultChecked={values.roundRobinEnabled} className="h-4 w-4 rounded border-ink-300" />
            Give new leads in turn (round robin)
          </label>
          <label className="flex items-center gap-2 text-sm text-ink-700">
            <input type="checkbox" name="roundRobinSkipAbsent" defaultChecked={values.roundRobinSkipAbsent} className="h-4 w-4 rounded border-ink-300" />
            Skip people who are absent or on leave today
          </label>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button type="submit" disabled={rr.pending} className={primary}>
              {rr.pending ? "Saving..." : "Save"}
            </button>
            <Notice state={rr.state} />
          </div>
        </form>
      </section>
    </div>
  );
}

export function HolidayForms({ today }: { today: string }) {
  const addRef = useRef<HTMLFormElement>(null);
  const [addState, add, adding] = useActionState<FormState, FormData>(async (prev, fd) => {
    const result = await addHolidayAction(prev, fd);
    if (result && "success" in result) addRef.current?.reset();
    return result;
  }, undefined);
  const imp = useRun();
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form ref={addRef} onSubmit={keepOnSubmit(add)} className="space-y-3 rounded-2xl border border-ink-100 bg-white p-5 shadow-sm">
        <h2 className="font-heading text-base font-bold text-ink-900">Add a holiday</h2>
        <label className="block text-sm">
          <span className="font-medium text-ink-700">Date</span>
          <input type="date" name="date" defaultValue={today} required className={input} />
        </label>
        <label className="block text-sm">
          <span className="font-medium text-ink-700">Name</span>
          <input name="name" required maxLength={120} className={input} placeholder="Diwali" />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={adding} className={primary}>
            {adding ? "Saving..." : "Save holiday"}
          </button>
          <Notice state={addState} />
        </div>
      </form>

      <form
        className="space-y-3 rounded-2xl border border-ink-100 bg-white p-5 shadow-sm"
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          imp.run(() => importHolidaysAction(fd));
        }}
      >
        <h2 className="font-heading text-base font-bold text-ink-900">Import a list</h2>
        <p className="text-sm text-ink-500">CSV or Excel with the date in the first column and the name in the second, for example 26/01/2026, Republic Day. A heading row is fine.</p>
        <input type="file" name="file" accept=".csv,.xlsx" required aria-label="Holiday file" className="max-w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-ink-100 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-ink-700" />
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={imp.pending} className={primary}>
            {imp.pending ? "Importing..." : "Import"}
          </button>
          <Notice state={imp.state} />
        </div>
      </form>
    </div>
  );
}

export function DeleteHoliday({ id, name }: { id: string; name: string }) {
  const { pending, run } = useRun();
  return (
    <button type="button" disabled={pending} aria-label={`Remove ${name}`} onClick={() => run(() => deleteHolidayAction(id))} className="text-xs font-semibold text-red-600 hover:underline disabled:opacity-50">
      Remove
    </button>
  );
}
