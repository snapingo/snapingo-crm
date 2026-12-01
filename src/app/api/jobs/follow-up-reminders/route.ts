import { handleSchedule } from "@vercel/schedules";
import { runFollowUpReminders } from "@/lib/followUpRemindersRun";

// Runs every few minutes (see vercel.json). A private function: it has no public
// address and only Vercel's scheduler can call it, so there is no secret to keep.
// Safe to run twice: a follow-up is claimed inside the same transaction that writes
// its notification, so nobody is reminded twice.
export const POST = handleSchedule(async () => {
  await runFollowUpReminders();
});
