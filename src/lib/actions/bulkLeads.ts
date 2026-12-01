"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/dal";
import { UNASSIGN, parseLeadIds, planBulkAssign } from "@/lib/bulkLeads";
import { notifyLeadAssigned } from "@/lib/notifications";
import { sourceLabels } from "@/components/admin/leads/statusStyles";
import type { FormState } from "@/lib/actions/admin-leads";
import { audit } from "@/lib/audit";

/**
 * Gives the ticked leads to one person, or takes them off whoever holds them.
 * ADMIN ONLY, like assigning a single lead (see assignLeadAction): assignment
 * is an admin decision, and this check - not the absence of a button - is what
 * enforces it.
 *
 * Follows the reference CRM's bulk assign: only leads whose owner actually
 * changes are touched, each gets its own line in its history, and the person
 * receiving them gets ONE notification however many leads they were given.
 * Status steps match the single-lead action: only NEW -> ASSIGNED on giving,
 * ASSIGNED -> NEW on taking back; anything further along keeps its status.
 */
export async function bulkAssignLeadsAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession(["ADMIN"]);

  const parsed = parseLeadIds(formData.getAll("leadId"));
  if (!parsed.ok) return { error: parsed.error };

  const choice = String(formData.get("staffId") ?? "");
  if (!choice) return { error: "Choose who to give the leads to." };

  const target =
    choice === UNASSIGN
      ? null
      : await db.staffUser.findFirst({
          where: { id: choice, isActive: true, role: "STAFF", jobRole: { not: null } },
          select: { id: true, name: true },
        });
  if (choice !== UNASSIGN && !target) return { error: "That person can't be given leads." };

  const leads = await db.lead.findMany({
    where: { id: { in: parsed.ids } },
    select: {
      id: true,
      status: true,
      assignedToId: true,
      assignedRole: true,
      name: true,
      source: true,
      destinationName: true,
    },
  });

  const plan = planBulkAssign(leads, target?.id ?? null);
  if (plan.moving.length === 0) {
    return { success: target ? `Already assigned to ${target.name}.` : "Nobody is holding those leads." };
  }

  const now = new Date();
  const actor = (await db.staffUser.findUnique({ where: { id: session.userId }, select: { name: true } }))?.name ?? "Someone";
  const base = target
    ? { assignedToId: target.id, assignedRole: null, assignedAt: now }
    : { assignedToId: null, assignedRole: null, assignedAt: null };

  // All-or-nothing: a half-moved batch would leave the history and the owners disagreeing.
  await db.$transaction([
    ...(target
      ? [
          db.lead.updateMany({ where: { id: { in: plan.becomeAssigned } }, data: { ...base, status: "ASSIGNED" } }),
          db.lead.updateMany({ where: { id: { in: plan.keepStatusOnAssign } }, data: base }),
        ]
      : [
          db.lead.updateMany({ where: { id: { in: plan.becomeNew } }, data: { ...base, status: "NEW" } }),
          db.lead.updateMany({ where: { id: { in: plan.keepStatusOnUnassign } }, data: base }),
        ]),
    db.leadActivity.createMany({
      data: plan.moving.map((l) => ({
        leadId: l.id,
        type: "ASSIGNED" as const,
        message: target ? `${actor} assigned this lead to ${target.name}` : `${actor} unassigned this lead`,
      })),
    }),
  ]);

  if (target) {
    if (plan.moving.length === 1) {
      const only = leads.find((l) => l.id === plan.moving[0].id)!;
      await notifyLeadAssigned({
        leadId: only.id,
        staffId: target.id,
        who: only.name ?? "Someone",
        sourceLabel: sourceLabels[only.source],
        destinationName: only.destinationName,
      });
    } else {
      await db.notification.create({
        data: {
          recipientId: target.id,
          type: "LEAD_ASSIGNED",
          message: `${plan.moving.length} leads were assigned to you`,
        },
      });
    }
  }

  for (const base of ["/admin", "/staff", "/super-admin"]) {
    revalidatePath(`${base}/leads`);
    revalidatePath(base);
  }
  revalidatePath("/admin/activities");
  revalidatePath("/super-admin/activities");

  await audit(session, { action: "lead.bulk_assign", entity: "lead", summary: target ? `Gave ${plan.moving.length} lead${plan.moving.length === 1 ? "" : "s"} to ${target.name}` : `Took ${plan.moving.length} lead${plan.moving.length === 1 ? "" : "s"} off whoever held them` });
  const skipped = parsed.ids.length - plan.moving.length;
  const done = target ? `${plan.moving.length} lead${plan.moving.length === 1 ? "" : "s"} assigned to ${target.name}` : `${plan.moving.length} lead${plan.moving.length === 1 ? "" : "s"} unassigned`;
  return { success: skipped > 0 ? `${done}. ${skipped} already ${target ? "there" : "unassigned"}.` : `${done}.` };
}
