// Sends the welcome email (a link to choose their own password) to existing
// accounts.
//
//   npx tsx --conditions=react-server scripts/send-welcome.ts a@x.com b@x.com
//       Dry run: says who would get an email and who would be skipped. Sends nothing.
//
//   npx tsx --conditions=react-server scripts/send-welcome.ts a@x.com b@x.com --send
//       Creates a 48-hour link for each person and emails it from info@.
//
//   Add --login-info for people whose account already works: they get a short
//   email with where to sign in (and how to reset a forgotten password) and NO
//   password link.
//
// Needs DATABASE_URL (.env.local) and, to send, BREVO_SMTP_LOGIN + BREVO_SMTP_KEY
// in the environment. `--conditions=react-server` lets a script import the app's
// server-only email code.

import "./_env";
import { db } from "../src/lib/db";
import { sendEmail } from "../src/lib/email";
import { loginInfoEmail, welcomeEmail } from "../src/lib/emailTemplates";
import { appUrl } from "../src/lib/appUrl";
import { jobRoleLabels } from "../src/lib/permissions";
import { WELCOME_TTL_HOURS, expiryFor, newResetToken } from "../src/lib/passwordReset";


async function main() {
  const args = process.argv.slice(2);
  const send = args.includes("--send");
  const loginInfoOnly = args.includes("--login-info");
  const emails = [...new Set(args.filter((a) => !a.startsWith("--")).map((a) => a.trim().toLowerCase()))];
  if (emails.length === 0) {
    console.error("Usage: send-welcome.ts <email> [<email> ...] [--send]");
    process.exit(1);
  }

  let sent = 0;
  for (const email of emails) {
    const user = await db.staffUser.findUnique({
      where: { email },
      select: { id: true, name: true, email: true, role: true, jobRole: true, isSuperAdmin: true, isActive: true },
    });
    if (!user || !user.isActive) {
      console.log(`  SKIP  ${email}  (no active account)`);
      continue;
    }
    const roleLabel = user.isSuperAdmin ? "Super Admin" : user.role === "ADMIN" ? "Admin" : jobRoleLabels[user.jobRole!];
    if (!send) {
      console.log(`  WOULD SEND ${loginInfoOnly ? "(login info, no link)" : "(welcome + password link)"}  ${email}  ${user.name}  (${roleLabel})`);
      continue;
    }

    let mail;
    if (loginInfoOnly) {
      mail = loginInfoEmail({ name: user.name.split(" ")[0], email: user.email, roleLabel, signInUrl: appUrl() });
    } else {
      const { token, hash } = newResetToken();
      await db.passwordResetToken.create({
        data: { staffUserId: user.id, tokenHash: hash, purpose: "welcome", expiresAt: expiryFor("welcome") },
      });
      mail = welcomeEmail({
        name: user.name,
        email: user.email,
        roleLabel,
        link: `${appUrl()}/reset-password?token=${encodeURIComponent(token)}`,
        hours: WELCOME_TTL_HOURS,
        signInUrl: appUrl(),
      });
    }
    const result = await sendEmail({ to: user.email, ...mail, kind: "CUSTOM", sentById: user.id });
    if (result.ok) sent++;
    console.log(`  ${result.ok ? "SENT" : "FAILED"}  ${email}${result.ok ? "" : `  ${result.error}`}`);
  }
  console.log(send ? `\n${sent} of ${emails.length} sent.` : "\nDry run - nothing sent. Add --send to send.");
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
