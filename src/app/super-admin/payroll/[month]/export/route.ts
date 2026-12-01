import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/dal";
import { audit } from "@/lib/audit";

// The month's payroll as a CSV for the Super Admin. The same check as the pages (the
// flag is read from the database), but a plain 403 instead of a redirect, because the
// caller is a download link.
export async function GET(_request: Request, { params }: { params: Promise<{ month: string }> }) {
  const session = await getSession();
  const me = session ? await db.staffUser.findUnique({ where: { id: session.userId }, select: { isSuperAdmin: true, isActive: true } }) : null;
  if (!session || !me?.isActive || !me.isSuperAdmin) return new NextResponse("Forbidden", { status: 403 });

  const { month } = await params;
  const run = /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? await db.payrollRun.findUnique({ where: { month }, include: { payslips: { orderBy: { personName: "asc" } } } }) : null;
  if (!run) return new NextResponse("Not found", { status: 404 });

  const q = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const lines = [
    ["Person", "Monthly salary", "Working days", "Days employed", "Absent days", "Half days", "Leave days", "Deduction", "Bonus", "Other deduction", "Note", "Net pay"].map(q).join(","),
    ...run.payslips.map((s) => [s.personName, s.monthlySalary, s.monthWorkingDays, s.employedDays, s.absentDays, s.halfDays, s.leaveDays, s.deduction, s.bonus, s.otherDeduction, s.note ?? "", s.net].map(q).join(",")),
  ];
  await audit(session, { action: "payroll.export", entity: "payroll", entityId: run.id, summary: `Downloaded the ${month} payroll CSV` });
  return new NextResponse(lines.join("\n"), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="payroll-${month}.csv"`, "cache-control": "no-store" },
  });
}
