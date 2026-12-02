"use client";

import { useActionState, useState } from "react";
import { decidePaymentProofAction, type FormState } from "@/lib/actions/paymentProofs";
import { keepOnSubmit } from "@/lib/useKeptForm";

export default function ProofDecision({ proofId, seen, amount }: { proofId: string; seen: string; amount: number }) {
  const [state, action, pending] = useActionState<FormState, FormData>(decidePaymentProofAction.bind(null, proofId), undefined);
  const [rejecting, setRejecting] = useState(false);
  return (
    <form onSubmit={keepOnSubmit(action)} data-no-draft className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="seen" value={seen} />
      <input type="hidden" name="amount" value={amount} />
      {rejecting ? (
        <>
          <input name="reason" required maxLength={300} placeholder="Why? (staff will see this)" className="w-56 rounded-xl border border-ink-200 px-3 py-1.5 text-sm" autoFocus />
          <button type="submit" name="decision" value="reject" disabled={pending} className="rounded-full bg-red-600 px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
            Reject
          </button>
          <button type="button" onClick={() => setRejecting(false)} className="text-sm font-semibold text-ink-500">
            Cancel
          </button>
        </>
      ) : (
        <>
          <button type="submit" name="decision" value="approve" disabled={pending} className="rounded-full bg-emerald-600 px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
            Approve
          </button>
          <button type="button" onClick={() => setRejecting(true)} className="rounded-full border border-ink-200 px-4 py-1.5 text-sm font-semibold text-ink-700">
            Reject
          </button>
        </>
      )}
      {state && "error" in state && <p className="w-full text-xs font-medium text-red-600">{state.error}</p>}
    </form>
  );
}
