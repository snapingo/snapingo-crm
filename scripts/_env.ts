// Imported first by scripts that use the app's own modules, so .env.local is loaded
// before src/lib/db.ts reads DATABASE_URL.
import { config } from "dotenv";

config({ path: ".env.local" });
