"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { heartbeatAction, idleSignOutAction } from "@/lib/actions/breaks";
import { isIdle, secondsUntilIdle } from "@/lib/breaks";

// Signs the person out after too long without activity (and checks them out at their
// last activity). Activity is shared between tabs through localStorage, so working in
// one tab keeps the others awake. While the browser is active it also tells the server
// every few minutes, which is what lets the server check out someone who simply closed
// the tab. Does nothing when the timeout is 0.

const STORAGE_KEY = "snapingo:last-activity";
const HEARTBEAT_EVERY_MS = 4 * 60_000;
const WARN_FOR_SECONDS = 120;
const CHECK_EVERY_MS = 5_000;
const ACTIVITY_EVENTS = ["pointerdown", "pointermove", "keydown", "scroll", "touchstart", "wheel"] as const;

const readShared = (): number => {
  try {
    return Number(window.localStorage.getItem(STORAGE_KEY)) || 0;
  } catch {
    return 0;
  }
};

export default function IdleGuard({ timeoutMinutes, breakExcusedUntilMs }: { timeoutMinutes: number; breakExcusedUntilMs: number | null }) {
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [, startSignOut] = useTransition();
  const last = useRef(0);
  const lastBeat = useRef(0);
  const signingOut = useRef(false);

  useEffect(() => {
    if (timeoutMinutes <= 0) return;
    const mark = () => {
      last.current = Date.now();
      try {
        window.localStorage.setItem(STORAGE_KEY, String(last.current));
      } catch {
        // Private mode: this tab still tracks its own activity.
      }
    };
    mark();
    // Moving the mouse fires constantly; recording once a second is plenty.
    let throttled = false;
    const onActivity = () => {
      if (throttled) return;
      throttled = true;
      mark();
      window.setTimeout(() => (throttled = false), 1000);
    };
    for (const e of ACTIVITY_EVENTS) window.addEventListener(e, onActivity, { passive: true });

    const timer = window.setInterval(() => {
      const now = Date.now();
      last.current = Math.max(last.current, readShared());
      if (isIdle({ lastActivityMs: last.current, nowMs: now, timeoutMinutes, breakExcusedUntilMs })) {
        if (!signingOut.current) {
          signingOut.current = true;
          startSignOut(() => idleSignOutAction(new Date(last.current).toISOString()));
        }
        return;
      }
      const left = secondsUntilIdle(last.current, now, timeoutMinutes);
      setSecondsLeft(breakExcusedUntilMs == null && left <= WARN_FOR_SECONDS ? left : null);
      if (last.current > lastBeat.current && now - lastBeat.current >= HEARTBEAT_EVERY_MS) {
        lastBeat.current = now;
        void heartbeatAction().catch(() => undefined);
      }
    }, CHECK_EVERY_MS);

    return () => {
      for (const e of ACTIVITY_EVENTS) window.removeEventListener(e, onActivity);
      window.clearInterval(timer);
    };
  }, [timeoutMinutes, breakExcusedUntilMs]);

  if (secondsLeft === null) return null;
  const m = Math.floor(secondsLeft / 60);
  const s = String(secondsLeft % 60).padStart(2, "0");
  return (
    <div role="alert" className="fixed inset-x-4 bottom-4 z-[90] mx-auto max-w-md rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 shadow-lg">
      <p className="font-semibold">You will be signed out in {m}:{s}</p>
      <p className="mt-0.5">You have been inactive. Move the mouse or press a key to stay signed in.</p>
    </div>
  );
}
