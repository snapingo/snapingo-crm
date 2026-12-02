"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireStaffFeature, requireSuperAdmin } from "@/lib/dal";
import { deleteBlob, uploadPaymentProof } from "@/lib/blob";
import { audit } from "@/lib/audit";
import { reportError } from "@/lib/logger";

export type FormState = { error: string } | { success: string } | undefined;

function revalidateProofs(bookingId: string) {
  for (const base of ["/admin", "/staff", "/super-admin"]) {
    revalidatePath(`${base}/bookings`);
    revalidatePath(`${base}/bookings/${bookingId}`);
  }
  revalidatePath("/super-admin/payment-approvals");
  revalidatePath("/super-admin");
}

/** Attaches (or replaces) the proof of a recorded payment. It then waits for approval. */
export async function attachPaymentProofAction(paymentId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireStaffFeature("bookings");

  const payment = await db.payment.findUnique({
    where: { id: paymentId },
    select: { amount: true, bookingId: true, booking: { select: { deletedAt: true } } },
  });
  if (!payment || payment.booking.deletedAt) return { error: "That payment no longer exists." };

  const file = formData.get("proof");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose the payment photo first." };

  try {
    const current = await db.paymentProof.findUnique({ where: { paymentId } });
    // An approved proof is the record of a closed deal; it is not swapped out.
    if (current?.status === "APPROVED") return { error: "This payment's photo is already approved." };

    const stored = await uploadPaymentProof(file);
    if ("error" in stored) return { error: stored.error };

    const data = {
      fileName: file.name.slice(0, 200),
      blobUrl: stored.url,
      contentType: stored.contentType,
      size: stored.size,
      uploadedById: session.userId,
      status: "PENDING",
      decidedById: null,
      decidedAt: null,
      rejectReason: null,
    };
    await db.paymentProof.upsert({
      where: { paymentId },
      create: { paymentId, bookingId: payment.bookingId, ...data },
      update: data,
    });
    if (current) await deleteBlob(current.blobUrl);
  } catch (error) {
    reportError("payment proof upload failed", error);
    return { error: "The photo could not be saved. Please try again, or tell an admin." };
  }

  await audit(session, { action: "payment.proof", entity: "booking", entityId: payment.bookingId, summary: `Attached a photo for a payment of ${payment.amount}` });
  revalidateProofs(payment.bookingId);
  return { success: "Photo saved. Waiting for a Super Admin to approve it." };
}

/** Super Admin only: accept or turn down a photo. A rejection needs a reason the staff member can act on. */
export async function decidePaymentProofAction(proofId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSuperAdmin();
  const decision = formData.get("decision");
  if (decision !== "approve" && decision !== "reject") return { error: "Choose Approve or Reject." };
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 300);
  if (decision === "reject" && !reason) return { error: "Write why it is being rejected." };

  // Only the photo that was actually looked at: one replaced meanwhile has a
  // different stored address and must be seen first.
  const seen = String(formData.get("seen") ?? "");
  const proof = await db.paymentProof.findUnique({ where: { id: proofId }, select: { bookingId: true, paymentId: true } });
  if (!proof) return { error: "That photo no longer exists." };
  const payment = await db.payment.findUnique({ where: { id: proof.paymentId }, select: { amount: true } });
  if (!payment || String(payment.amount) !== formData.get("amount")) {
    return { error: "The payment amount was changed just now. Reload and check it again." };
  }
  const { count } = await db.paymentProof.updateMany({
    where: { id: proofId, blobUrl: seen },
    data: {
      status: decision === "approve" ? "APPROVED" : "REJECTED",
      decidedById: session.userId,
      decidedAt: new Date(),
      rejectReason: decision === "reject" ? reason : null,
    },
  });
  if (!count) return { error: "The photo was changed just now. Reload and check it again." };

  await audit(session, {
    action: decision === "approve" ? "payment.approve" : "payment.reject",
    entity: "booking",
    entityId: proof.bookingId,
    summary: decision === "approve" ? "Approved a payment photo" : `Rejected a payment photo: ${reason}`,
  });
  revalidateProofs(proof.bookingId);
  return { success: decision === "approve" ? "Approved." : "Rejected." };
}
