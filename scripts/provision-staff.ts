// Creates staff / admin / super-admin accounts from a plan file.
//
//   npx tsx scripts/provision-staff.ts staff.local.json
//       Dry run (the default): connects, reports which accounts WOULD be created
//       and which already exist, prints the database host, and writes nothing.
//
//   npx tsx scripts/provision-staff.ts staff.local.json --apply-to <host>
//       Creates the missing accounts. <host> must be exactly the host the dry
//       run printed - a deliberate "yes, this database" so a stray DATABASE_URL
//       can't be written to by accident.
//
// Rules:
//   - Existing accounts (matched by email) are never modified: no password,
//     role or flag changes. They are reported as SKIP.
//   - Each new account gets its own random password. Passwords are written
//     ONLY to a local credentials file (default staff-credentials.local.txt,
//     refused if it already exists) and are never printed.
//   - The plan and credentials files hold real people's emails/passwords: both
//     are gitignored. Do not commit them.
//
// Needs DATABASE_URL (read from .env.local) and the migrations applied, in
// particular 20261130120000_staff_super_admin (the isSuperAdmin column).

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { config } from "dotenv";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { decide, generatePassword, parsePlan } from "../src/lib/staffProvision";

config({ path: ".env.local" });

// Keep in step with SALT_ROUNDS in src/lib/password.ts (that file is
// server-only and cannot be imported from a script).
const SALT_ROUNDS = 12;

function flag(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i === -1 ? undefined : process.argv[i + 1];
}

async function main() {
  const planFile = process.argv[2];
  if (!planFile || planFile.startsWith("--")) {
    console.error("Usage: tsx scripts/provision-staff.ts <plan.json> [--apply-to <db host>] [--out <credentials file>]");
    process.exit(1);
  }
  const applyTo = flag("--apply-to");
  const outFile = flag("--out") ?? "staff-credentials.local.txt";

  const { entries, errors } = parsePlan(JSON.parse(readFileSync(planFile, "utf8")));
  if (errors.length > 0) {
    console.error("The plan has problems:\n - " + errors.join("\n - "));
    process.exit(1);
  }

  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL is not set (looked in the environment and .env.local).");
    process.exit(1);
  }
  const host = new URL(process.env.DATABASE_URL).hostname;

  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL, max: 1, ssl: { rejectUnauthorized: false } });
  const db = new PrismaClient({ adapter });

  try {
    const existing = await db.staffUser.findMany({
      where: { email: { in: entries.map((e) => e.email) } },
      select: { email: true },
    });
    const { create, skip } = decide(entries, existing.map((e) => e.email));

    const describe = (e: (typeof entries)[number]) =>
      e.superAdmin ? "Super Admin" : e.role === "ADMIN" ? "Admin" : `Staff (${e.jobRole})`;
    console.log(`Database host: ${host}\n`);
    for (const e of create) console.log(`  CREATE  ${e.email.padEnd(32)} ${e.name.padEnd(14)} ${describe(e)}`);
    for (const e of skip) console.log(`  SKIP    ${e.email.padEnd(32)} ${e.name.padEnd(14)} already exists - left untouched`);
    console.log(`\n${create.length} to create, ${skip.length} already exist.`);

    if (applyTo === undefined) {
      console.log(`\nDry run - nothing written. To apply to THIS database:\n  npx tsx scripts/provision-staff.ts ${planFile} --apply-to ${host}`);
      return;
    }
    if (applyTo !== host) {
      console.error(`\nRefusing: --apply-to "${applyTo}" is not this database's host "${host}".`);
      process.exit(1);
    }
    if (create.length === 0) {
      console.log("Nothing to create.");
      return;
    }
    if (existsSync(outFile)) {
      console.error(`\nRefusing: ${outFile} already exists. Move it away first so earlier passwords are not overwritten.`);
      process.exit(1);
    }

    const credentials: string[] = [];
    try {
      for (const e of create) {
        const password = generatePassword();
        await db.staffUser.create({
          data: {
            name: e.name,
            email: e.email,
            passwordHash: await bcrypt.hash(password, SALT_ROUNDS),
            role: e.role,
            jobRole: e.role === "STAFF" ? e.jobRole : null,
            isSuperAdmin: e.superAdmin === true,
          },
        });
        credentials.push([e.name, e.email, password, describe(e)].join("\t"));
        console.log(`  created ${e.email}`);
      }
    } finally {
      // Written even if a later create fails, so the passwords of the accounts
      // that DID get created are never lost.
      if (credentials.length > 0) {
        writeFileSync(outFile, ["name\temail\tpassword\tkind", ...credentials].join("\n") + "\n", { mode: 0o600 });
        console.log(`\nPasswords for ${credentials.length} account(s) saved to ${outFile} (not printed). Share them privately, then delete the file.`);
      }
    }
  } finally {
    await db.$disconnect();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
