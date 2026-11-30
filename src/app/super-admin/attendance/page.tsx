import TeamAttendancePage from "@/components/admin/attendance/TeamAttendancePage";

export default function SuperAdminAttendancePage({ searchParams }: { searchParams: Promise<{ d?: string; m?: string }> }) {
  return <TeamAttendancePage searchParams={searchParams} />;
}
