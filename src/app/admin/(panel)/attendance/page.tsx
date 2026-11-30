import MyAttendancePage from "@/components/admin/attendance/MyAttendancePage";

export default function AdminAttendancePage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  return <MyAttendancePage basePath="/admin" searchParams={searchParams} />;
}
