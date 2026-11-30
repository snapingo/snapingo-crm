import SuperAdminReports, { type ReportsSearchParams } from "@/components/admin/reports/SuperAdminReports";

export const metadata = { title: "Reports" };

export default function SuperAdminReportsPage({ searchParams }: { searchParams: Promise<ReportsSearchParams> }) {
  return <SuperAdminReports searchParams={searchParams} />;
}
