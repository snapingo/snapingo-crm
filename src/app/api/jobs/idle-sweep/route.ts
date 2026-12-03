import { handleSchedule } from "@vercel/schedules";
import { sweepAttendance } from "@/lib/idleSweep";

// Runs every five minutes (see vercel.json): break limit and idle check-outs.
// A private function: only Vercel's scheduler can call it. Safe to run twice.
export const POST = handleSchedule(async () => {
  await sweepAttendance();
});
