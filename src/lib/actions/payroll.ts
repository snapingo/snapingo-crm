"use server";

import { nonEmployeeIds } from "@/lib/attendanceData";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/dal";
import { audit } from "@/lib/audit";
import { asDate } from "@/lib/attendanceData";
import { isRealDate } from "@/lib/attendanceRules";
import { netPay, rupees } from "@/lib/payroll";
import { figuresFor, isPayableMonth, monthName } from "@/lib/payrollData";
import type { FormState } from "@/lib/actions/admin-leads";

// Payroll is for Super Admins only (requireSuperAdmin re-reads the flag from the
// database each time). A finalized run is never changed again.

const MAX_SALARY = 10_000_000;
const MAX_ADJUSTMENT = 10_000_000;

function refresh(month?: string) {
  revalidatePath("/super-admin/payroll");
  if (month) revalidatePath(`/super-admin/payroll/${month}`);
  for (const base of ["/admin", "/staff"]) revalidatePath(`${base}/payslips`);
}

const salarySchema = z.object({
  monthlySalary: z.coerce.number().int("Enter whole rupees.").min(0, "Salary cannot be negative.").max(MAX_SALARY, "That salary is too large."),
  effectiveFrom: z.string().refine(isRealDate, "Choose the date the salary starts from."),
});

export async function saveSalaryAction(userId: string, formData: FormData): Promise<FormState> {
  const session = await requireSuperAdmin();
  const parsed = salarySchema.safeParse({ monthlySalary: formData.get("monthlySalary"), effectiveFrom: formData.get("effectiveFrom") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the values." };
  const person = await db.staffUser.findUnique({ where: { id: userId }, select: { name: true, isActive: true } });
  if (!person) return { error: "Account not found." };

  const data = { monthlySalary: parsed.data.monthlySalary, effectiveFrom: asDate(parsed.data.effectiveFrom) };
  await db.salaryProfile.upsert({ where: { userId }, create: { userId, ...data }, update: data });
  await audit(session, {
    action: "payroll.salary",
    entity: "staff",
    entityId: userId,
    summary: `Set ${person.name}'s monthly salary to ${rupees(parsed.data.monthlySalary)} from ${parsed.data.effectiveFrom}`,
  });
  refresh();
  return { success: "Saved." };
}

/** Starts a draft for a month: one payslip for everyone who has a salary and had started by the end of it. */
export async function createRunAction(formData: FormData): Promise<FormState> {
  const session = await requireSuperAdmin();
  const month = String(formData.get("month") ?? "");
  if (!isPayableMonth(month)) return { error: "Choose a month that has started (not a future month)." };
  if (await db.payrollRun.findUnique({ where: { month } })) return { error: `${monthName(month)} already has a payroll run. Open it from the list.` };

  // Someone who starts mid-month is included; the days before their date are simply not paid.
  const everyone = await db.salaryProfile.findMany({ where: { user: { isActive: true, id: { notIn: await nonEmployeeIds() } } }, include: { user: { select: { name: true } } } });
  const usable = everyone.filter((p) => p.effectiveFrom.toISOString().slice(0, 7) <= month);
  if (usable.length === 0) return { error: "Nobody has a salary set for that month yet. Set salaries first." };

  const figures = await figuresFor(month, usable);
  const run = await db.payrollRun.create({
    data: {
      month,
      createdById: session.userId,
      payslips: {
        create: usable.map((p) => {
          const f = figures.get(p.userId)!;
          return {
            userId: p.userId,
            personName: p.user.name,
            monthlySalary: p.monthlySalary,
            monthWorkingDays: f.monthWorkingDays,
            employedDays: f.employedDays,
            absentDays: f.absentDays,
            halfDays: f.halfDays,
            leaveDays: f.leaveDays,
            unpaidLeaveDays: f.unpaidLeaveDays,
            unpaidDays: f.unpaidDays,
            deduction: f.deduction,
            net: netPay(f.gross, 0, 0),
          };
        }),
      },
    },
  });
  await audit(session, { action: "payroll.run_create", entity: "payroll", entityId: run.id, summary: `Started the payroll draft for ${monthName(month)} (${usable.length} payslips)` });
  refresh(month);
  return { success: `Draft for ${monthName(month)} created.` };
}

/** Recalculates a draft from the latest attendance. Bonus and other deductions typed in are kept. */
export async function recalculateRunAction(runId: string): Promise<FormState> {
  const session = await requireSuperAdmin();
  const run = await db.payrollRun.findUnique({ where: { id: runId }, include: { payslips: true } });
  if (!run) return { error: "Run not found." };
  if (run.status !== "DRAFT") return { error: "A finalized run cannot be changed." };

  const profiles = await db.salaryProfile.findMany({ where: { userId: { in: run.payslips.map((s) => s.userId) } } });
  const figures = await figuresFor(run.month, profiles);
  await db.$transaction(
    run.payslips.map((slip) => {
      const profile = profiles.find((p) => p.userId === slip.userId);
      const f = figures.get(slip.userId);
      if (!profile || !f) return db.payslip.update({ where: { id: slip.id }, data: {} });
      return db.payslip.update({
        where: { id: slip.id },
        data: {
          monthlySalary: profile.monthlySalary,
          monthWorkingDays: f.monthWorkingDays,
          employedDays: f.employedDays,
          absentDays: f.absentDays,
          halfDays: f.halfDays,
          leaveDays: f.leaveDays,
          unpaidLeaveDays: f.unpaidLeaveDays,
          unpaidDays: f.unpaidDays,
          deduction: f.deduction,
          net: netPay(f.gross, slip.bonus, slip.otherDeduction),
        },
      });
    }),
  );
  await audit(session, { action: "payroll.run_recalculate", entity: "payroll", entityId: runId, summary: `Recalculated the ${monthName(run.month)} draft from attendance` });
  refresh(run.month);
  return { success: "Recalculated from the latest attendance." };
}

const adjustmentSchema = z.object({
  bonus: z.coerce.number().int("Enter whole rupees.").min(0).max(MAX_ADJUSTMENT),
  otherDeduction: z.coerce.number().int("Enter whole rupees.").min(0).max(MAX_ADJUSTMENT),
  note: z.string().trim().max(200, "Keep the note under 200 characters.").optional(),
});

export async function saveAdjustmentsAction(slipId: string, formData: FormData): Promise<FormState> {
  const session = await requireSuperAdmin();
  const parsed = adjustmentSchema.safeParse({
    bonus: formData.get("bonus") || 0,
    otherDeduction: formData.get("otherDeduction") || 0,
    note: formData.get("note") ?? undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the values." };

  const slip = await db.payslip.findUnique({ where: { id: slipId }, include: { run: { select: { status: true, month: true } } } });
  if (!slip) return { error: "Payslip not found." };
  if (slip.run.status !== "DRAFT") return { error: "A finalized run cannot be changed." };

  const gross = slip.monthlySalary - slip.deduction;
  await db.payslip.update({
    where: { id: slipId },
    data: { bonus: parsed.data.bonus, otherDeduction: parsed.data.otherDeduction, note: parsed.data.note || null, net: netPay(gross, parsed.data.bonus, parsed.data.otherDeduction) },
  });
  await audit(session, {
    action: "payroll.adjust",
    entity: "payroll",
    entityId: slipId,
    summary: `Set bonus ${rupees(parsed.data.bonus)} and other deduction ${rupees(parsed.data.otherDeduction)} on ${slip.personName}'s ${monthName(slip.run.month)} payslip`,
  });
  refresh(slip.run.month);
  return { success: "Saved." };
}

export async function finalizeRunAction(runId: string): Promise<FormState> {
  const session = await requireSuperAdmin();
  const run = await db.payrollRun.findUnique({ where: { id: runId }, select: { month: true, status: true } });
  if (!run) return { error: "Run not found." };
  if (run.status !== "DRAFT") return { error: "This run is already finalized." };
  await db.payrollRun.update({ where: { id: runId }, data: { status: "FINALIZED", finalizedAt: new Date() } });
  await audit(session, { action: "payroll.run_finalize", entity: "payroll", entityId: runId, summary: `Finalized ${monthName(run.month)} payroll. Staff can now see their payslips` });
  refresh(run.month);
  return { success: "Finalized. Each person can now see their own payslip." };
}

export async function deleteDraftRunAction(runId: string): Promise<FormState> {
  const session = await requireSuperAdmin();
  const run = await db.payrollRun.findUnique({ where: { id: runId }, select: { month: true, status: true } });
  if (!run) return { error: "Run not found." };
  if (run.status !== "DRAFT") return { error: "A finalized run cannot be deleted." };
  await db.payrollRun.delete({ where: { id: runId } });
  await audit(session, { action: "payroll.run_delete", entity: "payroll", entityId: runId, summary: `Deleted the ${monthName(run.month)} payroll draft` });
  refresh(run.month);
  return { success: "Draft deleted." };
}
