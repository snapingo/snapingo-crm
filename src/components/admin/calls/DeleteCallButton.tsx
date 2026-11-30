"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { deleteCallLogAction } from "@/lib/actions/callLog";

// Two taps, so a stray tap doesn't remove a call.
export default function DeleteCallButton({ callId }: { callId: string }) {
  const [sure, setSure] = useState(false);
  const [pending, startTransition] = useTransition();

  return sure ? (
    <button
      type="button"
      disabled={pending}
      onClick={() => startTransition(() => deleteCallLogAction(callId))}
      className="flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 disabled:opacity-60"
    >
      <Trash2 className="h-3 w-3" />
      Sure? Remove
    </button>
  ) : (
    <button
      type="button"
      onClick={() => setSure(true)}
      aria-label="Remove this call"
      className="rounded-full p-1.5 text-ink-400 transition hover:text-red-600"
    >
      <Trash2 className="h-3.5 w-3.5" />
    </button>
  );
}
