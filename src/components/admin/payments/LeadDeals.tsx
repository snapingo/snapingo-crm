import Link from "next/link";
import { db } from "@/lib/db";
import { dealStatus } from "@/lib/dealStatus";
import { proofsFor } from "@/lib/paymentProofs";
import DealBadge from "@/components/admin/payments/DealBadge";

/** On a lead's page: its booking(s) and whether the deal is done. */
export default async function LeadDeals({ leadId, panelPath }: { leadId: string; panelPath: string }) {
  const bookings = await db.booking.findMany({
    where: { leadId, deletedAt: null },
    orderBy: { createdAt: "desc" },
    include: { payments: { select: { id: true, amount: true } } },
  });
  if (!bookings.length) return null;
  const proofs = await proofsFor(bookings.map((b) => b.id));
  if (!proofs) return null;

  return (
    <div className="mt-4 rounded-2xl border border-ink-100 bg-white p-5 shadow-sm">
      <h2 className="font-heading text-base font-bold text-ink-900">Deal</h2>
      <ul className="mt-3 space-y-2">
        {bookings.map((b) => (
          <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <Link href={`${panelPath}/bookings/${b.id}`} className="font-semibold text-brand-700 hover:underline">
              {b.tripId ?? "Booking"} · ₹{(b.totalAmount + b.taxAmount).toLocaleString("en-IN")}
            </Link>
            <DealBadge deal={dealStatus(b.totalAmount + b.taxAmount, b.payments.map((p) => ({ amount: p.amount, proof: proofs.get(p.id)?.status ?? null })))} />
          </li>
        ))}
      </ul>
    </div>
  );
}
