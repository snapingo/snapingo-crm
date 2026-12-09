/**
 * Everyone with Booking Management can see any invoice, but only the person who created it
 * may change it - admins and Super Admins included. A booking with no invoice yet can be
 * invoiced by anyone with the feature, and that person becomes its creator.
 */
export function canEditInvoice(userId: string, invoice: { createdById: string } | null | undefined): boolean {
  return !invoice || invoice.createdById === userId;
}

export const invoiceLockedText = (creatorName: string | null | undefined) =>
  `Only ${creatorName ?? "the person who created this invoice"} can edit it. You can view it, but not change it.`;
