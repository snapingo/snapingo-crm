import "server-only";
import { db } from "@/lib/db";
import { reportError } from "@/lib/logger";

// "Who did what", for the Super Admin's Audit log. Recording is best effort: it
// runs after the change has been saved, and a failure here is logged but never
// stops or undoes the real work.

export type AuditEntry = {
  /** Dotted and lower case, e.g. "lead.status". The part before the dot groups the log. */
  action: string;
  entity?: string;
  entityId?: string;
  /** One plain sentence about what changed. */
  summary: string;
};

export async function audit(actor: string | { userId: string }, entry: AuditEntry): Promise<void> {
  try {
    const actorId = typeof actor === "string" ? actor : actor.userId;
    const user = await db.staffUser.findUnique({ where: { id: actorId }, select: { name: true } });
    await db.auditLog.create({
      data: {
        actorId: user ? actorId : null,
        actorName: user?.name ?? "Unknown",
        action: entry.action,
        entity: entry.entity,
        entityId: entry.entityId,
        summary: entry.summary.slice(0, 300),
      },
    });
  } catch (error) {
    reportError("Audit log write failed", error, { action: entry.action });
  }
}
