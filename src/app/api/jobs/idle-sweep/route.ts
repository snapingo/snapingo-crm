import { handleSchedule } from "@vercel/schedules";
import { sweepIdle } from "@/lib/idleSweep";

// Runs every ten minutes (see vercel.json). A private function: only Vercel's
// scheduler can call it. Safe to run twice: closing a day that is already closed does nothing.
export const POST = handleSchedule(async () => {
  await sweepIdle();
});
