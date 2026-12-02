import "server-only";
import { db } from "@/lib/db";
import { reportError } from "@/lib/logger";
import type { ProofStatus } from "@/lib/dealStatus";

export type Proof = { id: string; paymentId: string; bookingId: string; status: ProofStatus; rejectReason: string | null };

/**
 * Proofs for these bookings, keyed by payment. Null when the table cannot be
 * read (its migration has not been run yet), so booking screens still open.
 */
export async function proofsFor(bookingIds: string[]): Promise<Map<string, Proof> | null> {
  try {
    const rows = bookingIds.length
      ? await db.paymentProof.findMany({
          where: { bookingId: { in: bookingIds } },
          select: { id: true, paymentId: true, bookingId: true, status: true, rejectReason: true },
        })
      : [];
    return new Map(rows.map((r) => [r.paymentId, { ...r, status: r.status as ProofStatus }]));
  } catch (error) {
    reportError("payment proofs could not be read", error);
    return null;
  }
}

export async function countProofsPending(): Promise<number> {
  try {
    return await db.paymentProof.count({ where: { status: "PENDING" } });
  } catch {
    return 0;
  }
}
