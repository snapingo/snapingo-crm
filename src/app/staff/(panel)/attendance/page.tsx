import MyAttendancePage from "@/components/admin/attendance/MyAttendancePage";

export default function StaffAttendancePage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  return <MyAttendancePage basePath="/staff" searchParams={searchParams} />;
}
