"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/dal";
import { applyOverride, detectMapping, FIELDS, planImport, type Field, type Problem } from "@/lib/leadImport";
import { ImportFileError, readLeadTable } from "@/lib/leadImportFile";
import { audit } from "@/lib/audit";
import { reportError } from "@/lib/logger";

const MAX_FILE_BYTES = 3 * 1024 * 1024;

export type ImportResult =
  | { error: string }
  | {
      mode: "preview";
      header: string[];
      mapping: Partial<Record<Field, number>>;
      ready: number;
      repeatsInFile: number;
      alreadyInCrm: number;
      problems: Problem[];
      sample: { row: number; name: string; phone: string; email?: string; destination?: string }[];
    }
  | { mode: "import"; created: number; skipped: number; problems: Problem[]; assignedTo?: string };

/**
 * Admin only. "preview" reads the file and reports what would happen without
 * saving anything; "import" does the same and then files the good rows. Leads
 * whose phone is already in the CRM, or repeats inside the file, are skipped
 * rather than doubled; rows with a problem are listed with the reason.
 */
export async function importLeadsAction(formData: FormData): Promise<ImportResult> {
  const session = await requireSession(["ADMIN"]);
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a CSV or Excel file." };
  if (file.size > MAX_FILE_BYTES) return { error: "The file is bigger than 3 MB. Split it and upload in parts." };

  let overrideRaw: Partial<Record<Field, number>> | undefined;
  try {
    const parsed = JSON.parse(String(formData.get("mapping") ?? "{}")) as Record<string, unknown>;
    overrideRaw = {};
    for (const f of FIELDS) if (typeof parsed[f] === "number") overrideRaw[f] = parsed[f] as number;
  } catch {
    overrideRaw = undefined;
  }

  try {
    const table = await readLeadTable(Buffer.from(await file.arrayBuffer()));
    const mapping = applyOverride(detectMapping(table.header).mapping, overrideRaw, table.header.length);
    if (mapping.phone === undefined || mapping.name === undefined) {
      return { error: "Say which column holds the Name and which holds the Phone." };
    }

    // Phones already stored, in the same "+digits" shape the importer writes.
    const candidates = new Set(planImport(table, mapping, new Set()).ready.map((r) => r.phone));
    const existing = new Set<string>();
    const list = [...candidates];
    for (let i = 0; i < list.length; i += 1000) {
      const found = await db.lead.findMany({ where: { phone: { in: list.slice(i, i + 1000) } }, select: { phone: true } });
      for (const f of found) if (f.phone) existing.add(f.phone);
    }
    const plan = planImport(table, mapping, existing);

    if (formData.get("mode") !== "import") {
      return {
        mode: "preview",
        header: table.header,
        mapping,
        ready: plan.ready.length,
        repeatsInFile: plan.repeatsInFile,
        alreadyInCrm: plan.alreadyInCrm,
        problems: plan.problems,
        sample: plan.ready.slice(0, 5).map(({ row, name, phone, email, destination }) => ({ row, name, phone, email, destination })),
      };
    }

    const assigneeId = String(formData.get("assigneeId") ?? "");
    const assignee = assigneeId
      ? await db.staffUser.findFirst({
          where: { id: assigneeId, isActive: true, role: "STAFF", jobRole: { not: null } },
          select: { id: true, name: true },
        })
      : null;
    if (assigneeId && !assignee) return { error: "That person can't be given leads." };

    const actor = (await db.staffUser.findUnique({ where: { id: session.userId }, select: { name: true } }))?.name ?? "An admin";
    const now = new Date();
    let created = 0;
    for (let i = 0; i < plan.ready.length; i += 500) {
      const chunk = plan.ready.slice(i, i + 500);
      const rows = await db.lead.createManyAndReturn({
        select: { id: true },
        data: chunk.map((r) => ({
          source: "GENERAL_ENQUIRY" as const,
          status: assignee ? ("ASSIGNED" as const) : ("NEW" as const),
          name: r.name,
          phone: r.phone,
          email: r.email,
          destinationName: r.destination,
          fromCityName: r.city,
          message: r.details,
          ...(assignee && { assignedToId: assignee.id, assignedAt: now }),
        })),
      });
      await db.leadActivity.createMany({
        data: rows.flatMap((l) => [
          { leadId: l.id, type: "CREATED" as const, message: `Imported from ${file.name} by ${actor}` },
          ...(assignee ? [{ leadId: l.id, type: "ASSIGNED" as const, message: `${actor} assigned this lead to ${assignee.name}` }] : []),
        ]),
      });
      created += rows.length;
    }
    if (assignee && created > 0) {
      await db.notification.create({
        data: { recipientId: assignee.id, type: "LEAD_ASSIGNED", message: `${created} imported lead${created === 1 ? "" : "s"} were assigned to you` },
      });
    }

    await audit(session, { action: "lead.import", entity: "lead", summary: `Imported ${created} lead${created === 1 ? "" : "s"} from ${file.name}${assignee ? ` and gave them to ${assignee.name}` : ""}` });
    for (const base of ["/admin", "/staff"]) {
      revalidatePath(`${base}/leads`);
      revalidatePath(base);
    }
    return {
      mode: "import",
      created,
      skipped: plan.repeatsInFile + plan.alreadyInCrm,
      problems: plan.problems,
      assignedTo: assignee?.name,
    };
  } catch (err) {
    if (err instanceof ImportFileError) return { error: err.message };
    reportError("importLeadsAction failed", err);
    return { error: "The import stopped part-way. Open the leads list to see what was added, then upload the file again: numbers already added are skipped, not doubled." };
  }
}
