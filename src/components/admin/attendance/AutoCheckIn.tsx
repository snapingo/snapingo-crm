"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { autoCheckInAction } from "@/lib/actions/attendance";
import type { AttendancePrompt } from "@/lib/attendancePrompt";
import type { FormState } from "@/lib/actions/admin-leads";
import { positionForm, readPosition } from "./geo";

// Marks attendance as soon as the panel opens. If it cannot (outside the office,
// location blocked), it says why and stays until the person is marked.

export default function AutoCheckIn({ prompt, attendanceHref }: { prompt: AttendancePrompt | null; attendanceHref: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<FormState>();
  const tried = useRef(false);
  const needed = prompt !== null;
  const anywhere = prompt?.anywhere ?? false;

  const mark = useCallback(() => {
    start(async () => {
      try {
        let form = new FormData();
        if (!anywhere) {
          try {
            form = positionForm(await readPosition());
          } catch (err) {
            form = positionForm(null, { problem: err instanceof Error ? err.message : "Could not read your location." });
          }
        }
        const answer = await autoCheckInAction(form);
        setResult(answer);
        router.refresh();
      } catch {
        setResult({ error: "Could not reach the server. Check your internet and try again." });
      }
    });
  }, [anywhere, router]);

  useEffect(() => {
    if (!needed || tried.current) return;
    tried.current = true;
    mark();
  }, [needed, mark]);

  if (result && "success" in result) {
    return (
      <p role="status" className="print-hide mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
        {result.success}
      </p>
    );
  }
  if (!needed) return null;
  if (pending || !result) {
    return (
      <p role="status" className="print-hide mb-4 rounded-2xl border border-ink-200 bg-white px-4 py-3 text-sm text-ink-600">
        Marking your attendance{anywhere ? "..." : ". Allow location if the browser asks."}
      </p>
    );
  }
  return (
    <div role="alert" className="print-hide mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
      <p className="font-bold">Your attendance is not marked</p>
      <p className="mt-0.5">{"error" in result ? result.error : null}</p>
      <div className="mt-2 flex flex-wrap items-center gap-4">
        <button type="button" onClick={mark} className="rounded-full bg-brand-600 px-4 py-1.5 font-semibold text-white hover:bg-brand-700">
          Try again
        </button>
        <Link href={attendanceHref} className="font-semibold underline">
          Open Attendance
        </Link>
      </div>
    </div>
  );
}
