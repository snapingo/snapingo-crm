"use client";

import { useActionState, useState } from "react";
import { attachPaymentProofAction, type FormState } from "@/lib/actions/paymentProofs";
import { keepOnSubmit } from "@/lib/useKeptForm";
import { MAX_PROOF_BYTES, megabytes } from "@/lib/uploadLimits";

/** Choose the payment photo and send it for approval. */
export default function ProofUpload({ paymentId, replace }: { paymentId: string; replace: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(attachPaymentProofAction.bind(null, paymentId), undefined);
  const [tooBig, setTooBig] = useState(false);
  return (
    <form onSubmit={keepOnSubmit(action)} data-no-draft className="flex flex-wrap items-center gap-2">
      <input type="file" name="proof" accept="image/*,application/pdf" required aria-label="Payment photo" onChange={(e) => setTooBig((e.target.files?.[0]?.size ?? 0) > MAX_PROOF_BYTES)} className="max-w-56 text-xs text-ink-600" />
      <button type="submit" disabled={pending || tooBig} className="rounded-full border border-ink-200 px-3 py-1 text-xs font-semibold text-ink-700 hover:border-brand-400 hover:text-brand-600 disabled:opacity-60">
        {pending ? "Uploading..." : replace ? "Replace photo" : "Upload photo"}
      </button>
      {tooBig && (
        <p className="w-full text-xs font-medium text-red-600" role="alert">
          The photo must be {megabytes(MAX_PROOF_BYTES)} or smaller. Take a screenshot of it and choose that.
        </p>
      )}
      {state && (
        <p className={`w-full text-xs font-medium ${"error" in state ? "text-red-600" : "text-emerald-700"}`} role="status">
          {"error" in state ? state.error : state.success}
        </p>
      )}
    </form>
  );
}
