import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, max: 1, ssl: { rejectUnauthorized: false } }) });
const E = ["td.super.temp@snapingo.com", "td.a.temp@snapingo.com", "td.b.temp@snapingo.com"];
async function wipe() {
  const users = await db.staffUser.findMany({ where: { email: { in: E } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  await db.callLog.deleteMany({ where: { userId: { in: ids } } });
  await db.lead.deleteMany({ where: { name: { startsWith: "Td Lead" } } });
  await db.attendance.deleteMany({ where: { userId: { in: ids } } });
  await db.auditLog.deleteMany({ where: { actorId: { in: ids } } });
  await db.staffUser.deleteMany({ where: { email: { in: E } } });
}
(async () => {
  await wipe();
  if (process.argv[2] === "create") {
    const h = await bcrypt.hash("Zebra-Lamp-Quartz-481", 12);
    const sup = await db.staffUser.create({ data: { name: "Td Super", email: E[0], passwordHash: h, role: "ADMIN", isSuperAdmin: true } });
    const a = await db.staffUser.create({ data: { name: "Td Asha", email: E[1], passwordHash: h, role: "STAFF", jobRole: "TRAVEL_EXECUTIVE" } });
    await db.staffUser.create({ data: { name: "Td Bunty", email: E[2], passwordHash: h, role: "STAFF", jobRole: "BDE" } });
    const base = { phone: "9000000000", email: "td@example.invalid", source: "CONTACT_FORM" } as any;
    await db.lead.create({ data: { ...base, name: "Td Lead Unassigned", status: "NEW" } });
    const mine = await db.lead.create({ data: { ...base, name: "Td Lead Mine", status: "ASSIGNED", assignedToId: a.id } });
    await db.leadFollowUp.create({ data: { leadId: mine.id, createdById: sup.id, dueAt: new Date(Date.now() - 3 * 3600_000), note: "td" } });
    await db.callLog.create({ data: { userId: a.id, leadId: mine.id, direction: "OUTGOING", counterparty: "9000000000", outcome: "CONNECTED", durationSec: 120, startedAt: new Date() } });
    await db.callLog.create({ data: { userId: a.id, direction: "OUTGOING", counterparty: "9000000001", outcome: "NOT_PICKED", startedAt: new Date() } });
    console.log("seeded");
  } else console.log("left:", await db.staffUser.count({ where: { email: { in: E } } }), await db.lead.count({ where: { name: { startsWith: "Td Lead" } } }));
  await db.$disconnect();
})();
