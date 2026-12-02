import { describe, expect, it } from "vitest";
import { dealLabel, dealStatus } from "./dealStatus";

describe("dealStatus", () => {
  it("is not done without a payment or an approval", () => {
    expect(dealStatus(1000, []).state).toBe("no_payment");
    expect(dealStatus(1000, [{ amount: 1000, proof: null }]).state).toBe("no_proof");
    expect(dealStatus(1000, [{ amount: 1000, proof: "PENDING" }]).state).toBe("pending");
    expect(dealStatus(1000, [{ amount: 1000, proof: "REJECTED" }]).state).toBe("rejected");
  });
  it("is done on an approved advance, with the balance shown", () => {
    const deal = dealStatus(1000, [{ amount: 300, proof: "APPROVED" }, { amount: 700, proof: "PENDING" }]);
    expect(deal).toMatchObject({ state: "done", approvedAmount: 300, balance: 700, fullyPaid: false, awaitingCheck: 1 });
    expect(dealLabel(deal)).toBe("Deal done · Part paid, ₹700 due");
  });
  it("is fully paid only when approved money covers the total", () => {
    expect(dealStatus(1000, [{ amount: 1000, proof: "APPROVED" }]).fullyPaid).toBe(true);
  });
});
