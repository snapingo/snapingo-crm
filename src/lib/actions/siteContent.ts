"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireStaffFeature } from "@/lib/dal";
import { audit } from "@/lib/audit";
import { revalidatePublic } from "@/lib/websiteRefresh";
import { formValues, teamMemberSchema, workStorySchema } from "@/lib/validation/siteContent";
import type { SessionPayload } from "@/lib/session";

// The website's "Our Team" and "Our Work" pages. Anyone with the matching
// permission (every job role has it by default) can add, edit or remove an
// entry; admins always can. Each entry is saved on its own, so two people
// adding at the same time never overwrite each other. After a save the website
// is asked to refresh the page, so the change shows up there straight away.

export type FormState = { error: string } | undefined;

const basePathFor = (session: SessionPayload) => (session.role === "ADMIN" ? "/admin" : "/staff");

function refreshPanels(path: string) {
  revalidatePath(`/admin/cms/${path}`);
  revalidatePath(`/staff/cms/${path}`);
}

// ------------------------------------------------------------------ team

export async function saveTeamMemberAction(id: string | null, _prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireStaffFeature("teamEdit");
  const parsed = teamMemberSchema.safeParse(formValues(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check the form." };
  const { order, bio, ...rest } = parsed.data;

  let savedId = id;
  if (id) {
    const result = await db.teamMember.updateMany({ where: { id }, data: { ...rest, bio: bio || null, ...(order !== undefined && { order }) } });
    if (result.count === 0) return { error: "That person no longer exists." };
  } else {
    // A new person goes to the end unless a position was typed.
    const last = await db.teamMember.aggregate({ _max: { order: true } });
    const created = await db.teamMember.create({ data: { ...rest, bio: bio || null, order: order ?? (last._max.order ?? -1) + 1 } });
    savedId = created.id;
  }

  await audit(session, { action: "team.save", entity: "team", entityId: savedId ?? undefined, summary: `${id ? "Edited" : "Added"} ${rest.name} on the website's Our Team page` });
  refreshPanels("team");
  await revalidatePublic("/team");
  redirect(`${basePathFor(session)}/cms/team`);
}

export async function deleteTeamMemberAction(id: string): Promise<void> {
  const session = await requireStaffFeature("teamEdit");
  const person = await db.teamMember.findUnique({ where: { id }, select: { name: true } });
  if (!person) return;
  await db.teamMember.delete({ where: { id } });
  await audit(session, { action: "team.delete", entity: "team", entityId: id, summary: `Removed ${person.name} from the website's Our Team page` });
  refreshPanels("team");
  await revalidatePublic("/team");
}

// ------------------------------------------------------------------ work

export async function saveWorkStoryAction(id: string | null, _prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireStaffFeature("workEdit");
  const parsed = workStorySchema.safeParse(formValues(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check the form." };
  const { order, destination, tripDate, ...rest } = parsed.data;
  const data = {
    ...rest,
    destination: destination || null,
    tripDate: tripDate ? new Date(`${tripDate}T00:00:00Z`) : null,
  };

  let savedId = id;
  if (id) {
    const result = await db.workStory.updateMany({ where: { id }, data: { ...data, ...(order !== undefined && { order }) } });
    if (result.count === 0) return { error: "That story no longer exists." };
  } else {
    const last = await db.workStory.aggregate({ _max: { order: true } });
    const created = await db.workStory.create({ data: { ...data, order: order ?? (last._max.order ?? -1) + 1 } });
    savedId = created.id;
  }

  await audit(session, { action: "work.save", entity: "work", entityId: savedId ?? undefined, summary: `${id ? "Edited" : "Added"} the trip story "${rest.title}" on the website's Our Work page` });
  refreshPanels("our-work");
  await revalidatePublic("/our-work");
  redirect(`${basePathFor(session)}/cms/our-work`);
}

export async function deleteWorkStoryAction(id: string): Promise<void> {
  const session = await requireStaffFeature("workEdit");
  const story = await db.workStory.findUnique({ where: { id }, select: { title: true } });
  if (!story) return;
  await db.workStory.delete({ where: { id } });
  await audit(session, { action: "work.delete", entity: "work", entityId: id, summary: `Removed the trip story "${story.title}" from the website's Our Work page` });
  refreshPanels("our-work");
  await revalidatePublic("/our-work");
}
