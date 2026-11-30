// TEMPORARY end-to-end helper, deleted after use. Creates a throwaway admin, a throwaway
// Travel Executive and two throwaway leads; `delete` removes everything they touched.
import "./_env";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, max: 1, ssl: { rejectUnauthorized: false } }),
});
const PASSWORD = "Zebra-Lamp-Quartz-481";
const ADMIN = "e2e.admin.temp@snapingo.com";
const STAFF = "e2e.staff.temp@snapingo.com";
const LEADS = ["ZZ E2E Lead Alpha", "ZZ E2E Lead Beta"];

async function wipe() {
  const users = await db.staffUser.findMany({ where: { email: { in: [ADMIN, STAFF] } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  const leads = await db.lead.findMany({ where: { name: { in: LEADS } }, select: { id: true } });
  const leadIds = leads.map((l) => l.id);
  await db.callLog.deleteMany({ where: { OR: [{ userId: { in: ids } }, { leadId: { in: leadIds } }] } });
  await db.leadFollowUp.deleteMany({ where: { OR: [{ createdById: { in: ids } }, { leadId: { in: leadIds } }] } });
  await db.notification.deleteMany({ where: { OR: [{ recipientId: { in: ids } }, { leadId: { in: leadIds } }] } });
  await db.leadActivity.deleteMany({ where: { leadId: { in: leadIds } } });
  await db.leadNote.deleteMany({ where: { leadId: { in: leadIds } } });
  await db.lead.deleteMany({ where: { id: { in: leadIds } } });
  await db.emailLog.deleteMany({ where: { sentById: { in: ids } } });
  await db.staffUser.deleteMany({ where: { id: { in: ids } } });
}

async function main() {
  const mode = process.argv[2];
  if (mode === "create") {
    await wipe();
    const passwordHash = await bcrypt.hash(PASSWORD, 12);
    await db.staffUser.create({ data: { name: "E2E Admin", email: ADMIN, passwordHash, role: "ADMIN" } });
    await db.staffUser.create({ data: { name: "E2E Staff", email: STAFF, passwordHash, role: "STAFF", jobRole: "TRAVEL_EXECUTIVE" } });
    for (const [i, name] of LEADS.entries()) {
      await db.lead.create({ data: { source: "GENERAL_ENQUIRY", name, phone: `+9100000000${i + 1}0`, email: `zz.e2e${i}@example.com`, destinationName: "Goa" } });
    }
    console.log(JSON.stringify({ password: PASSWORD, admin: ADMIN, staff: STAFF, leads: LEADS }));
  } else if (mode === "state") {
    const staff = await db.staffUser.findUnique({ where: { email: STAFF }, select: { id: true } });
    const leads = await db.lead.findMany({ where: { name: { in: LEADS } }, select: { name: true, status: true, assignedToId: true, _count: { select: { followUps: true, callLogs: true } } }, orderBy: { name: "asc" } });
    const calls = await db.callLog.findMany({ where: { userId: staff?.id }, select: { outcome: true, direction: true, durationSec: true, counterparty: true }, orderBy: { startedAt: "asc" } });
    const notes = staff ? await db.notification.count({ where: { recipientId: staff.id } }) : 0;
    const acts = await db.leadActivity.findMany({ where: { lead: { name: { in: LEADS } } }, select: { type: true, message: true }, orderBy: { createdAt: "asc" } });
    console.log(JSON.stringify({ leads: leads.map((l) => ({ ...l, assignedToStaff: l.assignedToId === staff?.id, assignedToId: undefined })), calls, staffNotifications: notes, activities: acts.map((a) => `${a.type}: ${a.message.replace(/E2E (Admin|Staff)/, "<person>")}`) }, null, 1));
  } else if (mode === "delete") {
    await wipe();
    console.log("deleted. leftovers:", await db.staffUser.count({ where: { email: { in: [ADMIN, STAFF] } } }), "users,", await db.lead.count({ where: { name: { in: LEADS } } }), "leads");
  }
}
main().finally(() => db.$disconnect());
