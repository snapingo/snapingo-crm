import "./_env";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { istDate } from "../src/lib/attendanceRules";
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, max: 1, ssl: { rejectUnauthorized: false } }) });
const EM = ["bk.super.temp@snapingo.com", "bk.a.temp@snapingo.com", "bk.b.temp@snapingo.com", "bk.c.temp@snapingo.com", "bk.d.temp@snapingo.com"];
const ago = (min: number) => new Date(Date.now() - min * 60_000);
async function wipe() {
  const ids = (await db.staffUser.findMany({ where: { email: { in: EM } }, select: { id: true } })).map((u) => u.id);
  await db.attendance.deleteMany({ where: { userId: { in: ids } } }); // breaks go with it
  await db.auditLog.deleteMany({ where: { actorId: { in: ids } } });
  await db.staffUser.deleteMany({ where: { id: { in: ids } } });
}
(async () => {
  const m = process.argv[2];
  const today = new Date(`${istDate(new Date())}T00:00:00Z`);
  if (m === "create") {
    await wipe();
    const passwordHash = await bcrypt.hash("Zebra-Lamp-Quartz-481", 12);
    await db.staffUser.create({ data: { name: "Bk Super", email: EM[0], passwordHash, role: "ADMIN", isSuperAdmin: true } });
    const mk = (i: number, name: string) => db.staffUser.create({ data: { name, email: EM[i], passwordHash, role: "STAFF", jobRole: "TRAVEL_EXECUTIVE" } });
    const [a, b, c, d] = [await mk(1, "Bk A"), await mk(2, "Bk B"), await mk(3, "Bk C"), await mk(4, "Bk D")];
    const day = (userId: string, checkInMin: number, lastSeenMin: number) => db.attendance.create({ data: { userId, workDate: today, checkInAt: ago(checkInMin), lastSeenAt: ago(lastSeenMin), method: "OFFICE_CHECK" } });
    await day(a.id, 240, 0); // active, for the UI and the idle test
    await day(b.id, 300, 40); // quiet 40 min, no break: the sweep must check them out at their last activity
    const cDay = await day(c.id, 300, 40); // quiet 40 min but on a tea break started 10 min ago: excused
    await db.breakLog.create({ data: { attendanceId: cDay.id, breakTypeId: "break_tea", startedAt: ago(10) } });
    const dDay = await day(d.id, 400, 70); // quiet 70 min, lunch started 60 min ago (45 + 5 grace passed): checked out
    await db.breakLog.create({ data: { attendanceId: dDay.id, breakTypeId: "break_lunch", startedAt: ago(60) } });
    console.log("seeded A (active), B (quiet 40m), C (quiet 40m on tea 10m), D (quiet 70m on lunch 60m)");
  }
  if (m === "state") {
    const rows = await db.attendance.findMany({ where: { user: { email: { in: EM } } }, select: { checkInAt: true, checkOutAt: true, lastSeenAt: true, breakMinutes: true, user: { select: { name: true } }, breaks: { select: { breakType: { select: { name: true } }, startedAt: true, endedAt: true } } }, orderBy: { user: { name: "asc" } } });
    const min = (d: Date | null) => (d ? `${Math.round((Date.now() - d.getTime()) / 60000)}m ago` : "-");
    console.log(JSON.stringify(rows.map((r) => ({ who: r.user.name, out: min(r.checkOutAt), seen: min(r.lastSeenAt), breakMin: r.breakMinutes, breaks: r.breaks.map((b) => `${b.breakType.name} ${b.endedAt ? "ended " + min(b.endedAt) : "running"}`) })), null, 1));
  }
  if (m === "cleanup") { await wipe(); console.log("deleted; users left:", await db.staffUser.count({ where: { email: { in: EM } } })); }
  await db.$disconnect();
})();
