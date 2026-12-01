import Link from "next/link";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/dal";
import { rupees } from "@/lib/payroll";
import { monthName } from "@/lib/payrollData";
import { PrintButton } from "./Payslip";

type Slip = NonNullable<Awaited<ReturnType<typeof loadSlip>>>;

async function loadSlip(id: string) {
  return db.payslip.findUnique({ where: { id }, include: { run: { select: { month: true, status: true, finalizedAt: true } } } });
}

function Row({ label, value, strong, tone }: { label: string; value: string; strong?: boolean; tone?: string }) {
  return (
    <div className={`flex items-center justify-between gap-4 px-5 py-2.5 text-sm ${strong ? "bg-ink-50 font-bold text-ink-900" : ""}`}>
      <span className={strong ? "" : "text-ink-600"}>{label}</span>
      <span className={tone ?? (strong ? "" : "font-medium text-ink-900")}>{value}</span>
    </div>
  );
}

export function PayslipCard({ slip }: { slip: Slip }) {
  const gross = slip.monthlySalary - slip.deduction;
  return (
    <article className="mx-auto max-w-xl overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-sm print:shadow-none">
      <header className="border-b border-ink-100 px-5 py-5">
        <p className="font-heading text-lg font-bold text-ink-900">Snapingo</p>
        <p className="text-sm text-ink-500">Payslip for {monthName(slip.run.month)}</p>
        <p className="mt-3 text-base font-semibold text-ink-900">{slip.personName}</p>
      </header>
      <div className="divide-y divide-ink-100">
        <Row label="Monthly salary" value={rupees(slip.monthlySalary)} />
        <Row label="Working days in the month" value={String(slip.monthWorkingDays)} />
        {slip.employedDays !== slip.monthWorkingDays && <Row label="Days you were employed" value={String(slip.employedDays)} />}
        <Row label="Days absent (no leave taken)" value={String(slip.absentDays)} />
        <Row label="Half days" value={String(slip.halfDays)} />
        <Row label="Days on approved leave" value={String(slip.leaveDays)} />
        {slip.unpaidLeaveDays > 0 && <Row label="Of which beyond your yearly paid leave (unpaid)" value={String(slip.unpaidLeaveDays)} tone="font-medium text-red-600" />}
        <Row label="Deduction for unpaid days" value={slip.deduction > 0 ? `-${rupees(slip.deduction)}` : rupees(0)} tone={slip.deduction > 0 ? "font-medium text-red-600" : undefined} />
        <Row label="Earned salary" value={rupees(gross)} />
        {slip.bonus > 0 && <Row label="Bonus" value={`+${rupees(slip.bonus)}`} tone="font-medium text-emerald-700" />}
        {slip.otherDeduction > 0 && <Row label="Other deduction" value={`-${rupees(slip.otherDeduction)}`} tone="font-medium text-red-600" />}
        <Row label="Net pay" value={rupees(slip.net)} strong />
      </div>
      {slip.note && <p className="border-t border-ink-100 px-5 py-3 text-sm text-ink-600">Note: {slip.note}</p>}
      <p className="border-t border-ink-100 px-5 py-3 text-xs text-ink-500">
        One day&apos;s pay is the monthly salary divided by the working days of the month (Sundays and holidays are not working days).
      </p>
    </article>
  );
}

/** A payslip for the person it belongs to, once its month is finalized. Nobody else's. */
export async function MyPayslip({ id, backHref }: { id: string; backHref: string }) {
  const session = await requireSession(["ADMIN", "STAFF"]);
  const slip = await loadSlip(id);
  if (!slip || slip.userId !== session.userId || slip.run.status !== "FINALIZED") return <NotAvailable backHref={backHref} />;
  return (
    <div className="space-y-4">
      <div className="mx-auto flex max-w-xl items-center justify-between print:hidden">
        <Link href={backHref} className="text-sm font-medium text-ink-500 hover:text-ink-900">
          Back to my payslips
        </Link>
        <PrintButton />
      </div>
      <PayslipCard slip={slip} />
    </div>
  );
}

/** Any payslip, for a Super Admin (drafts included). */
export async function AnyPayslip({ id, month }: { id: string; month: string }) {
  const slip = await loadSlip(id);
  if (!slip || slip.run.month !== month) return <NotAvailable backHref={`/super-admin/payroll/${month}`} />;
  return (
    <div className="space-y-4">
      <div className="mx-auto flex max-w-xl items-center justify-between print:hidden">
        <Link href={`/super-admin/payroll/${month}`} className="text-sm font-medium text-ink-500 hover:text-ink-900">
          Back to {monthName(month)}
        </Link>
        <PrintButton />
      </div>
      {slip.run.status === "DRAFT" && <p className="mx-auto max-w-xl rounded-xl bg-amber-50 px-4 py-2 text-sm font-medium text-amber-800 print:hidden">This is a draft. The person cannot see it until you finalize the month.</p>}
      <PayslipCard slip={slip} />
    </div>
  );
}

function NotAvailable({ backHref }: { backHref: string }) {
  return (
    <div className="mx-auto max-w-xl rounded-2xl border border-ink-100 bg-white p-6 text-center shadow-sm">
      <p className="font-semibold text-ink-900">This payslip is not available.</p>
      <Link href={backHref} className="mt-3 inline-block text-sm font-semibold text-brand-700 hover:underline">
        Go back
      </Link>
    </div>
  );
}

export async function MyPayslipsList({ basePath }: { basePath: "/admin" | "/staff" }) {
  const session = await requireSession(["ADMIN", "STAFF"]);
  const slips = await db.payslip.findMany({
    where: { userId: session.userId, run: { status: "FINALIZED" } },
    include: { run: { select: { month: true } } },
    orderBy: { run: { month: "desc" } },
  });
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="font-heading text-2xl font-bold text-ink-900">My payslips</h1>
      <p className="mt-1 text-sm text-ink-500">Your salary for each month, once it has been finalized.</p>
      <div className="mt-6 rounded-2xl border border-ink-100 bg-white shadow-sm">
        {slips.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-ink-500">No payslip yet. It appears here when the month&apos;s payroll is finalized.</p>
        ) : (
          <ul className="divide-y divide-ink-100">
            {slips.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                <span className="font-semibold text-ink-900">{monthName(s.run.month)}</span>
                <span className="text-ink-600">{rupees(s.net)}</span>
                <Link href={`${basePath}/payslips/${s.id}`} className="font-semibold text-brand-700 hover:underline">
                  View
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
