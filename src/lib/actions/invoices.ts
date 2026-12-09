"use server";

import { currentPanel } from "@/lib/panelServer";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireStaffFeature } from "@/lib/dal";
import {
  checkInstallmentTotal,
  findInstallmentIssue,
  invoiceSchema,
} from "@/lib/validation/invoice";
import { audit } from "@/lib/audit";
import { canEditInvoice, invoiceLockedText } from "@/lib/invoiceAccess";

export type FormState = { error: string } | undefined;


/**
 * Builds the invoice number from the booking's Trip ID so the two documents a
 * customer holds carry the same reference: SNP-2026-0042 -> INV-SNP-2026-0042.
 * Falls back to the booking id for bookings raised before Trip IDs existed.
 */
function invoiceNumberFor(tripId: string | null, bookingId: string): string {
  return `INV-${tripId ?? bookingId.slice(-10).toUpperCase()}`;
}

/**
 * Creates or replaces the invoice for a booking.
 *
 * The rule the client asked for is enforced here, not in the browser: if the
 * installments don't add up to exactly the booking total, nothing is written.
 */
export async function saveInvoiceAction(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const session = await requireStaffFeature("bookings");

  const parsed = invoiceSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check the form." };

  const { bookingId, installments, ...billing } = parsed.data;

  const booking = await db.booking.findFirst({
    where: { id: bookingId, deletedAt: null },
    select: { id: true, tripId: true, totalAmount: true, taxAmount: true, invoice: { select: { id: true, createdById: true, createdBy: { select: { name: true } } } } },
  });
  if (!booking) return { error: "That booking no longer exists." };
  // Enforced here, not only by hiding the button: anyone can see an invoice, only its creator may change it.
  if (!canEditInvoice(session.userId, booking.invoice)) return { error: invoiceLockedText(booking.invoice?.createdBy.name) };

  const rowIssue = findInstallmentIssue(installments);
  if (rowIssue) return { error: rowIssue.message };

  // The package cost the plan has to match is the tax-inclusive figure - that
  // is what the customer actually owes.
  const expectedTotal = booking.totalAmount + booking.taxAmount;
  const totalIssue = checkInstallmentTotal(installments, expectedTotal);
  if (totalIssue) return { error: totalIssue };

  const rows = installments.map((row) => ({
    order: row.order,
    dueDate: new Date(row.dueDate),
    amount: row.amount,
  }));

  // The creator check is repeated inside the write so two people saving at once cannot slip past it.
  const saved = await db.$transaction(async (tx) => {
    const current = await tx.invoice.findUnique({ where: { bookingId }, select: { createdById: true } });
    if (!canEditInvoice(session.userId, current)) return false;
    await tx.invoice.upsert({
      where: { bookingId },
      create: {
        bookingId,
        invoiceNumber: invoiceNumberFor(booking.tripId, booking.id),
        ...billing,
        totalAmount: expectedTotal,
        createdById: session.userId,
        installments: { create: rows },
      },
      update: {
        ...billing,
        totalAmount: expectedTotal,
        // Replaced wholesale rather than diffed: installments have no identity
        // of their own beyond their order in the plan.
        installments: { deleteMany: {}, create: rows },
      },
    });
    return true;
  });
  if (!saved) return { error: invoiceLockedText(undefined) };

  await audit(session, { action: "invoice.save", entity: "booking", entityId: bookingId, summary: `Saved the invoice for booking ${booking.tripId ?? bookingId}` });
  const basePath = await currentPanel(session);
  revalidatePath(`${basePath}/invoices`);
  revalidatePath(`${basePath}/bookings/${bookingId}`);
  redirect(`${basePath}/bookings/${bookingId}/invoice`);
}
