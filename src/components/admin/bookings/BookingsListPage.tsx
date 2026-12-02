import Link from "next/link";
import { Pencil, Plus } from "lucide-react";
import { db } from "@/lib/db";
import DeleteButton from "@/components/admin/cms/DeleteButton";
import RestoreButton from "@/components/admin/RestoreButton";
import { deleteBookingAction, restoreBookingAction } from "@/lib/actions/bookings";
import { getSession } from "@/lib/dal";
import { AutoFilterSelect } from "@/components/admin/AutoFilter";
import AutoSearchInput from "@/components/admin/AutoSearchInput";
import { formatBalance } from "@/lib/money";
import DealBadge from "@/components/admin/payments/DealBadge";
import { dealStatus } from "@/lib/dealStatus";
import { proofsFor } from "@/lib/paymentProofs";
import Pagination, { PAGE_SIZE } from "@/components/admin/Pagination";

export default async function BookingsListPage({
  title,
  subtitle,
  searchParams,
  basePath = "/admin",
}: {
  title: string;
  subtitle: string;
  searchParams?: Promise<{ q?: string; view?: string; page?: string }>;
  basePath?: string;
}) {
  const params: { q?: string; view?: string; page?: string } = searchParams ? await searchParams : {};
  const q = params.q?.trim();
  const page = Math.max(1, Number(params.page) || 1);
  const listPath = `${basePath}/bookings`;

  // "Deleted" bookings are only archived (see deletedAt in the schema). The
  // admin alone gets a view of them, to restore one; to staff they are gone.
  const isAdmin = (await getSession())?.role === "ADMIN";
  const showDeleted = isAdmin && params.view === "deleted";

  const where = {
    deletedAt: showDeleted ? { not: null } : null,
    ...(q
      ? { OR: [{ travelerName: { contains: q, mode: "insensitive" as const } }, { phone: { contains: q, mode: "insensitive" as const } }] }
      : {}),
  };

  const [total, bookings] = await Promise.all([
    db.booking.count({ where }),
    db.booking.findMany({
      where,
      orderBy: showDeleted ? { deletedAt: "desc" } : { createdAt: "desc" },
      include: { payments: true, deletedBy: { select: { name: true } } },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);
  const proofs = await proofsFor(bookings.map((b) => b.id));

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-ink-900">{title}</h1>
          <p className="mt-1 text-sm text-ink-500">{subtitle}</p>
        </div>
        <Link
          href={`${basePath}/bookings/new`}
          className="flex items-center gap-1.5 rounded-full bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700"
        >
          <Plus className="h-4 w-4" />
          New Booking
        </Link>
      </div>

      <div className="mt-6 flex flex-wrap gap-3">
        <AutoSearchInput placeholder="Search traveler name or phone..." />
        {isAdmin && (
          <div className="w-56">
            <AutoFilterSelect
              paramName="view"
              placeholder="Active bookings"
              options={[
                { value: "", label: "Active bookings" },
                { value: "deleted", label: "Deleted" },
              ]}
            />
          </div>
        )}
      </div>

      <div className="mt-6 overflow-x-auto rounded-2xl border border-ink-100 bg-white shadow-sm">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead>
            <tr className="border-b border-ink-100 text-xs font-bold uppercase tracking-wide text-ink-500">
              <th className="px-4 py-3">Traveler</th>
              <th className="px-4 py-3">Package / Destination</th>
              <th className="px-4 py-3">Travel Dates</th>
              <th className="px-4 py-3">Total</th>
              <th className="px-4 py-3">Paid</th>
              <th className="px-4 py-3">Balance</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {bookings.map((b) => {
              const paid = b.payments.reduce((sum, p) => sum + p.amount, 0);
              const balance = b.totalAmount + b.taxAmount - paid;
              const balanceDisplay = formatBalance(balance);
              return (
                <tr key={b.id} className="relative cursor-pointer border-b border-ink-50 last:border-0 hover:bg-ink-50/60">
                  {/* The name link stretches over the whole row (after:inset-0),
                      so a click anywhere opens the booking; the edit and delete
                      buttons sit above it (relative z-10) and keep their own clicks. */}
                  <td className="px-4 py-3">
                    <Link href={`${basePath}/bookings/${b.id}`} className="font-semibold text-ink-900 after:absolute after:inset-0 hover:text-brand-600">
                      {b.travelerName}
                    </Link>
                    <p className="text-xs text-ink-500">{b.phone}</p>
                    {proofs && (
                      <p className="mt-1">
                        <DealBadge deal={dealStatus(b.totalAmount + b.taxAmount, b.payments.map((p) => ({ amount: p.amount, proof: proofs.get(p.id)?.status ?? null })))} />
                      </p>
                    )}
                    {b.deletedAt && (
                      <p className="mt-1 text-xs font-semibold text-red-600">
                        Deleted {b.deletedAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                        {b.deletedBy ? ` by ${b.deletedBy.name}` : ""}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-ink-700">{b.packageTitle || b.destinationName || "N/A"}</td>
                  <td className="px-4 py-3 whitespace-nowrap text-ink-700">
                    {b.travelStartDate ? b.travelStartDate.toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "N/A"}
                  </td>
                  <td className="px-4 py-3 font-semibold text-ink-900">₹{(b.totalAmount + b.taxAmount).toLocaleString("en-IN")}</td>
                  <td className="px-4 py-3 text-emerald-600">₹{paid.toLocaleString("en-IN")}</td>
                  <td className={`px-4 py-3 font-semibold ${balanceDisplay.className}`}>
                    {balanceDisplay.amount}
                    {balance < 0 && <span className="ml-1 text-[10px] font-bold uppercase tracking-wide">Overpaid</span>}
                  </td>
                  <td className="px-4 py-3">
                    {showDeleted ? (
                      <div className="relative z-10 flex items-center">
                        <RestoreButton
                          id={b.id}
                          action={restoreBookingAction}
                          confirmText={`Restore the booking for ${b.travelerName}? It will show in the lists again, with its payments.`}
                        />
                      </div>
                    ) : (
                    <div className="relative z-10 flex items-center gap-1">
                      <Link href={`${basePath}/bookings/${b.id}/edit`} className="grid h-8 w-8 place-items-center rounded-full text-ink-400 hover:bg-brand-50 hover:text-brand-600" aria-label="Edit">
                        <Pencil className="h-4 w-4" />
                      </Link>
                      <DeleteButton id={b.id} action={deleteBookingAction} confirmText="Delete this booking and its payment history? This can't be undone." />
                    </div>
                    )}
                  </td>
                </tr>
              );
            })}
            {bookings.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-sm text-ink-500">
                  {showDeleted ? "No deleted bookings." : "No bookings match."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Pagination basePath={listPath} params={{ q, view: showDeleted ? "deleted" : undefined }} page={page} total={total} />
    </div>
  );
}
