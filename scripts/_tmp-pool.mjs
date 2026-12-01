import fs from "node:fs";
const line = fs.readFileSync(".env.local", "utf8").split(/\r?\n/).find((l) => l.startsWith("DATABASE_URL="));
const u = new URL(line.slice(13).replace(/^"|"$/g, ""));
const ref = u.hostname.replace(/^db\./, "").replace(/\.supabase\.co$/, "");
process.stdout.write(`postgresql://crm_ops.${ref}:${u.password}@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres`);
