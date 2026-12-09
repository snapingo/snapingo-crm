"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireStaffFeature } from "@/lib/dal";
import { audit } from "@/lib/audit";
import { reportError } from "@/lib/logger";
import { logLeadActivity } from "@/lib/leadActivity";
import { notifyLeadAssigned } from "@/lib/notifications";
import { manualLeadSchema } from "@/lib/validation/manualLead";
import { currentPanel } from "@/lib/panelServer";

export type ManualLeadState = { error: string } | undefined;

/**
 * "Add lead": a person with the Leads feature types in a lead themselves (for example one
 * they bought). Staff get the lead assigned to themselves, so it shows in their own list;
 * an admin may hand it to a staff member or leave it unassigned for the usual assign step.
 * A number already in the CRM is refused rather than doubled.
 */
export async function createManualLeadAction(_prev: ManualLeadState, formData: FormData): Promise<ManualLeadState> {
  const session = await requireStaffFeature("leads");
  const parsed = manualLeadSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  const d = parsed.data;

  const duplicate = await db.lead.findFirst({ where: { phone: d.phone }, select: { id: true } });
  if (duplicate) return { error: "This phone number is already in the CRM, so it was not added again." };

  const actor = (await db.staffUser.findUnique({ where: { id: session.userId }, select: { name: true } }))?.name ?? "Someone";

  // Who gets it: staff always themselves; an admin whoever they pick (a staff member who can take leads), or nobody.
  let assignee: { id: string; name: string } | null = null;
  if (session.role === "STAFF") {
    assignee = { id: session.userId, name: actor };
  } else if (d.assigneeId) {
    assignee = await db.staffUser.findFirst({
      where: { id: d.assigneeId, isActive: true, role: "STAFF", jobRole: { not: null } },
      select: { id: true, name: true },
    });
    if (!assignee) return { error: "That person can't be given leads." };
  }

  const message = [d.boughtFrom ? `Bought from: ${d.boughtFrom}` : null, d.message].filter(Boolean).join("\n") || null;

  let leadId: string;
  try {
    const lead = await db.lead.create({
      select: { id: true },
      data: {
        source: "PURCHASED",
        status: assignee ? "ASSIGNED" : "NEW",
        name: d.name,
        phone: d.phone,
        email: d.email,
        tripType: d.tripType,
        destinationName: d.destinationName,
        fromCityName: d.fromCityName,
        startDate: d.startDate,
        endDate: d.endDate,
        month: d.month,
        days: d.days,
        adults: d.adults,
        children: d.children,
        message,
        ...(assignee && { assignedToId: assignee.id, assignedAt: new Date() }),
      },
    });
    leadId = lead.id;
  } catch (error) {
    reportError("manual-lead.create", error);
    // The source list is extended by a one-off database script; until it has been run the write is refused.
    const known = String((error as { message?: string })?.message ?? "");
    return {
      error: /PURCHASED|invalid input value for enum/i.test(known)
        ? "Adding leads by hand is not set up in the database yet. Ask the owner to run the 'lead source purchased' setup, then try again."
        : "The lead could not be saved. Try again in a moment.",
    };
  }

  await logLeadActivity(leadId, "CREATED", `Added by hand by ${actor}`);
  if (assignee) {
    await logLeadActivity(leadId, "ASSIGNED", `${actor} assigned this lead to ${assignee.name}`);
    if (assignee.id !== session.userId) {
      await notifyLeadAssigned({ leadId, staffId: assignee.id, who: d.name, sourceLabel: "Purchased", destinationName: d.destinationName });
    }
  }
  await audit(session, { action: "lead.add_by_hand", entity: "lead", entityId: leadId, summary: `Added the lead ${d.name} by hand${assignee ? ` (given to ${assignee.name})` : ""}` });

  for (const base of ["/admin", "/staff", "/super-admin"]) {
    revalidatePath(`${base}/leads`);
    revalidatePath(base);
  }
  redirect(`${await currentPanel(session)}/leads/${leadId}`);
}
