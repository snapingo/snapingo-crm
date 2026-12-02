import ProofUpload from "@/components/admin/payments/ProofUpload";
import type { Proof } from "@/lib/paymentProofs";

/** Under each payment: its photo, where it stands, and the upload button. */
export default function PaymentProofRow({ paymentId, proof, canUpload }: { paymentId: string; proof?: Proof; canUpload: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-2 px-3 text-xs">
      {proof ? (
        <>
          <span className={`font-bold ${proof.status === "APPROVED" ? "text-emerald-700" : proof.status === "REJECTED" ? "text-red-600" : "text-amber-700"}`}>
            {proof.status === "APPROVED" ? "Photo approved" : proof.status === "REJECTED" ? `Photo rejected: ${proof.rejectReason}` : "Photo waiting for approval"}
          </span>
          <a href={`/api/admin/payment-proofs/${proof.id}`} target="_blank" rel="noreferrer" className="font-semibold text-brand-700 hover:underline">
            View
          </a>
        </>
      ) : (
        <span className="text-ink-500">No payment photo yet</span>
      )}
      {canUpload && proof?.status !== "APPROVED" && <ProofUpload paymentId={paymentId} replace={Boolean(proof)} />}
    </div>
  );
}
