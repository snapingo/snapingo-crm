import Link from "next/link";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/dal";
import { formatDueIst } from "@/lib/followUps";
import ProofDecision from "@/components/admin/payments/ProofDecision";

export default async function PaymentApprovalsPage() {
  await requireSuperAdmin();
  // Everything still waiting, however old, plus the latest decisions.
  const rows = await Promise.all([
    db.paymentProof.findMany({ where: { status: "PENDING" }, orderBy: { createdAt: "desc" } }),
    db.paymentProof.findMany({ where: { status: { not: "PENDING" } }, orderBy: { decidedAt: "desc" }, take: 30 }),
  ])
    .then((lists) => lists.flat())
    .catch(() => null);

  if (!rows) {
    return (
      <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
        Payment approvals are not set up yet: the database table for payment photos has to be added first.
      </p>
    );
  }

  const [payments, people] = await Promise.all([
    db.payment.findMany({
      where: { id: { in: rows.map((r) => r.paymentId) }, booking: { deletedAt: null } },
      include: { booking: { select: { id: true, travelerName: true, tripId: true, totalAmount: true, taxAmount: true } } },
    }),
    db.staffUser.findMany({ select: { id: true, name: true } }),
  ]);
  const paymentOf = new Map(payments.map((p) => [p.id, p]));
  const nameOf = new Map(people.map((p) => [p.id, p.name]));
  // A photo whose payment was removed (or whose booking is archived) has nothing left to approve.
  const live = rows.filter((r) => paymentOf.has(r.paymentId));
  const waiting = live.filter((r) => r.status === "PENDING").reverse();
  const decided = live.filter((r) => r.status !== "PENDING");

  const card = (r: (typeof live)[number]) => {
    const p = paymentOf.get(r.paymentId)!;
    return (
      <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink-100 bg-white p-4 shadow-sm">
        <div className="min-w-0 text-sm">
          <p>
            <Link href={`/super-admin/bookings/${p.booking.id}`} className="font-semibold text-brand-700 hover:underline">
              {p.booking.travelerName}
            </Link>
            {p.booking.tripId ? <span className="text-ink-500"> · {p.booking.tripId}</span> : null}
          </p>
          <p className="mt-0.5 font-semibold text-ink-900">
            ₹{p.amount.toLocaleString("en-IN")} by {p.mode}
            <span className="font-normal text-ink-500"> of ₹{(p.booking.totalAmount + p.booking.taxAmount).toLocaleString("en-IN")}</span>
          </p>
          <p className="text-xs text-ink-500">
            Sent by {nameOf.get(r.uploadedById) ?? "someone"} · {formatDueIst(r.createdAt)}
          </p>
          <a href={`/api/admin/payment-proofs/${r.id}`} target="_blank" rel="noreferrer" className="text-sm font-semibold text-brand-700 hover:underline">
            View photo
          </a>
        </div>
        {r.status === "PENDING" ? (
          <ProofDecision proofId={r.id} seen={r.blobUrl} amount={p.amount} />
        ) : (
          <p className={`text-sm font-semibold ${r.status === "APPROVED" ? "text-emerald-700" : "text-red-600"}`}>
            {r.status === "APPROVED" ? "Approved" : `Rejected: ${r.rejectReason}`}
            <span className="block text-xs font-normal text-ink-500">
              {r.decidedById ? nameOf.get(r.decidedById) : ""} {r.decidedAt ? `· ${formatDueIst(r.decidedAt)}` : ""}
            </span>
          </p>
        )}
      </li>
    );
  };

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="font-heading text-2xl font-bold text-ink-900">Payment Approvals</h1>
      <p className="mt-1 text-sm text-ink-500">Check each payment photo against your bank or UPI. A deal shows as done only after approval.</p>

      <h2 className="mt-6 font-heading text-lg font-bold text-ink-900">Waiting ({waiting.length})</h2>
      {waiting.length ? (
        <ul className="mt-3 space-y-3">{waiting.map(card)}</ul>
      ) : (
        <p className="mt-3 rounded-2xl border border-dashed border-ink-200 bg-white p-6 text-center text-sm text-ink-500">Nothing waiting.</p>
      )}

      {decided.length > 0 && (
        <>
          <h2 className="mt-8 font-heading text-lg font-bold text-ink-900">Recently decided</h2>
          <ul className="mt-3 space-y-3">{decided.map(card)}</ul>
        </>
      )}
    </div>
  );
}
