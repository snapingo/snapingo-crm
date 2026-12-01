import type { Metadata } from "next";
import TodayBoard from "@/components/admin/dashboard/TodayBoard";
import { loadTodayBoard } from "@/lib/superAdminToday";

export const metadata: Metadata = { title: "Today | Super Admin" };

export default async function SuperAdminDashboard() {
  return <TodayBoard board={await loadTodayBoard()} />;
}
