// TEMPORARY test helper, deleted after use.
import "./_env";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { expiryFor, newResetToken } from "../src/lib/passwordReset";

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, max: 1, ssl: { rejectUnauthorized: false } }),
});
const email = "flowtest.temp@snapingo.com";

async function main() {
  const mode = process.argv[2];
  if (mode === "create") {
    const password = "Zebra-Lamp-Quartz-481";
    await db.staffUser.deleteMany({ where: { email } });
    await db.staffUser.create({ data: { name: "Flow Test", email, passwordHash: await bcrypt.hash(password, 12), role: "STAFF", jobRole: "TRAVEL_EXECUTIVE" } });
    console.log(JSON.stringify({ email, password }));
  } else if (mode === "token") {
    const user = await db.staffUser.findUniqueOrThrow({ where: { email }, select: { id: true } });
    const { token, hash } = newResetToken();
    await db.passwordResetToken.create({ data: { staffUserId: user.id, tokenHash: hash, purpose: "reset", expiresAt: expiryFor("reset") } });
    console.log(JSON.stringify({ link: `https://crm.snapingo.com/reset-password?token=${encodeURIComponent(token)}` }));
  } else if (mode === "delete") {
    const user = await db.staffUser.findUnique({ where: { email }, select: { id: true } });
    if (user) {
      await db.emailLog.deleteMany({ where: { sentById: user.id } });
      await db.callLog.deleteMany({ where: { userId: user.id } });
      await db.staffUser.delete({ where: { id: user.id } });
    }
    console.log("deleted; remaining:", await db.staffUser.count({ where: { email } }));
  }
}
main().finally(() => db.$disconnect());
