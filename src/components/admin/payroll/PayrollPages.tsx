import { nonEmployeeIds } from "@/lib/attendanceData";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/dal";
import { todayIst, ymd } from "@/lib/attendanceData";
import { rupees } from "@/lib/payroll";
import { isPayableMonth, monthName } from "@/lib/payrollData";
import { AdjustForm, CreateRunForm, RunButtons, SalaryForm } from "./PayrollForms";

const th = "px-3 py-2";
const td = "px-3 py-2 text-ink-700 align-top";

const prevMonth = (today: string) => {
  const [y, m] = today.slice(0, 7).split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 2, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

/** Salaries and the list of monthly runs. */
export async function PayrollHome() {
  await requireSuperAdmin();
  const today = todayIst();
  const [people, profiles, runs] = await Promise.all([
    db.staffUser.findMany({ where: { isActive: true, id: { notIn: await nonEmployeeIds() } }, select: { id: true, name: true, role: true, isSuperAdmin: true }, orderBy: { name: "asc" } }),
    db.salaryProfile.findMany(),
    db.payrollRun.findMany({ orderBy: { month: "desc" }, include: { _count: { select: { payslips: true } } } }),
  ]);
  const byUser = new Map(profiles.map((p) => [p.userId, p]));

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-ink-900">Payroll</h1>
        <p className="mt-1 text-sm text-ink-500">
          One day&apos;s pay is the monthly salary divided by that month&apos;s working days (Sundays and holidays left out). A day with no attendance and no approved leave costs a full day, a half day costs half, and approved leave is paid up to each person&apos;s yearly paid leave, and unpaid beyond it. Whole rupees.
        </p>
      </div>

      <section className="rounded-2xl border border-ink-100 bg-white shadow-sm">
        <h2 className="border-b border-ink-100 px-5 py-4 font-heading text-base font-bold text-ink-900">Monthly payroll</h2>
        <div className="space-y-4 px-5 py-4">
          <CreateRunForm defaultMonth={prevMonth(today)} maxMonth={today.slice(0, 7)} />
          {runs.length === 0 ? (
            <p className="text-sm text-ink-500">No payroll has been run yet.</p>
          ) : (
            <ul className="divide-y divide-ink-100 rounded-xl border border-ink-100">
              {runs.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                  <span className="font-semibold text-ink-900">{monthName(r.month)}</span>
                  <span className="text-ink-500">{r._count.payslips} payslips</span>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${r.status === "DRAFT" ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}>{r.status === "DRAFT" ? "Draft" : "Finalized"}</span>
                  <Link href={`/super-admin/payroll/${r.month}`} className="font-semibold text-brand-700 hover:underline">
                    Open
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-ink-100 bg-white shadow-sm">
        <h2 className="border-b border-ink-100 px-5 py-4 font-heading text-base font-bold text-ink-900">Salaries</h2>
        <p className="border-b border-ink-100 px-5 py-3 text-sm text-ink-500">
          Set each person&apos;s monthly salary and the date it starts from; days before that date are not paid. People with no salary set are left out of payroll.
        </p>
        <ul className="divide-y divide-ink-100">
          {people.map((p) => {
            const profile = byUser.get(p.id);
            return (
              <li key={p.id} className="flex flex-wrap items-end justify-between gap-3 px-5 py-3">
                <div className="min-w-40">
                  <p className="font-medium text-ink-900">{p.name}</p>
                  <p className="text-xs text-ink-500">{p.isSuperAdmin ? "Super Admin" : p.role === "ADMIN" ? "Admin" : "Staff"}</p>
                </div>
                <SalaryForm userId={p.id} name={p.name} salary={profile?.monthlySalary ?? null} from={profile ? ymd(profile.effectiveFrom) : ""} today={today} />
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

/** One month's payslips: figures from attendance, bonus and deductions to type in, finalize. */
export async function PayrollRunPage({ month }: { month: string }) {
  await requireSuperAdmin();
  if (!isPayableMonth(month)) notFound();
  const run = await db.payrollRun.findUnique({ where: { month }, include: { payslips: { orderBy: { personName: "asc" } } } });
  if (!run) notFound();
  const draft = run.status === "DRAFT";
  const total = run.payslips.reduce((n, s) => n + s.net, 0);

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/super-admin/payroll" className="text-sm font-medium text-ink-500 hover:text-ink-900">
            Back to payroll
          </Link>
          <h1 className="mt-2 font-heading text-2xl font-bold text-ink-900">
            {monthName(month)} <span className={`ml-2 rounded-full px-2.5 py-0.5 align-middle text-xs font-semibold ${draft ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}>{draft ? "Draft" : "Finalized"}</span>
          </h1>
          <p className="mt-1 text-sm text-ink-500">
            {run.payslips.length} payslips, total to pay {rupees(total)}.
            {draft ? " Attendance is read when you recalculate. Nothing is visible to staff until you finalize." : ` Finalized ${run.finalizedAt?.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}.`}
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <a href={`/super-admin/payroll/${month}/export`} className="rounded-full border border-ink-200 px-4 py-2 text-sm font-semibold text-ink-700 hover:border-brand-400">
            Download CSV
          </a>
        </div>
      </div>

      <RunButtons runId={run.id} draft={draft} />

      <div className="overflow-x-auto rounded-2xl border border-ink-100 bg-white shadow-sm">
        <table className="w-full min-w-[60rem] text-left text-sm">
          <thead className="bg-ink-50 text-xs font-semibold text-ink-500">
            <tr>
              <th className="px-5 py-2">Person</th>
              <th className={th}>Salary</th>
              <th className={th}>Working days</th>
              <th className={th}>Absent</th>
              <th className={th}>Half days</th>
              <th className={th}>On leave</th>
              <th className={th}>Deduction</th>
              <th className={th}>Bonus, other deduction</th>
              <th className={th}>Net pay</th>
              <th className={th}></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-100">
            {run.payslips.map((s) => (
              <tr key={s.id}>
                <td className="px-5 py-2 font-medium text-ink-900 align-top">{s.personName}</td>
                <td className={td}>{rupees(s.monthlySalary)}</td>
                <td className={td}>
                  {s.employedDays}
                  {s.employedDays !== s.monthWorkingDays && <span className="text-xs text-ink-500"> of {s.monthWorkingDays}</span>}
                </td>
                <td className={`${td} ${s.absentDays > 0 ? "font-semibold text-red-600" : ""}`}>{s.absentDays}</td>
                <td className={td}>{s.halfDays}</td>
                <td className={td}>
                  {s.leaveDays}
                  {s.unpaidLeaveDays > 0 && <span className="text-xs text-red-600"> ({s.unpaidLeaveDays} unpaid)</span>}
                </td>
                <td className={td}>{s.deduction > 0 ? `-${rupees(s.deduction)}` : "-"}</td>
                <td className={td}>
                  {draft ? (
                    <AdjustForm slipId={s.id} bonus={s.bonus} otherDeduction={s.otherDeduction} note={s.note ?? ""} />
                  ) : (
                    <span>
                      {s.bonus > 0 && <span className="text-emerald-700">+{rupees(s.bonus)} </span>}
                      {s.otherDeduction > 0 && <span className="text-red-600">-{rupees(s.otherDeduction)} </span>}
                      {s.note && <span className="text-xs text-ink-500">{s.note}</span>}
                      {!s.bonus && !s.otherDeduction && !s.note && "-"}
                    </span>
                  )}
                </td>
                <td className={`${td} font-bold text-ink-900`}>{rupees(s.net)}</td>
                <td className={td}>
                  <Link href={`/super-admin/payroll/${month}/slip/${s.id}`} className="font-semibold text-brand-700 hover:underline">
                    Payslip
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
