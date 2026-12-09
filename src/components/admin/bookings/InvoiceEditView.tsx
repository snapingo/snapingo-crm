import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireStaffFeature } from "@/lib/dal";
import Link from "next/link";
import InvoiceForm from "@/components/admin/bookings/InvoiceForm";
import { canEditInvoice, invoiceLockedText } from "@/lib/invoiceAccess";

function toDateInput(value: Date): string {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(
    value.getDate()
  ).padStart(2, "0")}`;
}

export default async function InvoiceEditView({ id, basePath }: { id: string; basePath: string }) {
  const session = await requireStaffFeature("bookings");

  const booking = await db.booking.findFirst({
    where: { id, deletedAt: null },
    include: { invoice: { include: { installments: { orderBy: { order: "asc" } }, createdBy: { select: { name: true } } } } },
  });
  if (!booking) notFound();

  const expectedTotal = booking.totalAmount + booking.taxAmount;
  const invoice = booking.invoice;

  if (!canEditInvoice(session.userId, invoice)) {
    const base = basePath;
    return (
      <div>
        <h1 className="font-heading text-2xl font-bold text-ink-900">Invoice</h1>
        <p className="mt-1 text-sm text-ink-500">
          {booking.travelerName}
          {booking.tripId ? ` · ${booking.tripId}` : ""}
        </p>
        <p role="status" className="mt-6 max-w-xl rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {invoiceLockedText(invoice?.createdBy.name)}
        </p>
        <Link href={`${base}/bookings/${booking.id}/invoice`} className="mt-4 inline-block rounded-full border border-ink-200 px-4 py-2 text-sm font-semibold text-ink-700 hover:border-brand-400">
          View invoice
        </Link>
      </div>
    );
  }

  return (
    <div>
      <h1 className="font-heading text-2xl font-bold text-ink-900">
        {invoice ? "Edit Invoice" : "Create Invoice"}
      </h1>
      <p className="mt-1 text-sm text-ink-500">
        {booking.travelerName}
        {booking.tripId ? ` · ${booking.tripId}` : ""}
      </p>

      <div className="mt-6">
        <InvoiceForm
          bookingId={booking.id}
          expectedTotal={expectedTotal}
          customer={{ tripId: booking.tripId, name: booking.travelerName, email: booking.email }}
          defaults={{
            // Pre-filled from the booking so staff don't retype what the
            // system already knows about the traveller.
            billingName: invoice?.billingName ?? booking.travelerName,
            billingAddress: invoice?.billingAddress ?? "",
            billingCity: invoice?.billingCity ?? "",
            billingState: invoice?.billingState ?? "",
            billingCountry: invoice?.billingCountry ?? "India",
            billingPincode: invoice?.billingPincode ?? "",
            installments:
              invoice?.installments.map((i) => ({
                dueDate: toDateInput(i.dueDate),
                amount: String(i.amount),
              })) ?? [],
          }}
        />
      </div>
    </div>
  );
}
