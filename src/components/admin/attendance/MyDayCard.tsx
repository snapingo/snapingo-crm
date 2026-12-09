"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LogIn, LogOut, MapPin } from "lucide-react";
import { checkInAction, checkOutAction, requestRemoteSigninAction } from "@/lib/actions/attendance";
import { endBreakAction, startBreakAction } from "@/lib/actions/breaks";
import type { FormState } from "@/lib/actions/admin-leads";
import { positionForm, readPosition } from "./geo";

export interface MyDay {
  checkInAt: string | null;
  checkOutAt: string | null;
  lateMinutes: number;
  method: string | null;
  /** A Super Admin checks in with a button from anywhere. */
  anywhere: boolean;
  remote: "none" | "pending" | "approved" | "rejected";
  shift: string | null;
  officeSet: boolean;
  breaks: {
    /** Each kind of break with the minutes of it used today. */
    types: { id: string; name: string; allowed: number; used: number }[];
    /** The break running now, if any. */
    running: { typeName: string; startedAtIso: string; allowed: number; used: number } | null;
  };
}

const time = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const methodText: Record<string, string> = { OFFICE_CHECK: "From the office", REMOTE_APPROVED: "Approved from outside", SELF_CHECK_IN: "Checked in" };

export default function MyDayCard({ day }: { day: MyDay }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<FormState>();
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");

  // While a request waits for a Super Admin, look for the answer every few seconds.
  useEffect(() => {
    if (day.remote !== "pending") return;
    const t = setInterval(() => router.refresh(), 8000);
    return () => clearInterval(t);
  }, [day.remote, router]);

  const checkedIn = !!day.checkInAt && !day.checkOutAt;
  const onBreak = day.breaks.running;
  const done = !!day.checkOutAt;

  const run = (job: () => Promise<FormState>) =>
    start(async () => {
      setMessage(undefined);
      try {
        const result = await job();
        setMessage(result);
        router.refresh();
      } catch (e) {
        setMessage({ error: e instanceof Error ? e.message : "Something went wrong. Try again." });
      }
    });

  // A location that cannot be read does not stop the check-in; it is recorded without one.
  const checkIn = () =>
    run(async () => {
      if (day.anywhere) return checkInAction(new FormData());
      const form = await readPosition().then(
        (pos) => positionForm(pos),
        (err) => positionForm(null, { problem: err instanceof Error ? err.message : "Could not read your location." }),
      );
      return checkInAction(form);
    });

  const askApproval = () =>
    run(async () => {
      const pos = await readPosition().catch(() => null);
      const res = await requestRemoteSigninAction(positionForm(pos, { reason }));
      if (res && "success" in res) setAsking(false);
      return res;
    });

  return (
    <section className="rounded-2xl border border-ink-100 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-heading text-lg font-bold text-ink-900">
            {checkedIn ? "You are checked in" : done ? "Day finished" : "Not checked in yet"}
          </h2>
          <p className="mt-1 text-sm text-ink-500">
            {day.checkInAt ? (
              <>
                In at {time(day.checkInAt)}
                {day.checkOutAt && <> · out at {time(day.checkOutAt)}</>}
                {day.method && <> · {methodText[day.method] ?? day.method}</>}
                {day.lateMinutes > 0 && <span className="font-semibold text-amber-700"> · {day.lateMinutes} min late</span>}
              </>
            ) : day.shift ? (
              `Shift ${day.shift}`
            ) : (
              "Shift time is not set yet."
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!checkedIn && (
            <button
              type="button"
              onClick={checkIn}
              disabled={pending}
              className="flex items-center gap-2 rounded-full bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-50"
            >
              <LogIn className="h-4 w-4" aria-hidden />
              {pending ? "Checking..." : done ? "Check in again" : "Check in"}
            </button>
          )}
          {checkedIn && (
            <button
              type="button"
              onClick={() => run(() => checkOutAction())}
              disabled={pending}
              className="flex items-center gap-2 rounded-full border border-ink-200 px-5 py-2.5 text-sm font-semibold text-ink-700 transition hover:border-brand-400 disabled:opacity-50"
            >
              <LogOut className="h-4 w-4" aria-hidden />
              Check out
            </button>
          )}
        </div>
      </div>

      {checkedIn && day.breaks.types.length > 0 && (
        <div className="mt-4 rounded-xl bg-ink-50/70 p-4">
          {onBreak ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-ink-900">
                <span className="font-semibold">On a {onBreak.typeName.toLowerCase()} break</span> since {time(onBreak.startedAtIso)}
                <span className="text-ink-500"> ({onBreak.used} of {onBreak.allowed} minutes used)</span>
              </p>
              <button type="button" onClick={() => run(() => endBreakAction())} disabled={pending} className="rounded-full bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-50">
                End break
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-ink-900">Take a break</span>
              {day.breaks.types.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => run(() => startBreakAction(t.id))}
                  disabled={pending}
                  className="rounded-full border border-ink-200 bg-white px-4 py-1.5 text-sm font-semibold text-ink-700 transition hover:border-brand-400 disabled:opacity-50"
                >
                  {t.name}
                  <span className={`ml-1.5 text-xs font-normal ${t.used > t.allowed ? "text-red-600" : "text-ink-500"}`}>
                    {t.used > t.allowed ? `${t.used - t.allowed} over` : `${t.allowed - t.used} left`}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {!day.anywhere && !checkedIn && (
        <div className="mt-4 rounded-xl bg-ink-50/70 p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-ink-900">
            <MapPin className="h-4 w-4 text-ink-400" aria-hidden />
            Working from outside the office today?
          </p>
          {day.remote === "approved" && <p className="mt-1 text-sm text-emerald-700">Approved for today. Press Check in.</p>}
          {day.remote === "pending" && <p className="mt-1 text-sm text-ink-600">Waiting for a Super Admin to answer. This page updates by itself.</p>}
          {day.remote === "rejected" && <p className="mt-1 text-sm text-red-600">Your request was rejected. Ask your Super Admin if you need it again.</p>}
          {(day.remote === "none" || day.remote === "rejected") &&
            (asking ? (
              <div className="mt-3 space-y-2">
                <label className="block text-sm">
                  <span className="font-medium text-ink-700">Reason</span>
                  <textarea
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    rows={2}
                    maxLength={300}
                    className="mt-1 w-full rounded-xl border border-ink-200 px-3 py-2 text-sm"
                    placeholder="For example: client meeting in Noida"
                  />
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={askApproval}
                    disabled={pending || reason.trim().length < 5}
                    className="rounded-full bg-brand-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    {pending ? "Sending..." : "Send request"}
                  </button>
                  <button type="button" onClick={() => setAsking(false)} className="rounded-full px-4 py-2 text-sm font-semibold text-ink-600">
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button type="button" onClick={() => setAsking(true)} className="mt-2 text-sm font-semibold text-brand-700 hover:underline">
                Ask a Super Admin to approve
              </button>
            ))}
        </div>
      )}

      {!day.anywhere && !day.officeSet && (
        <p className="mt-3 text-sm text-amber-700">The office location is not saved yet, so your location is not checked. Check in still marks your attendance.</p>
      )}

      {message && "error" in message && (
        <p className="mt-3 text-sm font-medium text-red-600" role="alert">
          {message.error}
        </p>
      )}
      {message && "success" in message && (
        <p className="mt-3 text-sm font-medium text-emerald-700" role="status">
          {message.success}
        </p>
      )}
    </section>
  );
}
