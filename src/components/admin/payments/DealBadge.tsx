import { dealLabel, type Deal } from "@/lib/dealStatus";

const styles: Record<Deal["state"], string> = {
  done: "bg-emerald-50 text-emerald-700",
  pending: "bg-amber-50 text-amber-800",
  rejected: "bg-red-50 text-red-700",
  no_proof: "bg-ink-50 text-ink-600",
  no_payment: "bg-ink-50 text-ink-500",
};

export default function DealBadge({ deal }: { deal: Deal }) {
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${styles[deal.state]}`}>{dealLabel(deal)}</span>;
}
