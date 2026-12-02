// When is a deal "done"? As soon as a Super Admin has approved the proof of at
// least one payment (an advance counts); the badge then says whether the rest
// of the money is still to come. Pure rules, no database.

export type ProofStatus = "PENDING" | "APPROVED" | "REJECTED";
export type DealState = "no_payment" | "no_proof" | "pending" | "rejected" | "done";

export type Deal = {
  state: DealState;
  /** Money whose proof has been approved. */
  approvedAmount: number;
  /** Still to be received with an approved proof. */
  balance: number;
  fullyPaid: boolean;
  awaitingCheck: number;
};

export function dealStatus(total: number, payments: { amount: number; proof: ProofStatus | null }[]): Deal {
  const approved = payments.filter((p) => p.proof === "APPROVED");
  const approvedAmount = approved.reduce((sum, p) => sum + p.amount, 0);
  const awaitingCheck = payments.filter((p) => p.proof === "PENDING").length;
  const state: DealState = !payments.length
    ? "no_payment"
    : approved.length
      ? "done"
      : awaitingCheck
        ? "pending"
        : payments.some((p) => p.proof === "REJECTED")
          ? "rejected"
          : "no_proof";
  const balance = Math.max(0, total - approvedAmount);
  return { state, approvedAmount, balance, fullyPaid: state === "done" && balance === 0, awaitingCheck };
}

export function dealLabel(deal: Deal): string {
  const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
  switch (deal.state) {
    case "done":
      return deal.fullyPaid ? "Deal done · Fully paid" : `Deal done · Part paid, ${inr(deal.balance)} due`;
    case "pending":
      return "Payment proof waiting for approval";
    case "rejected":
      return "Payment proof rejected";
    case "no_proof":
      return "Payment proof missing";
    default:
      return "No payment yet";
  }
}
